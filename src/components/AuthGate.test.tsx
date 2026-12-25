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
import { speakText, stopSpeaking } from "../lib/speech";
import type { ServerAccount } from "../lib/accountApi";
import { AuthGate } from "./AuthGate";

let wakeCallback: (() => void) | undefined;
let wakeEnabled = false;
let speechStatus: "idle" | "speaking" | "loading" =
  "idle";
let speechListening = false;
let speechProcessing = false;
let speechStarting = false;
let speechError = "";
const speechStartMock = vi.fn(async () => undefined);
const speechStopMock = vi.fn();
let speechCallback:
  | ((transcript: string, metadata?: { emptyAudio?: boolean }) => void)
  | undefined;
let speechOptions:
  | {
      credentialMode?: boolean;
      autoLanguage?: boolean;
      context?: string;
      speechStartFrames?: number;
      silenceStopMs?: number;
      maxDurationMs?: number;
    }
  | undefined;
const loginMock = vi.fn(async () => ({ ok: true }));
const registerMock = vi.fn(async () => ({ ok: true }));
const prepareAssistantLoginMock = vi.fn<
  (input: {
    displayName: string;
    role?: ServerAccount["role"];
    familyCode?: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    ticket?: string;
    account?: ServerAccount;
    passwordMasked?: string;
  }>
>(async () => ({
  ok: false,
  error: "尚未配置后台测试账号"
}));
const completeAssistantLoginMock = vi.fn<
  (ticket: string) => Promise<{
    ok: boolean;
    error?: string;
  }>
>(async () => ({ ok: true }));
const resetPasswordMock = vi.fn<
  (input: {
    username: string;
    displayName: string;
    newPassword: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
  }>
>(async () => ({ ok: true }));
const previewFamilyMembersMock = vi.hoisted(() =>
  vi.fn(async (familyCode: string) => ({
    familyCode,
    members: [] as Array<{
      id: string;
      displayName: string;
      role: "elder" | "family" | "admin";
    }>
  }))
);

vi.mock("../lib/accountApi", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../lib/accountApi")
    >();
  return {
    ...actual,
    previewFamilyMembers: previewFamilyMembersMock
  };
});

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

vi.mock("../lib/useWakeWord", () => ({
  useWakeWord: (options: {
    enabled: boolean;
    onWake: () => void;
  }) => {
    wakeCallback = options.onWake;
    wakeEnabled = options.enabled;
    return {
      supported: true,
      listening: false,
      error: ""
    };
  }
}));

vi.mock("../lib/qwenSpeech", () => ({
  useQwenSpeechRecognition: (
    callback: (transcript: string) => void,
    options?: {
      credentialMode?: boolean;
      autoLanguage?: boolean;
      context?: string;
      speechStartFrames?: number;
      silenceStopMs?: number;
      maxDurationMs?: number;
    }
  ) => {
    speechCallback = callback;
    speechOptions = options;
    return {
      supported: true,
      listening: speechListening,
      processing: speechProcessing,
      starting: speechStarting,
      interim: "",
      error: speechError,
      clearError: vi.fn(),
      start: speechStartMock,
      stop: speechStopMock
    };
  }
}));

vi.mock("../lib/speech", () => ({
  getSpeechStatus: () => speechStatus,
  speakText: vi.fn(async () => true),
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

async function clickButtonByText(text: string) {
  const button = Array.from(
    document.querySelectorAll<HTMLButtonElement>("button")
  ).find(
    (item) => item.textContent?.trim().includes(text)
  );
  expect(button).toBeTruthy();
  await act(async () => button?.click());
}

describe("AuthGate voice assistant", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    window.localStorage.removeItem("zhiyao-wake-enabled");
    window.sessionStorage.clear();
    wakeCallback = undefined;
    wakeEnabled = false;
    speechStatus = "idle";
    speechListening = false;
    speechProcessing = false;
    speechStarting = false;
    speechError = "";
    speechStartMock.mockClear();
    speechStopMock.mockClear();
    speechCallback = undefined;
    speechOptions = undefined;
    loginMock.mockClear();
    registerMock.mockClear();
    prepareAssistantLoginMock.mockReset();
    prepareAssistantLoginMock.mockResolvedValue({
      ok: false,
      error: "尚未配置后台测试账号"
    });
    completeAssistantLoginMock.mockClear();
    resetPasswordMock.mockClear();
    previewFamilyMembersMock.mockReset();
    previewFamilyMembersMock.mockImplementation(
      async (familyCode: string) => ({
        familyCode,
        members: []
      })
    );
    vi.mocked(speakText).mockClear();
    vi.mocked(speakText).mockResolvedValue(true);
    vi.mocked(stopSpeaking).mockClear();
    useAppStore.setState({
      ...createInitialState({ role: "elder" }),
      hydrated: true,
      sessionAccountId: undefined,
      loginAccount: loginMock as never,
      registerAccount: registerMock as never,
      prepareAssistantLogin:
        prepareAssistantLoginMock as never,
      completeAssistantLogin:
        completeAssistantLoginMock as never,
      resetAccountPassword: resetPasswordMock as never
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows role selection before login fields and keeps the administrator entry separate", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<AuthGate />));

    expect(
      document.querySelector(".auth-identity-gate")
    ).not.toBeNull();
    expect(
      document.querySelector(".auth-selected-identity")
    ).toBeNull();
    expect(
      document.querySelector(
        'input[autocomplete="username"]'
      )
    ).toBeNull();
    expect(
      document.querySelector(".auth-admin-entry")
        ?.textContent
    ).toContain("账号治理与运行分析");
    const initialCopy = document.body.textContent || "";
    expect(initialCopy).toContain(
      "识药查药 · 服药提醒 · 风险核对 · 家庭协同"
    );
    expect(initialCopy).toContain(
      "拍照识药与用药风险核对"
    );
    expect(initialCopy).toContain(
      "家庭同步与协同照护"
    );
    expect(initialCopy).toContain(
      "服药提醒与漏服记录"
    );
    expect(initialCopy).not.toMatch(
      /只有|只会|只告诉|选择身份后/
    );
    expect(
      document.querySelector<HTMLButtonElement>(
        ".auth-login-wake-hint"
      )?.getAttribute("aria-pressed")
    ).toBe("true");
    expect(initialCopy).toContain("已开启");
    expect(
      vi.mocked(speakText).mock.calls.some(
        ([text]) =>
          String(text).includes(
            "语音唤醒小智已开启"
          )
      )
    ).toBe(true);
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          ".auth-login-wake-hint"
        )
        ?.click();
    });
    expect(
      document.querySelector<HTMLButtonElement>(
        ".auth-login-wake-hint"
      )?.getAttribute("aria-pressed")
    ).toBe("false");
    expect(document.body.textContent).toContain(
      "已关闭"
    );
    expect(
      window.localStorage.getItem(
        "zhiyao-wake-enabled"
      )
    ).toBe("0");
    expect(
      vi.mocked(speakText).mock.calls.at(-1)?.[0]
    ).toContain("语音唤醒小智已关闭。");
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          ".auth-login-wake-hint"
        )
        ?.click();
    });
    expect(
      window.localStorage.getItem(
        "zhiyao-wake-enabled"
      )
    ).toBe("1");
    expect(
      vi.mocked(speakText).mock.calls.at(-1)?.[0]
    ).toContain("语音唤醒小智已开启");

    await clickButtonByText("我是家属");
    expect(
      document.querySelector(".auth-selected-identity")
        ?.textContent
    ).toContain("家属端");
    expect(
      document.querySelector(
        'input[autocomplete="username"]'
      )
    ).not.toBeNull();
    expect(
      document.querySelector(".auth-submit")?.textContent
    ).toContain("进入家属端");
    expect(
      document.querySelector(".auth-identity-gate")
    ).toBeNull();

    await clickButtonByText("更换身份");
    expect(
      document.querySelector(".auth-identity-gate")
    ).not.toBeNull();
    await clickButtonByText("后台管理员登录");
    expect(
      document.querySelector(".auth-selected-identity")
        ?.textContent
    ).toContain("后台管理员");
    expect(
      document.querySelector(".auth-submit")?.textContent
    ).toContain("进入后台管理端");
    await clickButtonByText("更换身份");
    await clickButtonByText("我是老人");
    expect(
      document.querySelector(".auth-submit")?.textContent
    ).toContain("进入老人端");
    await clickButtonByText("注册");
    expect(
      document.querySelector(".auth-submit")?.textContent
    ).toContain("创建老人账号并进入");
    await act(async () => root.unmount());
  });

  it("does not start wake listening until the login entry prompt finishes", async () => {
    speechStatus = "speaking";
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(<AuthGate />);
      await Promise.resolve();
    });
    expect(wakeEnabled).toBe(false);
    expect(
      vi.mocked(speakText).mock.calls.some(
        ([message]) =>
          typeof message === "string" &&
          message.includes(
            "语音唤醒小智已开启"
          )
      )
    ).toBe(true);

    await act(async () => {
      speechStatus = "idle";
      window.dispatchEvent(
        new Event("speech-state-change")
      );
    });
    await act(async () => {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 500)
      );
    });
    expect(wakeEnabled).toBe(true);

    speechStatus = "speaking";
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          ".auth-login-wake-hint"
        )
        ?.click();
    });
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          ".auth-login-wake-hint"
        )
        ?.click();
    });
    expect(wakeEnabled).toBe(false);
    await act(async () => {
      speechStatus = "idle";
      window.dispatchEvent(
        new Event("speech-state-change")
      );
    });
    await act(async () => {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 500)
      );
    });
    expect(wakeEnabled).toBe(true);
    await act(async () => root.unmount());
  });

  it("restarts automatic listening when a recording ends without a transcript", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(<AuthGate />);
      await Promise.resolve();
    });
    await act(async () => {
      wakeCallback?.();
      await Promise.resolve();
    });
    await act(async () => {
      window.dispatchEvent(
        new Event("speech-state-change")
      );
      await new Promise((resolve) =>
        window.setTimeout(resolve, 250)
      );
    });
    speechStartMock.mockClear();

    speechListening = true;
    speechStatus = "speaking";
    await act(async () => {
      window.dispatchEvent(
        new Event("speech-state-change")
      );
    });
    speechListening = false;
    speechProcessing = false;
    speechStarting = false;
    speechStatus = "idle";
    await act(async () => {
      window.dispatchEvent(
        new Event("speech-state-change")
      );
    });
    await act(async () => {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 800)
      );
    });

    expect(speechStartMock).toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("plays the login-page wake prompt only on the first site entry", async () => {
    const firstRoot = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      firstRoot.render(<AuthGate />);
      await Promise.resolve();
    });
    expect(
      vi
        .mocked(speakText)
        .mock.calls.some(([text]) =>
          String(text).includes(
            "语音唤醒小智已开启"
          )
        )
    ).toBe(true);
    await act(async () => firstRoot.unmount());

    vi.mocked(speakText).mockClear();
    document.body.innerHTML =
      '<div id="root-again"></div>';
    const secondRoot = createRoot(
      document.getElementById("root-again")!
    );
    await act(async () => {
      secondRoot.render(<AuthGate />);
      await Promise.resolve();
    });
    expect(
      vi
        .mocked(speakText)
        .mock.calls.some(([text]) =>
          String(text).includes(
            "语音唤醒小智已开启"
          )
        )
    ).toBe(false);
    expect(
      document.querySelector(
        ".auth-login-wake-hint"
      )?.getAttribute("aria-pressed")
    ).toBe("true");
    await act(async () => secondRoot.unmount());
  });

  it("confirms identity before auto-filling backend credentials and logging in", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    expect(document.body.textContent).toContain("小智用药助手");

    await act(async () => speechCallback?.("我要注册"));
    expect(document.body.textContent).toContain(
      "请先选身份：老人、家属或管理员"
    );
    await act(async () => speechCallback?.("我是老人"));
    expect(document.body.textContent).toContain("请说姓名");
    await act(async () => speechCallback?.("我叫王阿姨"));
    expect(document.body.textContent).toContain("确认姓名");
    expect(document.body.textContent).toContain("王阿姨");
    await act(async () => speechCallback?.("对"));
    expect(document.body.textContent).toContain("当前姓名");
    expect(document.body.textContent).toContain("切换到注册页面");
    const confirmRegistration = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) => button.textContent?.trim() === "确认执行"
    );
    await act(async () => confirmRegistration?.click());
    expect(
      document.querySelector(".auth-selected-identity")
        ?.textContent
    ).toContain("老人端");
    expect(
      document.querySelector<HTMLInputElement>(
        'input[autocomplete="name"]'
      )?.value
    ).toBe("王阿姨");

    const loginTab = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) => button.textContent?.trim() === "登录");
    await act(async () => loginTab?.click());

    await act(async () => speechCallback?.("帮我登录"));
    expect(document.body.textContent).toContain("您有账号吗？");
    prepareAssistantLoginMock.mockResolvedValueOnce({
      ok: true,
      ticket: "assistant-ticket-1",
      passwordMasked: "••••••••",
      account: {
        id: "server-a-dmin",
        username: "a_dmin",
        displayName: "王阿姨",
        role: "elder",
        familyCode: "123321",
        linkedFamilyCodes: ["123321"],
        createdAt: "2026-01-01T00:00:00.000Z"
      }
    });
    await act(async () => speechCallback?.("有账号"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(document.body.textContent).not.toContain("请说姓名");
    expect(prepareAssistantLoginMock).toHaveBeenCalledWith({
      displayName: "王阿姨",
      role: "elder"
    });
    const autoLoginPreview = document.querySelector(
      ".assistant-auto-login-preview"
    );
    expect(autoLoginPreview?.textContent).toContain("后台自动登录");
    expect(document.body.textContent).toContain(
      "找到账号a_****"
    );
    const autoUsernameInput =
      document.querySelector<HTMLInputElement>(
        ".assistant-auto-login-preview input:not([type])"
      )!;
    const autoPasswordInput =
      document.querySelector<HTMLInputElement>(
        '.assistant-auto-login-preview input[type="password"]'
      )!;
    expect(autoUsernameInput.value).toBe("a_dmin");
    expect(autoPasswordInput.type).toBe("password");
    expect(autoPasswordInput.value).not.toContain("secret");
    expect(document.body.textContent).toContain(
      "账号和隐藏密码已自动填入"
    );
    await act(async () => {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 700)
      );
    });
    expect(completeAssistantLoginMock).toHaveBeenCalledWith(
      "assistant-ticket-1"
    );
    expect(loginMock).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("asks a new elder whether to log in or register, then fills registration step by step", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () => speechCallback?.("帮我登录"));
    expect(document.body.textContent).toContain(
      "请先选身份：老人、家属或管理员"
    );
    await act(async () => speechCallback?.("我是老人"));
    expect(document.body.textContent).toContain(
      "需要我帮您登录，还是帮您注册"
    );
    await act(async () => speechCallback?.("注册"));
    expect(document.body.textContent).toContain(
      "请说姓名"
    );
    await act(async () => speechCallback?.("我叫李叔叔"));
    expect(document.body.textContent).toContain("李叔叔");
    await act(async () => speechCallback?.("对"));
    expect(document.body.textContent).toContain("当前姓名");
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();
    const confirmRole = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "确认执行"
    );
    await act(async () => confirmRole?.click());

    expect(document.body.textContent).toContain(
      "请说您要注册的账号"
    );
    await act(async () => speechCallback?.("lielde123"));
    expect(document.body.textContent).toContain("请说密码");
    await act(async () => speechCallback?.("secret123"));
    expect(document.body.textContent).toContain(
      "请再说一次密码"
    );
    await act(async () => speechCallback?.("secret123"));
    expect(document.body.textContent).toContain(
      "请说家庭连接码"
    );
    await act(async () => speechCallback?.("HOME88"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(previewFamilyMembersMock).toHaveBeenCalledWith(
      "HOME88"
    );
    expect(document.body.textContent).toContain(
      "资料已填好"
    );
    expect(document.body.textContent).not.toContain(
      "secret123"
    );
    await act(async () => speechCallback?.("确认执行"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(registerMock).toHaveBeenCalledWith({
      username: "lielde123",
      password: "secret123",
      displayName: "李叔叔",
      role: "elder",
      familyCode: "HOME88"
    });
    await act(async () => root.unmount());
  });

  it("accepts natural login phrasing on the first recognition", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () =>
      speechCallback?.("帮我登录")
    );
    await act(async () =>
      speechCallback?.("我是老人")
    );
    expect(document.body.textContent).toContain(
      "需要我帮您登录，还是帮您注册"
    );
    await act(async () =>
      speechCallback?.("登录一下")
    );
    expect(document.body.textContent).toContain(
      "您有账号吗"
    );
    expect(document.body.textContent).not.toContain(
      "请说“登录”或“注册”"
    );
    await act(async () => root.unmount());
  });

  it("accepts natural registration phrasing on the first recognition", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () =>
      speechCallback?.("帮我登录")
    );
    await act(async () =>
      speechCallback?.("我是老人")
    );
    await act(async () =>
      speechCallback?.("帮我注册一下")
    );
    expect(document.body.textContent).toContain(
      "请说姓名"
    );
    expect(document.body.textContent).not.toContain(
      "请说“登录”或“注册”"
    );
    await act(async () => root.unmount());
  });

  it("updates login recognition vocabulary and short-utterance settings with each step", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());

    expect(speechOptions).toMatchObject({
      autoLanguage: false,
      speechStartFrames: 2,
      silenceStopMs: 1800
    });
    expect(speechOptions?.context).toContain("有账号");
    expect(speechOptions?.context).toContain("没有账号");

    await act(async () =>
      speechCallback?.("帮我登陆")
    );
    expect(speechOptions?.context).toContain("老人");
    expect(speechOptions?.context).toContain("家属");
    expect(speechOptions?.context).toContain("管理员");

    await act(async () =>
      speechCallback?.("我是老头")
    );
    expect(document.body.textContent).toContain(
      "需要我帮您登录，还是帮您注册"
    );
    expect(speechOptions?.context).toContain("有账号");

    await act(async () =>
      speechCallback?.("登录")
    );
    expect(document.body.textContent).toContain(
      "您有账号吗"
    );
    await act(async () =>
      speechCallback?.("有账号")
    );
    expect(document.body.textContent).toContain("请先告诉我您的姓名");
    expect(speechOptions?.context).toContain("我叫");

    await act(async () =>
      speechCallback?.("我叫王阿姨")
    );
    expect(speechOptions?.context).toContain("不是");
    expect(speechOptions?.context).toContain("重新说");
    await act(async () => root.unmount());
  });

  it("shows existing family members before joining a shared family code by voice", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () => speechCallback?.("帮我登录"));
    await act(async () => speechCallback?.("我是老人"));
    await act(async () => speechCallback?.("注册"));
    await act(async () => speechCallback?.("我叫林叔叔"));
    await act(async () => speechCallback?.("对"));
    const confirmRole = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "确认执行"
    );
    await act(async () => confirmRole?.click());
    await act(async () => speechCallback?.("lin_uncle"));
    await act(async () => speechCallback?.("secret123"));
    await act(async () => speechCallback?.("secret123"));
    previewFamilyMembersMock.mockResolvedValueOnce({
      familyCode: "HOME88",
      members: [
        {
          id: "member-elder",
          displayName: "林阿姨",
          role: "elder"
        }
      ]
    });

    await act(async () => speechCallback?.("HOME88"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(document.body.textContent).toContain("林阿姨");
    expect(document.body.textContent).toContain("确认加入");
    await act(async () => speechCallback?.("不对"));
    expect(document.body.textContent).toContain(
      "请重新说家庭连接码"
    );
    previewFamilyMembersMock.mockResolvedValueOnce({
      familyCode: "HOME88",
      members: [
        {
          id: "member-elder",
          displayName: "林阿姨",
          role: "elder"
        }
      ]
    });
    await act(async () => speechCallback?.("HOME88"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => speechCallback?.("对"));
    expect(document.body.textContent).toContain(
      "资料已填好"
    );
    await act(async () => root.unmount());
  });

  it("recognizes spelled letters and digits for registration credentials", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () => speechCallback?.("帮我登录"));
    await act(async () => speechCallback?.("我是老人"));
    await act(async () => speechCallback?.("注册"));
    await act(async () => speechCallback?.("我叫赵叔叔"));
    await act(async () => speechCallback?.("对"));
    const confirmRole = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "确认执行"
    );
    await act(async () => confirmRole?.click());
    expect(speechOptions?.credentialMode).toBe(true);

    await act(async () =>
      speechCallback?.("账号是诶 比 西 幺 二 三")
    );
    expect(document.body.textContent).toContain(
      "请说密码"
    );
    await act(async () =>
      speechCallback?.("大写A小写b大写C一二三四")
    );
    expect(document.body.textContent).toContain(
      "请再说一次密码"
    );
    await act(async () =>
      speechCallback?.("大写A小写b大写C一二三四")
    );
    expect(document.body.textContent).toContain(
      "请说家庭连接码"
    );
    expect(document.body.textContent).not.toContain(
      "AbC1234"
    );
    await act(async () =>
      speechCallback?.("诶 比 一 二 三 四")
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(previewFamilyMembersMock).toHaveBeenCalledWith(
      "AB1234"
    );
    expect(document.body.textContent).toContain(
      "资料已填好"
    );

    await act(async () => speechCallback?.("确认执行"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(registerMock).toHaveBeenCalledWith({
      username: "abc123",
      password: "AbC1234",
      displayName: "赵叔叔",
      role: "elder",
      familyCode: "AB1234"
    });
    await act(async () => root.unmount());
  });

  it("tells family and admin accounts to sign in manually, then closes the assistant", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    vi.mocked(speakText).mockClear();

    await act(async () => speechCallback?.("我是家属"));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 20)
      );
    });

    expect(
      vi.mocked(speakText).mock.calls.at(-1)?.[0]
    ).toContain("请自己输入账号和密码登录");
    expect(
      document.querySelector(".login-voice-assistant")
    ).toBeNull();
    expect(
      document.querySelector(".auth-selected-identity")
        ?.textContent
    ).toContain("家属端");
    await act(async () => root.unmount());
  });

  it("clears an unfinished assistant form and requires special-information confirmation again after reopening", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () => speechCallback?.("帮我登录"));
    await act(async () => speechCallback?.("我是老人"));
    await act(async () => speechCallback?.("要"));
    await act(async () => speechCallback?.("没有账号"));
    await act(async () => speechCallback?.("我叫王阿姨"));
    await act(async () => speechCallback?.("对"));
    const confirmRegistrationRole = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "确认执行"
    );
    await act(async () =>
      confirmRegistrationRole?.click()
    );

    await act(async () => speechCallback?.("temporary"));
    await act(async () => speechCallback?.("secret123"));
    expect(document.body.textContent).toContain(
      "已填写，隐藏显示"
    );

    const closeButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="关闭小智用药助手"]'
    );
    expect(
      closeButton?.classList.contains(
        "login-assistant-close"
      )
    ).toBe(true);
    await act(async () => closeButton?.click());
    await act(async () => wakeCallback?.());
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();

    await act(async () => speechCallback?.("帮我登录"));
    await act(async () => speechCallback?.("有账号"));
    expect(document.body.textContent).toContain(
      "请说姓名"
    );
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();
    const assistantNameInput =
      document.querySelector<HTMLInputElement>(
        ".login-assistant-name-entry input"
      )!;
    await act(async () =>
      setInputValue(assistantNameInput, "王阿姨")
    );
    const confirmNameButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "确认姓名信息"
    );
    await act(async () => confirmNameButton?.click());
    expect(document.body.textContent).toContain(
      "确认姓名"
    );
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();
    await act(async () => root.unmount());
  });

  it("supports a real password reset flow from the forgot-password entry", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await clickButtonByText("我是老人");
    const forgotButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "忘记密码"
    );
    await act(async () => forgotButton?.click());
    expect(document.body.textContent).toContain(
      "密码重置信息"
    );
    expect(
      document.body.textContent
    ).not.toContain("重置账号 未填写");
    const resetForm = document.querySelector(
      ".login-assistant-credential-form"
    )!;
    const resetName =
      resetForm.querySelector<HTMLInputElement>(
        'input[autocomplete="name"]'
      )!;
    const resetUsername =
      resetForm.querySelector<HTMLInputElement>(
        'input[autocomplete="username"]'
      )!;
    const resetPasswords = Array.from(
      resetForm.querySelectorAll<HTMLInputElement>(
        'input[autocomplete="new-password"]'
      )
    );
    expect(resetPasswords).toHaveLength(2);
    expect(
      resetPasswords.every((input) => input.type === "password")
    ).toBe(true);
    await act(async () => {
      setInputValue(resetName, "王阿姨");
      setInputValue(resetUsername, "a_dmin");
      setInputValue(resetPasswords[0], "newpass123");
      setInputValue(resetPasswords[1], "newpass123");
    });
    const verifyReset = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "核对密码重置"
    );
    await act(async () => verifyReset?.click());
    expect(document.body.textContent).toContain(
      "重置账号 a_**** 的密码"
    );
    const firstConfirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "确认执行"
    );
    await act(async () => firstConfirm?.click());
    const finalConfirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "最终确认重置"
    );
    await act(async () => finalConfirm?.click());
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(resetPasswordMock).toHaveBeenCalledWith({
      username: "a_dmin",
      displayName: "王阿姨",
      newPassword: "newpass123",
      role: "elder"
    });
    await act(async () => root.unmount());
  });

  it("reads assistant answers automatically and provides auto-read and listening switches", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    expect(speakText).toHaveBeenCalled();
    expect(
      vi.mocked(speakText).mock.calls.at(-1)?.[0]
    ).toContain("请先选身份：老人、家属或管理员");
    expect(
      vi.mocked(speakText).mock.calls.at(-1)?.[4]
    ).toMatchObject({
      allowBrowserFallback: true,
      resolveBrowserFallbackOnStart: true,
      preferSharedAudioContext: true
    });
    expect(
      Array.from(
        document.querySelectorAll<HTMLButtonElement>("button")
      ).some(
        (button) =>
          button.textContent?.trim() === "朗读回答"
      )
    ).toBe(false);

    const disableAutoRead = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "不自动朗读"
    );
    vi.mocked(speakText).mockClear();
    await act(async () => disableAutoRead?.click());
    expect(speakText).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(
      "自动朗读已关闭"
    );
    const enableAutoRead = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "开启自动朗读"
    );
    expect(enableAutoRead).toBeTruthy();
    await act(async () => enableAutoRead?.click());
    expect(
      vi.mocked(speakText).mock.calls.at(-1)?.[0]
    ).toContain("请先选身份：老人、家属或管理员");

    const stopListening = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "关闭监听"
    );
    await act(async () => stopListening?.click());
    expect(document.body.textContent).toContain(
      "语音监听已关闭"
    );
    await act(async () => root.unmount());
  });

  it("clears the processing state when a mobile login attempt throws", async () => {
    loginMock.mockRejectedValueOnce(
      new Error("crypto.subtle is unavailable")
    );
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await clickButtonByText("我是老人");
    const usernameInput =
      document.querySelector<HTMLInputElement>(
        'input[autocomplete="username"]'
      )!;
    const passwordInput =
      document.querySelector<HTMLInputElement>(
        'input[type="password"]'
      )!;
    await act(async () => {
      setInputValue(usernameInput, "a_dmin");
      setInputValue(passwordInput, "secret123");
    });
    const submitButton =
      document.querySelector<HTMLButtonElement>(".auth-submit")!;
    await act(async () => {
      submitButton.click();
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });

    expect(document.body.textContent).toContain(
      "登录没有完成，请检查网络后重试。"
    );
    expect(loginMock).toHaveBeenCalledWith(
      "a_dmin",
      "secret123",
      "elder"
    );
    expect(submitButton.textContent).not.toContain("正在处理");
    expect(submitButton.disabled).toBe(false);
    await act(async () => root.unmount());
  });

  it("keeps voice wake off after the user closed it and signs into the elder portal", async () => {
    window.localStorage.setItem(
      "zhiyao-wake-enabled",
      "0"
    );
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await clickButtonByText("我是老人");
    await act(async () => {
      setInputValue(
        document.querySelector<HTMLInputElement>(
          'input[autocomplete="username"]'
        )!,
        "elder_wake"
      );
      setInputValue(
        document.querySelector<HTMLInputElement>(
          'input[type="password"]'
        )!,
        "secret123"
      );
    });
    await act(async () => {
      document
        .querySelector<HTMLButtonElement>(
          ".auth-submit"
        )
        ?.click();
      await Promise.resolve();
    });
    expect(
      window.localStorage.getItem(
        "zhiyao-wake-enabled"
      )
    ).toBe("0");
    await act(async () => root.unmount());
  });
});
