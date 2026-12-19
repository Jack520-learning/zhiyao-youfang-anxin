import { describe, expect, it } from "vitest";
import { detectDialogueSubject } from "./dialogueSubject";

describe("dialogue subject detection", () => {
  it("recognizes questions about the older adult themselves", () => {
    expect(
      detectDialogueSubject("我现在吃阿司匹林能喝酒吗？")
    ).toMatchObject({
      kind: "self",
      hasSelfReference: true,
      hasOtherReference: false
    });
  });

  it("does not treat the possessive 我 in 我老伴 as the patient", () => {
    expect(
      detectDialogueSubject("我老伴吃阿司匹林能喝酒吗？")
    ).toMatchObject({
      kind: "other",
      label: "老伴",
      hasSelfReference: false,
      hasOtherReference: true
    });
  });

  it("recognizes mixed questions that mention both the user and family", () => {
    expect(
      detectDialogueSubject(
        "我女儿吃阿司匹林，能和我现在吃的药一起吃吗？"
      )
    ).toMatchObject({
      kind: "mixed",
      label: "女儿",
      hasSelfReference: true,
      hasOtherReference: true
    });
  });

  it("does not mistake 其他 for the pronoun 他", () => {
    expect(
      detectDialogueSubject("其他药有什么副作用？")
    ).toMatchObject({
      kind: "unknown",
      hasOtherReference: false
    });
  });
});
