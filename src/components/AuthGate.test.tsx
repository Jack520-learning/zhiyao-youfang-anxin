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
    expect(document.body.textContent).toContain("请提供姓名确认");
    await act(async () => speechCallback?.("我叫王阿姨"));
    expect(document.body.textContent).toContain("请确认姓名或称呼");
    expect(document.body.textContent).toContain("王阿姨");
    await act(async () => speechCallback?.("对"));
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
    await act(async () => speechCallback?.("有账号"));
    expect(document.body.textContent).toContain("请提供姓名确认");
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();
    await act(async () => speechCallback?.("我叫王阿姨"));
    expect(document.body.textContent).toContain("请确认姓名或称呼");
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();
    await act(async () => speechCallback?.("对"));
    expect(document.body.textContent).toContain(
      "特殊信息已确认：王阿姨"
    );
    expect(document.body.textContent).toContain("登录信息");
    const assistantUsernameInput =
      document.querySelector<HTMLInputElement>(
        '.login-assistant-credential-form input[autocomplete="username"]'
      )!;
    const assistantPasswordInput =
      document.querySelector<HTMLInputElement>(
        '.login-assistant-credential-form input[autocomplete="current-password"]'
      )!;
    expect(assistantPasswordInput.type).toBe("password");
    await act(async () => {
      setInputValue(assistantUsernameInput, "wangqian123");
      setInputValue(assistantPasswordInput, "secret123");
    });
    const verifyLogin = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "核对登录信息"
    );
    await act(async () => verifyLogin?.click());
    expect(document.body.textContent).toContain("wa****");
    expect(document.body.textContent).toContain("王阿姨");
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

  it("asks a new elder for role and name, then opens the registration assistant form", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () => speechCallback?.("帮我登录"));
    expect(document.body.textContent).toContain("您有账号吗？");

    await act(async () => speechCallback?.("没有账号"));
    expect(document.body.textContent).toContain(
      "您要注册哪种身份"
    );
    await act(async () => speechCallback?.("我是老人"));
    expect(document.body.textContent).toContain(
      "请提供姓名确认"
    );
    await act(async () => speechCallback?.("我叫李叔叔"));
    expect(document.body.textContent).toContain("李叔叔");
    await act(async () => speechCallback?.("对"));
    expect(document.body.textContent).toContain("特殊信息确认");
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

    expect(document.body.textContent).toContain("注册信息");
    expect(
      document.querySelector<HTMLInputElement>(
        '.login-assistant-credential-form input[autocomplete="name"]'
      )?.value
    ).toBe("李叔叔");

    const form = document.querySelector(
      ".login-assistant-credential-form"
    )!;
    const registrationUsername =
      form.querySelector<HTMLInputElement>(
        'input[autocomplete="username"]'
      )!;
    const registrationPasswords = Array.from(
      form.querySelectorAll<HTMLInputElement>(
        'input[autocomplete="new-password"]'
      )
    );
    const familyCodeInput =
      form.querySelector<HTMLInputElement>(
        "input:not([autocomplete])"
      )!;
    await act(async () => {
      setInputValue(
        registrationUsername,
        "lielde123"
      );
      setInputValue(registrationPasswords[0], "secret123");
      setInputValue(registrationPasswords[1], "secret123");
      setInputValue(familyCodeInput, "HOME88");
    });
    const verifyRegistration = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "核对注册信息"
    );
    await act(async () => verifyRegistration?.click());
    expect(document.body.textContent).toContain(
      "提交老人注册申请"
    );
    expect(document.body.textContent).not.toContain(
      "secret123"
    );
    const firstRegistrationConfirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "确认执行"
    );
    await act(async () => firstRegistrationConfirm?.click());
    const finalRegistrationConfirm = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "最终确认注册"
    );
    await act(async () => finalRegistrationConfirm?.click());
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

  it("clears an unfinished assistant form and requires special-information confirmation again after reopening", async () => {
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => root.render(<AuthGate />));
    await act(async () => wakeCallback?.());
    await act(async () => speechCallback?.("帮我登录"));
    await act(async () => speechCallback?.("有账号"));
    await act(async () => speechCallback?.("我叫王阿姨"));
    await act(async () => speechCallback?.("对"));

    const usernameInput =
      document.querySelector<HTMLInputElement>(
        '.login-assistant-credential-form input[autocomplete="username"]'
      )!;
    const passwordInput =
      document.querySelector<HTMLInputElement>(
        '.login-assistant-credential-form input[autocomplete="current-password"]'
      )!;
    expect(passwordInput.type).toBe("password");
    await act(async () => {
      setInputValue(usernameInput, "temporary");
      setInputValue(passwordInput, "secret123");
    });

    const closeButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="关闭小智登录助手"]'
    );
    await act(async () => closeButton?.click());
    await act(async () => wakeCallback?.());
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();

    await act(async () => speechCallback?.("帮我登录"));
    await act(async () => speechCallback?.("有账号"));
    expect(document.body.textContent).toContain(
      "请提供姓名确认"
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
      "请确认姓名或称呼"
    );
    expect(
      document.querySelector(".login-assistant-credential-form")
    ).toBeNull();
    await act(async () => root.unmount());
  });
});
