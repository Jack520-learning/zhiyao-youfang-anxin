import { describe, expect, it } from "vitest";
import { herbs } from "../catalog/herbs";
import { buildHerbChatResponse } from "./herbAnswers";
import { isKnowledgeGap } from "./knowledgeLookup";
import { isAnswerModeCompliant } from "./assistantAnswer";

const herb = herbs.find((item) => item.name === "蒲公英")!;
const profile = {
  name: "测试老人",
  age: 72,
  conditions: [],
  allergies: [],
  timeZone: "Asia/Shanghai",
  healthProfileCompleted: true,
  healthProfilePromptSeen: true,
  visionPreference: "large" as const,
  voiceEnabled: true
};

describe("Chinese herb chat answers", () => {
  it("answers a traditional-use follow-up from the herb record", () => {
    const response = buildHerbChatResponse(
      herb,
      "蒲公英的传统功用是什么？",
      [],
      profile
    );
    expect(response.message).toContain("清热解毒");
    expect(response.message).toContain("消肿散结");
    expect(response.conversationOnly).toBe(true);
    expect(isKnowledgeGap(response)).toBe(false);
  });

  it("does not produce a generic unavailable-answer fallback", () => {
    const response = buildHerbChatResponse(
      herb,
      "蒲公英使用前要注意哪些安全事项？",
      [],
      profile
    );
    expect(response.message).not.toContain("这个问题目前无法准确回答");
    expect(response.message).toContain("未经医生或药师核对");
    expect(response.message).not.toContain("安全提醒：");
  });

  it("answers a drug-interaction follow-up instead of repeating traditional use", () => {
    const response = buildHerbChatResponse(
      herb,
      "蒲公英 这种中药材和我现在吃的西药有冲突吗？",
      [],
      profile
    );
    expect(response.message).toContain("中西药");
    expect(response.message).toContain("医生或药师");
    expect(response.message).not.toContain("传统功用：清热解毒");
  });

  it("implements quick, safety and detailed modes instead of returning the same answer", () => {
    const quick = buildHerbChatResponse(
      herb,
      "蒲公英的传统功用是什么？",
      [],
      profile,
      "quick"
    );
    const safety = buildHerbChatResponse(
      herb,
      "蒲公英的传统功用是什么？",
      [],
      profile,
      "safety"
    );
    const detailed = buildHerbChatResponse(
      herb,
      "蒲公英的传统功用是什么？",
      [],
      profile,
      "detailed"
    );
    expect(isAnswerModeCompliant(quick.message, "quick")).toBe(true);
    expect(isAnswerModeCompliant(safety.message, "safety")).toBe(true);
    expect(isAnswerModeCompliant(detailed.message, "detailed")).toBe(true);
    expect(quick.message).not.toMatch(/^#{2,6}\s/m);
    expect(safety.message).not.toMatch(/^#{2,6}\s/m);
    expect(detailed.message).not.toMatch(/^#{2,6}\s/m);
    expect(detailed.message).not.toContain("原因与判断依据");
    expect(detailed.message).toContain("药师");
    expect(quick.message.length).toBeLessThan(safety.message.length);
    expect(safety.message.length).toBeLessThan(detailed.message.length);
  });
});
