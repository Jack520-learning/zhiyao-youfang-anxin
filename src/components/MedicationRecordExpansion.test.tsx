// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import type {
  AdherenceReport
} from "../lib/adherence";
import type {
  MedicationSupplyStatus
} from "../lib/medicationSupply";
import { useAppStore } from "../store/useAppStore";
import { MedicationAdherenceCard } from "./MedicationAdherenceCard";
import { MedicationChangeList } from "./MedicationChangeList";
import { MedicationSupplyCard } from "./MedicationSupplyCard";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("expandable medication records", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("shows three missed-dose records and expands the rest", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const report: AdherenceReport = {
      startDateKey: "2026-12-13",
      endDateKey: "2026-12-19",
      dueDoses: 4,
      taken: 0,
      onTime: 0,
      late: 0,
      early: 0,
      missed: 4,
      unconfirmed: 0,
      unsure: 0,
      onTimeRate: 0,
      missedRecords: [1, 2, 3, 4].map((index) => ({
        doseId: `dose-${index}`,
        medicationId: `med-${index}`,
        medicationName: `测试药${index}`,
        dosage: "1片",
        scheduledAt: `2026-12-1${index}T08:00:00.000Z`,
        dateKey: `2026-12-1${index}`,
        status: "skipped"
      })),
      weeklySentence: "这周该吃 4 次，吃了 0 次。"
    };
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(
        <MedicationAdherenceCard
          report={report}
          timeZone="Asia/Shanghai"
        />
      )
    );
    expect(
      document.querySelectorAll(".missed-dose-list > div").length
    ).toBe(3);
    await act(async () => {
      Array.from(document.querySelectorAll("button"))
        .find((button) =>
          button.textContent?.includes("展开其余 1 条记录")
        )
        ?.click();
    });
    expect(
      document.querySelectorAll(".missed-dose-list > div").length
    ).toBe(4);
    await act(async () => root.unmount());
  });

  it("shows three change records and expands older changes", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "CHANGE03"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medicationChanges: [1, 2, 3, 4].map((index) => ({
        id: `change-${index}`,
        medicationId: `med-${index}`,
        medicationName: `测试药${index}`,
        action: "updated",
        changedFields: ["dosage"],
        changedBy: "测试家属",
        createdAt: `2026-12-1${index}T08:00:00.000Z`
      }))
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(<MedicationChangeList />)
    );
    expect(
      document.querySelectorAll(".medication-change-rows article")
    ).toHaveLength(3);
    await act(async () => {
      Array.from(document.querySelectorAll("button"))
        .find((button) =>
          button.textContent?.includes("展开其余 1 条记录")
        )
        ?.click();
    });
    expect(
      document.querySelectorAll(".medication-change-rows article")
    ).toHaveLength(4);
    await act(async () => root.unmount());
  });

  it("shows three supply alerts and expands the remaining alerts", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const alerts: MedicationSupplyStatus[] = [1, 2, 3, 4].map(
      (index) => ({
        medicationId: `med-${index}`,
        medicationName: `测试药${index}`,
        remainingDoses: index,
        dailyDoses: 1,
        daysRemaining: index,
        thresholdDays: 7,
        level: "soon",
        message: `只剩 ${index} 次`
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(
        <MedicationSupplyCard
          alerts={alerts}
          onOpenMedication={() => undefined}
        />
      )
    );
    expect(
      document.querySelectorAll(".supply-alert-row")
    ).toHaveLength(3);
    await act(async () => {
      Array.from(document.querySelectorAll("button"))
        .find((button) =>
          button.textContent?.includes("展开其余 1 条记录")
        )
        ?.click();
    });
    expect(
      document.querySelectorAll(".supply-alert-row")
    ).toHaveLength(4);
    await act(async () => root.unmount());
  });

  it("can show only the Today summary while keeping detailed missed records on My", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const onAction = vi.fn();
    const report: AdherenceReport = {
      startDateKey: "2026-12-13",
      endDateKey: "2026-12-19",
      dueDoses: 7,
      taken: 6,
      onTime: 6,
      late: 0,
      early: 0,
      missed: 1,
      unconfirmed: 0,
      unsure: 0,
      onTimeRate: 86,
      missedRecords: [
        {
          doseId: "dose-1",
          medicationId: "med-1",
          medicationName: "测试药",
          dosage: "1片",
          scheduledAt: "2026-12-19T08:00:00.000Z",
          dateKey: "2026-12-19",
          status: "skipped"
        }
      ],
      weeklySentence: "这周该吃 7 次，吃了 6 次。"
    };
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(
        <MedicationAdherenceCard
          report={report}
          timeZone="Asia/Shanghai"
          showMissedRecords={false}
          actionLabel="查看完整记录"
          onAction={onAction}
        />
      )
    );
    expect(
      document.querySelector(".missed-dose-records")
    ).toBeNull();
    await act(async () => {
      Array.from(document.querySelectorAll("button"))
        .find((button) =>
          button.textContent?.includes("查看完整记录")
        )
        ?.click();
    });
    expect(onAction).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });

  it("shows only missed-dose records in My record-only mode", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const report: AdherenceReport = {
      startDateKey: "2026-12-13",
      endDateKey: "2026-12-19",
      dueDoses: 7,
      taken: 6,
      onTime: 6,
      late: 0,
      early: 0,
      missed: 1,
      unconfirmed: 0,
      unsure: 0,
      onTimeRate: 86,
      missedRecords: [
        {
          doseId: "dose-only-record",
          medicationId: "med-1",
          medicationName: "测试药",
          dosage: "1片",
          scheduledAt: "2026-12-19T08:00:00.000Z",
          dateKey: "2026-12-19",
          status: "skipped"
        }
      ],
      weeklySentence: "这周该吃 7 次，吃了 6 次。"
    };
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(
        <MedicationAdherenceCard
          report={report}
          timeZone="Asia/Shanghai"
          recordOnly
        />
      )
    );
    expect(
      document.querySelector(".adherence-stats")
    ).toBeNull();
    expect(
      document.querySelector(".adherence-rate")
    ).toBeNull();
    expect(
      document.querySelectorAll(".missed-dose-list > div")
    ).toHaveLength(1);
    await act(async () => root.unmount());
  });
});
