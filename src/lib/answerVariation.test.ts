import { describe, expect, it } from "vitest";
import {
  hasMeaningfulAnswerVariation,
  varyRegeneratedAnswer
} from "./answerVariation";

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
      "先别自行加倍。请看看说明书并问问医生或药师。"
    );
    expect(quickVariants[2]).toBe(
      "别自行加倍。请核对一下说明书并找医生或药师问一下。"
    );
    const regeneratedAgain = varyRegeneratedAnswer(
      "不要自行加倍。请查看说明书并联系医生或药师。",
      "quick",
      "漏服了怎么办",
      3
    );
    expect(regeneratedAgain).not.toBe(quickVariants[0]);
    expect(regeneratedAgain).not.toBe(quickVariants[1]);
    expect(regeneratedAgain).not.toBe(quickVariants[2]);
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
    expect(structured[0]).toContain("- 看看说明书。");
    expect(structured[1]).toContain("- 核对一下说明书。");
    expect(structured[0]).not.toContain("1. ");
    expect(structured[1]).not.toContain("> ");
    expect(structured[0]).not.toBe(structured[1]);
  });

  it("paraphrases identity answers instead of only changing punctuation or layout", () => {
    const original =
      "李阿姨，我是小智，智药有方·安心药伴的用药助手。";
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
    expect(variants[1]).toContain("主要为您提供用药安全");
    expect(variants[2]).toContain("我是小智");
    for (const variant of variants) {
      expect(variant).toContain("李阿姨");
      expect(variant).toContain("小智");
      expect(variant).not.toMatch(/^[-*>\d]/);
      expect(variant).not.toMatch(
        /不喊您|老邻居|我陪着您慢慢来|用药小帮手/
      );
    }
  });

  it("keeps chat-mode regeneration warm and distinct from normal assistant wording", () => {
    const warmOriginal =
      "李阿姨，我是小智，智药有方·安心药伴的用药助手，会陪着您一起核对用药、记好提醒，也可以听您慢慢说。";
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
    expect(companion.join("\n")).toContain("小智");
    expect(companion[1]).toContain("我会陪您一起");
    expect(companion[2]).toContain("慢慢问我");
    expect(companion[1]).not.toBe(normal);
    expect(companion.join("\n")).not.toContain("不喊您");
  });

  it("does not treat markdown or punctuation changes as a real regeneration", () => {
    expect(
      hasMeaningfulAnswerVariation(
        "请先核对药名，再问医生或药师。",
        "请先核对药名，再问医生或药师。"
      )
    ).toBe(false);
    expect(
      hasMeaningfulAnswerVariation(
        "**请先核对药名，再问医生或药师。**",
        "### 请先核对药名\n\n再问医生或药师。"
      )
    ).toBe(false);
    expect(
      hasMeaningfulAnswerVariation(
        "请先核对药名，再问医生或药师。",
        "先看清楚药名，再向医生或药师确认。"
      )
    ).toBe(true);
  });

  it("always differs from the previous answer on regeneration", () => {
    const original =
      "今天按档案：阿司匹林肠溶片每次1片，每日1次，08:00饭后吃。吃完记得到“今日”确认。";
    let current = original;
    for (const seed of [1, 2, 3]) {
      const next = varyRegeneratedAnswer(
        original,
        "safety",
        "今天怎么用药",
        seed,
        { previousAnswer: current }
      );
      expect(
        hasMeaningfulAnswerVariation(current, next)
      ).toBe(true);
      current = next;
    }
  });

  it("rewrites local medication and daily replies into three natural, distinct versions", () => {
    const samples = [
      "苯磺酸氨氯地平片每天吃1次，每次1片，早饭后服用。请按医嘱规律服药，不要自行停药或加量。",
      "您目前服用苯磺酸氨氯地平片。请每天固定时间测量血压，并记录结果。如果出现明显头晕、心慌或下肢水肿，请及时联系医生。",
      "您好，今天没有需要服用的药物，请按时记录身体情况。",
      "我在。您想聊点什么？",
      "睡不好确实会让人心里发闷。您愿意说说是一直睡不着，还是半夜容易醒吗？如果连续好几天都影响白天精神，也记得让家人陪您问问医生。",
      "请按处方服用阿司匹林肠溶片，每次1片，每日1次。注意观察有无胃部不适、黑便等出血迹象。"
    ];
    for (const sample of samples) {
      const variants = [1, 2, 3].map((seed) =>
        varyRegeneratedAnswer(sample, "safety", "怎么用药", seed, {
          previousAnswer: sample
        })
      );
      expect(new Set(variants).size).toBe(3);
      for (const variant of variants) {
        expect(
          hasMeaningfulAnswerVariation(sample, variant)
        ).toBe(true);
        expect(variant).not.toMatch(
          /要是要是|吃药阿司匹林|得服用的药物|吃完早饭后吃|情形/
        );
      }
      let current = sample;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const next = varyRegeneratedAnswer(
          sample,
          "safety",
          "怎么用药",
          seed,
          { previousAnswer: current }
        );
        expect(
          hasMeaningfulAnswerVariation(current, next)
        ).toBe(true);
        expect(next).not.toBe(current);
        current = next;
      }
    }
  });

  it("keeps everyday companion replies varied without sounding like a template", () => {
    const original =
      "别客气。有用药或服药提醒方面的问题，可以继续问我。";
    const variants = [1, 2, 3].map((seed) =>
      varyRegeneratedAnswer(
        original,
        "quick",
        "谢谢",
        seed,
        {
          companionTone: true,
          previousAnswer: original
        }
      )
    );
    expect(new Set(variants).size).toBe(3);
    for (const variant of variants) {
      expect(
        hasMeaningfulAnswerVariation(original, variant)
      ).toBe(true);
      expect(variant).not.toMatch(
        /直接说重点|重新为您说明|简短说明/
      );
    }
  });
});
