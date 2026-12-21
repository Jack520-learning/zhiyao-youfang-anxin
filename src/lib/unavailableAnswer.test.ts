import { describe, expect, it } from "vitest";
import {
  analyzeUnavailableQuestion,
  buildUnavailableAnswer
} from "./unavailableAnswer";
import { isAnswerModeCompliant } from "./assistantAnswer";

describe("unavailable answer fallback", () => {
  it("explains why a medication reference cannot be resolved", () => {
    const answer = buildUnavailableAnswer("这种复方药怎么用");
    expect(answer).not.toContain("这个问题目前无法准确回答");
    expect(answer).toContain("具体药名");
    expect(answer).toContain("规格");
    expect(answer).toContain("帮我识别药盒照片");
  });

  it("asks for symptom details and keeps emergency guidance", () => {
    const answer = buildUnavailableAnswer("最近总是头晕");
    expect(answer).toContain("您提到头晕");
    expect(answer).toContain("什么时候开始");
    expect(answer).toContain("120");
  });

  it("identifies an unspecified voice switch instead of changing settings blindly", () => {
    const analysis = analyzeUnavailableQuestion("换个音色");
    expect(analysis.domain).toBe("operation");
    expect(analysis.heading).toContain("朗读音色");
    expect(analysis.missing.join("")).toContain("温和女声");
    expect(analysis.boundary).toContain("不会直接改动");
    expect(analysis.domain).not.toBe("medical");
  });

  it("explains a public knowledge gap for the exact question", () => {
    const answer = buildUnavailableAnswer(
      "为什么天空是蓝色的",
      "safety",
      { sourceChecked: "public" }
    );
    expect(answer).toContain("为什么天空是蓝色的");
    expect(answer).toContain("公开资料检索");
    expect(answer).not.toContain("### 具体原因");
    expect(answer).not.toContain("### 请补充");
    expect(answer).toContain("现有检索结果不足以支持确定答案");
    expect(answer).not.toContain("风险等级");
    expect(answer).not.toContain("这个问题目前无法准确回答");
  });

  it("asks naturally when an unclear general utterance is not a medical question", () => {
    const answer = buildUnavailableAnswer("那个就是");
    expect(answer).toContain("我听到“那个就是”了");
    expect(answer).not.toContain("暂时还不能准确回答");
    expect(answer).not.toContain("缺少具体对象");
    expect(answer).toContain("您可以直接说是想问药");
  });

  it("includes real current medications and the missing interaction fields", () => {
    const answer = buildUnavailableAnswer(
      "这个药和另一种药有相互作用吗",
      "safety",
      {
        currentMedicationNames: ["阿司匹林肠溶片", "华法林钠片"]
      }
    );
    expect(answer).toContain("阿司匹林肠溶片");
    expect(answer).toContain("华法林钠片");
    expect(answer).toContain("完整药名、规格和实际剂量");
    expect(answer).not.toContain("这个问题目前无法准确回答");
  });

  it("keeps all answer modes compliant while remaining specific", () => {
    for (const mode of ["quick", "safety", "detailed"] as const) {
      const answer = buildUnavailableAnswer(
        "帮我导出不存在的数据",
        mode
      );
      expect(isAnswerModeCompliant(answer, mode)).toBe(true);
      expect(answer).not.toMatch(/^#{2,3}\s/m);
    }
  });
});
