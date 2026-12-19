// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import type { RiskCheck, RiskLevel } from "../types";
import { MedicationRiskHistoryPanel } from "./MedicationRiskHistoryPanel";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function riskFixture(
  index: number,
  level: RiskLevel = "medium"
): RiskCheck {
  return {
    id: `risk-${index}`,
    level,
    title: `第 ${index} 次安全核查`,
    summary: `第 ${index} 次核查说明`,
    nextStep: "请按医生或药师意见处理。",
    reasons: [],
    sourceIds: ["src-user-profile"],
    involvedMedicationIds: [],
    medicationSnapshot: [],
    createdAt: new Date(
      Date.UTC(2026, 11, 19, 0, index)
    ).toISOString()
  };
}

describe("MedicationRiskHistoryPanel", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows the newest three checks and expands older records", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "RISK03"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      riskChecks: [
        riskFixture(1),
        riskFixture(2),
        riskFixture(3),
        riskFixture(4),
        riskFixture(5, "unknown")
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(<MedicationRiskHistoryPanel />)
    );
    expect(
      document.querySelectorAll(
        ".medication-risk-history-item"
      )
    ).toHaveLength(3);
    expect(document.body.textContent).toContain(
      "它不等于“没有风险”"
    );
    const toggle = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("展开其余 2 条记录")
    );
    expect(toggle).toBeTruthy();
    await act(async () => toggle?.click());
    expect(
      document.querySelectorAll(
        ".medication-risk-history-item"
      )
    ).toHaveLength(5);
    expect(document.body.textContent).toContain("收起记录");
    await act(async () => root.unmount());
  });
});
