import { describe, expect, it } from "vitest";
import {
  isNonSemanticDialogueInput,
  normalizeDialogueInput
} from "./dialogueNormalization";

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

  it("preserves legitimate reduplicated measure words and descriptions", () => {
    expect(normalizeDialogueInput("一步一步走")).toBe("一步一步走");
    expect(normalizeDialogueInput("一天一天过")).toBe("一天一天过");
    expect(normalizeDialogueInput("一口一口吃")).toBe("一口一口吃");
    expect(normalizeDialogueInput("常常散步，慢慢走")).toBe(
      "常常散步，慢慢走"
    );
    expect(normalizeDialogueInput("的的确确需要按时吃药")).toBe(
      "的的确确需要按时吃药"
    );
    expect(normalizeDialogueInput("一点儿一点儿喝")).toBe(
      "一点儿一点儿喝"
    );
    expect(normalizeDialogueInput("吃吃看这个药")).toBe(
      "吃吃看这个药"
    );
    expect(normalizeDialogueInput("去去就来")).toBe(
      "去去就来"
    );
  });

  it("still removes obvious repeated drug names at the beginning", () => {
    expect(
      normalizeDialogueInput("阿司匹林阿司匹林能喝酒吗？")
    ).toBe("阿司匹林能喝酒吗？");
  });

  it("keeps ordinary questions unchanged", () => {
    expect(
      normalizeDialogueInput("阿司匹林和氨氯地平能一起吃吗？")
    ).toBe("阿司匹林和氨氯地平能一起吃吗？");
  });

  it("filters lone sighs and punctuation without dropping meaningful short answers", () => {
    expect(isNonSemanticDialogueInput("唉。")).toBe(true);
    expect(isNonSemanticDialogueInput("哎呀……")).toBe(true);
    expect(isNonSemanticDialogueInput("。。。")).toBe(true);
    expect(isNonSemanticDialogueInput("嗯")).toBe(false);
    expect(isNonSemanticDialogueInput("头晕")).toBe(false);
    expect(isNonSemanticDialogueInput("这个药怎么吃？")).toBe(false);
  });
});
