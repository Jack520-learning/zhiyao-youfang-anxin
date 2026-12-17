import { describe, expect, it } from "vitest";
import { parseElderPageCommand } from "./pageCommands";

describe("elder page commands", () => {
  it("recognizes font size requests", () => {
    expect(parseElderPageCommand("字体调大一点")).toEqual({
      type: "font-size",
      action: "up"
    });
    expect(parseElderPageCommand("把文字调到最大")).toEqual({
      type: "font-size",
      action: "extra-large"
    });
    expect(parseElderPageCommand("字体小一点")).toEqual({
      type: "font-size",
      action: "down"
    });
    expect(parseElderPageCommand("字体恢复默认")).toEqual({
      type: "font-size",
      action: "reset"
    });
  });

  it("recognizes display preferences and continuous-chat exit", () => {
    expect(parseElderPageCommand("开启高对比模式")).toEqual({
      type: "high-contrast",
      action: "on"
    });
    expect(parseElderPageCommand("打开点读")).toEqual({
      type: "tap-to-read",
      enabled: true
    });
    expect(parseElderPageCommand("关闭自动朗读")).toEqual({
      type: "auto-speech",
      enabled: false
    });
    expect(parseElderPageCommand("结束连续对话")).toEqual({
      type: "stop-continuous"
    });
    expect(parseElderPageCommand("进入聊天模式")).toEqual({
      type: "chat-mode",
      enabled: true
    });
    expect(parseElderPageCommand("陪我聊聊天")).toEqual({
      type: "chat-mode",
      enabled: true
    });
    expect(parseElderPageCommand("退出聊天模式")).toEqual({
      type: "chat-mode",
      enabled: false
    });
  });

  it("recognizes safe page navigation", () => {
    expect(parseElderPageCommand("打开我的用药清单")).toEqual({
      type: "navigate",
      path: "/medications",
      pageLabel: "用药清单"
    });
    expect(parseElderPageCommand("帮我打开复诊摘要")).toEqual({
      type: "navigate",
      path: "/visit-summary",
      pageLabel: "复诊摘要"
    });
    expect(parseElderPageCommand("去健康资料")).toEqual({
      type: "navigate",
      path: "/profile#health-profile",
      pageLabel: "健康资料"
    });
  });

  it("does not treat ordinary medication questions as page commands", () => {
    expect(
      parseElderPageCommand("阿司匹林每天应该吃几次")
    ).toBeUndefined();
    expect(
      parseElderPageCommand("这个字体为什么会变大")
    ).toBeUndefined();
  });
});
