// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation
} from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPage } from "./ChatPage";
import { useAppStore } from "../store/useAppStore";
import {
  createDefaultConversationGroups,
  UNGROUPED_CONVERSATION_GROUP_ID
} from "../lib/conversationGroups";
import { createInitialState } from "../data/seed";
import type { Medication } from "../types";
import * as speechModule from "../lib/speech";
import { healthProfileSignature } from "../lib/healthProfileContext";
import { configureLanguage } from "../lib/i18n";
import { CHAT_COMPOSER_PREFERENCES_PREFIX } from "../lib/chatComposerPreferences";
import {
  clearPendingFamilyMessage,
  loadPendingFamilyMessage
} from "../lib/chatPendingFamilyMessage";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

class ResizeObserverStub {
  observe() {}
  disconnect() {}
}

function medicationFixture(
  id: string,
  name: string,
  genericName: string
): Medication {
  const createdAt = "2026-12-18T08:00:00.000Z";
  return {
    id,
    name,
    genericName,
    ingredients: [genericName],
    dosage: "1 片",
    frequency: "每日 1 次",
    times: ["08:00"],
    relation: "早饭后",
    instructions: "按处方服用",
    startDate: "2026-01-01",
    status: "active",
    reminderEnabled: true,
    source: {
      type: "prescription",
      title: "已确认处方",
      capturedAt: createdAt,
      confirmed: true
    },
    confidence: 1,
    createdAt,
    updatedAt: createdAt
  };
}

