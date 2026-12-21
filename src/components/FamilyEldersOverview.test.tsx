// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import type {
  CloudSnapshot,
  LocalAccount
} from "../types";
import { useAppStore } from "../store/useAppStore";
import { FamilyEldersOverview } from "./FamilyEldersOverview";

const snapshots = new Map<string, CloudSnapshot>();

vi.mock("../lib/cloud", () => ({
  fetchFamilySnapshotState: vi.fn(
    async (familyCode: string) => {
      const snapshot = snapshots.get(familyCode);
      return snapshot
        ? { snapshot, revision: 1 }
        : null;
    }
  )
}));

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true
});

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

function account(
  overrides: Partial<LocalAccount> &
    Pick<LocalAccount, "id" | "username" | "role">
): LocalAccount {
  return {
    displayName: overrides.username,
    familyCode: "HOME88",
    linkedFamilyCodes: ["HOME88"],
    passwordHash: "",
    passwordSalt: "",
    createdAt: "2026-12-21T00:00:00.000Z",
    ...overrides
  };
}

function snapshot(
  familyCode: string,
  elderName: string,
  age: number,
  conditions: string[],
  riskTitle = ""
): CloudSnapshot {
  return {
    version: 1,
    familyCode,
    updatedAt: "2026-12-21T10:00:00.000Z",
    elderName,
    profile: {
      age,
      conditions,
      allergies: ["青霉素"],
      timeZone: "Asia/Shanghai",
      visionPreference: "large",
      healthProfileCompleted: true,
      healthProfilePromptSeen: true,
      voiceEnabled: true
    },
    consent: {
      shareMedicationSummary: true,
      shareMissedDose: true,
      shareHighRisk: true,
      shareEmergency: true,
      allowSosContact: true
    },
    medications: [],
    doseEvents: [
      {
        id: "dose-a",
        medicationId: "med-a",
        scheduledAt: "2026-12-21T08:00:00.000Z",
        status: "pending",
        updatedAt: "2026-12-21T08:00:00.000Z"
      }
    ],
    riskChecks: riskTitle
      ? [
          {
            id: "risk-a",
            level: "high",
            title: riskTitle,
            summary: "需要关注",
            nextStep: "联系家属",
            reasons: [],
            sourceIds: [],
            involvedMedicationIds: [],
            medicationSnapshot: [],
            createdAt: "2026-12-21T08:00:00.000Z"
          }
        ]
      : [],
    emergencyContacts: []
  };
}

afterEach(() => {
  document.body.innerHTML = "";
  snapshots.clear();
});

describe("FamilyEldersOverview", () => {
  it("shows every elder profile and risk summary when a family has multiple elders", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    snapshots.set("ELDERA01", snapshot("ELDERA01", "李阿姨", 71, ["高血压"], "华法林联合用药风险"));
    snapshots.set("ELDERB02", snapshot("ELDERB02", "刘叔叔", 68, ["糖尿病"]));
    const family = account({
      id: "family-a",
      username: "family_a",
      displayName: "刘女士",
      role: "family",
      householdCode: "HOME88",
      familyCode: "ELDERA01",
      linkedFamilyCodes: ["ELDERA01", "ELDERB02"]
    });
    useAppStore.setState({
      ...createInitialState({
        role: "family",
        familyCode: "ELDERA01"
      }),
      hydrated: true,
      sessionAccountId: family.id,
      accounts: [
        family,
        account({
          id: "elder-a",
          username: "elder_a",
          displayName: "李阿姨",
          role: "elder",
          householdCode: "HOME88",
          familyCode: "ELDERA01",
          linkedFamilyCodes: ["ELDERA01"]
        }),
        account({
          id: "elder-b",
          username: "elder_b",
          displayName: "刘叔叔",
          role: "elder",
          householdCode: "HOME88",
          familyCode: "ELDERB02",
          linkedFamilyCodes: ["ELDERB02"]
        })
      ]
    });

    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <FamilyEldersOverview />
        </MemoryRouter>
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const text = document.body.textContent || "";
    expect(text).toContain("我照顾的老人");
    expect(text).toContain("李阿姨");
    expect(text).toContain("刘叔叔");
    expect(text).toContain("71 岁");
    expect(text).toContain("68 岁");
    expect(text).toContain("高血压");
    expect(text).toContain("糖尿病");
    expect(text).toContain("过敏：青霉素");
    expect(text).toContain("1 项风险需关注：华法林联合用药风险");
    expect(text).toContain("暂无待处理风险");
    expect(
      document.querySelectorAll(".family-elders-grid > button")
    ).toHaveLength(2);
    await act(async () => root.unmount());
  });

  it("does not add a separate multi-person panel when there is only one elder", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const family = account({
      id: "family-a",
      username: "family_a",
      role: "family",
      linkedFamilyCodes: ["HOME88"]
    });
    useAppStore.setState({
      ...createInitialState({
        role: "family",
        familyCode: "HOME88"
      }),
      hydrated: true,
      sessionAccountId: family.id,
      accounts: [family]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <FamilyEldersOverview />
        </MemoryRouter>
      );
    });
    expect(document.body.textContent).not.toContain(
      "我照顾的老人"
    );
    await act(async () => root.unmount());
  });
});
