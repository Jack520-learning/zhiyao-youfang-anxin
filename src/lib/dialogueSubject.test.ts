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
    expect(
      detectDialogueSubject("我吃阿司匹林能喝酒吗？")
    ).toMatchObject({
      kind: "self",
      hasSelfReference: true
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

  it("recognizes English and Korean family subjects", () => {
    expect(
      detectDialogueSubject(
        "Can my wife drink alcohol while taking aspirin?"
      )
    ).toMatchObject({
      kind: "other",
      label: "wife",
      hasOtherReference: true
    });
    expect(
      detectDialogueSubject(
        "제 아내가 아스피린을 먹는데 술을 마셔도 되나요?"
      )
    ).toMatchObject({
      kind: "other",
      label: "아내",
      hasOtherReference: true
    });
    expect(
      detectDialogueSubject(
        "I am taking aspirin. Can I drink alcohol?"
      )
    ).toMatchObject({
      kind: "self",
      hasSelfReference: true
    });
  });

  it("recognizes colloquial relatives and caregivers as other people", () => {
    expect(detectDialogueSubject("我岳母吃阿司匹林能喝酒吗？")).toMatchObject({
      kind: "other",
      label: "岳母"
    });
    expect(detectDialogueSubject("我外孙女发烧能吃这个药吗？")).toMatchObject({
      kind: "other",
      label: "外孙女"
    });
    expect(detectDialogueSubject("护工平时吃什么药？")).toMatchObject({
      kind: "other",
      label: "护工"
    });
  });

  it("keeps a family member who is helping the older adult on the self side", () => {
    expect(detectDialogueSubject("我老伴怎么帮我吃药？")).toMatchObject({
      kind: "self",
      hasSelfReference: true,
      hasOtherReference: false
    });
    expect(detectDialogueSubject("家人怎么提醒我服药？")).toMatchObject({
      kind: "self",
      hasSelfReference: true,
      hasOtherReference: false
    });
  });
});
