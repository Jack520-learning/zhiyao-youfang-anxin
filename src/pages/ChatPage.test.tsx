// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatPage } from "./ChatPage";
import { useAppStore } from "../store/useAppStore";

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

describe("ChatPage new conversation", () => {
  beforeEach(() => {
    Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });
    Object.assign(HTMLElement.prototype, { scrollTo: vi.fn() });
    document.body.innerHTML = '<div id="root"></div>';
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

    const transcribe = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".ai-voice-mode-switch button"
      )
    ).find((button) => button.textContent?.trim() === "转文字");
    const voiceOnly = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".ai-voice-mode-switch button"
      )
    ).find((button) => button.textContent?.trim() === "不转文字");
    expect(transcribe).toBeTruthy();
    expect(voiceOnly).toBeTruthy();
    expect(voiceOnly?.closest(".ai-composer-leading")).not.toBeNull();
    expect(document.querySelector(".ai-voice-mode-row")).toBeNull();
    expect(transcribe?.getAttribute("aria-pressed")).toBe("true");

    await act(async () => voiceOnly!.click());
    expect(voiceOnly?.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("chat-voice-input-mode")).toBe(
      "voiceOnly"
    );
    expect(
      document.querySelector(".ai-voice-mode-hint")?.textContent
    ).toContain("自动识别方言");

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
});
