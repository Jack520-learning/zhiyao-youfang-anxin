import { describe, expect, it } from "vitest";
import { normalizeDialogueInput } from "./dialogueNormalization";

describe("dialogue input normalization", () => {
  it("removes speech-recognition duplication at the start of a question", () => {
    expect(normalizeDialogueInput("现在现在能喝酒吗？")).toBe(
      "现在能喝酒吗？"
    );
    expect(
      normalizeDialogueInput("今日今日页面，有有什么功能？")
    ).toBe("今日页面，有什么功能？");
  });

  it("collapses common single-character stutters without changing normal repeated words", () => {
    expect(normalizeDialogueInput("我我我想吃吃吃药")).toBe(
      "我想吃药"
    );
    expect(normalizeDialogueInput("谢谢谢谢您")).toBe("谢谢您");
    expect(normalizeDialogueInput("慢慢走，看看药盒")).toBe(
      "慢慢走，看看药盒"
    );
  });

  it("keeps ordinary questions unchanged", () => {
    expect(
      normalizeDialogueInput("阿司匹林和氨氯地平能一起吃吗？")
    ).toBe("阿司匹林和氨氯地平能一起吃吗？");
  });
});
