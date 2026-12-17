import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../types";
import { buildWelcomeRecommendations } from "./welcomeRecommendations";

describe("dynamic welcome recommendations", () => {
  it("uses the actual current medicines instead of fixed examples", () => {
    const questions = buildWelcomeRecommendations({
      activeMedicationNames: ["氨氯地平片", "阿托伐他汀钙片"],
      locale: "zh-CN"
    });

    expect(questions[0]).toBe("氨氯地平片怎么吃？今天要注意什么？");
    expect(questions[1]).toBe("氨氯地平片和阿托伐他汀钙片能一起吃吗？");
    expect(questions.join(" ")).not.toContain("华法林");
  });

  it("prioritizes low supply, unconfirmed doses and health profile facts", () => {
    const questions = buildWelcomeRecommendations({
      activeMedicationNames: ["氨氯地平片"],
      lowSupplyMedicationName: "氨氯地平片",
      unconfirmedMedicationName: "阿司匹林肠溶片",
      allergies: ["青霉素"],
      conditions: ["高血压"],
      locale: "zh-CN"
    });

    expect(questions[0]).toBe("氨氯地平片快吃完了，什么时候去开药？");
    expect(questions[1]).toBe("今天阿司匹林肠溶片还没确认，现在该怎么处理？");
    expect(questions).toContain("我对青霉素过敏，现在用药要注意什么？");
    expect(questions).toContain("有高血压时，现在这些药要注意什么？");
  });

  it("does not recommend recording medicine when none are active", () => {
    const questions = buildWelcomeRecommendations({
      activeMedicationNames: [],
      locale: "zh-CN"
    });

    expect(questions[0]).toBe("拍一张药盒照片，帮我录入正在吃的药");
    expect(questions[1]).toBe("怎么录入我现在正在吃的药？");
    expect(questions.join(" ")).not.toContain("氨氯地平");
  });

  it("skips questions already asked in the active conversation", () => {
    const asked: ChatMessage = {
      id: "asked",
      role: "user",
      content: "氨氯地平片怎么吃？今天要注意什么？",
      createdAt: "2026-12-17T08:00:00.000Z"
    };
    const questions = buildWelcomeRecommendations({
      activeMedicationNames: ["氨氯地平片"],
      history: [asked],
      locale: "zh-CN"
    });

    expect(questions).not.toContain("氨氯地平片怎么吃？今天要注意什么？");
    expect(questions.length).toBeGreaterThan(0);
  });
});
