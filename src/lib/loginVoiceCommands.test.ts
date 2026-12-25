import { describe, expect, it } from "vitest";
import {
  extractLoginAssistantName,
  maskLoginUsername,
  parseLoginAssistantCommand,
  parseLoginNameConfirmation
} from "./loginVoiceCommands";

describe("login voice assistant commands", () => {
  it("recognizes login, registration and role instructions", () => {
    expect(parseLoginAssistantCommand("我要注册")).toEqual({
      type: "switch-mode",
      mode: "register"
    });
    expect(parseLoginAssistantCommand("返回登录页")).toEqual({
      type: "switch-mode",
      mode: "login"
    });
    expect(parseLoginAssistantCommand("注册家属账号")).toEqual({
      type: "select-role",
      role: "family",
      switchToRegister: true
    });
    expect(parseLoginAssistantCommand("帮我登录")).toEqual({
      type: "submit-login"
    });
    expect(parseLoginAssistantCommand("我有账号")).toEqual({
      type: "account-status",
      hasAccount: true
    });
    expect(parseLoginAssistantCommand("没有账号")).toEqual({
      type: "account-status",
      hasAccount: false
    });
    expect(parseLoginAssistantCommand("我忘记密码了")).toEqual({
      type: "reset-password"
    });
    expect(parseLoginAssistantCommand("重置密码")).toEqual({
      type: "reset-password"
    });
  });

  it("corrects common recognition variants in login commands without changing the flow", () => {
    expect(parseLoginAssistantCommand("帮我登陆")).toEqual({
      type: "submit-login"
    });
    expect(parseLoginAssistantCommand("我要住册")).toEqual({
      type: "switch-mode",
      mode: "register"
    });
    expect(parseLoginAssistantCommand("我是老头")).toEqual({
      type: "select-role",
      role: "elder",
      switchToRegister: undefined
    });
    expect(parseLoginAssistantCommand("我有帐户注册过")).toEqual({
      type: "account-status",
      hasAccount: true
    });
  });

  it("recognizes form-field instructions without parsing password content", () => {
    expect(parseLoginAssistantCommand("定位到账号输入框")).toEqual({
      type: "focus-field",
      field: "username"
    });
    expect(parseLoginAssistantCommand("选中密码框")).toEqual({
      type: "focus-field",
      field: "password"
    });
    expect(parseLoginAssistantCommand("清空表单")).toEqual({
      type: "clear-fields"
    });
    expect(
      parseLoginAssistantCommand("我的密码是123456")
    ).toBeUndefined();
  });

  it("masks usernames for confirmation cards", () => {
    expect(maskLoginUsername("wangqian123")).toBe("wa****");
    expect(maskLoginUsername("王阿")).toBe("王*");
    expect(maskLoginUsername("")).toBe("未填写");
  });

  it("extracts and confirms the elder's simple name", () => {
    expect(extractLoginAssistantName("我叫王阿姨")).toBe("王阿姨");
    expect(extractLoginAssistantName("姓名是李叔叔")).toBe("李叔叔");
    expect(extractLoginAssistantName("我的密码是123456")).toBeUndefined();
    expect(parseLoginNameConfirmation("对，是对的")).toBe("confirm");
    expect(parseLoginNameConfirmation("不是，重新说")).toBe("retry");
    expect(parseLoginNameConfirmation("取消")).toBe("cancel");
  });
});
