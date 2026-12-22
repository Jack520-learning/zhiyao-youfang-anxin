import { describe, expect, it } from "vitest";
import { parseElderPageCommand } from "./pageCommands";

describe("elder page commands", () => {
  it("recognizes font size requests", () => {
    expect(parseElderPageCommand("字体调大一点")).toEqual({
      type: "font-size",
      action: "up"
    });
    expect(parseElderPageCommand("字再调大点")).toEqual({
      type: "font-size",
      action: "up"
    });
    expect(parseElderPageCommand("字再小点")).toEqual({
      type: "font-size",
      action: "down"
    });
    expect(parseElderPageCommand("再调大一点")).toEqual({
      type: "font-size",
      action: "up"
    });
    expect(parseElderPageCommand("继续调小一点")).toEqual({
      type: "font-size",
      action: "down"
    });
    expect(
      parseElderPageCommand("把声音再调大一点")
    ).toBeUndefined();
    expect(parseElderPageCommand("把文字调到最大")).toEqual({
      type: "font-size",
      action: "extra-large"
    });
    expect(parseElderPageCommand("字体小一点")).toEqual({
      type: "font-size",
      action: "down"
    });
    expect(parseElderPageCommand("字体调到最小。")).toEqual({
      type: "font-size",
      action: "minimum"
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

  it("switches the current dialect from conversation and recognizes learned dialects", () => {
    expect(parseElderPageCommand("切换到四川话")).toEqual({
      type: "dialect",
      dialect: "sichuan",
      label: "四川话"
    });
    expect(
      parseElderPageCommand("以后都用四川话回答")
    ).toEqual({
      type: "dialect",
      dialect: "sichuan",
      label: "四川话"
    });
    expect(parseElderPageCommand("用普通话回答")).toEqual({
      type: "dialect",
      dialect: "mandarin",
      label: "普通话"
    });
    expect(parseElderPageCommand("你能不能切换到四川话？")).toEqual({
      type: "dialect",
      dialect: "sichuan",
      label: "四川话"
    });
    expect(parseElderPageCommand("请你以后用河北话跟我说话")).toEqual(
      {
        type: "dialect",
        dialect: "hebei",
        label: "河北话"
      }
    );
    expect(parseElderPageCommand("用广东话回答")).toEqual({
      type: "dialect",
      dialect: "cantonese",
      label: "粤语"
    });
    expect(
      parseElderPageCommand("Switch to Sichuanese")
    ).toEqual({
      type: "dialect",
      dialect: "sichuan",
      label: "四川话"
    });
    expect(
      parseElderPageCommand("쓰촨어로 바꿔")
    ).toEqual({
      type: "dialect",
      dialect: "sichuan",
      label: "四川话"
    });
    expect(parseElderPageCommand("关闭方言")).toEqual({
      type: "dialect",
      dialect: "mandarin",
      label: "普通话"
    });
    expect(
      parseElderPageCommand("切换到家里人的温州话", {
        learnedDialects: [
          {
            id: "learned:dialect-1",
            name: "家里人的温州话",
            baseDialect: "custom",
            createdAt: "2026-12-19T08:00:00.000Z"
          }
        ]
      })
    ).toEqual({
      type: "dialect",
      dialect: "custom",
      label: "家里人的温州话",
      learnedDialectId: "learned:dialect-1",
      customDialectName: "家里人的温州话"
    });
    expect(
      parseElderPageCommand("四川话是什么？")
    ).toBeUndefined();
    expect(
      parseElderPageCommand("切换到其他方言")
    ).toBeUndefined();
    expect(
      parseElderPageCommand("切换到外婆家乡话")
    ).toEqual({
      type: "dialect",
      dialect: "custom",
      label: "外婆家乡话",
      customDialectName: "外婆家乡话"
    });
    expect(
      parseElderPageCommand("切换到山东话", {
        learnedDialects: [
          {
            id: "learned:shandong-voice",
            name: "山东话（我的语音）",
            baseDialect: "shandong",
            createdAt: "2026-12-19T08:00:00.000Z"
          }
        ]
      })
    ).toEqual({
      type: "dialect",
      dialect: "shandong",
      label: "山东话（我的语音）",
      learnedDialectId: "learned:shandong-voice"
    });
    expect(
      parseElderPageCommand("切换到标准山东话", {
        learnedDialects: [
          {
            id: "learned:shandong-voice",
            name: "山东话（我的语音）",
            baseDialect: "shandong",
            createdAt: "2026-12-19T08:00:00.000Z"
          }
        ]
      })
    ).toEqual({
      type: "dialect",
      dialect: "shandong",
      label: "山东话"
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
    expect(
      parseElderPageCommand(
        "我现在身体不舒服，帮我打开求助页面。"
      )
    ).toEqual({
      type: "open-sos"
    });
    expect(parseElderPageCommand("我要打开求助页面。")).toEqual({
      type: "open-sos"
    });
  });

  it("does not turn a question about chat mode into a page command", () => {
    expect(parseElderPageCommand("聊天模式是什么？")).toBeUndefined();
  });

  it("opens the real medicine-photo scanner for photo identification requests", () => {
    expect(parseElderPageCommand("帮我识别药盒照片")).toEqual({
      type: "photo-scan",
      target: "medicine"
    });
    expect(parseElderPageCommand("拍照识药")).toEqual({
      type: "photo-scan",
      target: "medicine"
    });
    expect(
      parseElderPageCommand(
        "Help me identify a medicine box photo"
      )
    ).toEqual({
      type: "photo-scan",
      target: "medicine"
    });
    expect(
      parseElderPageCommand("약 상자 사진 식별 도와주세요")
    ).toEqual({
      type: "photo-scan",
      target: "medicine"
    });
    expect(
      parseElderPageCommand("怎样补拍说明书或药盒来补充缺失信息？")
    ).toBeUndefined();
    expect(
      parseElderPageCommand("怎样补拍说明书确认剂量？")
    ).toBeUndefined();
    expect(parseElderPageCommand("帮我补拍说明书")).toEqual({
      type: "photo-scan",
      target: "medicine"
    });
    expect(parseElderPageCommand("支持识别药盒照片吗")).toBeUndefined();
  });

  it("recognizes immediate reminder toggles and stop phrases with wake prefix", () => {
    expect(parseElderPageCommand("关闭用药提醒")).toEqual({
      type: "reminders",
      enabled: false
    });
    expect(parseElderPageCommand("小智小智，关闭用药提醒")).toEqual({
      type: "reminders",
      enabled: false
    });
    expect(parseElderPageCommand("小智小智，把吃药提醒关了")).toEqual({
      type: "reminders",
      enabled: false
    });
    expect(parseElderPageCommand("打开服药提醒")).toEqual({
      type: "reminders",
      enabled: true
    });
    expect(parseElderPageCommand("不需要了")).toEqual({
      type: "stop-continuous"
    });
    expect(parseElderPageCommand("小智小智，停止")).toEqual({
      type: "stop-continuous"
    });
    expect(parseElderPageCommand("别说了")).toEqual({
      type: "stop-continuous"
    });
    expect(parseElderPageCommand("别说话了。")).toEqual({
      type: "stop-continuous"
    });
    expect(parseElderPageCommand("不要说话")).toEqual({
      type: "stop-continuous"
    });
    expect(parseElderPageCommand("停止连续对话")).toEqual({
      type: "stop-continuous"
    });
    expect(parseElderPageCommand("我要停止服用阿司匹林")).toBeUndefined();
  });

  it("does not treat ordinary medication questions as page commands", () => {
    expect(
      parseElderPageCommand("阿司匹林每天应该吃几次")
    ).toBeUndefined();
    expect(
      parseElderPageCommand("这个字体为什么会变大")
    ).toBeUndefined();
  });

  it("does not execute an action when the user only asks how to operate it", () => {
    for (const question of [
      "怎么把字体调大",
      "如何开启高对比",
      "怎样关闭自动朗读",
      "怎么关掉用药提醒",
      "怎么切换到四川话",
      "怎么进入聊天模式",
      "怎么退出聊天模式",
      "怎么打开今日",
      "怎样打开求助页面",
      "如何停止连续对话",
      "怎么拍照识药",
      "怎样补拍说明书确认剂量",
      "How do I open Today?",
      "오늘 페이지 어떻게 열어?"
    ]) {
      expect(
        parseElderPageCommand(question),
        question
      ).toBeUndefined();
    }
  });
});
