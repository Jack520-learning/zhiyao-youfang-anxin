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
  });

  it("does not misread a symptom question as an add-medication command", () => {
    expect(
      parseGuidedOperation("加药后头晕怎么办")
    ).toBeUndefined();
  });
});
