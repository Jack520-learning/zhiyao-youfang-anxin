import { describe, expect, it } from "vitest";
import {
  buildSkillResponse,
  isSkillAnswerCompliant,
  shouldUseMultiDrugReviewAutomatically
} from "./skillResponses";
import { isAnswerModeCompliant } from "./assistantAnswer";
import type { ElderProfile, Medication } from "../types";

const profile: ElderProfile = {
  name: "王阿姨",
  age: 72,
  conditions: ["高血压"],
  allergies: [],
  timeZone: "Asia/Shanghai",
  healthProfileCompleted: true,
  healthProfilePromptSeen: true,
  visionPreference: "large",
  voiceEnabled: true
};

const medications: Medication[] = [
  {
    id: "med-warfarin",
    name: "华法林钠片",
    genericName: "华法林",
    ingredients: ["华法林"],
    dosage: "1片",
    strength: "2.5mg",
    frequency: "每日一次",
    times: ["20:00"],
    relation: "饭后",
    instructions: "按处方服用",
    startDate: "2026-01-01",
    status: "active",
    reminderEnabled: true,
    source: {
      type: "prescription",
      title: "处方",
      capturedAt: "2026-01-01T00:00:00.000Z",
      confirmed: true
    },
    confidence: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  }
];

const context = {
  profile,
  medications,
  currentMedicationNames: ["华法林钠片"],
  answerMode: "safety" as const
};

