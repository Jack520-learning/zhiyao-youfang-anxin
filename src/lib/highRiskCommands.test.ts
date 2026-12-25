import { describe, expect, it } from "vitest";
import type {
  EmergencyContact,
  Medication
} from "../types";
import {
  parseConfirmationReply,
  parseHighRiskCommand
} from "./highRiskCommands";

const medication: Medication = {
  id: "med-amlodipine",
  name: "苯磺酸氨氯地平片",
  genericName: "氨氯地平",
  ingredients: ["氨氯地平"],
  dosage: "1片",
  frequency: "每日 1 次",
  times: ["08:00"],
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
};

const contact: EmergencyContact = {
  id: "contact-daughter",
  name: "刘女士",
  relation: "女儿",
  phone: "13800000000",
  kind: "family"
};

describe("high-risk elder commands", () => {
  it("targets the next pending dose for medication confirmation", () => {
    const result = parseHighRiskCommand("帮我确认已经吃药", {
      medications: [medication],
      doseEvents: [],
      contacts: [contact],
      now: new Date("2026-12-17T00:00:00.000Z"),
      timeZone: "Asia/Shanghai"
    });
    expect(result).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "confirm-dose",
          medicationId: "med-amlodipine"
        })
      })
    );
  });

  it("recognizes dose, stop, delete and contact operations", () => {
    expect(
      parseHighRiskCommand("把氨氯地平改成半片", {
        medications: [medication],
        doseEvents: [],
        contacts: [contact]
      })
    ).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "change-dose",
          dosage: "0.5片"
        })
      })
    );
    expect(
      parseHighRiskCommand("停用氨氯地平", {
        medications: [medication],
        doseEvents: [],
        contacts: [contact]
      })
    ).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "stop-medication"
        })
      })
    );
    expect(
      parseHighRiskCommand("删除氨氯地平", {
        medications: [medication],
        doseEvents: [],
        contacts: [contact]
      })
    ).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "delete-medication"
        })
      })
    );
    expect(
      parseHighRiskCommand("给女儿打电话", {
        medications: [medication],
        doseEvents: [],
        contacts: [contact]
      })
    ).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "call-contact",
          phone: "13800000000"
        })
      })
    );
    expect(
      parseHighRiskCommand("氨氯地平还剩5片", {
        medications: [medication],
        doseEvents: [],
        contacts: [contact]
      })
    ).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "update-supply",
          remainingDoses: 5
        })
      })
    );
  });

  it("distinguishes first confirmation, final confirmation and cancellation", () => {
    expect(parseConfirmationReply("确认")).toBe("confirm");
    expect(parseConfirmationReply("确认，确认。")).toBe("confirm");
    expect(parseConfirmationReply("确认执行")).toBe("final-confirm");
    expect(
      parseConfirmationReply("确认执行，确认执行。")
    ).toBe("final-confirm");
    expect(parseConfirmationReply("取消")).toBe("cancel");
    expect(parseConfirmationReply("不是")).toBe("cancel");
    expect(parseConfirmationReply("不对")).toBe("cancel");
    expect(parseConfirmationReply("不确认")).toBe("cancel");
    expect(parseConfirmationReply("阿司匹林怎么吃")).toBeUndefined();
  });

  it("supports deleting the first or last medicine by its visible order", () => {
    const second = {
      ...medication,
      id: "med-metformin",
      name: "二甲双胍片",
      genericName: "二甲双胍",
      ingredients: ["二甲双胍"]
    };
    expect(
      parseHighRiskCommand(
        "我现在要删除用药界面的第一个药",
        {
          medications: [medication, second],
          doseEvents: [],
          contacts: []
        }
      )
    ).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "delete-medication",
          medicationId: "med-amlodipine"
        })
      })
    );
    expect(
      parseHighRiskCommand("删除最后一个药", {
        medications: [medication, second],
        doseEvents: [],
        contacts: []
      })
    ).toEqual(
      expect.objectContaining({
        kind: "action",
        action: expect.objectContaining({
          type: "delete-medication",
          medicationId: "med-metformin"
        })
      })
    );
  });

  it("does not execute medication advice questions", () => {
    expect(
      parseHighRiskCommand("可以把氨氯地平停掉吗", {
        medications: [medication],
        doseEvents: [],
        contacts: []
      })
    ).toBeUndefined();
    for (const question of [
      "怎么把氨氯地平改成半片",
      "如何停用氨氯地平",
      "怎样删除氨氯地平",
      "怎么给女儿打电话"
    ]) {
      expect(
        parseHighRiskCommand(question, {
          medications: [medication],
          doseEvents: [],
          contacts: [contact]
        }),
        question
      ).toBeUndefined();
    }
  });
});
