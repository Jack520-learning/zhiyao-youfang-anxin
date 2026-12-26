import { describe, expect, it } from "vitest";
import {
  dateKey,
  formatTimeZoneLabel,
  getDueReminderDose,
  getNextDose,
  scheduledDateTime
} from "./time";
import type { Medication } from "../types";

describe("elder timezone calculations", () => {
  it("uses a Chinese label for the timezone shown in the interface", () => {
    expect(formatTimeZoneLabel("Asia/Shanghai")).toBe(
      "中国标准时间（上海）"
    );
    expect(formatTimeZoneLabel("Custom/Zone")).toBe("本地时区");
  });

  it("keeps the elder's local date when the device timezone differs", () => {
    expect(
      dateKey(new Date("2026-11-15T01:00:00.000Z"), "America/New_York")
    ).toBe("2026-11-14");
  });

  it("converts a scheduled wall-clock time using the elder's timezone", () => {
    expect(
      scheduledDateTime(
        "08:00",
        new Date("2026-11-15T00:00:00.000Z"),
        "Asia/Shanghai"
      ).toISOString()
    ).toBe("2026-11-15T00:00:00.000Z");
  });

  it("keeps an overdue unconfirmed dose ahead of a later pending dose", () => {
    const medication = {
      id: "medication-am",
      name: "苯磺酸氨氯地平片",
      genericName: "氨氯地平",
      ingredients: ["氨氯地平"],
      dosage: "1片",
      frequency: "每日两次",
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

    const nextDose = getNextDose(
      [medication],
      [],
      new Date("2026-12-14T10:00:00.000Z"),
      "Asia/Shanghai"
    );

    expect(nextDose?.scheduledAt).toBe("2026-12-14T00:00:00.000Z");
  });

  it("shows the dose that has just become due instead of blocking on an older overdue dose", () => {
    const baseMedication = {
      genericName: "",
      ingredients: [],
      dosage: "1片",
      frequency: "每日 1 次",
      relation: "随餐",
      instructions: "",
      startDate: "2026-01-01",
      status: "active" as const,
      reminderEnabled: true,
      source: {
        type: "prescription" as const,
        title: "已确认处方",
        capturedAt: "2026-01-01T00:00:00.000Z",
        confirmed: true
      },
      confidence: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    };
    const medications = [
      {
        ...baseMedication,
        id: "medication-morning",
        name: "苯磺酸氨氯地平片",
        times: ["08:00"]
      },
      {
        ...baseMedication,
        id: "medication-lunch",
        name: "维生素D滴剂",
        times: ["17:30"]
      }
    ] satisfies Medication[];

    const dueDose = getDueReminderDose(
      medications,
      [],
      new Date("2026-12-22T17:30:00+08:00"),
      "Asia/Shanghai"
    );

    expect(dueDose?.medication.name).toBe("维生素D滴剂");
    expect(dueDose?.scheduledAt).toBe(
      "2026-12-22T09:30:00.000Z"
    );
  });
});
