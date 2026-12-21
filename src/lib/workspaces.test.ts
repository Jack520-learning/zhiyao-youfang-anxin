import { describe, expect, it } from "vitest";
import { createInitialState } from "../data/seed";
import type { CloudSnapshot, LocalAccount } from "../types";
import {
  accountsShareHousehold,
  captureWorkspace,
  getHouseholdCode,
  getLinkedFamilyCodes,
  normalizeFamilyCode,
  workspaceFromCloud,
  workspaceKey,
  workspacePatch
} from "./workspaces";

const account: LocalAccount = {
  id: "account-family-1",
  username: "family1",
  displayName: "家属一",
  role: "family",
  familyCode: "ABC123",
  linkedFamilyCodes: ["ABC123", "DEF456"],
  passwordHash: "hash",
  passwordSalt: "salt",
  createdAt: "2026-01-01T00:00:00.000Z"
};

describe("account workspace helpers", () => {
  it("keeps the household link code separate from each elder data key", () => {
    const elderA: LocalAccount = {
      ...account,
      id: "elder-a",
      role: "elder",
      householdCode: "HOME88",
      familyCode: "ELDERA01",
      linkedFamilyCodes: ["ELDERA01"]
    };
    const elderB: LocalAccount = {
      ...elderA,
      id: "elder-b",
      familyCode: "ELDERB02",
      linkedFamilyCodes: ["ELDERB02"]
    };
    const family: LocalAccount = {
      ...account,
      householdCode: "HOME88",
      familyCode: "ELDERA01",
      linkedFamilyCodes: ["ELDERA01", "ELDERB02"]
    };

    expect(getHouseholdCode(elderA)).toBe("HOME88");
    expect(getHouseholdCode(elderB)).toBe("HOME88");
    expect(accountsShareHousehold(family, elderB)).toBe(true);
    expect(accountsShareHousehold(elderA, elderB)).toBe(true);
    expect(getLinkedFamilyCodes(elderA)).toEqual(["ELDERA01"]);
    expect(getLinkedFamilyCodes(family)).toEqual([
      "ELDERA01",
      "ELDERB02"
    ]);
  });

  it("normalizes family codes and keeps every linked elder", () => {
    expect(normalizeFamilyCode(" ab-c123 ")).toBe("ABC123");
    expect(getLinkedFamilyCodes(account)).toEqual(["ABC123", "DEF456"]);
    expect(
      getLinkedFamilyCodes({ ...account, linkedFamilyCodes: [] })
    ).toEqual([]);
  });

  it("uses account and family code as an isolated workspace key", () => {
    expect(workspaceKey(account.id, "def456")).toBe(
      "account-family-1::DEF456"
    );
  });

  it("captures and restores the active elder archive independently", () => {
    const state = createInitialState({
      role: "elder",
      familyCode: "ABC123"
    });
    state.profile.name = "张阿姨";
    state.medications = [
      {
        id: "med-1",
        name: "阿司匹林肠溶片",
        genericName: "阿司匹林",
        ingredients: ["阿司匹林"],
        dosage: "100mg",
        frequency: "每日 1 次",
        times: ["08:00"],
        relation: "饭后",
        instructions: "",
        startDate: "2026-01-01",
        status: "active",
        reminderEnabled: true,
        source: {
          type: "medicine-label",
          title: "药盒",
          capturedAt: "2026-01-01T00:00:00.000Z",
          confirmed: true
        },
        confidence: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z"
      }
    ];

    const workspace = captureWorkspace(state);
    const restored = workspacePatch(workspace);

    expect(restored.profile.name).toBe("张阿姨");
    expect(restored.medications).toHaveLength(1);
    expect(restored.familyCode).toBe("ABC123");
  });

  it("keeps the explicitly selected voice until it is changed again", () => {
    const state = createInitialState({
      role: "elder",
      familyCode: "ABC123"
    });
    expect(state.preferences.voiceMode).toBe("warm");

    state.preferences.voiceMode = "male";
    const restored = workspacePatch(captureWorkspace(state));
    expect(restored.preferences.voiceMode).toBe("male");

    state.preferences.voiceMode = "clear";
    const switched = workspacePatch(captureWorkspace(state));
    expect(switched.preferences.voiceMode).toBe("clear");
  });

  it("applies newer shared accessibility preferences while keeping device-only settings", () => {
    const state = createInitialState({
      role: "elder",
      familyCode: "ABC123"
    });
    state.preferences.fontScale = "extra-large";
    state.preferences.highContrast = true;
    state.preferences.notificationsEnabled = true;
    state.preferences.remindersEnabled = false;
    state.preferences.chineseDialect = "sichuan";
    state.preferences.customDialectName = "成都话";
    state.preferences.speechUpdatedAt =
      "2026-12-14T09:55:00.000Z";
    state.profile.medicalRecordSummary = "2026年出院记录：高血压，继续监测。";
    const workspace = captureWorkspace(state);

    const snapshot = {
      version: 1,
      familyCode: "ABC123",
      updatedAt: "2026-12-14T10:00:00.000Z",
      elderName: "张阿姨",
      profile: {
        age: 72,
        conditions: [],
        allergies: [],
        timeZone: "Asia/Shanghai",
        visionPreference: "large",
        healthProfileCompleted: true,
        healthProfilePromptSeen: true,
        voiceEnabled: true
      },
      consent: state.consent,
      medications: [],
      doseEvents: [],
      riskChecks: [],
      emergencyContacts: [],
      preferences: {
        ...state.preferences,
        notificationsEnabled: false,
        remindersEnabled: true,
        fontScale: "standard",
        highContrast: false,
        chineseDialect: "cantonese",
        customDialectName: "广州话",
        speechUpdatedAt: "2026-12-14T10:05:00.000Z"
      }
    } satisfies CloudSnapshot;

    const restored = workspaceFromCloud(
      snapshot,
      2,
      workspace.preferences,
      workspace.profile
    );
    expect(restored.preferences.fontScale).toBe("standard");
    expect(restored.preferences.highContrast).toBe(false);
    expect(restored.preferences.notificationsEnabled).toBe(true);
    expect(restored.preferences.remindersEnabled).toBe(true);
    expect(restored.preferences.chineseDialect).toBe("cantonese");
    expect(restored.preferences.customDialectName).toBe("广州话");
    expect(restored.profile.medicalRecordSummary).toBe(
      "2026年出院记录：高血压，继续监测。"
    );
  });
});
