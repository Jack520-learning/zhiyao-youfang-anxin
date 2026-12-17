import { describe, expect, it } from "vitest";
import {
  maskLoginUsername,
  parseLoginAssistantCommand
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
});
