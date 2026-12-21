import { describe, expect, it } from "vitest";
import {
  buildGeneralKnowledgeResponse,
  GENERAL_KNOWLEDGE_NOTICE,
  isHealthAdjacentQuestion,
  isGeneralKnowledgeQuestion,
  withGeneralKnowledgeNotice
} from "./generalKnowledge";
import { isAnswerModeCompliant } from "./assistantAnswer";

describe("general knowledge questions", () => {
  it("recognizes non-health knowledge questions", () => {
    expect(isGeneralKnowledgeQuestion("为什么天空是蓝色的")).toBe(true);
    expect(isGeneralKnowledgeQuestion("一公里等于多少米")).toBe(true);
    expect(
      isGeneralKnowledgeQuestion(
        "用吹风机的吹风机吹吹风机，吹风机，会被吹风机的吹风机给吹毁吗？"
      )
    ).toBe(true);
  });

  it("does not classify assistant capability questions as unrelated knowledge", () => {
    expect(isGeneralKnowledgeQuestion("你能干什么")).toBe(false);
  });

  it("keeps health questions in the medical flow", () => {
    expect(isGeneralKnowledgeQuestion("阿司匹林怎么吃")).toBe(false);
    expect(
      isGeneralKnowledgeQuestion(
        "益心酮分散片每次应该吃多少？"
      )
    ).toBe(false);
    expect(
      isGeneralKnowledgeQuestion(
        "益心酮分散片一天吃几次？"
      )
    ).toBe(false);
    expect(isGeneralKnowledgeQuestion("高血压该注意什么")).toBe(false);
    expect(
      isGeneralKnowledgeQuestion("现在现在能喝酒吗？")
    ).toBe(false);
    expect(
      isGeneralKnowledgeQuestion("今日页面有什么功能？")
    ).toBe(false);
    expect(
      isGeneralKnowledgeQuestion("这个页面有什么功能？")
    ).toBe(false);
    expect(
      isGeneralKnowledgeQuestion("枸杞子、葛根、黄芪，还有菟丝子分别是什么作用？")
    ).toBe(false);
  });

  it("never applies the off-topic notice when a skill is explicitly selected", () => {
    expect(isGeneralKnowledgeQuestion("为什么天空是蓝色的", true)).toBe(false);
  });

  it("keeps identity and greeting chat out of the off-topic notice flow", () => {
    expect(isGeneralKnowledgeQuestion("你是谁")).toBe(false);
    expect(isGeneralKnowledgeQuestion("你好，今天过得怎么样")).toBe(false);
  });

  it("allows science questions that mention everyday objects", () => {
    expect(isGeneralKnowledgeQuestion("太阳为什么东升西落")).toBe(true);
  });

  it("adds an off-topic health notice before the answer", () => {
    expect(withGeneralKnowledgeNotice("天空呈现蓝色与光散射有关。")).toBe(
      `> ${GENERAL_KNOWLEDGE_NOTICE}\n\n天空呈现蓝色与光散射有关。`
    );
  });

  it("recognizes health-adjacent questions without treating them as unrelated", () => {
    expect(
      isHealthAdjacentQuestion("晚上喝茶会影响睡眠吗？")
    ).toBe(true);
    expect(
      isHealthAdjacentQuestion("Do coffee and sleep affect my health?")
    ).toBe(true);
    expect(
      isHealthAdjacentQuestion("커피가 수면에 영향을 주나요?")
    ).toBe(true);
    expect(
      isHealthAdjacentQuestion("一公里等于多少米？")
    ).toBe(false);
  });

  it("builds distinct fallback shapes for all three answer modes", () => {
    const quick = buildGeneralKnowledgeResponse("为什么天空是蓝色的", "quick");
    const safety = buildGeneralKnowledgeResponse("为什么天空是蓝色的", "safety");
    const detailed = buildGeneralKnowledgeResponse(
      "为什么天空是蓝色的",
      "detailed"
    );
    expect(isAnswerModeCompliant(quick.message, "quick")).toBe(true);
    expect(isAnswerModeCompliant(safety.message, "safety")).toBe(true);
    expect(isAnswerModeCompliant(detailed.message, "detailed")).toBe(true);
  });
});