describe("ChatPage new conversation", () => {
  beforeEach(() => {
    Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });
    Object.assign(HTMLElement.prototype, { scrollTo: vi.fn() });
    document.body.innerHTML = '<div id="root"></div>';
    localStorage.removeItem("zhiyao-chat-mode");
    sessionStorage.clear();
    localStorage.removeItem("chat-collapsed-groups");

    const createdAt = "2026-12-14T09:00:00.000Z";
    const conversation = {
      id: "conversation-with-message",
      title: "今天这些药怎么吃",
      createdAt,
      updatedAt: createdAt,
      messages: [
        {
          id: "message-user",
          role: "user" as const,
          content: "今天这些药怎么吃？",
          createdAt
        }
      ]
    };
    useAppStore.setState({
      hydrated: true,
      conversations: [conversation],
      activeConversationId: conversation.id
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    configureLanguage("zh-CN", "mandarin", "");
    for (const key of Object.keys(localStorage)) {
      if (
        key.startsWith(
          CHAT_COMPOSER_PREFERENCES_PREFIX
        )
      ) {
        localStorage.removeItem(key);
      }
    }
    document.body.innerHTML = "";
  });

  it("keeps the welcome view when a new empty conversation is reopened", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    expect(document.querySelector(".ai-chat-stage.is-conversation")).not.toBeNull();
    const newConversationButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="开始新对话"]'
    );
    expect(newConversationButton).not.toBeNull();

    await act(async () => newConversationButton!.click());

    expect(document.querySelector(".ai-chat-stage.is-home")).not.toBeNull();
    expect(document.querySelector(".ai-chat-welcome h1")?.textContent).toBe(
      "有什么用药问题，直接问我"
    );

    const openNewConversation = document.querySelector<HTMLButtonElement>(
      ".ai-conversation-item.active .ai-conversation-open"
    );
    expect(openNewConversation).not.toBeNull();
    await act(async () => openNewConversation!.click());

    expect(document.querySelector(".ai-chat-stage.is-home")).not.toBeNull();
    expect(document.querySelector(".ai-chat-welcome h1")?.textContent).toBe(
      "有什么用药问题，直接问我"
    );

    await act(async () => root.unmount());
  });

  it("restores the last opened conversation after returning from another page", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "RESTORE88"
    });
    const createdAt = "2026-12-21T12:00:00.000Z";
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [
        {
          id: "older-opened",
          title: "上次对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: [
            {
              id: "older-message",
              role: "user" as const,
              content: "上次打开的对话内容",
              createdAt
            }
          ]
        },
        {
          id: "newer-other",
          title: "较新的其他对话",
          groupId: "assistant",
          createdAt,
          updatedAt: "2026-12-21T13:00:00.000Z",
          messages: [
            {
              id: "newer-message",
              role: "user" as const,
              content: "较新的对话内容",
              createdAt
            }
          ]
        }
      ],
      activeConversationId: "older-opened"
    });
    sessionStorage.setItem(
      "chat-open-conversation",
      "older-opened"
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    expect(
      useAppStore.getState().activeConversationId
    ).toBe("older-opened");
    expect(document.body.textContent).toContain(
      "上次打开的对话内容"
    );
    expect(document.body.textContent).not.toContain(
      "较新的对话内容"
    );
    await act(async () => root.unmount());
  });

  it("groups conversations by module and creates a custom group", async () => {
    const createdAt = "2026-12-15T09:00:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversations: [
        {
          id: "conversation-catalog",
          title: "布洛芬怎么吃",
          groupId: "catalog",
          createdAt,
          updatedAt: createdAt,
          messages: [
            {
              id: "catalog-question",
              role: "user" as const,
              content: "布洛芬怎么吃",
              createdAt
            }
          ]
        },
        {
          id: "conversation-herbs",
          title: "黄芪有什么作用",
          groupId: "herbs",
          createdAt,
          updatedAt: createdAt,
          messages: [
            {
              id: "herb-question",
              role: "user" as const,
              content: "黄芪有什么作用",
              createdAt
            }
          ]
        }
      ],
      activeConversationId: "conversation-herbs"
    });

    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=catalog"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const groupHeadings = Array.from(
      document.querySelectorAll(".ai-conversation-group-heading strong")
    ).map((item) => item.textContent);
    expect(groupHeadings).toContain("药品百科");
    expect(groupHeadings).toContain("识中药材");
    expect(
      document.querySelector(
        ".ai-conversation-item.active .ai-conversation-open strong"
      )?.textContent
    ).toBe("布洛芬怎么吃");

    const newGroupButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="新建分组"]'
    );
    await act(async () => newGroupButton!.click());
    const input = document.querySelector<HTMLInputElement>(
      "#chat-new-group-name"
    )!;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      valueSetter?.call(input, "高血压用药");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      input
        .closest("form")!
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
    });

    expect(
      useAppStore
        .getState()
        .conversationGroups.some(
          (group) => group.name === "高血压用药"
        )
    ).toBe(true);
    expect(
      Array.from(
        document.querySelectorAll(".ai-conversation-group-heading strong")
      ).some((item) => item.textContent === "高血压用药")
    ).toBe(true);

    const catalogGroup = Array.from(
      document.querySelectorAll(".ai-conversation-group")
    ).find(
      (group) =>
        group.querySelector(
          ".ai-conversation-group-heading strong"
        )?.textContent === "药品百科"
    );
    const collapseButton = catalogGroup?.querySelector<HTMLButtonElement>(
      'button[aria-label="收起“药品百科”分组"]'
    );
    expect(collapseButton).not.toBeNull();
    await act(async () => collapseButton!.click());
    expect(catalogGroup?.classList.contains("is-collapsed")).toBe(true);
    expect(
      catalogGroup?.querySelector(".ai-conversation-item")
    ).toBeNull();
    expect(localStorage.getItem("chat-collapsed-groups")).toContain(
      '"catalog"'
    );

    const expandButton = catalogGroup?.querySelector<HTMLButtonElement>(
      'button[aria-label="展开“药品百科”分组"]'
    );
    await act(async () => expandButton!.click());
    expect(catalogGroup?.classList.contains("is-collapsed")).toBe(false);
    expect(
      catalogGroup?.querySelector(".ai-conversation-item")
    ).not.toBeNull();

    await act(async () => root.unmount());
  });

  it("switches between transcribing speech and voice-only dialect input", async () => {
    localStorage.removeItem("chat-voice-input-mode");
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const voiceGroup = document.querySelector(
      ".ai-voice-input-group"
    );
    const modeToggle =
      voiceGroup?.querySelector<HTMLButtonElement>(
        ".ai-voice-mode-toggle"
      );
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockResolvedValue(true);
    expect(voiceGroup).not.toBeNull();
    expect(
      voiceGroup?.querySelector(".ai-mic-button")
    ).not.toBeNull();
    expect(
      voiceGroup?.querySelector(".ai-dialect-select")
    ).toBeNull();
    expect(
      document.querySelector(
        ".ai-chat-header .ai-dialect-select"
      )
    ).not.toBeNull();
    expect(modeToggle).not.toBeNull();
    expect(modeToggle?.textContent?.trim()).toBe(
      "转文字"
    );
    expect(document.querySelector(".ai-voice-mode-switch")).toBeNull();
    expect(
      voiceGroup?.closest(".ai-composer-leading")
    ).not.toBeNull();
    expect(document.querySelector(".ai-voice-mode-row")).toBeNull();
    expect(
      modeToggle?.getAttribute("aria-pressed")
    ).toBe("false");

    await act(async () => modeToggle!.click());
    expect(modeToggle?.textContent?.trim()).toBe(
      "不转文字"
    );
    expect(
      modeToggle?.getAttribute("aria-pressed")
    ).toBe("true");
    expect(localStorage.getItem("chat-voice-input-mode")).toBe(
      "voiceOnly"
    );
    expect(
      document.querySelector(".ai-voice-mode-hint")?.textContent
    ).toContain("自动识别方言");
    expect(
      document.querySelector(".ai-voice-mode-guide")
    ).toBeNull();
    expect(
      document.querySelector(".ai-voice-status")?.textContent
    ).toContain("已切换为不转文字");
    expect(
      String(speakSpy.mock.calls.at(-1)?.[0])
    ).toContain("已切换为不转文字");

    await act(async () => root.unmount());
  });

  it("opens real dialect learning in voice-only mode from the profile entry", async () => {
    localStorage.removeItem("chat-voice-input-mode");
    const initial = createInitialState({
      role: "elder",
      familyCode: "LEARN1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      profile: {
        ...initial.profile,
        voiceEnabled: true
      },
      preferences: {
        ...initial.preferences,
        soundEnabled: true
      }
    });
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockResolvedValue(true);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={[
            "/chat?group=assistant&learnDialect=1"
          ]}
        >
          <ChatPage />
        </MemoryRouter>
      );
    });

    expect(
      document.querySelector(
        ".ai-voice-mode-toggle"
      )?.textContent?.trim()
    ).toBe("不转文字");
    expect(
      document.querySelector(".ai-voice-status")
        ?.textContent
    ).toContain(
      "请按住麦克风，用家乡话说几句话"
    );
    expect(
      String(speakSpy.mock.calls.at(-1)?.[0])
    ).toContain(
      "识别后会自动加入“我的方言”"
    );

    await act(async () => root.unmount());
  });

  it("announces when automatic read-aloud is turned back on", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "READ99"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      profile: {
        ...initial.profile,
        voiceEnabled: false
      },
      preferences: {
        ...initial.preferences,
        soundEnabled: false
      }
    });
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockResolvedValue(true);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const enableButton =
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="开启自动朗读"]'
      );
    expect(enableButton).not.toBeNull();
    await act(async () => enableButton!.click());
    expect(
      useAppStore.getState().profile.voiceEnabled
    ).toBe(true);
    expect(
      String(speakSpy.mock.calls.at(-1)?.[0])
    ).toContain("自动朗读已开启");
    expect(
      document.querySelector(".ai-voice-status")?.textContent
    ).toContain("自动朗读已开启");
    await act(async () => root.unmount());
  });

  it("finishes the continuous voice prompt before starting to listen", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "VOICE9"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true
    });
    const originalMediaDevices =
      Object.getOwnPropertyDescriptor(
        navigator,
        "mediaDevices"
      );
    const getUserMedia = vi.fn(
      async () =>
        ({
          getTracks: () => []
        }) as unknown as MediaStream
    );
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia }
    });
    vi.stubGlobal(
      "MediaRecorder",
      class MediaRecorderStub {}
    );
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockImplementation(
        () => new Promise<boolean>(() => undefined)
      );
    const root = createRoot(
      document.getElementById("root")!
    );
    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/chat"]}>
            <ChatPage />
          </MemoryRouter>
        );
      });
      const continuous =
        document.querySelector<HTMLButtonElement>(
          ".ai-mode-dock-button.continuous"
        );
      expect(continuous).not.toBeNull();
      await act(async () => {
        continuous!.click();
        await Promise.resolve();
      });
      expect(
        String(speakSpy.mock.calls.at(-1)?.[0])
      ).toContain("连续语音对话已开启。");
      await act(async () => {
        await new Promise((resolve) =>
          window.setTimeout(resolve, 450)
        );
      });
      expect(getUserMedia).not.toHaveBeenCalled();

      await act(async () => {
        window.dispatchEvent(
          new Event("speech-state-change")
        );
        await new Promise((resolve) =>
          window.setTimeout(resolve, 850)
        );
      });
      expect(getUserMedia).toHaveBeenCalled();
    } finally {
      await act(async () => root.unmount());
      if (originalMediaDevices) {
        Object.defineProperty(
          navigator,
          "mediaDevices",
          originalMediaDevices
        );
      } else {
        Reflect.deleteProperty(
          navigator,
          "mediaDevices"
        );
      }
    }
  });

  it("shows the current dialect and switches it manually or by conversation", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "DIALEC1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        chineseDialect: "mandarin",
        activeLearnedDialectId: undefined,
        learnedDialects: [
          {
            id: "learned:shandong-voice",
            name: "山东话（我的语音）",
            baseDialect: "shandong",
            createdAt:
              "2026-12-19T08:00:00.000Z"
          }
        ]
      }
    });
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockResolvedValue(true);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const dialectSelect =
      document.querySelector<HTMLSelectElement>(
        ".ai-dialect-select"
      )!;
    expect(dialectSelect.value).toBe("mandarin");
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        "value"
      )?.set;
      setter?.call(dialectSelect, "sichuan");
      dialectSelect.dispatchEvent(
        new Event("change", { bubbles: true })
      );
    });
    expect(
      useAppStore.getState().preferences.chineseDialect
    ).toBe("sichuan");
    expect(
      String(speakSpy.mock.calls.at(-1)?.[0])
    ).toContain("已切换到四川话");

    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    async function sendMessage(content: string) {
      await act(async () => {
        setTextarea?.call(textarea, content);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
      });
    }
    await sendMessage(
      "小智小智，能不能切换到山东话？"
    );
    const learnedAssistant = useAppStore
      .getState()
      .conversations.flatMap(
        (conversation) => conversation.messages
      )
      .filter((message) => message.role === "assistant")
      .at(-1);
    expect(learnedAssistant?.content).toContain(
      "山东话（我的语音）"
    );
    expect(learnedAssistant?.dialect).toBe("shandong");
    expect(
      useAppStore.getState().preferences
        .activeLearnedDialectId
    ).toBe("learned:shandong-voice");

    await sendMessage("切换到粤语");
    const assistant = useAppStore
      .getState()
      .conversations.flatMap(
        (conversation) => conversation.messages
      )
      .filter((message) => message.role === "assistant")
      .at(-1);
    expect(assistant?.content).toContain("粤语");
    expect(assistant?.dialect).toBe("cantonese");
    expect(
      useAppStore.getState().preferences.chineseDialect
    ).toBe("cantonese");
    expect(
      useAppStore.getState().preferences.learnedDialects
    ).toHaveLength(1);
    await sendMessage("切换到温州话");
    expect(
      useAppStore.getState().preferences.learnedDialects
    ).toHaveLength(1);
    await sendMessage("切换到外婆家乡话");
    expect(
      useAppStore
        .getState()
        .preferences.learnedDialects?.some(
          (entry) =>
            entry.baseDialect === "custom" &&
            entry.name?.includes("外婆家乡话")
        ) === true
    ).toBe(true);
    await act(async () => root.unmount());
  });

  it("renders a playable audio clip for a voice-only message", async () => {
    const createdAt = "2026-12-16T04:20:00.000Z";
    useAppStore.setState({
      hydrated: true,
      activeConversationId: "conversation-voice-audio",
      conversations: [
        {
          id: "conversation-voice-audio",
          title: "这个药怎么吃",
          createdAt,
          updatedAt: createdAt,
          messages: [
            {
              id: "voice-audio-message",
              role: "user" as const,
              content: "",
              createdAt,
              language: "zh-CN" as const,
              dialect: "northeastern" as const,
              dialectName: "东北话（我的语音）",
              voiceOnly: true,
              voiceTranscript: "这个药怎么吃",
              audioDataUrl: "data:audio/webm;base64,AAAA",
              audioDurationMs: 2100
            }
          ]
        }
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const audioMessage = document.querySelector(
      ".voice-only-audio-message"
    );
    const audio = audioMessage?.querySelector("audio");
    expect(audio).not.toBeNull();
    expect(audio?.getAttribute("src")).toBe(
      "data:audio/webm;base64,AAAA"
    );
    expect(audio?.controls).toBe(false);
    expect(
      audioMessage?.querySelector(".voice-message-player")
    ).not.toBeNull();
    expect(
      audioMessage?.querySelector(".voice-message-play")
    ).not.toBeNull();
    expect(audioMessage?.textContent).toContain("东北话（我的语音）");
    expect(audioMessage?.textContent).toContain("0:02");
    expect(
      document.querySelector(".message.user .message-bubble")?.textContent
    ).not.toContain("语音输入（不转文字）");
    expect(audioMessage?.textContent).not.toContain("这个药怎么吃");
    const transcribeButton = document.querySelector<
      HTMLButtonElement
    >(".voice-transcript-toggle");
    expect(transcribeButton?.textContent).toContain("转文字");
    expect(transcribeButton?.classList.contains("msg-action-btn")).toBe(
      true
    );
    await act(async () => transcribeButton?.click());
    expect(document.body.textContent).toContain("这个药怎么吃");
    const fillButton = document.querySelector<
      HTMLButtonElement
    >(".voice-transcript-fill");
    expect(fillButton?.classList.contains("msg-action-btn")).toBe(
      true
    );
    await act(async () => fillButton?.click());
    expect(
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )?.value
    ).toBe("这个药怎么吃");

    await act(async () => root.unmount());
  });

  it("shows a clear empty-recording bar instead of a 0-second native player", async () => {
    const createdAt = "2026-12-16T04:25:00.000Z";
    useAppStore.setState({
      hydrated: true,
      activeConversationId: "conversation-empty-voice",
      conversations: [
        {
          id: "conversation-empty-voice",
          title: "空语音提示",
          createdAt,
          updatedAt: createdAt,
          messages: [
            {
              id: "empty-voice-message",
              role: "user" as const,
              content: "",
              createdAt,
              voiceOnly: true,
              voiceTranscript: "语音输入（不转文字）",
              emptyAudio: true,
              audioDataUrl: "data:audio/webm;base64,AAAA",
              audioDurationMs: 0
            }
          ]
        }
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const audioMessage = document.querySelector(
      ".voice-only-audio-message"
    );
    expect(
      audioMessage?.querySelector(".voice-message-player.is-empty")
    ).not.toBeNull();
    expect(audioMessage?.textContent).toContain(
      "没有录到声音，请再按住说一次。"
    );
    expect(audioMessage?.querySelector("audio")).toBeNull();
    expect(audioMessage?.querySelector("audio[controls]")).toBeNull();

    await act(async () => root.unmount());
  });

  it("creates a conversation in the chosen default group and creates global chats without a group", async () => {
    const createdAt = "2026-12-17T07:20:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt),
      conversations: [
        {
          id: "current-assistant-conversation",
          title: "当前问药对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        },
        {
          id: "existing-home-conversation",
          title: "今日问药对话",
          groupId: "home",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "current-assistant-conversation"
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const homeGroupAdd = document.querySelector<HTMLButtonElement>(
      'button[aria-label="在“今日问药”中新建对话"]'
    )!;
    await act(async () => homeGroupAdd.click());
    let state = useAppStore.getState();
    expect(
      state.conversations.find(
        (conversation) =>
          conversation.id === state.activeConversationId
      )?.groupId
    ).toBe("home");

    const globalAdd = document.querySelector<HTMLButtonElement>(
      '.ai-sidebar-heading-actions button[aria-label="新建对话"]'
    )!;
    await act(async () => globalAdd.click());
    state = useAppStore.getState();
    expect(
      state.conversations.find(
        (conversation) =>
          conversation.id === state.activeConversationId
      )?.groupId
    ).toBe("__ungrouped__");

    await act(async () => root.unmount());
  });

  it("creates a composer new conversation under Ask & Identify by default", async () => {
    const createdAt = "2026-12-17T07:22:00.000Z";
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversationGroups: initial.conversationGroups.filter(
        (group) => group.id !== "assistant"
      ),
      conversations: [
        {
          id: "current-home-conversation",
          title: "当前今日问药对话",
          groupId: "home",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "current-home-conversation"
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=home"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const composerAdd = document.querySelector<HTMLButtonElement>(
      '.ai-composer-leading button[aria-label="开始新对话"]'
    );
    expect(composerAdd).not.toBeNull();
    await act(async () => composerAdd!.click());
    const state = useAppStore.getState();
    expect(
      state.conversationGroups.some(
        (group) => group.id === "assistant"
      )
    ).toBe(true);
    expect(
      state.conversations.find(
        (conversation) =>
          conversation.id === state.activeConversationId
      )?.groupId
    ).toBe("assistant");

    await act(async () => root.unmount());
  });

  it("establishes the requested default group and continues its latest conversation", async () => {
    const originalFetch = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 503,
        json: async () => ({ error: "offline" })
      }))
    );
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    const root = createRoot(document.getElementById("root")!);
    try {
      useAppStore.setState({
        ...initial,
        hydrated: true,
        conversationGroups: initial.conversationGroups.filter(
          (group) => group.id !== "home"
        ),
        conversations: [],
        activeConversationId: "",
        preferences: {
          ...initial.preferences,
          soundEnabled: false
        }
      });
      await act(async () => {
        root.render(
          <MemoryRouter
            initialEntries={["/chat?group=home"]}
          >
            <ChatPage />
          </MemoryRouter>
        );
      });
      expect(
        useAppStore
          .getState()
          .conversationGroups.some(
            (group) => group.id === "home"
          )
      ).toBe(true);
      expect(useAppStore.getState().conversations).toHaveLength(0);

      const recommendation =
        document.querySelector<HTMLButtonElement>(
          ".ai-recommendation"
        )!;
      await act(async () => {
        recommendation.click();
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
      expect(useAppStore.getState().conversations).toHaveLength(1);
      expect(useAppStore.getState().conversations[0].groupId).toBe(
        "home"
      );

      const createdAt = "2026-12-17T07:24:00.000Z";
      useAppStore.setState({
        ...initial,
        hydrated: true,
        conversations: [
          {
            id: "same-entry-conversation",
            title: "上次问药",
            groupId: "home",
            createdAt,
            updatedAt: createdAt,
            messages: [
              {
                id: "old-user",
                role: "user" as const,
                content: "上次问题",
                createdAt
              },
              {
                id: "old-assistant",
                role: "assistant" as const,
                content: "上次回答",
                createdAt
              }
            ]
          }
        ],
        activeConversationId: "same-entry-conversation",
        preferences: {
          ...initial.preferences,
          soundEnabled: false
        }
      });
      await act(async () => {
        root.render(
          <MemoryRouter
            key="same-entry-reuse"
            initialEntries={[
              "/chat?group=home&q=接着问一个问题"
            ]}
          >
            <ChatPage />
          </MemoryRouter>
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      const assistantConversations =
        useAppStore
          .getState()
          .conversations.filter(
            (conversation) =>
              conversation.groupId === "home"
          );
      expect(assistantConversations).toHaveLength(1);
      expect(
        assistantConversations[0].messages.some(
          (message) =>
            message.content === "接着问一个问题"
        )
      ).toBe(true);
      await act(async () => root.unmount());
    } finally {
      vi.stubGlobal("fetch", originalFetch);
    }
  });

  it("deletes the last conversation and creates the next one in the same group", async () => {
    const createdAt = "2026-12-17T07:23:00.000Z";
    const customGroup = {
      id: "group-haha",
      name: "哈哈哈",
      system: false,
      createdAt
    };
    useAppStore.setState({
      hydrated: true,
      conversationGroups: [
        ...createDefaultConversationGroups(createdAt),
        customGroup
      ],
      conversations: [
        {
          id: "only-haha-conversation",
          title: "新对话",
          groupId: customGroup.id,
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "only-haha-conversation"
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=group-haha"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const deleteButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="删除对话：新对话"]'
    );
    expect(deleteButton).not.toBeNull();
    await act(async () => deleteButton!.click());
    const confirmDelete = document.querySelector<HTMLButtonElement>(
      ".modal .btn-danger"
    );
    expect(confirmDelete).not.toBeNull();
    await act(async () => confirmDelete!.click());

    expect(useAppStore.getState().conversations).toHaveLength(0);
    expect(useAppStore.getState().activeConversationId).toBe("");
    expect(document.body.textContent).toContain("这个分组还没有对话");

    const groupAdd = document.querySelector<HTMLButtonElement>(
      'button[aria-label="在“哈哈哈”中新建对话"]'
    );
    expect(groupAdd).not.toBeNull();
    await act(async () => groupAdd!.click());
    const created = useAppStore.getState().conversations;
    expect(created).toHaveLength(1);
    expect(created[0].groupId).toBe(customGroup.id);

    const globalAdd = document.querySelector<HTMLButtonElement>(
      '.ai-sidebar-heading-actions button[aria-label="新建对话"]'
    );
    await act(async () => globalAdd!.click());
    const stateAfterGlobalAdd = useAppStore.getState();
    expect(
      stateAfterGlobalAdd.conversations.find(
        (conversation) =>
          conversation.id ===
          stateAfterGlobalAdd.activeConversationId
      )?.groupId
    ).toBe("__ungrouped__");

    await act(async () => root.unmount());
  });

  it("renames groups and conversations inline without opening a dialog", async () => {
    const createdAt = "2026-12-17T07:30:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt),
      conversations: [
        {
          id: "inline-rename-conversation",
          title: "需要改名的对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "inline-rename-conversation"
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const assistantSection = document.querySelector<HTMLElement>(
      '[data-chat-group-id="assistant"]'
    )!;
    const groupTitle = assistantSection.querySelector<HTMLElement>(
      ".ai-conversation-group-heading strong"
    )!;
    await act(async () => groupTitle.click());
    expect(
      assistantSection.querySelector(".ai-group-title-input")
    ).toBeNull();
    await act(async () => {
      groupTitle.dispatchEvent(
        new MouseEvent("dblclick", { bubbles: true })
      );
    });
    const groupInput = assistantSection.querySelector<HTMLInputElement>(
      ".ai-group-title-input"
    )!;
    expect(groupInput).not.toBeNull();
    expect(document.querySelector(".modal")).toBeNull();
    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set;
      valueSetter?.call(groupInput, "我的问药");
      groupInput.dispatchEvent(new Event("input", { bubbles: true }));
      groupInput.blur();
    });
    expect(
      useAppStore
        .getState()
        .conversationGroups.find((group) => group.id === "assistant")
        ?.name
    ).toBe("我的问药");

    const title = document.querySelector<HTMLElement>(
      '[data-chat-conversation-id="inline-rename-conversation"] strong'
    )!;
    await act(async () => title.click());
    expect(
      document.querySelector(".ai-conversation-title-input")
    ).toBeNull();
    await act(async () => {
      title.dispatchEvent(
        new MouseEvent("dblclick", { bubbles: true })
      );
    });
    const conversationInput =
      document.querySelector<HTMLInputElement>(
        ".ai-conversation-title-input"
      )!;
    expect(conversationInput).not.toBeNull();
    expect(document.querySelector(".modal")).toBeNull();
    await act(async () => {
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set;
      valueSetter?.call(conversationInput, "改好的对话");
      conversationInput.dispatchEvent(
        new Event("input", { bubbles: true })
      );
      conversationInput.blur();
    });
    expect(
      useAppStore
        .getState()
        .conversations.find(
          (conversation) =>
            conversation.id === "inline-rename-conversation"
        )?.title
    ).toBe("改好的对话");

    await act(async () => root.unmount());
  });

  it("long-press drags a conversation to another group and allows deleting any group", async () => {
    const createdAt = "2026-12-17T07:35:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt),
      conversations: [
        {
          id: "dragged-conversation",
          title: "要移动的对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        },
        {
          id: "home-conversation",
          title: "今日对话",
          groupId: "home",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "dragged-conversation"
    });
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      const conversationId =
        this.dataset?.chatConversationId;
      if (conversationId === "dragged-conversation") {
        return {
          x: 0,
          y: 30,
          top: 30,
          left: 0,
          right: 240,
          bottom: 90,
          width: 240,
          height: 60,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (conversationId === "home-conversation") {
        return {
          x: 0,
          y: 160,
          top: 160,
          left: 0,
          right: 240,
          bottom: 220,
          width: 240,
          height: 60,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (this.dataset?.chatGroupId === "assistant") {
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: 240,
          bottom: 140,
          width: 240,
          height: 140,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (this.dataset?.chatGroupId === "home") {
        return {
          x: 0,
          y: 140,
          top: 140,
          left: 0,
          right: 240,
          bottom: 260,
          width: 240,
          height: 120,
          toJSON: () => ({})
        } as DOMRect;
      }
      return originalRect.call(this);
    };
    const pointerEvent = (
      type: string,
      clientX: number,
      clientY: number
    ) => {
      const event = new Event(type, {
        bubbles: true,
        cancelable: true
      });
      Object.defineProperties(event, {
        pointerId: { value: 9 },
        button: { value: 0 },
        clientX: { value: clientX },
        clientY: { value: clientY }
      });
      return event;
    };

    const root = createRoot(document.getElementById("root")!);
    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/chat?group=assistant"]}>
            <ChatPage />
          </MemoryRouter>
        );
      });
      expect(
        document.querySelector(
          'button[aria-label="删除分组：今日问药"]'
        )
      ).not.toBeNull();
      expect(
        document.querySelector(
          '[data-chat-group-id="catalog"]'
        )
      ).toBeNull();

      const draggedRow = document.querySelector<HTMLElement>(
        '[data-chat-conversation-id="dragged-conversation"]'
      )!;
      await act(async () => {
        draggedRow
          .querySelector<HTMLElement>(".ai-conversation-open")!
          .dispatchEvent(pointerEvent("pointerdown", 80, 45));
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
      expect(draggedRow.classList.contains("is-dragging")).toBe(true);
      expect(
        document.querySelector(".ai-conversation-drag-preview")
      ).not.toBeNull();
      expect(document.querySelector(".modal")).toBeNull();

      await act(async () => {
        window.dispatchEvent(
          pointerEvent("pointermove", 80, 230)
        );
        window.dispatchEvent(
          pointerEvent("pointerup", 80, 230)
        );
      });
      expect(
        useAppStore
          .getState()
          .conversations.find(
            (conversation) =>
              conversation.id === "dragged-conversation"
          )?.groupId
      ).toBe("home");

      const deleteGroup = document.querySelector<HTMLButtonElement>(
        'button[aria-label="删除分组：今日问药"]'
      )!;
      await act(async () => deleteGroup.click());
      const confirmDeleteGroup =
        document.querySelector<HTMLButtonElement>(
          ".modal .btn-danger"
        )!;
      await act(async () => confirmDeleteGroup.click());
      const state = useAppStore.getState();
      expect(
        state.conversationGroups.some(
          (group) => group.id === "home"
        )
      ).toBe(false);
      expect(
        state.conversations.find(
          (conversation) =>
            conversation.id === "dragged-conversation"
        )?.groupId
      ).toBe(UNGROUPED_CONVERSATION_GROUP_ID);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalRect;
      await act(async () => root.unmount());
    }
  });

  it("long-press drags a conversation to a new position inside its group", async () => {
    const createdAt = "2026-12-17T07:38:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt),
      conversations: [
        {
          id: "conversation-a",
          title: "对话 A",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        },
        {
          id: "conversation-b",
          title: "对话 B",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "conversation-a"
    });
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      if (this.dataset?.chatConversationId === "conversation-a") {
        return {
          x: 0,
          y: 100,
          top: 100,
          left: 0,
          right: 240,
          bottom: 160,
          width: 240,
          height: 60,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (this.dataset?.chatConversationId === "conversation-b") {
        return {
          x: 0,
          y: 30,
          top: 30,
          left: 0,
          right: 240,
          bottom: 90,
          width: 240,
          height: 60,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (this.dataset?.chatGroupId === "assistant") {
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: 240,
          bottom: 200,
          width: 240,
          height: 200,
          toJSON: () => ({})
        } as DOMRect;
      }
      return originalRect.call(this);
    };
    const pointerEvent = (
      type: string,
      clientX: number,
      clientY: number
    ) => {
      const event = new Event(type, {
        bubbles: true,
        cancelable: true
      });
      Object.defineProperties(event, {
        pointerId: { value: 10 },
        button: { value: 0 },
        clientX: { value: clientX },
        clientY: { value: clientY }
      });
      return event;
    };

    const root = createRoot(document.getElementById("root")!);
    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/chat?group=assistant"]}>
            <ChatPage />
          </MemoryRouter>
        );
      });

      const rowA = document.querySelector<HTMLElement>(
        '[data-chat-conversation-id="conversation-a"]'
      )!;
      await act(async () => {
        rowA
          .querySelector<HTMLElement>(".ai-conversation-open")!
          .dispatchEvent(pointerEvent("pointerdown", 80, 120));
        await new Promise((resolve) => setTimeout(resolve, 300));
        window.dispatchEvent(
          pointerEvent("pointermove", 80, 50)
        );
        window.dispatchEvent(
          pointerEvent("pointerup", 80, 50)
        );
      });

      const state = useAppStore.getState();
      const positions = Object.fromEntries(
        state.conversations.map((conversation) => [
          conversation.id,
          conversation.position
        ])
      );
      expect(positions["conversation-a"]).toBe(0);
      expect(positions["conversation-b"]).toBe(1);
      expect(
        state.conversations.find(
          (conversation) => conversation.id === "conversation-a"
        )?.groupId
      ).toBe("assistant");
      expect(document.querySelector(".modal")).toBeNull();
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalRect;
      await act(async () => root.unmount());
    }
  });

  it("reorders whole group blocks by long-pressing and dragging", async () => {
    const createdAt = "2026-12-17T07:45:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt),
      conversations: [
        {
          id: "group-assistant-conversation",
          title: "问药对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        },
        {
          id: "group-home-conversation",
          title: "今日对话",
          groupId: "home",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "group-assistant-conversation"
    });
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      const groupId =
        this.dataset?.chatGroupId ||
        (
          this.closest?.(
            "[data-chat-group-id]"
          ) as HTMLElement | null
        )?.dataset.chatGroupId;
      if (groupId === "assistant") {
        return {
          x: 0,
          y: 10,
          top: 10,
          left: 0,
          right: 260,
          bottom: 90,
          width: 260,
          height: 80,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (groupId === "home") {
        return {
          x: 0,
          y: 100,
          top: 100,
          left: 0,
          right: 260,
          bottom: 180,
          width: 260,
          height: 80,
          toJSON: () => ({})
        } as DOMRect;
      }
      return originalRect.call(this);
    };
    const pointerEvent = (
      type: string,
      clientX: number,
      clientY: number
    ) => {
      const event = new Event(type, {
        bubbles: true,
        cancelable: true
      });
      Object.defineProperties(event, {
        pointerId: { value: 7 },
        button: { value: 0 },
        clientX: { value: clientX },
        clientY: { value: clientY }
      });
      return event;
    };

    const root = createRoot(document.getElementById("root")!);
    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/chat?group=assistant"]}>
            <ChatPage />
          </MemoryRouter>
        );
      });
      const assistantSection =
        document.querySelector<HTMLElement>(
          '[data-chat-group-id="assistant"]'
        )!;
      await act(async () => {
        assistantSection
          .querySelector<HTMLButtonElement>(
            ".ai-conversation-group-heading"
          )!
          .dispatchEvent(
            pointerEvent("pointerdown", 80, 30)
          );
        await new Promise((resolve) => setTimeout(resolve, 100));
        window.dispatchEvent(
          pointerEvent("pointermove", 96, 48)
        );
        await new Promise((resolve) => setTimeout(resolve, 230));
      });
      expect(
        assistantSection.classList.contains("is-dragging")
      ).toBe(true);
      expect(
        document.querySelector(".ai-group-drag-preview")
      ).not.toBeNull();

      await act(async () => {
        window.dispatchEvent(
          pointerEvent("pointermove", 80, 160)
        );
        window.dispatchEvent(
          pointerEvent("pointerup", 80, 160)
        );
      });
      const order = useAppStore
        .getState()
        .conversationGroups.map((group) => group.id);
      expect(order[0]).toBe("home");
      expect(order[1]).toBe("assistant");
      expect(document.body.classList.contains("chat-group-dragging")).toBe(
        false
      );
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalRect;
      await act(async () => root.unmount());
    }
  });

  it("drags a conversation out of its group into the ungrouped area", async () => {
    const createdAt = "2026-12-17T07:48:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt),
      conversations: [
        {
          id: "ungroup-me",
          title: "要移出分组的对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "ungroup-me"
    });
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      if (this.dataset?.chatConversationId === "ungroup-me") {
        return {
          x: 0,
          y: 30,
          top: 30,
          left: 0,
          right: 240,
          bottom: 90,
          width: 240,
          height: 60,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (this.dataset?.chatGroupId === "assistant") {
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: 240,
          bottom: 110,
          width: 240,
          height: 110,
          toJSON: () => ({})
        } as DOMRect;
      }
      if (this.dataset?.chatUngroupedId) {
        return {
          x: 0,
          y: 120,
          top: 120,
          left: 0,
          right: 240,
          bottom: 220,
          width: 240,
          height: 100,
          toJSON: () => ({})
        } as DOMRect;
      }
      return originalRect.call(this);
    };
    const pointerEvent = (
      type: string,
      clientX: number,
      clientY: number
    ) => {
      const event = new Event(type, {
        bubbles: true,
        cancelable: true
      });
      Object.defineProperties(event, {
        pointerId: { value: 11 },
        button: { value: 0 },
        clientX: { value: clientX },
        clientY: { value: clientY }
      });
      return event;
    };
    const root = createRoot(document.getElementById("root")!);
    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={["/chat?group=assistant"]}>
            <ChatPage />
          </MemoryRouter>
        );
      });
      const row = document.querySelector<HTMLElement>(
        '[data-chat-conversation-id="ungroup-me"]'
      )!;
      expect(
        document.querySelector(".ai-conversation-group-ungrouped")
      ).toBeNull();
      await act(async () => {
        row
          .querySelector<HTMLElement>(".ai-conversation-open")!
          .dispatchEvent(pointerEvent("pointerdown", 80, 40));
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
      await act(async () => {
        window.dispatchEvent(
          pointerEvent("pointermove", 80, 160)
        );
        window.dispatchEvent(
          pointerEvent("pointerup", 80, 160)
        );
      });
      expect(
        useAppStore
          .getState()
          .conversations.find(
            (conversation) => conversation.id === "ungroup-me"
          )?.groupId
      ).toBe("__ungrouped__");
      expect(
        document.querySelector(
          '[data-chat-ungrouped-id] [data-chat-conversation-id="ungroup-me"]'
        )
      ).not.toBeNull();
      expect(
        document
          .querySelector(".ai-standalone-conversations")
          ?.classList.contains("has-group-separator")
      ).toBe(true);
      expect(document.body.textContent).not.toContain("未分组");
      expect(document.querySelector(".modal")).toBeNull();
    } finally {
      HTMLElement.prototype.getBoundingClientRect = originalRect;
      await act(async () => root.unmount());
    }
  });

  it("can delete every group and conversation and shows medication shortcuts", async () => {
    const createdAt = "2026-12-17T07:52:00.000Z";
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt).filter(
        (group) => group.id === "assistant"
      ),
      conversations: [
        {
          id: "last-group-conversation",
          title: "最后一条对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "last-group-conversation"
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    await act(async () =>
      document
        .querySelector<HTMLButtonElement>(
          'button[aria-label="删除分组：问药识药"]'
        )!
        .click()
    );
    const destination = document.querySelector<HTMLSelectElement>(
      ".modal select"
    );
    expect(destination?.value).toBe(
      UNGROUPED_CONVERSATION_GROUP_ID
    );
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>(".modal .btn-danger")!
        .click()
    );

    expect(useAppStore.getState().conversationGroups).toEqual([]);
    expect(useAppStore.getState().conversations).toHaveLength(1);
    expect(useAppStore.getState().conversations[0].groupId).toBe(
      UNGROUPED_CONVERSATION_GROUP_ID
    );
    expect(
      document.querySelector(
        '[data-chat-group-id="assistant"]'
      )
    ).toBeNull();
    expect(document.body.textContent).toContain("最后一条对话");

    await act(async () =>
      document
        .querySelector<HTMLButtonElement>(
          'button[aria-label="删除对话：最后一条对话"]'
        )!
        .click()
    );
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>(".modal .btn-danger")!
        .click()
    );
    expect(useAppStore.getState().conversations).toEqual([]);
    expect(document.body.textContent).toContain("还没有对话");
    expect(document.body.textContent).toContain("开始问药");
    expect(document.body.textContent).toContain("拍照识药");
    expect(document.body.textContent).toContain("药品百科");
    expect(document.body.textContent).toContain("识中药材");

    const startButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".ai-conversations-empty-actions button"
      )
    ).find((button) => button.textContent?.includes("开始问药"))!;
    await act(async () => startButton.click());
    expect(
      useAppStore.getState().conversationGroups.length
    ).toBe(0);
    expect(useAppStore.getState().conversations).toHaveLength(1);
    expect(useAppStore.getState().conversations[0].groupId).toBe(
      "__ungrouped__"
    );

    await act(async () => root.unmount());
  });

  it("replaces welcome recommendations with the actual current medicines", async () => {
    const createdAt = "2026-12-17T07:40:00.000Z";
    const medicationBase = {
      dosage: "1片",
      frequency: "每日 1 次",
      times: ["08:00"],
      relation: "饭后",
      instructions: "",
      startDate: "2026-01-01",
      status: "active" as const,
      reminderEnabled: true,
      remainingDoses: 30,
      source: {
        type: "prescription" as const,
        title: "已确认处方",
        capturedAt: createdAt,
        confirmed: true
      },
      confidence: 1,
      createdAt,
      updatedAt: createdAt
    };
    useAppStore.setState({
      hydrated: true,
      conversationGroups: createDefaultConversationGroups(createdAt),
      conversations: [
        {
          id: "welcome-dynamic-conversation",
          title: "新对话",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: []
        }
      ],
      activeConversationId: "welcome-dynamic-conversation",
      medications: [
        {
          ...medicationBase,
          id: "med-amlodipine",
          name: "苯磺酸氨氯地平片",
          genericName: "氨氯地平",
          ingredients: ["氨氯地平"]
        },
        {
          ...medicationBase,
          id: "med-atorvastatin",
          name: "阿托伐他汀钙片",
          genericName: "阿托伐他汀",
          ingredients: ["阿托伐他汀"]
        }
      ],
      doseEvents: [],
      profile: {
        ...useAppStore.getState().profile,
        conditions: [],
        allergies: []
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });

    const recommendations = Array.from(
      document.querySelectorAll(".ai-recommendation")
    ).map((item) => item.textContent || "");
    expect(
      recommendations.some((item) =>
        item.includes("苯磺酸氨氯地平片")
      )
    ).toBe(true);
    expect(recommendations.join(" ")).not.toContain("华法林");

    await act(async () => root.unmount());
  });

  it("switches the real answer style and opens profile sections from conversation commands", async () => {
    function LocationProbe() {
      const location = useLocation();
      return (
        <div className="route-probe">
          {location.pathname}
          {location.hash}
        </div>
      );
    }

    const initial = createInitialState({
      role: "elder",
      familyCode: "ACTION1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        soundEnabled: false
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <Routes>
            <Route
              path="/chat"
              element={<ChatPage />}
            />
            <Route
              path="*"
              element={<LocationProbe />}
            />
          </Routes>
        </MemoryRouter>
      );
    });

    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    async function send(command: string) {
      await act(async () => {
        setTextarea?.call(textarea, command);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
      });
    }

    await send("你能快速回答我吗");
    const assistantMessages = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter(
          (message) => message.role === "assistant"
        );
    const latestAssistantMessage = () =>
      assistantMessages().at(-1)?.content || "";
    const latestFollowUpButton = (label: string) =>
      Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          ".answer-followups button"
        )
      )
        .reverse()
        .find(
          (button) =>
            button.textContent?.trim() === label
        );
    expect(
      document.querySelector(".ai-skill-trigger small")
        ?.textContent
    ).toBe("安全问药");
    expect(latestAssistantMessage()).toContain(
      "确认后才会切换"
    );
    expect(latestAssistantMessage()).toContain(
      "输入框右下方"
    );
    expect(latestAssistantMessage()).toContain(
      "简短结论"
    );
    const confirmModeButton =
      latestFollowUpButton("确认");
    expect(confirmModeButton).toBeTruthy();
    expect(
      latestFollowUpButton("取消")
    ).toBeTruthy();
    await act(async () => {
      confirmModeButton?.click();
      await Promise.resolve();
    });
    expect(
      document.querySelector(".ai-skill-trigger small")
        ?.textContent
    ).toBe("快速回答");

    await send("需要详细解释");
    expect(
      document.querySelector(".ai-skill-trigger small")
        ?.textContent
    ).toBe("快速回答");
    expect(latestAssistantMessage()).toContain(
      "确认后才会切换"
    );
    expect(latestAssistantMessage()).toContain(
      "详细解释"
    );
    expect(latestAssistantMessage()).not.toContain(
      "与健康用药无关"
    );
    await send("取消");
    expect(
      document.querySelector(".ai-skill-trigger small")
        ?.textContent
    ).toBe("快速回答");
    expect(latestAssistantMessage()).toContain(
      "保持原来的设置"
    );

    await send("我想查中药怎么查");
    expect(latestAssistantMessage()).toContain(
      "识中药材"
    );
    expect(latestAssistantMessage()).toContain(
      "输入框右下方"
    );
    expect(latestAssistantMessage()).toContain(
      "相机"
    );
    expect(latestAssistantMessage()).not.toContain(
      "与健康用药无关"
    );
    const switchToHerbsButton = latestFollowUpButton(
      "用识中药材模式回答"
    );
    expect(switchToHerbsButton).toBeTruthy();
    await act(async () => {
      switchToHerbsButton?.click();
      await Promise.resolve();
    });
    expect(
      document.querySelector(".ai-skill-trigger strong")
        ?.textContent
    ).toBe("智能问药");
    expect(latestAssistantMessage()).toContain(
      "确认后才会切换"
    );
    const confirmHerbsButton =
      latestFollowUpButton("确认");
    expect(confirmHerbsButton).toBeTruthy();
    await act(async () => {
      confirmHerbsButton?.click();
      await Promise.resolve();
    });
    expect(
      document.querySelector(".ai-skill-trigger strong")
        ?.textContent
    ).toBe("识中药材");

    await send("打开我的健康记录");
    await act(async () =>
      new Promise((resolve) =>
        window.setTimeout(resolve, 700)
      )
    );
    expect(
      document.querySelector(".route-probe")?.textContent
    ).toBe("/profile#health-records");
    await act(async () => root.unmount());
  });

  it("keeps the selected answer mode and skill after leaving and returning, without leaking to another account", async () => {
    const previousSessionAccountId =
      useAppStore.getState().sessionAccountId;
    const clearStoredPreferences = () => {
      for (const key of Object.keys(localStorage)) {
        if (
          key.startsWith(
            CHAT_COMPOSER_PREFERENCES_PREFIX
          )
        ) {
          localStorage.removeItem(key);
        }
      }
    };
    clearStoredPreferences();
    const initial = createInitialState({
      role: "elder",
      familyCode: "PERSIST1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      sessionAccountId: "persist-account-a"
    });
    let root: ReturnType<typeof createRoot> | undefined;
    const mountChat = async () => {
      root = createRoot(
        document.getElementById("root")!
      );
      await act(async () => {
        root?.render(
          <MemoryRouter
            initialEntries={["/chat?group=assistant"]}
          >
            <ChatPage />
          </MemoryRouter>
        );
      });
    };
    const unmountChat = async () => {
      const activeRoot = root;
      root = undefined;
      await act(async () => activeRoot?.unmount());
    };
    try {
      document.body.innerHTML = '<div id="root"></div>';
      await mountChat();
      const trigger =
        document.querySelector<HTMLButtonElement>(
          ".ai-skill-trigger"
        )!;
      await act(async () => trigger.click());
      const catalogButton = Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          ".ai-skill-menu button"
        )
      ).find(
        (button) =>
          button.textContent?.trim() === "药品百科"
      );
      await act(async () => catalogButton?.click());
      await act(async () => trigger.click());
      const quickAnswerButton = Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          ".ai-skill-menu button"
        )
      ).find((button) =>
        button.textContent?.includes("快速回答")
      );
      await act(async () =>
        quickAnswerButton?.click()
      );
      expect(
        document.querySelector(
          ".ai-skill-trigger strong"
        )?.textContent
      ).toBe("药品百科");
      expect(
        document.querySelector(
          ".ai-skill-trigger small"
        )?.textContent
      ).toBe("快速回答");
      await unmountChat();

      document.body.innerHTML =
        '<div id="root"></div>';
      await mountChat();
      expect(
        document.querySelector(
          ".ai-skill-trigger strong"
        )?.textContent
      ).toBe("药品百科");
      expect(
        document.querySelector(
          ".ai-skill-trigger small"
        )?.textContent
      ).toBe("快速回答");
      await act(async () => {
        useAppStore.setState({
          sessionAccountId: "persist-account-b"
        });
      });
      expect(
        document.querySelector(
          ".ai-skill-trigger strong"
        )?.textContent
      ).toBe("智能问药");
      expect(
        document.querySelector(
          ".ai-skill-trigger small"
        )?.textContent
      ).toBe("安全问药");
      await unmountChat();
    } finally {
      if (root) {
        await act(async () => root?.unmount());
      }
      clearStoredPreferences();
      useAppStore.setState({
        sessionAccountId: previousSessionAccountId
      });
    }
  });

  it("continues the previous question after confirming an answer-mode change", async () => {
    const previousSessionAccountId =
      useAppStore.getState().sessionAccountId;
    const initial = createInitialState({
      role: "elder",
      familyCode: "CONTEXT1"
    });
    const conversation = {
      id: "context-mode-conversation",
      title: "阿司匹林怎么吃",
      groupId: "assistant",
      createdAt: "2026-12-23T05:00:00.000Z",
      updatedAt: "2026-12-23T05:00:02.000Z",
      messages: [
        {
          id: "context-user-question",
          role: "user" as const,
          content: "阿司匹林肠溶片怎么吃？",
          createdAt: "2026-12-23T05:00:00.000Z"
        },
        {
          id: "context-prior-answer",
          role: "assistant" as const,
          content:
            "阿司匹林肠溶片请按医嘱每天服用，饭后服用，不要自行加量。",
          createdAt: "2026-12-23T05:00:01.000Z",
          answerMode: "safety" as const,
          followUpContext: "medicine" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      sessionAccountId: "context-account",
      medications: [
        medicationFixture(
          "context-aspirin",
          "阿司匹林肠溶片",
          "阿司匹林"
        )
      ],
      conversations: [conversation],
      activeConversationId: conversation.id,
      preferences: {
        ...initial.preferences,
        soundEnabled: false
      }
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      })
    );
    const root = createRoot(document.getElementById("root")!);
    try {
      await act(async () => {
        root.render(
          <MemoryRouter
            initialEntries={["/chat?group=assistant"]}
          >
            <ChatPage />
          </MemoryRouter>
        );
      });
      const textarea =
        document.querySelector<HTMLTextAreaElement>(
          ".ai-search-field textarea"
        )!;
      const setTextarea =
        Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value"
        )?.set;
      async function sendText(text: string) {
        await act(async () => {
          setTextarea?.call(textarea, text);
          textarea.dispatchEvent(
            new Event("input", { bubbles: true })
          );
        });
        await act(async () => {
          textarea.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Enter",
              bubbles: true
            })
          );
          await Promise.resolve();
        });
      }
      await sendText("需要详细解释");

      const messagesAfterPrompt = () =>
        useAppStore
          .getState()
          .conversations.find(
            (item) =>
              item.id === conversation.id
          )?.messages ?? [];
      const prompt =
        messagesAfterPrompt().at(-1)?.content || "";
      expect(prompt).toContain(
        "我接着刚才关于“阿司匹林肠溶片怎么吃？”的问题。"
      );
      expect(prompt).toContain("确认后才会切换");
      expect(
        document.querySelector(
          ".ai-skill-trigger small"
        )?.textContent
      ).toBe("安全问药");

      const latestConfirmButton = () =>
        Array.from(
          document.querySelectorAll<HTMLButtonElement>(
            ".answer-followups button"
          )
        )
          .reverse()
          .find(
            (button) =>
              button.textContent?.trim() === "确认"
          );
      const confirmButton = latestConfirmButton();
      expect(confirmButton).toBeTruthy();
      await act(async () => {
        confirmButton?.click();
        await vi.waitFor(
          () => {
            expect(
              messagesAfterPrompt().at(-1)?.content
            ).toContain(
              "好的，已按详细解释重新说明"
            );
          },
          { timeout: 4000 }
        );
      });

      const finalAnswer =
        messagesAfterPrompt().at(-1)?.content || "";
      expect(finalAnswer).toContain(
        "阿司匹林肠溶片"
      );
      expect(
        document.querySelector(
          ".ai-skill-trigger small"
        )?.textContent
      ).toBe("详细解释");
      const latestAssistantArticle = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".message.assistant"
        )
      ).at(-1);
      const latestFollowUps = Array.from(
        latestAssistantArticle?.querySelectorAll<HTMLButtonElement>(
          ".answer-followups button"
        ) || []
      ).map(
        (button) => button.textContent?.trim() || ""
      );
      expect(latestFollowUps.join(" ")).toContain(
        "阿司匹林肠溶片"
      );
      expect(latestFollowUps).not.toContain("确认");
      for (const [request, modeLabel] of [
        ["需要快速回答", "快速回答"],
        ["需要安全问药", "安全问药"]
      ] as Array<[string, string]>) {
        await sendText(request);
        expect(
          messagesAfterPrompt().at(-1)?.content
        ).toContain(
          "我接着刚才关于“阿司匹林肠溶片怎么吃？”的问题。"
        );
        const nextConfirm = latestConfirmButton();
        expect(nextConfirm).toBeTruthy();
        await act(async () => {
          nextConfirm?.click();
          await vi.waitFor(
            () => {
              expect(
                messagesAfterPrompt().at(-1)?.content
              ).toContain(
                `好的，已按${modeLabel}重新说明`
              );
            },
            { timeout: 4000 }
          );
        });
        expect(
          document.querySelector(
            ".ai-skill-trigger small"
          )?.textContent
        ).toBe(modeLabel);
      }
      await sendText("需要药品百科");
      expect(
        messagesAfterPrompt().at(-1)?.content
      ).toContain(
        "我接着刚才关于“阿司匹林肠溶片怎么吃？”的问题。"
      );
      const confirmSkillButton =
        latestConfirmButton();
      expect(confirmSkillButton).toBeTruthy();
      await act(async () => {
        confirmSkillButton?.click();
        await vi.waitFor(
          () => {
            expect(
              messagesAfterPrompt().at(-1)?.content
            ).toContain(
              "好的，已按药品百科重新说明"
            );
          },
          { timeout: 4000 }
        );
      });
      expect(
        document.querySelector(
          ".ai-skill-trigger strong"
        )?.textContent
      ).toBe("药品百科");
    } finally {
      await act(async () => root.unmount());
      useAppStore.setState({
        sessionAccountId: previousSessionAccountId
      });
    }
  }, 15_000);

  it("explains where to edit profile and medication information with direct entry buttons", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "EDITINFO"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      profile: {
        ...initial.profile,
        name: "李阿姨",
        age: 78,
        sex: "female",
        kidneyFunction: "mild",
        liverFunction: "impaired",
        swallowingDifficulty: true,
        alcoholUse: "occasional",
        conditions: ["高血压"],
        allergies: ["青霉素"],
        healthProfileCompleted: true
      },
      preferences: {
        ...initial.preferences,
        soundEnabled: false
      }
    });
    const root = createRoot(document.getElementById("root")!);
    try {
      await act(async () => {
        root.render(
          <MemoryRouter
            initialEntries={["/chat?group=assistant"]}
          >
            <ChatPage />
          </MemoryRouter>
        );
      });
      const textarea =
        document.querySelector<HTMLTextAreaElement>(
          ".ai-search-field textarea"
        )!;
      const setTextarea =
        Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value"
        )?.set;
      await act(async () => {
        setTextarea?.call(
          textarea,
          "怎么修改档案里的用药信息？"
        );
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
      });

      const messages = useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        );
      const answer =
        messages
          .filter(
            (message) => message.role === "assistant"
          )
          .at(-1)?.content || "";
      expect(answer).toContain("左侧“用药”");
      expect(answer).toContain("编辑健康资料");
      expect(answer).not.toContain("您现在填的是");
      const answerArticle = Array.from(
        document.querySelectorAll<HTMLElement>(
          ".message.assistant"
        )
      ).at(-1);
      const buttons = Array.from(
        answerArticle?.querySelectorAll<HTMLButtonElement>(
          ".answer-followups button"
        ) || []
      ).map(
        (button) => button.textContent?.trim() || ""
      );
      expect(buttons).toContain("打开用药清单");
      expect(buttons).toContain("打开健康资料");
      expect(buttons).not.toContain(
        "停药后多久才能考虑饮酒？"
      );
    } finally {
      await act(async () => root.unmount());
    }
  });
});