describe("skill-specific responses", () => {
  it("keeps all three answer modes structurally distinct", () => {
    const quick = buildSkillResponse("catalog", "布洛芬颗粒介绍", {
      ...context,
      answerMode: "quick"
    });
    const safety = buildSkillResponse("catalog", "布洛芬颗粒介绍", {
      ...context,
      answerMode: "safety"
    });
    const detailed = buildSkillResponse("catalog", "布洛芬颗粒介绍", {
      ...context,
      answerMode: "detailed"
    });
    expect(isAnswerModeCompliant(quick?.message || "", "quick")).toBe(true);
    expect(isAnswerModeCompliant(safety?.message || "", "safety")).toBe(true);
    expect(isAnswerModeCompliant(detailed?.message || "", "detailed")).toBe(
      true
    );
  });

  it("keeps herb and multi-drug skills compliant with the selected mode", () => {
    for (const answerMode of ["quick", "safety", "detailed"] as const) {
      const herb = buildSkillResponse(
        "herbs",
        "枸杞子、葛根、黄芪，还有菟丝子分别是什么作用？",
        { ...context, answerMode }
      );
      const multiDrug = buildSkillResponse(
        "multi-drug",
        "阿司匹林肠溶片能不能和华法林一起吃",
        { ...context, answerMode }
      );
      expect(isAnswerModeCompliant(herb?.message || "", answerMode)).toBe(true);
      expect(isAnswerModeCompliant(multiDrug?.message || "", answerMode)).toBe(
        true
      );
    }
  });

  it("keeps drug encyclopedia questions on the matched medicine", () => {
    const response = buildSkillResponse("catalog", "布洛芬颗粒介绍", context);
    expect(response?.message).toContain("布洛芬颗粒");
    expect(response?.message).not.toMatch(/^#{2,6}\s/m);
    expect(response?.message).not.toContain("已匹配：");
    expect(response?.message).not.toContain("结论：");
    expect(response?.message).not.toContain("本次答复的安全要点");
    expect(response?.message).not.toContain("常见规格为常见");
    expect(response?.message).not.toContain("。。");
    expect(
      isSkillAnswerCompliant("catalog", response?.message || "", response?.message || "")
    ).toBe(true);
  });

  it("uses herb identification instead of the generic safety template", () => {
    const response = buildSkillResponse("herbs", "黄芪有什么传统用途", context);
    expect(response?.message).toContain("黄芪");
    expect(response?.message).not.toMatch(/^#{2,6}\s/m);
    expect(response?.message).toContain("传统作用");
    expect(response?.message).not.toContain("本次答复的安全要点");
  });

  it("answers every named herb separately without an off-topic notice", () => {
    const question = "枸杞子、葛根、黄芪，还有菟丝子分别是什么作用？";
    const response = buildSkillResponse("herbs", question, context);
    if (!response) throw new Error("没有生成中药材回答");
    expect(response?.message).not.toMatch(/^#{2,6}\s/m);
    for (const name of ["枸杞子", "葛根", "黄芪", "菟丝子"]) {
      expect(response?.message).toContain(name);
    }
    const positions = ["枸杞子", "葛根", "黄芪", "菟丝子"].map((name) =>
      response.message.indexOf(name)
    );
    expect(positions).toEqual([...positions].sort((left, right) => left - right));
    expect(response?.message).not.toContain("这个问题与健康用药无关");
    expect(
      isSkillAnswerCompliant(
        "herbs",
        response?.message || "",
        response?.message || ""
      )
    ).toBe(true);
  });

  it("builds a real multi-drug reconciliation from the current list and question", () => {
    const response = buildSkillResponse(
      "multi-drug",
      "阿司匹林肠溶片能不能和华法林一起吃",
      context
    );
    expect(response?.message).toContain("相互作用");
    expect(response?.message).not.toContain("已逐项核对");
    expect(response?.message).not.toContain("多药对账");
    expect(response?.message).toContain("阿司匹林肠溶片");
    expect(response?.message).toContain("华法林钠片");
    expect(response?.riskCheck.level).toBe("high");
    expect(isSkillAnswerCompliant("multi-drug", response?.message || "", response?.message || "")).toBe(
      true
    );
  });

  it("answers how-to, duplicate and interaction questions differently from real data", () => {
    const reviewContext = {
      ...context,
      currentMedicationNames: [
        "华法林钠片",
        "阿司匹林肠溶片"
      ]
    };
    const howTo = buildSkillResponse(
      "multi-drug",
      "怎么核对我现在吃的药？",
      reviewContext
    );
    const duplicates = buildSkillResponse(
      "multi-drug",
      "核对我现在吃的药有没有重复成分",
      reviewContext
    );
    const interactions = buildSkillResponse(
      "multi-drug",
      "核对我现在吃的药有没有相互作用",
      reviewContext
    );
    const overall = buildSkillResponse(
      "multi-drug",
      "核对我现在吃的药有没有重复成分或相互作用",
      reviewContext
    );

    expect(howTo?.message).toContain("用药”页");
    expect(howTo?.message).toContain("问药识药");
    expect(howTo?.message).not.toContain("出血风险明显增加");

    expect(duplicates?.message).toContain("重复成分");
    expect(duplicates?.message).toContain("暂时没发现");
    expect(duplicates?.message).not.toContain("出血风险明显增加");

    expect(interactions?.message).toContain("出血风险明显增加");
    expect(interactions?.message).toContain("华法林钠片");
    expect(interactions?.message).toContain("阿司匹林肠溶片");
    expect(interactions?.message).not.toContain("重复成分或同类药重复");

    expect(overall?.message).toContain("出血风险明显增加");
    expect(overall?.message).not.toContain("用药”页");
    expect(
      new Set([
        howTo?.message,
        duplicates?.message,
        interactions?.message,
        overall?.message
      ]).size
    ).toBe(4);
    expect(
      isSkillAnswerCompliant(
        "multi-drug",
        "想核对可以先打开“用药”页看完整清单，再到“问药识药”里继续问。",
        howTo?.message || ""
      )
    ).toBe(true);
    expect(
      isSkillAnswerCompliant(
        "multi-drug",
        "华法林和阿司匹林出血风险明显增加。",
        howTo?.message || ""
      )
    ).toBe(false);
    expect(
      isSkillAnswerCompliant(
        "multi-drug",
        "我查了相互作用，华法林和阿司匹林不能一起吃。",
        duplicates?.message || ""
      )
    ).toBe(false);
  });

  it("routes capability and conflict questions to the real multi-drug review", () => {
    for (const question of [
      "怎么核对我现在吃的药？",
      "怎么判断药物之间有没有冲突？",
      "查看这几种药的相互作用",
      "核对我现在吃的药有没有重复成分或相互作用",
      "How do I review the medicines I take now?",
      "How can I check whether medicines conflict?",
      "View interactions among these medicines",
      "지금 먹는 약은 어떻게 확인하나요?",
      "약 사이에 충돌이 있는지 어떻게 확인하나요?"
    ]) {
      expect(
        shouldUseMultiDrugReviewAutomatically(question)
      ).toBe(true);
    }
    expect(
      shouldUseMultiDrugReviewAutomatically(
        "布洛芬的副作用有哪些"
      )
    ).toBe(false);
    expect(
      shouldUseMultiDrugReviewAutomatically(
        "今天这些药怎么安排？"
      )
    ).toBe(false);
  });

  it("rejects an answer that ignores the selected multi-drug skill", () => {
    expect(
      isSkillAnswerCompliant(
        "multi-drug",
        "## 日常注意事项的安全要点\n\n请多休息。",
        "当前用药安全核对结果"
      )
    ).toBe(false);
  });
});
