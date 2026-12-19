import { describe, expect, it } from "vitest";
import type {
  Medication,
  MedicationChange
} from "../types";
import {
  inactiveMedicationReferences,
  isCurrentMedicationListQuestion,
  isInactiveMedicationReference,
  queryMentionsInactiveMedication,
  textMentionsInactiveMedication
} from "./medicationContext";

function medication(
  id: string,
  name: string,
  genericName: string,
  status: Medication["status"] = "active"
): Medication {
  return {
    id,
    name,
    genericName,
    ingredients: [genericName],
    dosage: "1 片",
    frequency: "每日 1 次",
    times: ["08:00"],
    relation: "饭后",
    instructions: "",
    startDate: "2026-01-01",
    status,
    reminderEnabled: true,
    source: {
      type: "prescription",
      title: "处方",
      capturedAt: "2026-01-01T00:00:00.000Z",
      confirmed: true
    },
    confidence: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

describe("medication conversation context", () => {
  it("separates deleted medicines from the current active list", () => {
    const deleted: MedicationChange = {
      id: "change-1",
      medicationId: "old-1",
      medicationName: "心可舒丸",
      action: "deleted",
      changedBy: "老人",
      createdAt: "2026-12-19T08:00:00.000Z"
    };
    const references = inactiveMedicationReferences(
      [
        medication(
          "active-1",
          "苯磺酸氨氯地平片",
          "氨氯地平"
        ),
        medication(
          "stopped-1",
          "速效救心丸",
          "川芎",
          "stopped"
        )
      ],
      [deleted]
    );
    expect(references).toContain("心可舒丸");
    expect(references).toContain("速效救心丸");
    expect(
      isInactiveMedicationReference(
        "心可舒丸",
        references
      )
    ).toBe(true);
    expect(
      textMentionsInactiveMedication(
        "您现在吃心可舒丸和氨氯地平。",
        references
      )
    ).toBe(true);
    expect(
      queryMentionsInactiveMedication(
        "心可舒丸还能吃吗",
        references
      )
    ).toEqual(["心可舒丸"]);
  });

  it("does not mark a medicine inactive after it is re-added", () => {
    const deleted: MedicationChange = {
      id: "change-1",
      medicationId: "old-1",
      medicationName: "阿司匹林肠溶片",
      action: "deleted",
      changedBy: "老人",
      createdAt: "2026-12-19T08:00:00.000Z"
    };
    const references = inactiveMedicationReferences(
      [
        medication(
          "active-2",
          "阿司匹林肠溶片",
          "阿司匹林"
        )
      ],
      [deleted]
    );
    expect(references).toEqual([]);
  });

  it("recognizes current-list questions in all supported languages", () => {
    expect(
      isCurrentMedicationListQuestion(
        "现有用药有不能一起吃的吗"
      )
    ).toBe(true);
    expect(
      isCurrentMedicationListQuestion(
        "Do any of my current medications interact?"
      )
    ).toBe(true);
    expect(
      isCurrentMedicationListQuestion(
        "현재 복용약끼리 함께 먹어도 되나요?"
      )
    ).toBe(true);
    expect(
      isCurrentMedicationListQuestion(
        "昨天天气怎么样"
      )
    ).toBe(false);
  });
});
