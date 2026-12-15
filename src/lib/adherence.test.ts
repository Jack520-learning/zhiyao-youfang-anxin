import { describe, expect, it } from "vitest";
import type { DoseEvent, Medication } from "../types";
import { getTodayDoses } from "./time";
import { buildAdherenceReport } from "./adherence";

const DAY_MS = 24 * 60 * 60 * 1000;

const medication = {
  id: "med-adherence",
  name: "苯磺酸氨氯地平片",
  genericName: "氨氯地平",
  ingredients: ["氨氯地平"],
  dosage: "1片",
  frequency: "每日 3 次",
  times: ["08:00", "12:00", "18:00"],
  relation: "饭后",
  instructions: "",
  startDate: "2026-01-01",
  status: "active",
  reminderEnabled: true,
  source: {
    type: "prescription",
    title: "已确认处方",
    capturedAt: "2026-01-01T00:00:00.000Z",
    confirmed: true
  },
  confidence: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z"
} satisfies Medication;

describe("medication adherence", () => {
  it("builds the weekly family sentence and missed dose records", () => {
    const now = new Date("2026-12-20T12:30:00.000Z");
    const scheduled = Array.from({ length: 7 }, (_, index) =>
      getTodayDoses(
        [medication],
        [],
        new Date(now.getTime() - (6 - index) * DAY_MS),
        "Asia/Shanghai"
      )
    ).flat();
    const doseEvents: DoseEvent[] = scheduled.map((dose, index) => ({
      id: dose.doseId,
      medicationId: medication.id,
      scheduledAt: dose.scheduledAt,
      status: index < 19 ? "taken" : "skipped",
      updatedAt: new Date(
        new Date(dose.scheduledAt).getTime() + 10 * 60_000
      ).toISOString()
    }));

    const report = buildAdherenceReport(
      [medication],
      doseEvents,
      { now, timeZone: "Asia/Shanghai" }
    );

    expect(report.dueDoses).toBe(21);
    expect(report.taken).toBe(19);
    expect(report.onTime).toBe(19);
    expect(report.missed).toBe(2);
    expect(report.onTimeRate).toBe(90);
    expect(report.weeklySentence).toBe(
      "这周该吃 21 次，吃了 19 次，明确漏服 2 次，按时率 90%。"
    );
    expect(report.missedRecords).toHaveLength(2);
  });

  it("counts a late dose as taken but not on time", () => {
    const now = new Date("2026-12-20T12:30:00.000Z");
    const dose = getTodayDoses(
      [medication],
      [],
      now,
      "Asia/Shanghai"
    )[0];
    const report = buildAdherenceReport(
      [medication],
      [
        {
          id: dose.doseId,
          medicationId: medication.id,
          scheduledAt: dose.scheduledAt,
          status: "taken",
          updatedAt: new Date(
            new Date(dose.scheduledAt).getTime() + 60 * 60_000
          ).toISOString()
        }
      ],
      { now, timeZone: "Asia/Shanghai" }
    );

    expect(report.taken).toBe(1);
    expect(report.onTime).toBe(0);
    expect(report.late).toBe(1);
    expect(report.onTimeRate).toBe(0);
  });

  it("does not count an unclicked dose as an explicit missed dose", () => {
    const now = new Date("2026-12-20T12:30:00.000Z");
    const report = buildAdherenceReport(
      [medication],
      [],
      { now, timeZone: "Asia/Shanghai" }
    );

    expect(report.unconfirmed).toBeGreaterThan(0);
    expect(report.missed).toBe(0);
    expect(report.missedRecords).toEqual([]);
  });
});
