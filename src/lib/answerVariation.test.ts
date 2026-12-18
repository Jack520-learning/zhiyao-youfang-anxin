import { describe, expect, it } from "vitest";
import { varyRegeneratedAnswer } from "./answerVariation";

const answer =
  "结论：不要自行加倍。\n\n原因：可能增加不良反应。\n\n下一步：联系医生或药师。\n\n### 为什么\n- 药物代谢需要时间。\n\n### 现在先做\n- 查看说明书。";

describe("regenerated answer variation", () => {
  it("produces different presentations while retaining the same safety facts", () => {
    const variants = [0, 1, 2].map((seed) =>
      varyRegeneratedAnswer(answer, "safety", "漏服后应该联系谁", seed)
    );
    expect(new Set(variants).size).toBe(3);
    for (const variant of variants) {
      expect(variant).toContain("自行加倍");
      expect(variant).toContain("医生或药师");
      expect(variant.match(/^#{1,6}\s+.+$/gm)).toEqual([
        "### 为什么",
        "### 现在先做"
      ]);
      expect(variant).toContain("- ");
    }
  });

  it("keeps quick answers concise and heading-free", () => {
    const varied = varyRegeneratedAnswer(
      "结论：不要自行加倍，先联系医生或药师。",
      "quick",
      "漏服了怎么办",
      1
    );
    expect(varied).not.toMatch(/^#/m);
    expect(varied.length).toBeLessThan(120);
    for (const seed of [0, 1, 2]) {
      const quick = varyRegeneratedAnswer(
        "结论：先核对药名和剂量。",
        "quick",
        "漏服了怎么办",
        seed
      );
      expect(quick).not.toMatch(
        /直接说重点|直说重点|直接回答|简短说明/
      );
    }
  });

  it("makes each regeneration visibly different without adding lead-in phrases", () => {
    const quickVariants = [0, 1, 2].map((seed) =>
      varyRegeneratedAnswer(
        "不要自行加倍。请查看说明书并联系医生或药师。",
        "quick",
        "漏服了怎么办",
        seed
      )
    );
    expect(new Set(quickVariants).size).toBe(3);
    expect(quickVariants[0]).toBe(
      "不要自行加倍。请查看说明书并联系医生或药师。"
    );
    expect(quickVariants[1]).toBe(
      "请勿自行加倍。请核对说明书并向医生或药师咨询。"
    );
    expect(quickVariants[2]).toBe(
      "别自行加倍。请查阅说明书并咨询医生或药师。"
    );
    expect(quickVariants.join("\n")).not.toMatch(
      /^\s*(?:>|-|\d+\.)\s/m
    );
    expect(quickVariants.join("\n")).not.toMatch(
      /直接说重点|直说重点|从目前情况看|最要紧的是|直接回答|简短说明/
    );

    const structured = [1, 2].map((seed) =>
      varyRegeneratedAnswer(
        answer,
        "safety",
        "漏服后应该联系谁",
        seed
      )
    );
    expect(structured[0]).toContain("- 核对说明书。");
    expect(structured[1]).toContain("- 查阅说明书。");
    expect(structured[0]).not.toContain("1. ");
    expect(structured[1]).not.toContain("> ");
    expect(structured[0]).not.toBe(structured[1]);
  });

  it("paraphrases identity answers instead of only changing punctuation or layout", () => {
    const original =
      "李阿姨，我是智药有方·安心药伴，您的家庭用药助手。";
    const variants = [0, 1, 2].map((seed) =>
      varyRegeneratedAnswer(
        original,
        "quick",
        "你是谁",
        seed
      )
    );
    expect(new Set(variants).size).toBe(3);
    expect(variants[0]).toBe(original);
    expect(variants[1]).toContain("主要为您提供家庭用药协助");
    expect(variants[2]).toContain("这里是智药有方·安心药伴");
    for (const variant of variants) {
      expect(variant).toContain("李阿姨");
      expect(variant).not.toMatch(/^[-*>\d]/);
      expect(variant).not.toMatch(
        /不喊您|老邻居|我陪着您慢慢来|用药小帮手/
      );
    }
  });

  it("keeps chat-mode regeneration warm and distinct from normal assistant wording", () => {
    const warmOriginal =
      "李阿姨，我是智药有方·安心药伴，会陪着您一起核对用药、记好提醒，也可以听您慢慢说。";
    const normal = varyRegeneratedAnswer(
      warmOriginal,
      "quick",
      "你是谁",
      1
    );
    const companion = [0, 1, 2].map((seed) =>
      varyRegeneratedAnswer(
        warmOriginal,
        "quick",
        "你是谁",
        seed,
        { companionTone: true }
      )
    );
    expect(new Set(companion).size).toBe(3);
    expect(companion[0]).toBe(warmOriginal);
    expect(companion[1]).toContain("我会陪您一起");
    expect(companion[2]).toContain("慢慢问我");
    expect(companion[1]).not.toBe(normal);
    expect(companion.join("\n")).not.toContain("不喊您");
  });
});
