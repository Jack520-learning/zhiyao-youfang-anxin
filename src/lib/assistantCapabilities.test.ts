import { describe, expect, it } from "vitest";
import { buildAssistantHelpReply } from "./assistantCapabilities";

describe("assistant capability replies", () => {
  it("answers the full-capability question with an elder-friendly inventory", () => {
    const reply = buildAssistantHelpReply(
      "现在你能干什么？所有的功能都给我说出来。",
      "李阿姨"
    );
    expect(reply).toContain("拍照识药、拍照加药");
    expect(reply).toContain("今日用药和余量提醒");
    expect(reply).toContain("求助页面");
    expect(reply).toContain("记住");
    expect(reply!.length).toBeLessThan(220);
  });

  it("explains the current chat page rather than giving a generic medical answer", () => {
    const reply = buildAssistantHelpReply(
      "这个页面有什么功能？",
      "李阿姨"
    );
    expect(reply).toContain("“问药识药”页面");
    expect(reply).toContain("转文字/不转文字");
    expect(reply).toContain("连续语音对话");
    expect(reply).toContain("拍照加药");
    expect(reply).toContain("打开求助页面");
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
