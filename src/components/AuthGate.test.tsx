// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import { AuthGate } from "./AuthGate";

let wakeCallback: (() => void) | undefined;
let speechCallback:
  | ((transcript: string, metadata?: { emptyAudio?: boolean }) => void)
  | undefined;
const loginMock = vi.fn(async () => ({ ok: true }));
const registerMock = vi.fn(async () => ({ ok: true }));

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

vi.mock("../lib/useWakeWord", () => ({
  useWakeWord: (options: { onWake: () => void }) => {
    wakeCallback = options.onWake;
    return {
      supported: true,
      listening: false,
      error: ""
    };
  }
}));

vi.mock("../lib/qwenSpeech", () => ({
  useQwenSpeechRecognition: (
    callback: (transcript: string) => void
  ) => {
    speechCallback = callback;
    return {
      supported: true,
      listening: false,
      processing: false,
      interim: "",
      error: "",
      clearError: vi.fn(),
      start: vi.fn(async () => undefined),
      stop: vi.fn()
    };
  }
}));

vi.mock("../lib/speech", () => ({
  getSpeechStatus: () => "idle",
  speakText: vi.fn(async () => false),
  stopSpeaking: vi.fn()
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("AuthGate voice assistant", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    wakeCallback = undefined;
    speechCallback = undefined;
    loginMock.mockClear();
    registerMock.mockClear();
    useAppStore.setState({
      ...createInitialState({ role: "elder" }),
      hydrated: true,
      sessionAccountId: undefined,
      loginAccount: loginMock as never,
      registerAccount: registerMock as never
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("requires confirmation for page changes and two confirmations for login", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    expect(document.body.textContent).toContain("小智登录助手");

    await act(async () => speechCallback?.("我要注册"));
    expect(document.body.textContent).toContain("特殊信息确认");
    expect(document.body.textContent).toContain("切换到注册页面");
    const confirmRegistration = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) => button.textContent?.trim() === "确认执行"
    );
    await act(async () => confirmRegistration?.click());
    expect(
      Array.from(document.querySelectorAll("legend")).some(
        (node) => node.textContent?.includes("选择身份")
      )
    ).toBe(true);

    const loginTab = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) => button.textContent?.trim() === "登录");
    await act(async () => loginTab?.click());
    const usernameInput =
      document.querySelector<HTMLInputElement>(
        'input[autocomplete="username"]'
      )!;
    const passwordInput =
      document.querySelector<HTMLInputElement>(
        'input[autocomplete="current-password"]'
      )!;
    await act(async () => {
      setInputValue(usernameInput, "wangqian123");
      setInputValue(passwordInput, "secret123");
    });

    await act(async () => speechCallback?.("帮我登录"));
    expect(document.body.textContent).toContain("wa****");
    expect(document.body.textContent).not.toContain("secret123");
    const firstConfirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) => button.textContent?.trim() === "确认执行"
    );
    await act(async () => firstConfirm?.click());
    expect(loginMock).not.toHaveBeenCalled();

    const finalConfirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "最终确认登录"
    );
    await act(async () => finalConfirm?.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(loginMock).toHaveBeenCalledWith(
      "wangqian123",
      "secret123"
    );
    await act(async () => root.unmount());
  });
});
