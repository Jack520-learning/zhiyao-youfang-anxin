import { describe, expect, it } from "vitest";
import {
  buildMedicationActivityResponse,
  isMedicationActivityQuery,
  isMedicationScheduleQuery
} from "./medicationActivity";
import type { DoseEvent, ElderProfile, Medication } from "../types";
import { isAnswerModeCompliant } from "./assistantAnswer";

const profile: ElderProfile = {
  name: "测试老人",
  age: 72,
  conditions: [],
  allergies: [],
  timeZone: "Asia/Shanghai",
  healthProfileCompleted: true,
  healthProfilePromptSeen: true,
  visionPreference: "large",
  voiceEnabled: true
};

const medication: Medication = {
  id: "med-a",
  name: "阿司匹林肠溶片",
  genericName: "阿司匹林",
  ingredients: ["阿司匹林"],
  dosage: "1片",
  frequency: "每日 1 次",
  times: ["08:00"],
  relation: "饭后",
  instructions: "",
  startDate: "2026-11-16",
  status: "active",
  reminderEnabled: true,
  source: {
    type: "medicine-label",
    title: "测试",
    capturedAt: "2026-11-16T00:00:00.000Z",
    confirmed: true
  },
  confidence: 1,
  createdAt: "2026-11-16T00:00:00.000Z",
  updatedAt: "2026-11-16T00:00:00.000Z"
};

describe("medication activity answers", () => {
  it("recognizes today's medication-record questions", () => {
    expect(isMedicationActivityQuery("今天吃了哪些药了")).toBe(true);
    expect(isMedicationActivityQuery("今天的用药提醒正常吗")).toBe(true);
    expect(isMedicationActivityQuery("药吃没吃")).toBe(true);
    expect(isMedicationActivityQuery("吃药了没")).toBe(true);
    expect(isMedicationActivityQuery("今天怎么用药")).toBe(true);
    expect(isMedicationScheduleQuery("今天怎么用药")).toBe(true);
    expect(isMedicationScheduleQuery("今天吃了哪些药了")).toBe(false);
  });

  it("combines planned doses, confirmed records and medication names", () => {
    const event: DoseEvent = {
      id: "2026-11-16-med-a-08:00",
      medicationId: medication.id,
      scheduledAt: "2026-11-16T00:00:00.000Z",
      status: "taken",
      updatedAt: "2026-11-16T00:06:00.000Z"
    };
    const response = buildMedicationActivityResponse(
      "今天吃了哪些药了",
      [medication],
      [event],
      profile,
      new Date("2026-11-16T04:00:00.000Z")
    );
    expect(response.message).toContain("阿司匹林肠溶片");
    expect(response.message).toContain("已经确认了 1 次");
    expect(response.message.match(/计划 08:00/g)?.length).toBe(1);
    expect(response.message).not.toContain("公开资料");
    expect(response.groundingOnly).toBe(true);
  });

  it("turns today's how-to-use question into a real medication schedule", () => {
    const now = new Date("2026-11-16T04:00:00.000Z");
    const response = buildMedicationActivityResponse(
      "今天怎么用药",
      [medication],
      [],
      profile,
      now,
      "safety"
    );
    expect(response.message).toContain("阿司匹林肠溶片");
    expect(response.message).toContain("每次1片");
    expect(response.message).toContain("每日 1 次");
    expect(response.message).toContain("08:00");
    expect(response.message).toContain("饭后吃");
    expect(response.message).not.toContain("固定用药窗口");
    expect(response.message).not.toContain("已确认服用 0 个");
    expect(
      isAnswerModeCompliant(response.message, "safety")
    ).toBe(true);
  });

  it("uses the selected answer mode for daily medication records", () => {
    const now = new Date("2026-11-16T04:00:00.000Z");
    const quick = buildMedicationActivityResponse(
      "今天吃了哪些药了",
      [medication],
      [],
      profile,
      now,
      "quick"
    );
    const safety = buildMedicationActivityResponse(
      "今天吃了哪些药了",
      [medication],
      [],
      profile,
      now,
      "safety"
    );
    const detailed = buildMedicationActivityResponse(
      "今天吃了哪些药了",
      [medication],
      [],
      profile,
      now,
      "detailed"
    );
    expect(isAnswerModeCompliant(quick.message, "quick")).toBe(true);
    expect(isAnswerModeCompliant(safety.message, "safety")).toBe(true);
    expect(isAnswerModeCompliant(detailed.message, "detailed")).toBe(true);
    expect(quick.message).not.toMatch(/^#{2,6}\s/m);
    expect(safety.message).not.toMatch(/^#{2,6}\s/m);
    expect(detailed.message).not.toMatch(/^#{2,6}\s/m);
    expect(quick.message.length).toBeLessThan(
      safety.message.length
    );
    expect(safety.message.length).toBeLessThan(
      detailed.message.length
    );
    for (const mode of ["quick", "safety", "detailed"] as const) {
      const schedule = buildMedicationActivityResponse(
        "今天怎么用药",
        [medication],
        [],
        profile,
        now,
        mode
      );
      expect(
        isAnswerModeCompliant(schedule.message, mode)
      ).toBe(true);
    }
  });
});
