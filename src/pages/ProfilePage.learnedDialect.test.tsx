// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import { speakText } from "../lib/speech";
import { configureLanguage } from "../lib/i18n";
import { useAppStore } from "../store/useAppStore";
import { ProfilePage } from "./ProfilePage";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

vi.mock("../lib/speech", () => ({
  getSpeechPlaybackState: () => "idle",
  getSpeechStatus: () => "idle",
  deleteCustomVoiceRemote: vi.fn(async () => undefined),
  pauseSpeaking: vi.fn(() => false),
  resumeSpeaking: vi.fn(async () => false),
  speakText: vi.fn(async () => true),
  stopSpeaking: vi.fn(),
  testVoiceMode: vi.fn(async () => false)
}));

vi.mock("../lib/cloud", () => ({
  deleteCloudFamily: vi.fn(async () => undefined),
  subscribeToPush: vi.fn(async () => false),
  syncCloudSnapshot: vi.fn(async () => undefined),
  unsubscribeFromPush: vi.fn(async () => undefined),
  updateFamilyEmergencyContacts: vi.fn(async () => undefined)
}));

vi.mock("../components/VoiceCloneRecorder", () => ({
  VoiceCloneRecorder: () => null
}));
vi.mock("../components/LinkedAccountManager", () => ({
  LinkedAccountManager: () => null
}));
vi.mock("../components/CameraCaptureModal", () => ({
  CameraCaptureModal: () => null
}));
vi.mock("../components/FeedbackForm", () => ({
  FeedbackForm: () => null
}));
vi.mock("../components/DiscomfortRecordCard", () => ({
  DiscomfortRecordCard: () => null
}));
vi.mock("../components/MedicationAdherenceCard", () => ({
  MedicationAdherenceCard: () => null
}));
vi.mock("../components/MedicationChangeList", () => ({
  MedicationChangeList: () => null
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const learnedDialects = [
  {
    id: "learned:sc1",
    name: "四川话（我的语音）",
    baseDialect: "sichuan" as const,
    createdAt: "2026-12-01T00:00:00.000Z"
  },
  {
    id: "learned:gd1",
    name: "广东话（我的语音）",
    baseDialect: "cantonese" as const,
    createdAt: "2026-12-02T00:00:00.000Z"
  }
];

function setElderState() {
  const base = createInitialState({ role: "elder" });
  useAppStore.setState({
    ...base,
    hydrated: true,
    role: "elder",
    profile: {
      ...base.profile,
      voiceEnabled: true
    },
    preferences: {
      ...base.preferences,
      soundEnabled: true,
      voiceMode: "warm",
      chineseDialect: "sichuan",
      activeLearnedDialectId: "learned:sc1",
      learnedDialects
    }
  });
}

describe("ProfilePage learned dialect deletion", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    configureLanguage("zh-CN", "mandarin", "");
    vi.mocked(speakText).mockClear();
    vi.mocked(speakText).mockResolvedValue(true);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    setElderState();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("opens the addressed profile section when conversation opens a deep link", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={["/profile#assistant-memory"]}
        >
          <ProfilePage />
        </MemoryRouter>
      );
    });
    await act(async () =>
      new Promise((resolve) =>
        window.setTimeout(resolve, 220)
      )
    );
    const memorySection = document.getElementById(
      "assistant-memory"
    );
    expect(memorySection).toBeInstanceOf(HTMLDetailsElement);
    expect(
      (memorySection as HTMLDetailsElement).open
    ).toBe(true);
    expect(
      Element.prototype.scrollIntoView
    ).toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("uses in-page feedback and voice instead of the floating toast", async () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard"
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: vi.fn(async () => undefined)
      }
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      );
    });
    const copyButton =
      Array.from(
        document.querySelectorAll<HTMLButtonElement>("button")
      ).find((button) =>
        button.textContent?.includes("复制连接码")
      );
    expect(copyButton).toBeTruthy();
    await act(async () => copyButton?.click());

    expect(document.querySelector(".toast")).toBeNull();
    expect(
      document.querySelector(".profile-feedback")
        ?.textContent
    ).toContain("家庭连接码");
    expect(speakText).toHaveBeenCalledWith(
      "家庭连接码已经复制。",
      true,
      "warm",
      undefined,
      expect.objectContaining({
        locale: "zh-CN",
        dialect: "sichuan",
        allowBrowserFallback: true
      })
    );
    await act(async () => root.unmount());
    if (clipboardDescriptor) {
      Object.defineProperty(
        navigator,
        "clipboard",
        clipboardDescriptor
      );
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("switches to Mandarin and announces when deleting the active learned dialect", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      );
    });

    const deleteButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="删除学习方言：四川话（我的语音）"]'
    );
    expect(deleteButton).toBeTruthy();
    await act(async () => deleteButton?.click());

    const preferences = useAppStore.getState().preferences;
    expect(preferences.chineseDialect).toBe("mandarin");
    expect(preferences.activeLearnedDialectId).toBeUndefined();
    expect(preferences.learnedDialects).toEqual([
      learnedDialects[1]
    ]);
    expect(document.querySelector(".toast")).toBeNull();
    expect(document.body.textContent).not.toContain(
      "已切换到普通话"
    );
    expect(speakText).toHaveBeenCalledTimes(1);
    expect(vi.mocked(speakText).mock.calls[0][0]).toContain(
      "四川话（我的语音）已删除"
    );
    expect(vi.mocked(speakText).mock.calls[0][0]).toContain(
      "普通话"
    );
    expect(vi.mocked(speakText).mock.calls[0][0]).toContain(
      "家乡话"
    );
    expect(vi.mocked(speakText).mock.calls[0][4]).toMatchObject({
      locale: "zh-CN",
      dialect: "mandarin"
    });
    await act(async () => root.unmount());
  });

  it("keeps the current dialect when deleting a different learned dialect", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      );
    });

    const deleteButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="删除学习方言：广东话（我的语音）"]'
    );
    expect(deleteButton).toBeTruthy();
    await act(async () => deleteButton?.click());

    const preferences = useAppStore.getState().preferences;
    expect(preferences.chineseDialect).toBe("sichuan");
    expect(preferences.activeLearnedDialectId).toBe(
      "learned:sc1"
    );
    expect(preferences.learnedDialects).toEqual([
      learnedDialects[0]
    ]);
    expect(speakText).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });
});
