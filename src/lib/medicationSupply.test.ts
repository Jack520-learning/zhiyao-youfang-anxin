import { describe, expect, it } from "vitest";
import type { Medication } from "../types";
import {
  findMatchingActiveMedication,
  getMedicationSupplyAlerts,
  getMedicationSupplyStatus
} from "./medicationSupply";

const baseMedication = {
  id: "med-supply",
  name: "苯磺酸氨氯地平片",
  genericName: "氨氯地平",
  ingredients: ["氨氯地平"],
  dosage: "1片",
  frequency: "每日 2 次",
  times: ["08:00", "20:00"],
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

describe("medication supply reminders", () => {
  it("reminds when the remaining doses will run out within seven days", () => {
    const status = getMedicationSupplyStatus({
      ...baseMedication,
      remainingDoses: 10
    });

    expect(status.dailyDoses).toBe(2);
    expect(status.daysRemaining).toBe(5);
    expect(status.level).toBe("soon");
    expect(status.message).toContain("只剩");
    expect(status.message).toContain("5 天");
  });

  it("marks one day or fewer as urgent and sorts urgent alerts first", () => {
    const urgent = {
      ...baseMedication,
      id: "urgent",
      remainingDoses: 2
    };
    const soon = {
      ...baseMedication,
      id: "soon",
      name: "二甲双胍片",
      remainingDoses: 10
    };

    expect(getMedicationSupplyStatus(urgent).level).toBe("urgent");
    expect(
      getMedicationSupplyAlerts([soon, urgent]).map((item) => item.medicationId)
    ).toEqual(["urgent", "soon"]);
  });

  it("does not invent a supply alert when quantity is unknown", () => {
    expect(getMedicationSupplyStatus(baseMedication).level).toBe("unknown");
    expect(getMedicationSupplyAlerts([baseMedication])).toEqual([]);
  });

  it("matches an existing active medicine only when its strength is compatible", () => {
    const fiveMg = {
      ...baseMedication,
      strength: "5mg/片",
      remainingDoses: 0
    };
    expect(
      findMatchingActiveMedication([fiveMg], {
        name: "苯磺酸氨氯地平片",
        genericName: "氨氯地平",
        strength: "5mg/片"
      })?.id
    ).toBe("med-supply");
    expect(
      findMatchingActiveMedication([fiveMg], {
        name: "苯磺酸氨氯地平片",
        genericName: "氨氯地平",
        strength: "10mg/片"
      })
    ).toBeUndefined();
    expect(
      findMatchingActiveMedication([fiveMg], {
        name: "氨氯地平口崩片",
        genericName: "氨氯地平"
      })
    ).toBeUndefined();
    expect(
      findMatchingActiveMedication(
        [{ ...fiveMg, status: "stopped" }],
        {
          name: "苯磺酸氨氯地平片",
          genericName: "氨氯地平",
          strength: "5mg/片"
        }
      )
    ).toBeUndefined();
  });
});
