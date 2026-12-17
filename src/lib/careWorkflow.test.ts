import { afterEach, describe, expect, it } from "vitest";
import {
  mergeFamilyReplies,
  familyAcknowledgementLabel
} from "./familyCare";
import { configureLanguage } from "./i18n";
import {
  medicationChangeSummary,
  mergeMedicationChanges
} from "./medicationChanges";

afterEach(() => {
  configureLanguage("zh-CN", "mandarin", "");
});

describe("care workflow records", () => {
  it("merges medication change history and describes changed fields", () => {
    const changes = mergeMedicationChanges(
      [
        {
          id: "change-1",
          medicationId: "med-1",
          medicationName: "氨氯地平",
          action: "updated",
          changedFields: ["dosage", "times"],
          changedBy: "女儿",
          createdAt: "2026-12-17T08:00:00.000Z"
        }
      ],
      [
        {
          id: "change-1",
          medicationId: "med-1",
          medicationName: "氨氯地平",
          action: "updated",
          changedFields: ["dosage", "times"],
          changedBy: "女儿",
          createdAt: "2026-12-17T08:00:00.000Z"
        }
      ]
    );
    expect(changes).toHaveLength(1);
    expect(medicationChangeSummary(changes[0])).toContain("剂量");
    expect(medicationChangeSummary(changes[0])).toContain("服药时间");
  });

  it("preserves read state while merging family replies", () => {
    const merged = mergeFamilyReplies(
      [
        {
          id: "reply-1",
          message: "马上联系您",
          sentBy: "女儿",
          createdAt: "2026-12-17T08:00:00.000Z",
          readAt: "2026-12-17T08:01:00.000Z"
        }
      ],
      [
        {
          id: "reply-1",
          message: "马上联系您",
          sentBy: "女儿",
          createdAt: "2026-12-17T08:00:00.000Z"
        }
      ]
    );
    expect(merged[0].readAt).toBe("2026-12-17T08:01:00.000Z");
    expect(familyAcknowledgementLabel("contacting")).toContain("联系");
  });
});
