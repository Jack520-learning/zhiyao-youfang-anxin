import { describe, expect, it } from "vitest";
import {
  parseGuidedOperation,
  parseGuidedOperationReply
} from "./guidedOperations";

describe("guided conversational operations", () => {
  it("asks for the add-medication mode when no mode was given", () => {
    const operation = parseGuidedOperation("我要加药");
    expect(operation).toEqual({
      type: "add-medication",
      stage: "choose"
    });
    expect(
      parseGuidedOperationReply("拍照", operation!)
    ).toEqual({ kind: "choose", mode: "photo" });
    expect(
      parseGuidedOperationReply("输入药名", operation!)
    ).toEqual({ kind: "choose", mode: "manual" });
    expect(
      parseGuidedOperationReply("先不加了", operation!)
    ).toEqual({ kind: "cancel" });
  });

  it("requires confirmation before opening photo or manual add-medication", () => {
    expect(parseGuidedOperation("拍照加药")).toEqual({
      type: "add-medication",
      mode: "photo",
      stage: "confirm"
    });
    expect(
      parseGuidedOperationReply(
        "确认",
        parseGuidedOperation("输入药名加药")!
      )
    ).toEqual({ kind: "confirm" });
    expect(
      parseGuidedOperation("我这句话讲的是拍照加药")
    ).toEqual({
      type: "add-medication",
      mode: "photo",
      stage: "confirm"
    });
    expect(parseGuidedOperation("拍照加要")).toEqual({
      type: "add-medication",
      mode: "photo",
      stage: "confirm"
    });
    expect(parseGuidedOperation("拍药盒加一个药")).toEqual({
      type: "add-medication",
      mode: "photo",
      stage: "confirm"
    });
    expect(
      parseGuidedOperation(
        "拍一张药盒照片，帮我录入正在吃的药"
      )
    ).toEqual({
      type: "add-medication",
      mode: "photo",
      stage: "confirm"
    });
    expect(
      parseGuidedOperation(
        "Take a photo of a medicine box to add my current medicines"
      )
    ).toEqual({
      type: "add-medication",
      mode: "photo",
      stage: "confirm"
    });
    expect(
      parseGuidedOperation(
        "약 상자 사진을 찍어 현재 복용약을 등록해 주세요"
      )
    ).toEqual({
      type: "add-medication",
      mode: "photo",
      stage: "confirm"
    });
    expect(
      parseGuidedOperation("怎么录入我现在正在吃的药？")
    ).toEqual({
      type: "add-medication",
      stage: "choose"
    });
    expect(
      parseGuidedOperation("Add my current medicines manually")
    ).toEqual({
      type: "add-medication",
      mode: "manual",
      stage: "confirm"
    });
    expect(parseGuidedOperation("帮我识别药盒照片")).toBeUndefined();
  });

  it("supports health profile, reminder and voice setting operations", () => {
    expect(parseGuidedOperation("修改健康资料")).toEqual({
      type: "edit-health-profile",
      stage: "confirm"
    });
    expect(parseGuidedOperation("关闭吃药提醒")).toEqual({
      type: "set-reminders",
      enabled: false,
      stage: "confirm"
    });
    expect(parseGuidedOperation("切换到清晰男声")).toEqual({
      type: "select-voice",
      voiceMode: "male",
      stage: "confirm"
    });
    expect(
      parseGuidedOperationReply(
        "确认，确认。",
        parseGuidedOperation("切换到清晰男声")!
      )
    ).toEqual({ kind: "confirm" });
    const chooseVoice = parseGuidedOperation("换个音色");
    expect(chooseVoice).toEqual({
      type: "select-voice",
      stage: "choose"
    });
    expect(
      parseGuidedOperationReply("温和女声", chooseVoice!)
    ).toEqual({ kind: "choose-voice", voiceMode: "warm" });
    expect(
      parseGuidedOperationReply("清晰男声", chooseVoice!)
    ).toEqual({ kind: "choose-voice", voiceMode: "male" });
    expect(
      parseGuidedOperationReply("沉稳男声", chooseVoice!)
    ).toEqual({ kind: "choose-voice", voiceMode: "calm" });
    expect(
      parseGuidedOperationReply("明亮女声", chooseVoice!)
    ).toEqual({ kind: "choose-voice", voiceMode: "clear" });
    expect(parseGuidedOperation("Switch to Clear Male")).toEqual({
      type: "select-voice",
      voiceMode: "male",
      stage: "confirm"
    });
  });

  it("does not misread a symptom question as an add-medication command", () => {
    expect(
      parseGuidedOperation("加药后头晕怎么办")
    ).toBeUndefined();
  });

  it("explains settings instead of starting a change when the user asks how", () => {
    for (const question of [
      "怎么关闭吃药提醒",
      "如何切换音色",
      "怎样修改健康资料"
    ]) {
      expect(
        parseGuidedOperation(question),
        question
      ).toBeUndefined();
    }
  });

  it("requires explicit confirmation before conversational mode or skill changes", () => {
    const modeChange = {
      type: "set-answer-mode" as const,
      mode: "quick" as const,
      label: "快速回答",
      stage: "confirm" as const
    };
    const skillChange = {
      type: "set-composer-skill" as const,
      skill: "herbs" as const,
      label: "识中药材",
      stage: "confirm" as const
    };
    expect(
      parseGuidedOperationReply("确认", modeChange)
    ).toEqual({ kind: "confirm" });
    expect(
      parseGuidedOperationReply("取消", modeChange)
    ).toEqual({ kind: "cancel" });
    expect(
      parseGuidedOperationReply("确认", skillChange)
    ).toEqual({ kind: "confirm" });
    expect(
      parseGuidedOperationReply("不用了", skillChange)
    ).toEqual({ kind: "cancel" });
    expect(
      parseGuidedOperationReply("不是", skillChange)
    ).toEqual({ kind: "reject" });
    expect(
      parseGuidedOperationReply("不对", skillChange)
    ).toEqual({ kind: "reject" });
  });
});
