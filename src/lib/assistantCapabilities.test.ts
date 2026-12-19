import { describe, expect, it } from "vitest";
import { buildAssistantHelpReply } from "./assistantCapabilities";

describe("assistant capability replies", () => {
  it("lists the functions of the whole website instead of a short summary", () => {
    const reply = buildAssistantHelpReply(
      "现在你能干什么？所有的功能都给我说出来。",
      "李阿姨"
    );
    expect(reply).toContain("整个“智药有方·安心药伴”网页包括");
    expect(reply).toContain("1. 今日");
    expect(reply).toContain("2. 用药");
    expect(reply).toContain("3. 问药识药");
    expect(reply).toContain("5. 健康与求助");
    expect(reply).toContain("7. 家属端与后台");
    expect(reply).toContain("长期记忆");
  });

  it("treats “this page” as the whole website as requested", () => {
    const reply = buildAssistantHelpReply(
      "这个页面有什么功能？",
      "李阿姨"
    );
    expect(reply).toContain("整个“智药有方·安心药伴”网页包括");
    expect(reply).toContain("今日");
    expect(reply).toContain("家属端与后台");
  });

  it("answers an explicitly named page with that page's complete functions", () => {
    const today = buildAssistantHelpReply(
      "今日页面有什么功能？",
      "李阿姨"
    );
    expect(today).toContain("当天的吃药安排");
    expect(today).toContain("按时比例和漏服原因");
    expect(today).toContain("听今日用药");

    const chat = buildAssistantHelpReply(
      "问药识药页面有什么功能？",
      "李阿姨"
    );
    expect(chat).toContain("转文字/不转文字");
    expect(chat).toContain("连续语音对话");
    expect(chat).toContain("左侧能新建、改名、移动、分组和删除对话");
    expect(chat).toContain("长期记忆");
  });

  it("provides short task-specific explanations for page controls", () => {
    expect(
      buildAssistantHelpReply("转文字和不转文字有什么区别？")
    ).toContain("停顿约 3 秒");
    expect(
      buildAssistantHelpReply("聊天模式是什么？")
    ).toContain("输入框上方");
    expect(
      buildAssistantHelpReply("左边对话记录怎么用？")
    ).toContain("双击名称");
  });
});
