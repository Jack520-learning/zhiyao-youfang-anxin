import { afterEach, describe, expect, it } from "vitest";
import {
  configureLanguage
} from "./i18n";
import {
  createRefillAlert,
  findPendingRefillAlert,
  formatRefillAlertCopy
} from "./refill";
import type { MedicationSupplyStatus } from "./medicationSupply";

const supply: MedicationSupplyStatus = {
  medicationId: "med-amlodipine",
  medicationName: "苯磺酸氨氯地平片",
  remainingDoses: 3,
  dailyDoses: 1,
  daysRemaining: 3,
  thresholdDays: 7,
  level: "soon",
  message: "只剩 3 次"
};

afterEach(() => {
  configureLanguage("zh-CN", "mandarin", "");
});

describe("refill requests", () => {
  it("creates a structured alert and avoids duplicate open requests", () => {
    const alert = createRefillAlert({
      id: "refill-test-1",
      supply,
      createdAt: "2026-12-17T08:00:00.000Z"
    });
    expect(alert.type).toBe("refill");
    expect(alert.referenceId).toBe("med-amlodipine");
    expect(alert.remainingDoses).toBe(3);
    expect(findPendingRefillAlert([alert], "med-amlodipine")).toBe(alert);
    expect(
      findPendingRefillAlert(
        [{ ...alert, handledAt: "2026-12-17T09:00:00.000Z" }],
        "med-amlodipine"
      )
    ).toBeUndefined();
  });

  it("localizes the refill alert for English and Korean families", () => {
    const alert = createRefillAlert({
      id: "refill-test-2",
      supply
    });
    configureLanguage("en-US", "mandarin");
    const english = formatRefillAlertCopy(alert);
    expect(english.title).toBe("Medicine Running Low");
    expect(english.message).toContain("Amlodipine");
    expect(english.message).toContain("3 doses");

    configureLanguage("ko-KR", "mandarin");
    const korean = formatRefillAlertCopy(alert);
    expect(korean.title).toBe("약이 곧 떨어집니다");
    expect(korean.message).toContain("3회");
  });
});
