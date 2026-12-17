import { afterEach, describe, expect, it } from "vitest";
import { configureLanguage } from "./i18n";
import {
  createDiscomfortAlert,
  formatDiscomfortRecordSummary,
  mergeDiscomfortRecords
} from "./discomfort";

afterEach(() => {
  configureLanguage("zh-CN", "mandarin", "");
});

describe("discomfort records", () => {
  it("merges local and cloud records without duplicates", () => {
    const local = [
      {
        id: "record-1",
        symptoms: ["dizziness" as const],
        medicationNames: ["苯磺酸氨氯地平片"],
        createdAt: "2026-12-17T08:00:00.000Z"
      }
    ];
    const remote = [
      {
        id: "record-1",
        symptoms: ["dizziness" as const, "stomach" as const],
        medicationNames: ["苯磺酸氨氯地平片"],
        createdAt: "2026-12-17T08:00:00.000Z"
      },
      {
        id: "record-2",
        symptoms: ["bleeding" as const],
        medicationNames: [],
        createdAt: "2026-12-17T09:00:00.000Z"
      }
    ];
    const merged = mergeDiscomfortRecords(local, remote);
    expect(merged.map((record) => record.id)).toEqual([
      "record-2",
      "record-1"
    ]);
    expect(merged[1].symptoms).toEqual(["dizziness", "stomach"]);
  });

  it("builds localized summaries for the family and visit summary", () => {
    const record = {
      id: "record-1",
      symptoms: ["dizziness" as const, "stomach" as const],
      note: "饭后半小时开始的",
      medicationNames: ["苯磺酸氨氯地平片"],
      createdAt: "2026-12-17T08:00:00.000Z"
    };
    expect(formatDiscomfortRecordSummary(record)).toContain("头晕、胃不舒服");
    expect(formatDiscomfortRecordSummary(record)).toContain("饭后半小时");

    configureLanguage("en-US", "mandarin");
    const english = formatDiscomfortRecordSummary(record);
    expect(english).toContain("Dizziness, Stomach discomfort");
    expect(english).toContain("Amlodipine");

    configureLanguage("ko-KR", "mandarin");
    const korean = formatDiscomfortRecordSummary(record);
    expect(korean).toContain("어지러움");
    expect(korean).toContain("위 불편");
  });

  it("creates a structured family alert from the same record", () => {
    const alert = createDiscomfortAlert({
      id: "alert-1",
      record: {
        id: "record-1",
        symptoms: ["chest_tightness"],
        note: "喘不上气",
        medicationNames: ["阿司匹林"],
        createdAt: "2026-12-17T08:00:00.000Z"
      }
    });
    expect(alert.type).toBe("discomfort");
    expect(alert.referenceId).toBe("record-1");
    expect(alert.symptomCodes).toEqual(["chest_tightness"]);
    expect(alert.message).toContain("胸闷");
    expect(alert.message).toContain("喘不上气");
  });
});