describe("ChatPage guided page commands", () => {
  beforeEach(() => {
    Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });
    Object.assign(HTMLElement.prototype, { scrollTo: vi.fn() });
    document.body.innerHTML = '<div id="root"></div>';
    localStorage.removeItem("zhiyao-chat-mode");
    const initial = createInitialState({
      role: "elder",
      familyCode: "CMD123"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        fontScale: "standard"
      }
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    configureLanguage("zh-CN", "mandarin", "");
    document.body.innerHTML = "";
  });

  it("changes the page font size when the elder asks by text", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      valueSetter?.call(textarea, "字体调大一点");
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await Promise.resolve();
    });

    expect(useAppStore.getState().preferences.fontScale).toBe(
      "large"
    );
    expect(
      useAppStore.getState().conversations.flatMap(
        (conversation) => conversation.messages
      ).some(
        (message) =>
          message.role === "assistant" &&
          message.content.includes("已把字体调到大字")
      )
    ).toBe(true);
    await act(async () => root.unmount());
  });

  it("executes reminder toggles and stop requests spoken with the wake word", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={["/chat?group=assistant&wake=1"]}
        >
          <ChatPage />
        </MemoryRouter>
      );
    });
    const send = async (text: string) => {
      const textarea =
        document.querySelector<HTMLTextAreaElement>(
          ".ai-search-field textarea"
        )!;
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value"
      )?.set;
      await act(async () => {
        valueSetter?.call(textarea, text);
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
      });
    };
    const lastAssistant = () =>
      useAppStore
        .getState()
        .conversations.flatMap((conversation) => conversation.messages)
        .filter((message) => message.role === "assistant")
        .sort(
          (left, right) =>
            Date.parse(left.createdAt) -
            Date.parse(right.createdAt)
        )
        .slice(-1)[0]?.content || "";

    await send("小智小智，关闭用药提醒");
    expect(useAppStore.getState().preferences.remindersEnabled).toBe(false);
    expect(lastAssistant()).toContain("已经关闭吃药提醒");

    await send("把吃药提醒打开");
    expect(useAppStore.getState().preferences.remindersEnabled).toBe(true);
    expect(lastAssistant()).toContain("已经打开吃药提醒");

    expect(
      document.querySelector(
        ".ai-mode-dock-button.continuous.active"
      )
    ).not.toBeNull();
    await send("不需要了");
    expect(
      document.querySelector(
        ".ai-mode-dock-button.continuous.active"
      )
    ).toBeNull();
    expect(lastAssistant()).toContain("已停止连续对话");
    await act(async () => root.unmount());
  });

  it("answers health-profile questions with every filled field", async () => {
    const current = useAppStore.getState();
    useAppStore.setState({
      profile: {
        ...current.profile,
        age: 76,
        sex: "female",
        heightCm: 166,
        weightKg: 63,
        kidneyFunction: "severe",
        liverFunction: "impaired",
        swallowingDifficulty: true,
        alcoholUse: "occasional",
        conditions: ["高血压", "心脏病"],
        allergies: ["猫毛", "牛奶"]
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      valueSetter?.call(textarea, "我的健康资料有哪些");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      );
      await Promise.resolve();
    });
    const last = useAppStore
      .getState()
      .conversations.flatMap((conversation) => conversation.messages)
      .filter((message) => message.role === "assistant")
      .sort(
        (left, right) =>
          Date.parse(left.createdAt) -
          Date.parse(right.createdAt)
      )
      .slice(-1)[0]?.content;
    expect(last).toContain("性别女");
    expect(last).toContain("身高166cm");
    expect(last).toContain("体重63kg");
    expect(last).toContain("肾功能重度异常");
    expect(last).toContain("肝功能存在异常");
    expect(last).toContain("吞咽情况有吞咽困难");
    expect(last).toContain("饮酒情况偶尔饮酒");
    expect(last).toContain("高血压");
    expect(last).toContain("猫毛");
    await act(async () => root.unmount());
  });

  it("uses the latest health data in the next medication answer without a refresh notice", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "PROF77"
    });
    const createdAt = "2026-12-19T08:00:00.000Z";
    const conversation = {
      id: "profile-refresh-chat",
      title: "阿司匹林怎么吃",
      createdAt,
      updatedAt: createdAt,
      groupId: initial.conversationGroups[0]?.id,
      healthProfileSignature: healthProfileSignature(
        initial.profile
      ),
      messages: [
        {
          id: "profile-user",
          role: "user" as const,
          content: "阿司匹林怎么吃",
          createdAt
        },
        {
          id: "profile-assistant",
          role: "assistant" as const,
          content: "请按处方或说明书服用。",
          createdAt,
          followUpContext: "medicine" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    expect(
      document.querySelector(".chat-profile-refresh")
    ).toBeNull();

    await act(async () => {
      useAppStore.getState().updateProfile({
        kidneyFunction: "severe",
        swallowingDifficulty: true,
        alcoholUse: "occasional"
      });
    });
    expect(
      document.querySelector(".chat-profile-refresh")
    ).toBeNull();

    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setter?.call(textarea, "今天这些药怎么吃？");
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
    });
    const latestAssistantContent = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter(
          (message) => message.role === "assistant"
        )
        .sort(
          (left, right) =>
            Date.parse(left.createdAt) -
            Date.parse(right.createdAt)
        )
        .at(-1)?.content || "";
    for (
      let attempt = 0;
      attempt < 20 &&
      !latestAssistantContent().includes("肾功能重度异常");
      attempt += 1
    ) {
      await act(async () => {
        await new Promise((resolve) =>
          window.setTimeout(resolve, 100)
        );
      });
    }
    const latestAssistant = latestAssistantContent();
    expect(latestAssistant).toContain("肾功能重度异常");
    expect(latestAssistant).toContain("吞咽药片有困难");
    expect(
      document.querySelector(".chat-profile-refresh")
    ).toBeNull();
    await act(async () => root.unmount());
  });

  it("does not reuse deleted medicines in current-medication answers", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "DEL777"
    });
    const amlodipine = medicationFixture(
      "med-current-amlodipine",
      "苯磺酸氨氯地平片",
      "氨氯地平"
    );
    const statin = medicationFixture(
      "med-current-statin",
      "阿托伐他汀钙片",
      "阿托伐他汀"
    );
    const deleted = medicationFixture(
      "med-old-xinkeshu",
      "心可舒丸",
      "心可舒"
    );
    const createdAt = "2026-12-19T08:00:00.000Z";
    const conversation = {
      id: "deleted-med-chat",
      title: "现有用药怎么搭配",
      createdAt,
      updatedAt: createdAt,
      groupId: initial.conversationGroups[0]?.id,
      medicineContext: {
        rawText: "心可舒丸",
        name: "心可舒丸",
        genericName: "心可舒",
        ingredientsText: "心可舒",
        dosage: "1 丸",
        frequency: "每日 2 次",
        times: ["08:00", "20:00"],
        relation: "饭后",
        instructions: "",
        confidence: 0.9,
        lowConfidenceFields: [],
        createdAt
      },
      topicState: {
        subject: "self" as const,
        medicineNames: [
          "心可舒丸",
          "苯磺酸氨氯地平片"
        ],
        lastUserQuestion: "心可舒丸怎么吃",
        lastAssistantConclusion: "请按处方服用心可舒丸。",
        updatedAt: createdAt
      },
      messages: [
        {
          id: "deleted-med-user",
          role: "user" as const,
          content: "我之前在吃心可舒丸",
          createdAt
        },
        {
          id: "deleted-med-assistant",
          role: "assistant" as const,
          content: "请按处方服用心可舒丸。",
          createdAt,
          followUpContext: "medicine" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [amlodipine, statin, deleted],
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    useAppStore
      .getState()
      .deleteMedication(deleted.id);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setter?.call(textarea, "现有用药有不能一起吃的吗");
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
    });
    const latestAssistantContent = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (item) => item.messages
        )
        .filter(
          (message) => message.role === "assistant"
        )
        .sort(
          (left, right) =>
            Date.parse(left.createdAt) -
            Date.parse(right.createdAt)
        )
        .at(-1)?.content || "";
    for (
      let attempt = 0;
      attempt < 20 &&
      !latestAssistantContent().includes(
        "苯磺酸氨氯地平片"
      );
      attempt += 1
    ) {
      await act(async () => {
        await new Promise((resolve) =>
          window.setTimeout(resolve, 100)
        );
      });
    }
    const answer = latestAssistantContent();
    expect(answer).toContain("苯磺酸氨氯地平片");
    expect(answer).toContain("阿托伐他汀钙片");
    expect(answer).not.toContain("心可舒丸");
    await act(async () => root.unmount());
  });

  it("requires two explicit confirmations before stopping a medicine", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "CMD123"
    });
    const medication = {
      id: "med-amlodipine",
      name: "苯磺酸氨氯地平片",
      genericName: "氨氯地平",
      ingredients: ["氨氯地平"],
      dosage: "1片",
      frequency: "每日 1 次",
      times: ["08:00"],
      relation: "饭后",
      instructions: "",
      startDate: "2026-01-01",
      status: "active" as const,
      reminderEnabled: true,
      source: {
        type: "prescription" as const,
        title: "已确认处方",
        capturedAt: "2026-01-01T00:00:00.000Z",
        confirmed: true
      },
      confidence: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [medication]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    const send = async (text: string) => {
      const textarea =
        document.querySelector<HTMLTextAreaElement>(
          ".ai-search-field textarea"
        )!;
      await act(async () => {
        valueSetter?.call(textarea, text);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
      });
    };

    await send("停用氨氯地平");
    expect(useAppStore.getState().medications[0].status).toBe(
      "active"
    );
    expect(
      useAppStore
        .getState()
        .conversations.flatMap((conversation) =>
          conversation.messages
        )
        .some(
          (message) =>
            message.role === "assistant" &&
            message.content.includes("您别着急") &&
            message.content.includes("确认")
        )
    ).toBe(true);
    const highRiskButtons = Array.from(
      document
        .querySelectorAll<HTMLElement>(
          ".message.assistant"
        )
        .item(
          document.querySelectorAll<HTMLElement>(
            ".message.assistant"
          ).length - 1
        )
        ?.querySelectorAll<HTMLButtonElement>(
          ".answer-followups button"
        ) || []
    ).map(
      (button) => button.textContent?.trim() || ""
    );
    expect(highRiskButtons).toEqual([
      "确认",
      "取消"
    ]);
    await send("不是");
    expect(useAppStore.getState().medications[0].status).toBe(
      "active"
    );
    expect(
      useAppStore
        .getState()
        .conversations.flatMap((conversation) =>
          conversation.messages
        )
        .some(
          (message) =>
            message.role === "assistant" &&
            message.content.includes(
              "保持原来的记录"
            )
        )
    ).toBe(true);
    await send("停用氨氯地平");
    await send("确认");
    expect(useAppStore.getState().medications[0].status).toBe(
      "active"
    );
    await send("确认执行");
    expect(useAppStore.getState().medications[0].status).toBe(
      "stopped"
    );
    expect(
      useAppStore
        .getState()
        .medicationChanges?.[0]
    ).toEqual(
      expect.objectContaining({
        medicationId: "med-amlodipine",
        action: "stopped"
      })
    );
    await act(async () => root.unmount());
  });

  it("uses standard assistant answers and no companion follow-ups when chat mode is off", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const send = async (text: string) => {
      const textarea =
        document.querySelector<HTMLTextAreaElement>(
          ".ai-search-field textarea"
        )!;
      const valueSetter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value"
      )?.set;
      await act(async () => {
        valueSetter?.call(textarea, text);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await new Promise((resolve) =>
          window.setTimeout(resolve, 1000)
        );
      });
    };
    const lastAssistantMessage = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter((message) => message.role === "assistant")
        .sort(
          (left, right) =>
            Date.parse(left.createdAt) -
            Date.parse(right.createdAt)
        )
        .slice(-1)[0];

    await send("你是谁");
    const identityReply = lastAssistantMessage();
    expect(identityReply?.content).toContain(
      "我是小智"
    );
    expect(identityReply?.content).toContain(
      "智药有方·安心药伴"
    );
    expect(identityReply?.content).not.toContain("唠家常");
    expect(identityReply?.followUpContext).toBe("standard");
    const identityArticles = document.querySelectorAll(
      ".message.assistant"
    );
    const identityFollowUps = Array.from(
      identityArticles[
        identityArticles.length - 1
      ]?.querySelectorAll(".answer-followups button") || []
    ).map((button) => button.textContent || "");
    expect(identityFollowUps.length).toBeGreaterThanOrEqual(1);
    expect(identityFollowUps.length).toBeLessThanOrEqual(3);
    expect(
      identityFollowUps.some((text) =>
        text.includes("核对我现在吃的药")
      )
    ).toBe(true);

    await act(async () => root.unmount());
  });

  it("recovers a stale pending answer instead of leaving it stuck forever", async () => {
    const createdAt = "2026-12-18T06:40:00.000Z";
    useAppStore.setState({
      hydrated: true,
      activeConversationId: "pending-conversation",
      conversations: [
        {
          id: "pending-conversation",
          title: "未完成回答",
          groupId: "assistant",
          createdAt,
          updatedAt: createdAt,
          messages: [
            {
              id: "pending-question",
              role: "user",
              content: "阿司匹林怎么吃",
              createdAt
            },
            {
              id: "pending-answer",
              role: "assistant",
              content: "",
              pending: true,
              createdAt
            }
          ]
        }
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
      await new Promise((resolve) =>
        window.setTimeout(resolve, 20)
      );
    });
    const recovered = useAppStore
      .getState()
      .conversations[0].messages.find(
        (message) => message.id === "pending-answer"
      );
    expect(recovered?.pending).toBe(false);
    expect(recovered?.content).toContain(
      "上一次回答没有完成"
    );
    expect(
      document.querySelector(".streaming-placeholder")
    ).toBeNull();
    expect(document.body.textContent).toContain("重新生成");
    await act(async () => root.unmount());
  });

  it("does not enter open-ended companion chat while chat mode is off", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      valueSetter?.call(textarea, "我总担心自己的健康怎么办？");
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await new Promise((resolve) =>
        window.setTimeout(resolve, 1000)
      );
    });
    const reply = useAppStore
      .getState()
      .conversations.flatMap(
        (conversation) => conversation.messages
      )
      .filter((message) => message.role === "assistant")
      .sort(
        (left, right) =>
          Date.parse(left.createdAt) -
          Date.parse(right.createdAt)
      )
      .slice(-1)[0];
    expect(reply?.content).toContain("当前未开启聊天模式");
    expect(reply?.content).toContain("输入框下方");
    expect(reply?.content).not.toContain("与健康用药无关");
    expect(reply?.followUpContext).toBe("standard");
    const articles = document.querySelectorAll(
      ".message.assistant"
    );
    const followUps = Array.from(
      articles[
        articles.length - 1
      ]?.querySelectorAll(".answer-followups button") || []
    ).map((button) => button.textContent || "");
    expect(followUps.length).toBeGreaterThanOrEqual(1);
    expect(followUps.length).toBeLessThanOrEqual(3);
    expect(
      followUps.some((text) =>
        text.includes("怎么开启聊天模式")
      )
    ).toBe(true);
    await act(async () => root.unmount());
  });

  it("provides an explicit chat mode for open-ended conversation", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const chatModeButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("聊天模式")
    );
    expect(chatModeButton).toBeTruthy();
    expect(
      document.querySelectorAll(
        ".ai-composer-mode-dock .ai-mode-dock-button"
      )
    ).toHaveLength(2);
    expect(document.querySelector(".ai-composer-mode-group")).toBeNull();
    const composerInput =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const modeDock = document.querySelector(
      ".ai-composer-mode-dock"
    )!;
    expect(
      document.querySelector(
        ".ai-search-field > .ai-composer-mode-dock"
      )
    ).toBeNull();
    expect(
      composerInput.compareDocumentPosition(modeDock) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockResolvedValue(true);
    await act(async () => chatModeButton!.click());
    expect(localStorage.getItem("zhiyao-chat-mode")).toBe("1");
    expect(
      String(speakSpy.mock.calls.at(-1)?.[0])
    ).toContain("聊天模式已开启");

    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      valueSetter?.call(textarea, "今天去公园看到花都开了");
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await new Promise((resolve) => window.setTimeout(resolve, 800));
    });
    expect(
      useAppStore
        .getState()
        .conversations.flatMap((conversation) =>
          conversation.messages
        )
        .some(
          (message) =>
            message.role === "assistant" &&
            message.content.includes("今天经历了不少事")
        )
    ).toBe(true);
    const chatFollowUps = Array.from(
      document.querySelectorAll(
        ".answer-followups button"
      )
    ).map((button) => button.textContent || "");
    expect(
      chatFollowUps.some((text) =>
        text.includes("开心的事怎么和家人分享")
      )
    ).toBe(true);
    await act(async () => root.unmount());
  });

  it("keeps family-only multi-drug review out of the elder skill menu and default groups", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "SKILLS1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const skillTrigger =
      document.querySelector<HTMLButtonElement>(
        ".ai-skill-trigger"
      )!;
    await act(async () => skillTrigger.click());
    const skillMenu = document.querySelector(
      ".ai-skill-menu"
    );
    expect(skillMenu?.textContent).toContain("药品百科");
    expect(skillMenu?.textContent).toContain("识中药材");
    expect(skillMenu?.textContent).not.toContain("多药对账");
    expect(
      useAppStore
        .getState()
        .conversationGroups.some(
          (group) => group.id === "multi-drug"
        )
    ).toBe(false);
    await act(async () => root.unmount());
  });

  it("enters continuous chat on wake and executes page actions spoken during the conversation", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={["/chat?group=assistant&wake=1"]}
        >
          <ChatPage />
        </MemoryRouter>
      );
    });
    expect(
      document.querySelector(
        ".ai-mode-dock-button.continuous.active"
      )
    ).not.toBeNull();

    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      valueSetter?.call(textarea, "字体调大一点");
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await Promise.resolve();
    });
    expect(useAppStore.getState().preferences.fontScale).toBe(
      "large"
    );
    expect(
      document.querySelector(
        ".ai-mode-dock-button.continuous.active"
      )
    ).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("guides add-medication mode selection and waits for confirmation before opening", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <Routes>
            <Route
              path="/chat"
              element={<ChatPage />}
            />
            <Route
              path="/add-medication"
              element={<div>拍照加药页面已打开</div>}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    const send = async (text: string) => {
      const textarea =
        document.querySelector<HTMLTextAreaElement>(
          ".ai-search-field textarea"
        )!;
      await act(async () => {
        valueSetter?.call(textarea, text);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
      });
    };

    await send("我要加药");
    expect(document.body.textContent).toContain("拍照加药");
    expect(document.body.textContent).toContain("输入药名手动加药");
    expect(document.body.textContent).not.toContain(
      "拍照加药页面已打开"
    );

    await send("拍照");
    expect(document.body.textContent).toContain(
      "确认后我会打开拍照页面"
    );
    expect(document.body.textContent).not.toContain(
      "拍照加药页面已打开"
    );

    await send("确认");
    await act(async () => {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 750)
      );
    });
    expect(document.body.textContent).toContain(
      "拍照加药页面已打开"
    );
    await act(async () => root.unmount());
  });

  it("recognizes a natural photo-add-medication phrase instead of giving generic photo advice", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const valueSetter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      valueSetter?.call(
        textarea,
        "我这句话讲的是拍照加药"
      );
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await Promise.resolve();
    });
    const messages = useAppStore
      .getState()
      .conversations.flatMap(
        (conversation) => conversation.messages
      );
    expect(
      messages.some(
        (message) =>
          message.role === "assistant" &&
          message.content.includes(
            "您选择的是拍照加药"
          )
      )
    ).toBe(true);
    expect(
      messages.some((message) =>
        message.content.includes(
          "建议您用手机为家中药品拍照存档"
        )
      )
    ).toBe(false);
    await act(async () => root.unmount());
  });

  it("opens the real camera scanner when asked to identify a medicine box photo", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setTextarea?.call(textarea, "帮我识别药盒照片");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await new Promise((resolve) =>
        window.setTimeout(resolve, 750)
      );
    });

    const messages = useAppStore
      .getState()
      .conversations.flatMap(
        (conversation) => conversation.messages
      );
    expect(
      messages.some((message) =>
        message.content.includes("正在打开拍照识药")
      )
    ).toBe(true);
    expect(document.querySelector(".camera-modal")).not.toBeNull();
    expect(
      messages.some((message) =>
        message.content.includes("这个问题目前无法准确回答")
      )
    ).toBe(false);
    await act(async () => root.unmount());
  });

  it("explains how to supplement a label photo without misopening the scanner", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setTextarea?.call(
        textarea,
        "怎样补拍说明书确认剂量？"
      );
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await new Promise((resolve) =>
        window.setTimeout(resolve, 40)
      );
    });

    const messages = useAppStore
      .getState()
      .conversations.flatMap(
        (conversation) => conversation.messages
      );
    const reply = [...messages]
      .reverse()
      .find((message) => message.role === "assistant")?.content;
    expect(reply).toContain("去核对并加入用药");
    expect(reply).toContain("拍说明书补充");
    expect(reply).toContain("先别猜剂量");
    expect(reply).not.toContain("正在打开拍照识药");
    expect(document.querySelector(".camera-modal")).toBeNull();
    await act(async () => root.unmount());
  });

  it("turns the photo-entry welcome prompt into a real add-medication action", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <Routes>
            <Route path="/chat" element={<ChatPage />} />
            <Route
              path="/add-medication"
              element={<div>拍照加药页面已打开</div>}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setTextarea?.call(
        textarea,
        "拍一张药盒照片，帮我录入正在吃的药"
      );
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await Promise.resolve();
    });
    expect(document.body.textContent).toContain(
      "您选择的是拍照加药"
    );
    expect(document.body.textContent).not.toContain(
      "这个问题目前无法准确回答"
    );
    const confirmButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".answer-followups button"
      )
    ).find((button) => button.textContent?.trim() === "确认");
    expect(confirmButton).toBeTruthy();
    await act(async () => {
      confirmButton?.click();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 750)
      );
    });
    expect(document.body.textContent).toContain(
      "拍照加药页面已打开"
    );
    await act(async () => root.unmount());
  });

  it("runs the real multi-drug review for the capability follow-up", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline in test");
      })
    );
    const initial = createInitialState({
      role: "elder",
      familyCode: "CHAT88"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [
        medicationFixture(
          "med-aspirin",
          "阿司匹林肠溶片",
          "阿司匹林"
        ),
        medicationFixture(
          "med-warfarin",
          "华法林钠片",
          "华法林"
        )
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setTextarea?.call(
        textarea,
        "核对我现在吃的药有没有重复成分或相互作用"
      );
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await new Promise((resolve) =>
        window.setTimeout(resolve, 1400)
      );
    });

    const messages = useAppStore
      .getState()
      .conversations.flatMap(
        (conversation) => conversation.messages
      );
    const lastAssistant = [...messages]
      .reverse()
      .find((message) => message.role === "assistant");
    expect(lastAssistant?.content).toContain("我按现在登记的 2 种药");
    expect(lastAssistant?.content).toContain("出血风险明显增加");
    expect(lastAssistant?.content).toContain("阿司匹林肠溶片");
    expect(lastAssistant?.content).toContain("华法林钠片");
    expect(lastAssistant?.content).not.toContain(
      "这个问题目前无法准确回答"
    );
    await act(async () => root.unmount());
  });

  it("answers a how-to question, a review question and today's schedule from real data without mixing them", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline in test");
      })
    );
    const initial = createInitialState({
      role: "elder",
      familyCode: "CHAT99"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [
        medicationFixture(
          "med-amlodipine",
          "苯磺酸氨氯地平片",
          "氨氯地平"
        ),
        medicationFixture(
          "med-statin",
          "阿托伐他汀钙片",
          "阿托伐他汀"
        )
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    const ask = async (question: string) => {
      const before = useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        ).length;
      await act(async () => {
        setTextarea?.call(textarea, question);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await new Promise((resolve) =>
          window.setTimeout(resolve, 1450)
        );
      });
      const messages = useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        );
      expect(messages.length).toBeGreaterThan(before);
      return (
        [...messages]
          .reverse()
          .find((message) => message.role === "assistant")
          ?.content || ""
      );
    };

    const howTo = await ask("怎么核对我现在吃的药？");
    const review = await ask(
      "核对我现在吃的药有没有重复成分或相互作用"
    );
    const today = await ask("今天怎么用药");

    expect(howTo).toContain("“用药”页");
    expect(howTo).toContain("问药识药");
    expect(howTo).not.toContain("出血风险明显增加");

    expect(review).not.toBe(howTo);
    expect(review).toContain("苯磺酸氨氯地平片");
    expect(review).toContain("阿托伐他汀钙片");
    expect(review).toContain("相互作用");
    expect(review).not.toContain("固定用药窗口");

    expect(today).not.toBe(review);
    expect(today).toContain("苯磺酸氨氯地平片每次1 片");
    expect(today).toContain("阿托伐他汀钙片每次1 片");
    expect(today).toContain("08:00");
    expect(today).not.toContain("固定用药窗口");
    expect(today).not.toContain("已经确认服用了 0");

    await act(async () => root.unmount());
  });

  it("turns a generic voice-change request into a real voice selection and confirmation", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "VOICE8"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        voiceMode: "warm"
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setTextarea?.call(textarea, "换个音色");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await Promise.resolve();
    });
    expect(document.body.textContent).toContain(
      "您想换成哪一种音色"
    );
    const maleVoiceButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".answer-followups button"
      )
    ).find((button) => button.textContent?.trim() === "清晰男声");
    expect(maleVoiceButton).toBeTruthy();
    await act(async () => {
      maleVoiceButton?.click();
      await Promise.resolve();
    });
    expect(document.body.textContent).toContain(
      "将朗读音色切换为清晰男声"
    );
    const confirmButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".answer-followups button"
      )
    )
      .reverse()
      .find((button) => button.textContent?.trim() === "确认");
    expect(confirmButton).toBeTruthy();
    await act(async () => {
      confirmButton?.click();
      await Promise.resolve();
    });
    expect(useAppStore.getState().preferences.voiceMode).toBe(
      "male"
    );
    expect(
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .some((message) =>
          message.content.includes("这个问题目前无法准确回答")
        )
    ).toBe(false);
    await act(async () => root.unmount());
  });

  it("regenerates an earlier quick reply in its original position without appending another message", async () => {
    const createdAt = "2026-12-18T08:06:00.000Z";
    const originalAnswerAt = "2026-12-18T08:06:02.000Z";
    const conversation = {
      id: "conversation-regenerate-in-place",
      title: "换个音色",
      groupId: "assistant",
      createdAt,
      updatedAt: createdAt,
      messages: [
        {
          id: "old-user",
          role: "user" as const,
          content: "换个音色",
          createdAt
        },
        {
          id: "old-assistant",
          role: "assistant" as const,
          content: "这个问题目前无法准确回答。",
          createdAt: originalAnswerAt,
          answerMode: "safety" as const,
          followUpContext: "medicine" as const
        },
        {
          id: "new-user",
          role: "user" as const,
          content: "打开今日",
          createdAt: "2026-12-18T08:09:00.000Z"
        },
        {
          id: "new-assistant",
          role: "assistant" as const,
          content: "好的，正在打开今日。",
          createdAt: "2026-12-18T08:09:01.000Z",
          answerMode: "quick" as const,
          followUpContext: "page-command" as const
        }
      ]
    };
    const initial = createInitialState({
      role: "elder",
      familyCode: "REGEN8"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [conversation],
      activeConversationId: conversation.id,
      preferences: {
        ...initial.preferences,
        voiceMode: "warm"
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const assistantArticles = Array.from(
      document.querySelectorAll<HTMLElement>(".message.assistant")
    );
    const oldAnswerArticle = assistantArticles.find((article) =>
      article.textContent?.includes("这个问题目前无法准确回答")
    );
    const regenerateButton = Array.from(
      oldAnswerArticle?.querySelectorAll<HTMLButtonElement>(
        ".message-actions button"
      ) || []
    ).find((button) =>
      button.textContent?.includes("重新生成")
    );
    expect(regenerateButton).toBeTruthy();
    await act(async () => {
      regenerateButton?.click();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 20)
      );
    });

    const messages = useAppStore
      .getState()
      .conversations.find(
        (item) => item.id === conversation.id
      )!.messages;
    expect(messages).toHaveLength(4);
    expect(messages[1].id).toBe("old-assistant");
    expect(messages[1].createdAt).toBe(originalAnswerAt);
    expect(messages[1].content).toContain(
      "您想换成哪一种音色"
    );
    expect(messages[2].content).toBe("打开今日");
    expect(messages[3].content).toContain(
      "好的，正在打开今日"
    );
    expect(
      messages.filter((message) => message.role === "assistant")
    ).toHaveLength(2);
    await act(async () => root.unmount());
  });

  it("shows accurate follow-up prompts for the actual current medicines", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "FOLLOW88"
    });
    const amlodipine = medicationFixture(
      "med-follow-amlodipine",
      "苯磺酸氨氯地平片",
      "氨氯地平"
    );
    const statin = medicationFixture(
      "med-follow-statin",
      "阿托伐他汀钙片",
      "阿托伐他汀"
    );
    const createdAt = "2026-12-21T20:10:00.000Z";
    const singleMedicationConversation = {
      id: "followup-single-medication",
      title: "苯磺酸氨氯地平片怎么吃",
      groupId: initial.conversationGroups[0]?.id,
      createdAt,
      updatedAt: createdAt,
      messages: [
        {
          id: "follow-user-1",
          role: "user" as const,
          content: "苯磺酸氨氯地平片怎么吃？",
          createdAt
        },
        {
          id: "follow-assistant-1",
          role: "assistant" as const,
          content:
            "苯磺酸氨氯地平片请按医嘱每天服用，注意监测血压。",
          createdAt: "2026-12-21T20:10:01.000Z",
          followUpContext: "medicine" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [amlodipine],
      conversations: [singleMedicationConversation],
      activeConversationId: singleMedicationConversation.id
    });
    let root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const singlePrompts = Array.from(
      document.querySelectorAll(
        ".message.assistant .answer-followups button"
      )
    ).map((button) => button.textContent || "");
    expect(singlePrompts.length).toBeGreaterThanOrEqual(1);
    expect(singlePrompts.length).toBeLessThanOrEqual(3);
    expect(
      singlePrompts.some((text) => text.includes("其他药"))
    ).toBe(false);
    expect(
      singlePrompts.some((text) => text.includes("有冲突"))
    ).toBe(false);
    expect(singlePrompts).toContain(
      "苯磺酸氨氯地平片饭前还是饭后吃？"
    );
    await act(async () => root.unmount());

    const multiMedicationConversation = {
      id: "followup-multi-medication",
      title: "多药追问",
      groupId: initial.conversationGroups[0]?.id,
      createdAt,
      updatedAt: createdAt,
      messages: [
        {
          id: "follow-multi-user-1",
          role: "user" as const,
          content: "苯磺酸氨氯地平片怎么吃？",
          createdAt
        },
        {
          id: "follow-multi-assistant-1",
          role: "assistant" as const,
          content: "苯磺酸氨氯地平片请按医嘱每天服用。",
          createdAt: "2026-12-21T20:10:01.000Z",
          followUpContext: "medicine" as const
        },
        {
          id: "follow-multi-user-2",
          role: "user" as const,
          content:
            "苯磺酸氨氯地平片和我现在吃的其他药有冲突吗？",
          createdAt: "2026-12-21T20:11:00.000Z"
        },
        {
          id: "follow-multi-assistant-2",
          role: "assistant" as const,
          content: "请由医生或药师结合具体药名核对。",
          createdAt: "2026-12-21T20:11:01.000Z",
          followUpContext: "medicine" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [amlodipine, statin],
      conversations: [multiMedicationConversation],
      activeConversationId: multiMedicationConversation.id
    });
    const secondHost = document.createElement("div");
    document.body.appendChild(secondHost);
    root = createRoot(secondHost);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const assistantArticles = document.querySelectorAll(
      ".message.assistant"
    );
    const firstAssistantPrompts = Array.from(
      assistantArticles[0]?.querySelectorAll(
        ".answer-followups button"
      ) || []
    ).map((button) => button.textContent || "");
    const secondAssistantPrompts = Array.from(
      assistantArticles[1]?.querySelectorAll(
        ".answer-followups button"
      ) || []
    ).map((button) => button.textContent || "");
    expect(firstAssistantPrompts.length).toBeGreaterThanOrEqual(1);
    expect(firstAssistantPrompts.length).toBeLessThanOrEqual(3);
    expect(firstAssistantPrompts).toContain(
      "苯磺酸氨氯地平片饭前还是饭后吃？"
    );
    expect(secondAssistantPrompts.length).toBeGreaterThanOrEqual(1);
    expect(secondAssistantPrompts.length).toBeLessThanOrEqual(3);
    expect(
      secondAssistantPrompts.some((text) =>
        text.includes("冲突")
      )
    ).toBe(false);
    expect(secondAssistantPrompts).toContain(
      "苯磺酸氨氯地平片漏服了怎么办？"
    );
    expect(secondAssistantPrompts).not.toEqual(
      firstAssistantPrompts
    );
    await act(async () => root.unmount());
  });

  it("keeps medicine dosage questions in the medical flow without the unrelated-topic notice", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "DOSAGE88"
    });
    const yixintong = medicationFixture(
      "med-yixintong",
      "益心酮分散片",
      "益心酮"
    );
    yixintong.dosage = "2片";
    yixintong.frequency = "每日2次";
    yixintong.relation = "饭后";
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [yixintong]
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setter?.call(
        textarea,
        "益心酮分散片每次应该吃多少？"
      );
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
    });
    let reply:
      | {
          content: string;
          pending?: boolean;
        }
      | undefined;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await act(async () => {
        await new Promise((resolve) =>
          window.setTimeout(resolve, 100)
        );
      });
      reply = useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter(
          (message) =>
            message.role === "assistant" &&
            message.id !== "welcome-message"
        )
        .at(-1);
      if (reply && !reply.pending && reply.content) break;
    }
    expect(reply?.content).toContain("益心酮分散片");
    expect(reply?.content).not.toContain(
      "这个问题与健康用药无关"
    );
    expect(reply?.content).not.toContain("一般常识参考");
    const assistantArticles = document.querySelectorAll(
      ".message.assistant"
    );
    const followUps = Array.from(
      assistantArticles[
        assistantArticles.length - 1
      ]?.querySelectorAll(".answer-followups button") || []
    ).map((button) => button.textContent || "");
    expect(followUps.length).toBeGreaterThanOrEqual(1);
    expect(followUps.length).toBeLessThanOrEqual(3);
    expect(
      followUps.some((text) =>
        text.includes("益心酮分散片")
      )
    ).toBe(true);
    expect(
      followUps.some((text) =>
        text.includes("一般常识") ||
        text.includes("你能帮我做什么")
      )
    ).toBe(false);
    await act(async () => root.unmount());
  });

  it("keeps the later topic state when regenerating an earlier answer and refreshes its follow-ups", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "REGENF88"
    });
    const amlodipine = medicationFixture(
      "med-regen-follow",
      "苯磺酸氨氯地平片",
      "氨氯地平"
    );
    const createdAt = "2026-12-21T20:15:00.000Z";
    const conversation = {
      id: "conversation-regenerate-followups",
      title: "重新生成追问",
      groupId: initial.conversationGroups[0]?.id,
      createdAt,
      updatedAt: createdAt,
      topicState: {
        subject: "self" as const,
        medicineNames: ["苯磺酸氨氯地平片"],
        lastUserQuestion: "今天这些药怎么安排？",
        lastAssistantConclusion: "最新回答",
        updatedAt: createdAt
      },
      messages: [
        {
          id: "regen-follow-user-1",
          role: "user" as const,
          content: "苯磺酸氨氯地平片怎么吃？",
          createdAt
        },
        {
          id: "regen-follow-assistant-1",
          role: "assistant" as const,
          content: "旧回答",
          createdAt: "2026-12-21T20:15:01.000Z",
          followUpContext: "medicine" as const
        },
        {
          id: "regen-follow-user-2",
          role: "user" as const,
          content: "今天这些药怎么安排？",
          createdAt: "2026-12-21T20:16:00.000Z"
        },
        {
          id: "regen-follow-assistant-2",
          role: "assistant" as const,
          content: "最新回答",
          createdAt: "2026-12-21T20:16:01.000Z",
          followUpContext: "medicine" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [amlodipine],
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const firstAssistant = document.querySelectorAll(
      ".message.assistant"
    )[0];
    const regenerateButton =
      firstAssistant?.querySelector<HTMLButtonElement>(
        'button[title="重新生成回答"]'
      );
    expect(regenerateButton).toBeTruthy();
    await act(async () => {
      regenerateButton?.click();
    });
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await act(async () => {
        await new Promise((resolve) =>
          window.setTimeout(resolve, 100)
        );
      });
      const current = useAppStore
        .getState()
        .conversations[0]?.messages[1];
      if (
        current &&
        !current.pending &&
        current.content &&
        current.content !== "旧回答"
      ) {
        break;
      }
    }
    const stored = useAppStore.getState().conversations[0];
    expect(stored.messages).toHaveLength(4);
    expect(stored.messages[1].id).toBe(
      "regen-follow-assistant-1"
    );
    expect(stored.messages[1].content).not.toBe("旧回答");
    expect(stored.topicState?.lastUserQuestion).toBe(
      "今天这些药怎么安排？"
    );
    expect(stored.topicState?.lastAssistantConclusion).toBe(
      "最新回答"
    );
    const regeneratedPrompts = Array.from(
      document.querySelectorAll(
        ".message.assistant"
      )[0]?.querySelectorAll(
        ".answer-followups button"
      ) || []
    ).map((button) => button.textContent || "");
    expect(regeneratedPrompts.length).toBeGreaterThanOrEqual(1);
    expect(regeneratedPrompts.length).toBeLessThanOrEqual(3);
    expect(
      regeneratedPrompts.some(
        (text) =>
          text.includes("其他药") ||
          text.includes("有冲突")
      )
    ).toBe(false);
    await act(async () => root.unmount());
  });

  it("regenerates visibly different wording while a Chinese dialect is active", async () => {
    configureLanguage("zh-CN", "sichuan", "");
    const initial = createInitialState({
      role: "elder",
      familyCode: "DIALREG8"
    });
    const createdAt = "2026-12-21T20:20:00.000Z";
    const conversation = {
      id: "conversation-dialect-regenerate",
      title: "换个音色",
      groupId: initial.conversationGroups[0]?.id,
      createdAt,
      updatedAt: createdAt,
      messages: [
        {
          id: "dialect-user",
          role: "user" as const,
          content: "换个音色",
          createdAt
        },
        {
          id: "dialect-assistant",
          role: "assistant" as const,
          content:
            "您想换成哪一种音色？可以说温和女声、明亮女声、清晰男声、沉稳男声，或者我的专属音色。",
          createdAt: "2026-12-21T20:20:01.000Z",
          followUpContext: "guided-operation" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        chineseDialect: "sichuan"
      },
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const currentContent = () =>
      useAppStore.getState().conversations[0]
        .messages[1]?.content || "";
    const clickRegenerate = async () => {
      const button =
        document.querySelector<HTMLButtonElement>(
          '.message.assistant button[title="重新生成回答"]'
        );
      expect(button).not.toBeNull();
      await act(async () => {
        button!.click();
        await new Promise((resolve) =>
          window.setTimeout(resolve, 40)
        );
      });
    };
    const original = currentContent();
    await clickRegenerate();
    const first = currentContent();
    expect(first).not.toBe(original);
    await clickRegenerate();
    const second = currentContent();
    expect(second).not.toBe(first);
    await clickRegenerate();
    const third = currentContent();
    expect(third).not.toBe(second);
    await act(async () => root.unmount());
  });

  it("deletes messages directly and returns to the empty chat home after deleting the last message", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "DELETE88"
    });
    const conversation = {
      id: "conversation-delete-message",
      title: "删除消息",
      createdAt: "2026-12-21T10:00:00.000Z",
      updatedAt: "2026-12-21T10:00:00.000Z",
      messages: [
        {
          id: "delete-user",
          role: "user" as const,
          content: "哈哈哈哈哈",
          createdAt: "2026-12-21T10:00:00.000Z"
        },
        {
          id: "delete-assistant",
          role: "assistant" as const,
          content: "看您笑得这么开心，我也跟着高兴。",
          createdAt: "2026-12-21T10:00:01.000Z"
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    const confirmSpy = vi
      .spyOn(window, "confirm")
      .mockReturnValue(false);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const clickMessageDelete = async (role: "user" | "assistant") => {
      const button = document.querySelector<HTMLButtonElement>(
        `.message.${role} button[title="删除此条消息"]`
      );
      expect(button).not.toBeNull();
      await act(async () => button!.click());
    };

    await clickMessageDelete("assistant");
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(
      useAppStore.getState().conversations[0]?.messages
    ).toHaveLength(1);
    expect(
      useAppStore
        .getState()
        .conversations[0]?.messages[0]?.role
    ).toBe("user");

    await clickMessageDelete("user");
    expect(
      useAppStore.getState().conversations[0]?.messages
    ).toHaveLength(0);
    expect(
      document.querySelector(".ai-chat-stage.is-home")
    ).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("regenerates laughter in place with a natural reply instead of an unavailable template", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "LAUGH88"
    });
    const conversation = {
      id: "conversation-laughter-regenerate",
      title: "笑声",
      createdAt: "2026-12-21T10:05:00.000Z",
      updatedAt: "2026-12-21T10:05:00.000Z",
      messages: [
        {
          id: "laugh-user",
          role: "user" as const,
          content: "哈哈哈哈哈",
          createdAt: "2026-12-21T10:05:00.000Z"
        },
        {
          id: "laugh-assistant",
          role: "assistant" as const,
          content:
            "我暂时还不能准确回答“哈哈哈哈哈”。缺少具体对象、时间和目标时，直接回答容易变成猜测。",
          createdAt: "2026-12-21T10:05:01.000Z",
          followUpContext: "medicine" as const
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const regenerate =
      document.querySelector<HTMLButtonElement>(
        ".message.assistant button[title='重新生成回答']"
      );
    expect(regenerate).not.toBeNull();
    await act(async () => {
      regenerate!.click();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 20)
      );
    });
    expect(
      document.querySelector(
        ".message.assistant.streaming .streaming-placeholder"
      )?.textContent
    ).toContain("正在完整思考并核对回答");
    await act(async () => {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 780)
      );
    });

    const messages =
      useAppStore.getState().conversations[0].messages;
    expect(messages).toHaveLength(2);
    expect(messages[0].id).toBe("laugh-user");
    expect(messages[1].id).toBe("laugh-assistant");
    expect(messages[1].content).not.toContain(
      "无法准确回答"
    );
    expect(messages[1].content).not.toContain(
      "缺少具体对象"
    );
    expect(
      document.querySelectorAll(".message.assistant")
    ).toHaveLength(1);
    expect(document.querySelector(".answer-followups")).toBeNull();
    await act(async () => root.unmount());
  });

  it("stopping an in-progress regeneration never appends a second assistant turn", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "STOPREG88"
    });
    const conversation = {
      id: "conversation-stop-regeneration",
      title: "检查重新生成",
      createdAt: "2026-12-21T10:10:00.000Z",
      updatedAt: "2026-12-21T10:10:00.000Z",
      messages: [
        {
          id: "stop-regenerate-user",
          role: "user" as const,
          content: "氨氯地平漏服了怎么办？",
          createdAt: "2026-12-21T10:10:00.000Z"
        },
        {
          id: "stop-regenerate-assistant",
          role: "assistant" as const,
          content: "原回答",
          createdAt: "2026-12-21T10:10:01.000Z"
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const regenerate =
      document.querySelector<HTMLButtonElement>(
        ".message.assistant button[title='重新生成回答']"
      );
    await act(async () => {
      regenerate!.click();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 20)
      );
    });
    const stopButton =
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="停止生成"]'
      );
    expect(stopButton).not.toBeNull();
    await act(async () => {
      stopButton!.click();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 20)
      );
    });

    const messages =
      useAppStore.getState().conversations[0].messages;
    expect(messages).toHaveLength(2);
    expect(messages[1].id).toBe(
      "stop-regenerate-assistant"
    );
    expect(messages[1].content).toBe("已停止生成。");
    expect(messages[1].pending).toBe(false);
    await act(async () => root.unmount());
  });

  it("handles acknowledgements, stop-speaking and minimum font as real natural actions", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "NAT888"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        fontScale: "large"
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    const send = async (text: string) => {
      await act(async () => {
        setTextarea?.call(textarea, text);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await new Promise((resolve) =>
          window.setTimeout(resolve, 700)
        );
      });
    };
    const lastAssistant = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter((message) => message.role === "assistant")
        .slice(-1)[0];

    await send("嗯。");
    expect(lastAssistant()?.content).toContain("嗯，我在");
    expect(lastAssistant()?.content).not.toContain(
      "本地也没有保存"
    );

    await send("别说话了。");
    expect(lastAssistant()?.content).toContain(
      "已停止连续对话"
    );
    expect(lastAssistant()?.content).not.toContain(
      "本地也没有保存"
    );

    await send("字体调到最小。");
    expect(useAppStore.getState().preferences.fontScale).toBe(
      "standard"
    );
    expect(lastAssistant()?.content).toContain(
      "已把字体调到最小"
    );
    expect(lastAssistant()?.content).not.toContain(
      "本地也没有保存"
    );
    await act(async () => root.unmount());
  });

  it("auto-reads ordinary confirmations but stays silent when explicitly told to stop speaking", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "READ88"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      profile: {
        ...initial.profile,
        voiceEnabled: true
      },
      preferences: {
        ...initial.preferences,
        soundEnabled: true
      }
    });
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockResolvedValue(true);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    const send = async (text: string) => {
      await act(async () => {
        setTextarea?.call(textarea, text);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await new Promise((resolve) =>
          window.setTimeout(resolve, 20)
        );
      });
    };

    await send("结束连续对话");
    expect(
      speakSpy.mock.calls.some(([text]) =>
        String(text).includes("已停止连续对话")
      )
    ).toBe(true);

    speakSpy.mockClear();
    await send("别说话了");
    expect(speakSpy).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("answers capability and page questions specifically, opens emergency help, and remembers across conversations", async () => {
    localStorage.clear();
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEM88"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [
        medicationFixture(
          "med-aspirin-alcohol",
          "阿司匹林肠溶片",
          "阿司匹林"
        ),
        medicationFixture(
          "med-amlodipine-alcohol",
          "苯磺酸氨氯地平片",
          "氨氯地平"
        )
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    const assistantCount = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter((message) => message.role === "assistant")
        .length;
    const send = async (text: string) => {
      const before = assistantCount();
      await act(async () => {
        setTextarea?.call(textarea, text);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
      });
      for (
        let attempt = 0;
        attempt < 30 && assistantCount() === before;
        attempt += 1
      ) {
        await act(async () => {
          await new Promise((resolve) =>
            window.setTimeout(resolve, 50)
          );
        });
      }
    };
    const lastAssistant = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter((message) => message.role === "assistant")
        .slice(-1)[0]?.content || "";

    await send("现在你能干什么？所有的功能都给我说出来。");
    expect(lastAssistant()).toContain(
      "整个“智药有方·安心药伴”网页包括"
    );
    expect(lastAssistant()).toContain("3. 问药识药");
    expect(lastAssistant()).toContain("7. 家属端与后台");

    await send("这个页面有什么功能？");
    expect(lastAssistant()).toContain("1. 今日");
    expect(lastAssistant()).toContain("5. 健康与求助");

    await send("今日页面有什么功能？");
    expect(lastAssistant()).toContain("当天的吃药安排");
    expect(lastAssistant()).toContain("近 7 天按时服药概况");
    expect(lastAssistant()).not.toContain("健康用药无关");

    await send("现在现在能喝酒吗？");
    expect(lastAssistant()).toContain("阿司匹林肠溶片");
    expect(lastAssistant()).toContain("不建议自行饮酒");
    expect(lastAssistant()).not.toContain("健康用药无关");
    expect(
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter((message) => message.role === "user")
        .slice(-1)[0]?.content
    ).toBe("现在能喝酒吗？");

    await send("我老伴能喝酒吗？");
    expect(lastAssistant()).toContain("老伴");
    expect(lastAssistant()).not.toContain("您当前在用");
    expect(lastAssistant()).not.toContain(
      "苯磺酸氨氯地平片"
    );

    const openedSos = vi.fn();
    window.addEventListener("zhiyao-open-sos", openedSos);
    await send("我现在身体不舒服，帮我打开求助页面。");
    expect(openedSos).toHaveBeenCalledTimes(1);
    expect(lastAssistant()).toContain("已经打开求助页面");
    expect(lastAssistant().length).toBeLessThan(80);
    window.removeEventListener(
      "zhiyao-open-sos",
      openedSos
    );

    await send("请记住，我喜欢早上散步");
    expect(lastAssistant()).toContain("我记住了");
    const newConversationButton =
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="开始新对话"]'
      )!;
    await act(async () => {
      newConversationButton.click();
      await Promise.resolve();
    });
    await send("你还记得我喜欢什么吗");
    expect(lastAssistant()).toContain("早上散步");
    await act(async () => root.unmount());
    localStorage.clear();
  });

  it("wakes Xiaozhi while already on the medicine question page", async () => {
    localStorage.removeItem("zhiyao-wake-enabled");
    const originalMediaDevices =
      Object.getOwnPropertyDescriptor(
        navigator,
        "mediaDevices"
      );
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(
          async () =>
            ({
              getTracks: () => []
            }) as unknown as MediaStream
        )
      }
    });
    vi.stubGlobal(
      "MediaRecorder",
      class MediaRecorderStub {}
    );
    const speakSpy = vi
      .spyOn(speechModule, "speakText")
      .mockResolvedValue(true);
    class FakeWakeRecognition {
      static instances: FakeWakeRecognition[] = [];
      lang = "";
      continuous = false;
      interimResults = false;
      onstart: (() => void) | null = null;
      onresult:
        | ((event: {
            results: {
              length: number;
              [index: number]: {
                isFinal: boolean;
                length: number;
                [index: number]: { transcript: string };
              };
            };
          }) => void)
        | null = null;
      onerror: ((event: { error: string }) => void) | null =
        null;
      onend: (() => void) | null = null;
      constructor() {
        FakeWakeRecognition.instances.push(this);
      }
      start() {
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    Object.assign(window, {
      SpeechRecognition: FakeWakeRecognition
    });
    const initial = createInitialState({
      role: "elder",
      familyCode: "WAKE88"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const recognition =
      FakeWakeRecognition.instances.at(-1)!;
    await act(async () => {
      recognition.onresult?.({
        results: {
          length: 1,
          0: {
            isFinal: true,
            length: 1,
            0: { transcript: "小智小智" }
          }
        }
      });
      await Promise.resolve();
    });
    expect(
      document.querySelector(
        ".ai-mode-dock-button.continuous.active"
      )
    ).not.toBeNull();
    expect(
      String(speakSpy.mock.calls.at(-1)?.[0])
    ).toContain("我在，连续语音对话已开启");
    expect(
      String(speakSpy.mock.calls.at(-1)?.[0])
    ).toContain("连续语音对话已开启");
    expect(
      document.querySelector(".ai-voice-status")?.textContent
    ).toContain("我在，连续语音对话已开启");
    await act(async () => root.unmount());
    Reflect.deleteProperty(window, "SpeechRecognition");
    if (originalMediaDevices) {
      Object.defineProperty(
        navigator,
        "mediaDevices",
        originalMediaDevices
      );
    } else {
      Reflect.deleteProperty(navigator, "mediaDevices");
    }
  });

  it("stops and restarts wake recognition when the shared wake switch changes", async () => {
    localStorage.setItem("zhiyao-wake-enabled", "0");
    class FakeWakeRecognition {
      static instances: FakeWakeRecognition[] = [];
      lang = "";
      continuous = false;
      interimResults = false;
      aborted = false;
      onstart: (() => void) | null = null;
      onresult: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onend: (() => void) | null = null;
      constructor() {
        FakeWakeRecognition.instances.push(this);
      }
      start() {
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.aborted = true;
      }
    }
    Object.assign(window, {
      SpeechRecognition: FakeWakeRecognition
    });
    const initial = createInitialState({
      role: "elder",
      familyCode: "WAKE00"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    expect(FakeWakeRecognition.instances).toHaveLength(0);

    await act(async () => {
      localStorage.setItem("zhiyao-wake-enabled", "1");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "zhiyao-wake-enabled"
        })
      );
    });
    expect(FakeWakeRecognition.instances).toHaveLength(1);

    await act(async () => {
      localStorage.setItem("zhiyao-wake-enabled", "0");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "zhiyao-wake-enabled"
        })
      );
    });
    expect(
      FakeWakeRecognition.instances[0]?.aborted
    ).toBe(true);
    await act(async () => root.unmount());
    Reflect.deleteProperty(window, "SpeechRecognition");
    localStorage.removeItem("zhiyao-wake-enabled");
  });

  it("sends confirmed family messages, callback requests, and refill requests in the current conversation", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILYMSG"
    });
    const elderAccount = {
      id: "elder-local",
      username: "elder",
      displayName: "李阿姨",
      role: "elder" as const,
      familyCode: "FAMILYMSG",
      linkedFamilyCodes: ["FAMILYMSG"],
      serverAccountId: "elder-server",
      sessionToken: "elder-token",
      passwordHash: "",
      passwordSalt: "",
      createdAt: "2026-12-19T08:00:00.000Z"
    };
    const daughterAccount = {
      id: "daughter-local",
      username: "daughter",
      displayName: "刘女士",
      role: "family" as const,
      familyCode: "FAMILYMSG",
      linkedFamilyCodes: ["FAMILYMSG"],
      serverAccountId: "daughter-server",
      sessionToken: "daughter-token",
      passwordHash: "",
      passwordSalt: "",
      createdAt: "2026-12-19T08:00:00.000Z"
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: elderAccount.id,
      emergencyContacts: [
        {
          id: "contact-daughter",
          name: "刘",
          relation: "女儿",
          phone: "13800000001",
          kind: "family"
        }
      ],
      familyReplies: [],
      familyAlerts: []
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes("/messages")) {
          const body = JSON.parse(
            String(init?.body || "{}")
          ) as Record<string, unknown>;
          return new Response(
            JSON.stringify({
              ok: true,
              reply: {
                id: body.id,
                message: body.message,
                createdAt: new Date().toISOString(),
                sentBy: body.senderName,
                direction: body.direction,
                recipientName: body.recipientName,
                recipientAccountId:
                  body.recipientAccountId,
                recipientAccountName:
                  body.recipientAccountName,
                kind: body.kind
              }
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json"
              }
            }
          );
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/chat?group=assistant"]}>
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    const lastAssistant = () =>
      useAppStore
        .getState()
        .conversations.flatMap(
          (conversation) => conversation.messages
        )
        .filter((message) => message.role === "assistant")
        .slice(-1)[0]?.content || "";
    const send = async (text: string) => {
      await act(async () => {
        setTextarea?.call(textarea, text);
        textarea.dispatchEvent(
          new Event("input", { bubbles: true })
        );
      });
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            bubbles: true
          })
        );
        await Promise.resolve();
        await new Promise((resolve) =>
          window.setTimeout(resolve, 20)
        );
      });
    };

    await send("帮我给我女儿发个信息");
    expect(lastAssistant()).toContain(
      "要给女儿发消息"
    );
    expect(lastAssistant()).toContain(
      "请直接说出消息内容"
    );
    expect(lastAssistant()).not.toContain(
      "没有找到与女儿绑定的家属账号"
    );
    const clarificationArticle = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".message.assistant"
      )
    ).at(-1);
    const clarificationButtons = Array.from(
      clarificationArticle?.querySelectorAll<HTMLButtonElement>(
        ".answer-followups button"
      ) || []
    ).map(
      (button) => button.textContent?.trim() || ""
    );
    expect(clarificationButtons).toContain(
      "我下午去复诊"
    );
    expect(clarificationButtons).toContain(
      "请尽快给我回个电话"
    );
    expect(clarificationButtons).toContain("取消");
    expect(clarificationButtons).not.toContain(
      "拍照加药"
    );
    expect(
      loadPendingFamilyMessage(elderAccount.id)
    ).toMatchObject({
      stage: "await-message",
      recipientLabel: "女儿",
      recipientAccountId: "daughter-server"
    });

    await send("有一盒药找不着了");
    expect(lastAssistant()).toContain(
      "您要给女儿发消息：“有一盒药找不着了”"
    );
    expect(lastAssistant()).toContain(
      "确认后才会发送"
    );
    expect(lastAssistant()).not.toContain(
      "缺少能唯一定位药物"
    );
    expect(useAppStore.getState().familyReplies).toHaveLength(
      0
    );
    expect(
      loadPendingFamilyMessage(elderAccount.id)
    ).toMatchObject({
      stage: "confirm",
      message: "有一盒药找不着了"
    });
    await send("确认");
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "elder-to-family",
      recipientName: "女儿",
      recipientAccountId: "daughter-server",
      message: "有一盒药找不着了"
    });
    expect(
      loadPendingFamilyMessage(elderAccount.id)
    ).toBeNull();
    useAppStore.setState({ familyReplies: [] });

    await send("给女儿发消息，说哈哈哈");
    expect(lastAssistant()).toContain("确认后才会发送");
    expect(useAppStore.getState().familyReplies).toHaveLength(0);
    const confirmationArticle = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".message.assistant"
      )
    ).at(-1);
    const confirmationButtons = Array.from(
      confirmationArticle?.querySelectorAll<HTMLButtonElement>(
        ".answer-followups button"
      ) || []
    ).map(
      (button) => button.textContent?.trim() || ""
    );
    expect(confirmationButtons).toEqual([
      "确认",
      "取消"
    ]);
    await send("不是");
    expect(lastAssistant()).toContain(
      "这条内容不发送"
    );
    expect(lastAssistant()).toContain(
      "真正要发给女儿的内容"
    );
    const revisedArticle = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".message.assistant"
      )
    ).at(-1);
    const revisedButtons = Array.from(
      revisedArticle?.querySelectorAll<HTMLButtonElement>(
        ".answer-followups button"
      ) || []
    ).map(
      (button) => button.textContent?.trim() || ""
    );
    expect(revisedButtons).toContain(
      "我下午去复诊"
    );
    expect(revisedButtons).toContain("取消");
    expect(
      useAppStore.getState().familyReplies
    ).toHaveLength(0);
    expect(
      loadPendingFamilyMessage(elderAccount.id)
    ).toMatchObject({
      stage: "await-message",
      message: "",
      recipientLabel: "女儿"
    });

    await send("我下午去复诊");
    expect(lastAssistant()).toContain(
      "我下午去复诊"
    );
    expect(lastAssistant()).toContain(
      "确认后才会发送"
    );
    await send("确认");
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "elder-to-family",
      recipientName: "女儿",
      message: "我下午去复诊"
    });

    await send("让女儿给我回电话");
    await send("确认");
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "elder-to-family",
      kind: "callback"
    });
    expect(useAppStore.getState().familyAlerts[0]).toMatchObject({
      type: "contact",
      urgent: true
    });

    await send("让女儿帮我买药");
    await send("确认");
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "elder-to-family",
      kind: "refill-request"
    });
    expect(
      useAppStore
        .getState()
        .familyAlerts.some((alert) => alert.type === "request")
    ).toBe(true);
    clearPendingFamilyMessage(elderAccount.id);
    await act(async () => root.unmount());
  });

  it("keeps an inherited family subject isolated through safety answering and topic persistence", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILYCTX"
    });
    const createdAt = "2026-12-19T08:00:00.000Z";
    const conversation = {
      id: "conversation-family-context",
      title: "老伴吃阿司匹林",
      groupId: "assistant",
      createdAt,
      updatedAt: createdAt,
      messages: [
        {
          id: "turn-user",
          role: "user" as const,
          content: "我老伴现在在吃阿司匹林",
          createdAt
        },
        {
          id: "turn-assistant",
          role: "assistant" as const,
          content: "请核对老伴自己的药品说明和剂量。",
          createdAt
        }
      ]
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      profile: {
        ...initial.profile,
        name: "李阿姨",
        age: 76,
        conditions: ["高血压"],
        allergies: ["阿司匹林"]
      },
      medications: [
        medicationFixture(
          "med-amlodipine",
          "苯磺酸氨氯地平片",
          "氨氯地平"
        )
      ],
      conversations: [conversation],
      activeConversationId: conversation.id
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response("unavailable", { status: 503 })
      )
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={["/chat?group=assistant"]}
        >
          <ChatPage />
        </MemoryRouter>
      );
    });
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".ai-search-field textarea"
      )!;
    const setTextarea = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setTextarea?.call(textarea, "那能喝酒吗？");
      textarea.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    await act(async () => {
      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true
        })
      );
      await new Promise((resolve) =>
        window.setTimeout(resolve, 2600)
      );
    });
    const storedConversation =
      useAppStore
        .getState()
        .conversations.find(
          (item) =>
            item.id ===
            "conversation-family-context"
        )!;
    const lastAssistant = storedConversation.messages
      .filter((message) => message.role === "assistant")
      .slice(-1)[0];
    expect(lastAssistant.content).toContain("老伴");
    expect(lastAssistant.content).toContain(
      "不能套用老人本人档案"
    );
    expect(lastAssistant.content).not.toContain(
      "您当前在用"
    );
    expect(storedConversation.topicState).toMatchObject({
      subject: "other",
      subjectLabel: "老伴"
    });
    expect(
      storedConversation.topicState?.medicineNames
    ).toContain("阿司匹林肠溶片");
    await act(async () => root.unmount());
  });
});
