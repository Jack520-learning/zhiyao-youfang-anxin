import { describe, expect, it } from "vitest";
import type { AssistantResponse, ElderProfile } from "../types";
import {
  applyHealthProfileContext,
  buildHealthProfileAnswer,
  healthProfileCautions,
  healthProfileEntries,
  healthProfileSignature,
  healthProfileSummaryText,
  isHealthProfileQuery
} from "./healthProfileContext";

const baseProfile: ElderProfile = {
  name: "测试老人",
  age: 76,
  conditions: ["高血压", "心脏病"],
  allergies: ["猫毛", "牛奶"],
  timeZone: "Asia/Shanghai",
  healthProfileCompleted: true,
  healthProfilePromptSeen: true,
  visionPreference: "standard",
  voiceEnabled: true,
  sex: "female",
  heightCm: 166,
  weightKg: 63,
  kidneyFunction: "severe",
  liverFunction: "impaired",
  swallowingDifficulty: true,
  alcoholUse: "occasional",
  medicalRecordSummary: "高血压病史十年，规律服药"
};

function response(message: string): AssistantResponse {
  return {
    message,
    riskCheck: {
      id: "risk-1",
      level: "low",
      title: "核对",
      summary: message,
      nextStep: "按说明服用",
      reasons: [],
      sourceIds: [],
      involvedMedicationIds: [],
      medicationSnapshot: [],
      createdAt: new Date().toISOString()
    },
    stages: [],
    mode: "rules"
  };
}

describe("health profile context", () => {
  it("collects every filled health field", () => {
    const summary = healthProfileSummaryText(baseProfile);
    expect(summary).toContain("性别：女");
    expect(summary).toContain("年龄：76岁");
    expect(summary).toContain("身高：166cm");
    expect(summary).toContain("体重：63kg");
    expect(summary).toContain("肾功能：重度异常");
    expect(summary).toContain("肝功能：存在异常");
    expect(summary).toContain("吞咽情况：有吞咽困难");
    expect(summary).toContain("饮酒情况：偶尔饮酒");
    expect(summary).toContain("高血压");
    expect(summary).toContain("猫毛");
  });

  it("changes the health signature only for medication-relevant fields", () => {
    const original = healthProfileSignature(baseProfile);
    expect(
      healthProfileSignature({
        ...baseProfile,
        name: "另一个称呼",
        timeZone: "UTC",
        voiceEnabled: false
      })
    ).toBe(original);
    expect(
      healthProfileSignature({
        ...baseProfile,
        kidneyFunction: "moderate"
      })
    ).not.toBe(original);
    expect(
      healthProfileSignature({
        ...baseProfile,
        medicalRecordSummary: "近期新增出院记录"
      })
    ).not.toBe(original);
  });

  it("turns abnormal health fields into safety cautions", () => {
    const cautions = healthProfileCautions(baseProfile).join("\n");
    expect(cautions).toContain("肾功能");
    expect(cautions).toContain("肝功能");
    expect(cautions).toContain("吞咽药片有困难");
    expect(cautions).toContain("喝酒");
    expect(cautions).not.toContain("健康资料记录");
    expect(cautions).not.toContain("：");
  });

  it("adds only the related health cautions in natural language", () => {
    const result = applyHealthProfileContext(
      response("请按医嘱服用这个药。"),
      baseProfile,
      { query: "阿司匹林肠溶片怎么吃" }
    );
    expect(result.message).toContain("吞咽药片有困难");
    expect(result.message).toContain("您平时偶尔会喝酒");
    expect(result.message).not.toContain("这次也参考了您健康资料");
    expect(result.message).not.toContain("健康资料记录");
    expect(result.message).not.toContain("性别女");
    expect(result.message).not.toContain("身高166cm");
    expect(result.riskCheck.reasons?.[0]).toContain("健康资料");
  });

  it("does not attach unrelated health cautions to a general medication review question", () => {
    const original = response(
      "想核对现在吃的药，可以到“用药”页查看完整清单。"
    );
    const result = applyHealthProfileContext(
      original,
      baseProfile,
      { query: "怎么核对我现在吃的药？" }
    );
    expect(result.message).toBe(original.message);
    expect(result.message).not.toContain("吞咽药片有困难");
    expect(result.message).not.toContain("您平时偶尔会喝酒");
  });

  it("recognizes a caution already expressed in another way instead of appending it again", () => {
    const original = response(
      "您吞咽有些困难，缓释片和肠溶片先别自己掰开压碎，换药前问问医生或药师。您平时偶尔会喝酒，服药期间先别喝，具体先问医生或药师。"
    );
    const result = applyHealthProfileContext(
      original,
      baseProfile,
      { query: "阿司匹林肠溶片怎么吃" }
    );
    expect(result.message).toBe(original.message);
    expect(
      result.message.match(/吞咽/g)?.length
    ).toBe(1);
  });

  it("mentions kidney risk naturally when the question calls for it", () => {
    const result = applyHealthProfileContext(
      response("布洛芬这类药需要先核对是否适合。"),
      baseProfile,
      { query: "肾功能不好能吃布洛芬吗" }
    );
    expect(result.message).toContain("您肾功能重度异常");
    expect(result.message).not.toContain("健康资料记录");
  });

  it("keeps quick answers concise while still recording the profile basis", () => {
    const result = applyHealthProfileContext(
      response("请按医嘱服用这个药。"),
      baseProfile,
      {
        query: "阿司匹林肠溶片怎么吃",
        answerMode: "quick"
      }
    );
    expect(result.message).toBe("请按医嘱服用这个药。");
    expect(result.riskCheck.reasons?.[0]).toContain(
      "健康资料"
    );
  });

  it("recognizes questions about the elder's own health profile", () => {
    expect(isHealthProfileQuery("我的健康资料有哪些")).toBe(true);
    expect(isHealthProfileQuery("我对什么过敏")).toBe(true);
    expect(isHealthProfileQuery("我有啥慢病")).toBe(true);
    expect(isHealthProfileQuery("阿司匹林怎么吃")).toBe(false);
    expect(isHealthProfileQuery("我的肾功能不好能吃布洛芬吗")).toBe(false);
    expect(
      isHealthProfileQuery(
        "怎么修改档案里的用药信息？"
      )
    ).toBe(false);
  });

  it("answers a profile question with every filled field and warns about missing ones", () => {
    const answer = buildHealthProfileAnswer(baseProfile);
    expect(answer.message).toContain("性别女");
    expect(answer.message).toContain("肾功能重度异常");
    expect(answer.message).toContain("肝功能存在异常");
    expect(answer.message).toContain("吞咽情况有吞咽困难");
    expect(answer.message).toContain("饮酒情况偶尔饮酒");
    expect(answer.message).toContain("身高166cm");
    expect(answer.message).toContain("体重63kg");
    expect(answer.message).toContain("过敏史猫毛、牛奶");
    expect(answer.message).toContain("病历摘要");
  });

  it("keeps plain answers when extra health fields are not filled", () => {
    const plain: ElderProfile = {
      ...baseProfile,
      sex: undefined,
      heightCm: undefined,
      weightKg: undefined,
      kidneyFunction: undefined,
      liverFunction: undefined,
      swallowingDifficulty: undefined,
      alcoholUse: undefined,
      medicalRecordSummary: undefined
    };
    const original = response("请按医嘱服用这个药。");
    expect(
      applyHealthProfileContext(original, plain, {
        query: "阿司匹林怎么吃"
      })
    ).toEqual(original);
    expect(healthProfileEntries(plain).length).toBeGreaterThan(0);
  });
});
