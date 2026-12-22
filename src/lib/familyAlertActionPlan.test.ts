import { describe, expect, it } from "vitest";
import type { FamilyAlert } from "../types";
import { buildFamilyAlertActionPlan } from "./familyAlertActionPlan";

const base: FamilyAlert = {
  id: "alert",
  type: "concern",
  title: "提醒",
  message: "需要处理",
  createdAt: "2026-12-22T09:00:00.000Z"
};

describe("buildFamilyAlertActionPlan", () => {
  it("uses the actual medicine in a refill request", () => {
    const plan = buildFamilyAlertActionPlan({
      ...base,
      type: "refill",
      medicationName: "阿托伐他汀钙片",
      remainingDoses: 0
    });

    expect(plan.prompt).toContain("阿托伐他汀钙片");
    expect(
      plan.quickReplies[0]?.label
    ).toContain("阿托伐他汀钙片");
    expect(plan.outcomes[0]?.acknowledgement).toBe(
      "refill_arranged"
    );
  });

  it("uses the reported symptom to change the discomfort response", () => {
    const plan = buildFamilyAlertActionPlan({
      ...base,
      type: "discomfort",
      symptomCodes: ["chest_tightness"],
      medicationNames: ["苯磺酸氨氯地平片"]
    });

    expect(plan.prompt).toContain("胸闷");
    expect(plan.quickReplies[0]?.label).toContain(
      "120"
    );
    expect(plan.quickReplies[1]?.acknowledgement).toBe(
      "sent_to_care"
    );
  });

  it("uses callback-specific actions for a callback request", () => {
    const plan = buildFamilyAlertActionPlan({
      ...base,
      type: "contact",
      urgent: true,
      message: "请尽快回个电话。"
    });

    expect(plan.prompt).toContain("回个电话");
    expect(plan.quickReplies.map((item) => item.label)).toEqual([
      "我马上回电话",
      "已经回过电话"
    ]);
    expect(plan.outcomes.map((item) => item.acknowledgement)).toEqual([
      "contacted",
      "unable_to_reach"
    ]);
  });

  it("responds to urgent words in the older adult's actual concern", () => {
    const plan = buildFamilyAlertActionPlan({
      ...base,
      message:
        "老人说：现在出现心慌、脸红或呼吸困难怎么办？"
    });

    expect(plan.prompt).toContain("心慌");
    expect(plan.quickReplies[0]?.label).toContain(
      "120"
    );
  });
});
