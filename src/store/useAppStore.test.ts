import { describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import { createPasswordRecord } from "../lib/auth";
import type { ServerAccount } from "../lib/accountApi";
import { UNGROUPED_CONVERSATION_GROUP_ID } from "../lib/conversationGroups";
import {
  createBlankWorkspace,
  workspaceKey
} from "../lib/workspaces";
import { healthProfileSignature } from "../lib/healthProfileContext";
import type {
  LocalAccount,
  Medication,
  RiskCheck
} from "../types";
import { useAppStore } from "./useAppStore";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

describe("device accessibility preferences", () => {
  it("keeps the selected language when creating a new account workspace", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "LANG88"
    });
    const workspace = createBlankWorkspace("LANG88", {
      ...initial.preferences,
      locale: "en-US",
      chineseDialect: "sichuan",
      customDialectName: "成都话"
    });
    expect(workspace.preferences.locale).toBe("en-US");
    expect(workspace.preferences.chineseDialect).toBe("sichuan");
    expect(workspace.preferences.customDialectName).toBe("成都话");
  });

  it("applies newer shared font size and contrast when a cloud summary is merged", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "ABC123"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        notificationsEnabled: true,
        remindersEnabled: false,
        chineseDialect: "sichuan",
        customDialectName: "成都话",
        speechUpdatedAt: "2026-12-18T08:00:00.000Z",
        fontScale: "extra-large",
        highContrast: true
      }
    });

    const snapshot = useAppStore.getState().getCloudSnapshot();
    snapshot.preferences = {
      ...snapshot.preferences!,
      notificationsEnabled: false,
      remindersEnabled: true,
      chineseDialect: "cantonese",
      customDialectName: "广州话",
      speechUpdatedAt: "2026-12-18T08:05:00.000Z",
      fontScale: "standard",
      highContrast: false
    };
    useAppStore.getState().mergeFamilySummary(snapshot);

    expect(useAppStore.getState().preferences.fontScale).toBe("standard");
    expect(useAppStore.getState().preferences.highContrast).toBe(false);
    expect(useAppStore.getState().preferences.notificationsEnabled).toBe(true);
    expect(useAppStore.getState().preferences.remindersEnabled).toBe(true);
    expect(useAppStore.getState().preferences.chineseDialect).toBe(
      "cantonese"
    );
    expect(useAppStore.getState().preferences.customDialectName).toBe(
      "广州话"
    );
  });

  it("marks the local timestamp when a shared dialect or speech setting changes", () => {
    const initial = createInitialState({ role: "elder", familyCode: "ABC123" });
    useAppStore.setState({ ...initial, hydrated: true });

    useAppStore.getState().updatePreferences({
      voiceMode: "clear",
      chineseDialect: "cantonese",
      customDialectName: "广州话"
    });

    expect(useAppStore.getState().preferences.speechUpdatedAt).toBeTruthy();
  });

  it("switches away from an active learned dialect to a standard dialect", () => {
    const initial = createInitialState({
      role: "family",
      familyCode: "ABC123"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        learnedDialects: [
          {
            id: "learned:dongbei-1",
            name: "东北话（我的语音）",
            baseDialect: "northeastern",
            createdAt: "2026-12-18T08:00:00.000Z"
          }
        ],
        activeLearnedDialectId: "learned:dongbei-1",
        chineseDialect: "northeastern"
      }
    });

    useAppStore.getState().updatePreferences({
      chineseDialect: "cantonese",
      activeLearnedDialectId: undefined,
      customDialectName: undefined
    });

    const preferences = useAppStore.getState().preferences;
    expect(preferences.chineseDialect).toBe("cantonese");
    expect(preferences.activeLearnedDialectId).toBeUndefined();
    expect(preferences.customDialectName).toBeUndefined();
    expect(preferences.learnedDialects).toHaveLength(1);
    expect(
      useAppStore
        .getState()
        .getCloudSnapshot().preferences
        ?.activeLearnedDialectId
    ).toBe("");
  });

  it("syncs dialect from the cloud while keeping this device's interface language", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "LANG88"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      preferences: {
        ...initial.preferences,
        locale: "ko-KR",
        chineseDialect: "sichuan",
        customDialectName: "成都话",
        speechUpdatedAt: "2026-12-18T08:00:00.000Z"
      }
    });

    const snapshot = useAppStore.getState().getCloudSnapshot();
    snapshot.preferences = {
      ...snapshot.preferences!,
      locale: "en-US",
      chineseDialect: "cantonese",
      customDialectName: "广州话",
      speechUpdatedAt: "2026-12-18T08:05:00.000Z"
    };
    useAppStore.getState().mergeFamilySummary(snapshot);

    expect(useAppStore.getState().preferences.locale).toBe("ko-KR");
    expect(useAppStore.getState().preferences.chineseDialect).toBe(
      "cantonese"
    );
    expect(useAppStore.getState().preferences.customDialectName).toBe(
      "广州话"
    );
  });

  it("shares the original medicine photo with the family portal and keeps it after sync", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "IMG888"
    });
    const originalPhoto =
      "data:image/png;base64,bWVkaWNpbmUtcGhvdG8=";
    const medication: Medication = {
      id: "med-photo-sync",
      name: "立普妥 阿托伐他汀钙片",
      genericName: "阿托伐他汀钙",
      ingredients: ["阿托伐他汀"],
      dosage: "1片",
      frequency: "每日 1 次",
      times: ["08:00"],
      relation: "饭后",
      instructions: "按说明书",
      startDate: "2026-12-19",
      status: "active",
      reminderEnabled: true,
      source: {
        type: "medicine-label",
        title: "用户拍摄并确认的药品或中药材",
        capturedAt: "2026-12-19T00:00:00.000Z",
        imageDataUrl: originalPhoto,
        confirmed: true
      },
      confidence: 0.95,
      createdAt: "2026-12-19T00:00:00.000Z",
      updatedAt: "2026-12-19T00:00:00.000Z"
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [medication],
      lastLocalSaveAt: "2026-12-19T00:00:00.000Z"
    });
    const snapshot =
      useAppStore.getState().getCloudSnapshot();
    expect(
      snapshot.medications[0].source.imageDataUrl
    ).toBe(originalPhoto);
    useAppStore.getState().mergeFamilySummary({
      ...snapshot,
      updatedAt: "2026-12-19T00:10:00.000Z"
    });
    expect(
      useAppStore
        .getState()
        .medications.find(
          (item) => item.id === medication.id
        )?.source.imageDataUrl
    ).toBe(originalPhoto);

    const familyInitial = createInitialState({
      role: "family",
      familyCode: "IMG888"
    });
    useAppStore.setState({
      ...familyInitial,
      hydrated: true
    });
    useAppStore.getState().mergeFamilySummary({
      ...snapshot,
      updatedAt: "2026-12-19T00:10:00.000Z"
    });
    expect(
      useAppStore
        .getState()
        .medications.find(
          (item) => item.id === medication.id
        )?.source.imageDataUrl
    ).toBe(originalPhoto);
  });
});

describe("real-time health profile synchronization", () => {
  it("includes full health details and update time in the family snapshot", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "SYNC88"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    useAppStore.getState().updateProfile({
      heightCm: 164,
      weightKg: 61,
      kidneyFunction: "moderate",
      liverFunction: "impaired",
      swallowingDifficulty: true,
      alcoholUse: "occasional",
      medicalRecordSummary: "近期复诊记录：调整了降压药方案"
    });
    const snapshot = useAppStore.getState().getCloudSnapshot();
    expect(snapshot.profile.kidneyFunction).toBe("moderate");
    expect(snapshot.profile.medicalRecordSummary).toContain("调整了降压药");
    expect(snapshot.profile.updatedAt).toBeTruthy();

    const familyInitial = createInitialState({
      role: "family",
      familyCode: "SYNC88"
    });
    useAppStore.setState({ ...familyInitial, hydrated: true });
    useAppStore.getState().mergeFamilySummary(snapshot);
    expect(useAppStore.getState().profile).toEqual(
      expect.objectContaining({
        heightCm: 164,
        weightKg: 61,
        kidneyFunction: "moderate",
        medicalRecordSummary: "近期复诊记录：调整了降压药方案"
      })
    );
    expect(useAppStore.getState().profile.updatedAt).toBe(
      snapshot.profile.updatedAt
    );
  });

  it("updates conversation profile signatures only with completed answers", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "SIGN88"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    const firstSignature = healthProfileSignature(
      useAppStore.getState().profile
    );
    useAppStore.getState().addChatMessage({
      id: "profile-signature-user",
      role: "user",
      content: "这个药怎么吃",
      createdAt: "2026-12-19T08:00:00.000Z"
    });
    const conversationId =
      useAppStore.getState().activeConversationId;
    expect(
      useAppStore
        .getState()
        .conversations.find((item) => item.id === conversationId)
        ?.healthProfileSignature
    ).toBeUndefined();

    useAppStore.getState().addChatMessage({
      id: "profile-signature-answer",
      role: "assistant",
      content: "请按处方服用。",
      createdAt: "2026-12-19T08:01:00.000Z"
    });
    expect(
      useAppStore
        .getState()
        .conversations.find((item) => item.id === conversationId)
        ?.healthProfileSignature
    ).toBe(firstSignature);
    const conversationBeforeProfileUpdate = structuredClone(
      useAppStore
        .getState()
        .conversations.find(
          (item) => item.id === conversationId
        )
    );

    useAppStore.getState().updateProfile({
      kidneyFunction: "severe",
      swallowingDifficulty: true
    });
    const nextSignature = healthProfileSignature(
      useAppStore.getState().profile
    );
    expect(nextSignature).not.toBe(firstSignature);
    expect(
      useAppStore
        .getState()
        .conversations.find((item) => item.id === conversationId)
        ?.healthProfileSignature
    ).toBe(firstSignature);
    expect(
      useAppStore
        .getState()
        .conversations.find(
          (item) => item.id === conversationId
        )
    ).toEqual(conversationBeforeProfileUpdate);

    useAppStore.getState().replaceChatMessage(
      "profile-signature-answer",
      {
        id: "profile-signature-answer",
        role: "assistant",
        content: "肾功能异常时，请重新核对当前用药。",
        createdAt: "2026-12-19T08:02:00.000Z"
      },
      conversationId
    );
    expect(
      useAppStore
        .getState()
        .conversations.find((item) => item.id === conversationId)
        ?.healthProfileSignature
    ).toBe(nextSignature);
  });
});

describe("deleting a medicine preserves earlier conversations", () => {
  it("keeps previous messages and topic data unchanged", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "DEL88"
    });
    const medication: Medication = {
      id: "med-deleted",
      name: "心可舒丸",
      genericName: "心可舒",
      ingredients: ["心可舒"],
      dosage: "1 丸",
      frequency: "每日 2 次",
      times: ["08:00", "20:00"],
      relation: "饭后",
      instructions: "",
      startDate: "2026-01-01",
      status: "active",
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
    const riskCheck: RiskCheck = {
      id: "risk-deleted",
      level: "medium",
      title: "心可舒丸需要核对",
      summary: "心可舒丸与其他药物需要核对。",
      nextStep: "请咨询医生或药师。",
      reasons: [],
      sourceIds: ["src-user-profile"],
      involvedMedicationIds: [medication.id],
      medicationSnapshot: [medication.name],
      createdAt: "2026-12-19T08:00:00.000Z"
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [medication],
      riskChecks: [riskCheck],
      activeConversationId: "medication-delete-chat",
      intakeDraft: {
        rawText: "心可舒丸",
        name: "心可舒丸",
        genericName: "心可舒",
        ingredientsText: "心可舒",
        dosage: "1 丸",
        frequency: "每日 2 次",
        times: ["08:00", "20:00"],
        relation: "饭后",
        instructions: "",
        confidence: 0.9,
        lowConfidenceFields: [],
        createdAt: "2026-12-19T08:00:00.000Z"
      },
      conversations: [
        {
          id: "medication-delete-chat",
          title: "心可舒丸怎么吃",
          createdAt: "2026-12-19T08:00:00.000Z",
          updatedAt: "2026-12-19T08:00:00.000Z",
          medicineContext: {
            rawText: "心可舒丸",
            name: "心可舒丸",
            genericName: "心可舒",
            ingredientsText: "心可舒",
            dosage: "1 丸",
            frequency: "每日 2 次",
            times: ["08:00", "20:00"],
            relation: "饭后",
            instructions: "",
            confidence: 0.9,
            lowConfidenceFields: [],
            createdAt: "2026-12-19T08:00:00.000Z"
          },
          topicState: {
            subject: "self",
            medicineNames: ["心可舒丸", "氨氯地平片"],
            lastUserQuestion: "心可舒丸怎么吃",
            lastAssistantConclusion: "请按处方服用心可舒丸。",
            updatedAt: "2026-12-19T08:00:00.000Z"
          },
          messages: [
            {
              id: "assistant-with-deleted-risk",
              role: "assistant",
              content: "请核对心可舒丸。",
              createdAt: "2026-12-19T08:00:00.000Z",
              riskCheck
            }
          ]
        }
      ]
    });
    const previousConversation = structuredClone(
      useAppStore.getState().conversations[0]
    );
    const previousDraft = structuredClone(
      useAppStore.getState().intakeDraft
    );

    useAppStore.getState().deleteMedication(medication.id);
    const state = useAppStore.getState();
    expect(state.conversations[0]).toEqual(
      previousConversation
    );
    expect(state.intakeDraft).toEqual(previousDraft);
    expect(state.medications).toEqual([]);
    expect(state.riskChecks).toEqual([]);
  });
});

describe("assistant backend login", () => {
  it("activates the real server session without storing or requiring a plaintext password", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "123321"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [],
      sessionAccountId: undefined
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            token: "real-assistant-session",
            account: {
              id: "server-a-dmin",
              username: "a_dmin",
              displayName: "李阿姨",
              role: "elder",
              familyCode: "123321",
              linkedFamilyCodes: ["123321"],
              createdAt: "2026-01-01T00:00:00.000Z"
            },
            accounts: [
              {
                id: "server-a-dmin",
                username: "a_dmin",
                displayName: "李阿姨",
                role: "elder",
                familyCode: "123321",
                linkedFamilyCodes: ["123321"],
                createdAt: "2026-01-01T00:00:00.000Z"
              }
            ],
            autoFilled: {
              username: "a_dmin",
              passwordMasked: "••••••••"
            },
            matchedAt: "2026-12-17T10:05:00.000Z"
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        )
      )
    );

    try {
      const result =
        await useAppStore
          .getState()
          .completeAssistantLogin("assistant-ticket");
      expect(result.ok).toBe(true);
      const state = useAppStore.getState();
      const active = state.accounts.find(
        (account) =>
          account.id === state.sessionAccountId
      );
      expect(active?.username).toBe("a_dmin");
      expect(active?.sessionToken).toBe(
        "real-assistant-session"
      );
      expect(active?.encryptedPassword).toBeUndefined();
      expect(JSON.stringify(state)).not.toContain(
        "plaintext-password"
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("isolated account registration", () => {
  it("uses the server-assigned elder data key instead of inheriting the previously open profile", async () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "HOME88"
    });
    initial.profile.name = "旧账号老人";
    initial.profile.age = 82;
    initial.profile.medicalRecordSummary =
      "不应复制到新账号的旧病历";
    initial.medications = [
      {
        id: "old-med",
        name: "旧账号药物",
        genericName: "",
        ingredients: [],
        dosage: "1片",
        frequency: "每日 1 次",
        times: ["08:00"],
        relation: "饭后",
        instructions: "",
        startDate: "2026-01-01",
        status: "active",
        reminderEnabled: true,
        source: {
          type: "medicine-label",
          title: "旧档案",
          capturedAt: "2026-01-01T00:00:00.000Z",
          confirmed: true
        },
        confidence: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z"
      }
    ];
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [],
      sessionAccountId: undefined
    });
    const serverAccount = {
      id: "server-new-elder",
      username: "new_elder",
      displayName: "新老人",
      role: "elder",
      householdCode: "HOME88",
      familyCode: "NEWELDER",
      linkedFamilyCodes: ["NEWELDER"],
      createdAt: "2026-12-21T00:00:00.000Z"
    };
    const snapshot = {
      version: 1,
      familyCode: "NEWELDER",
      updatedAt: "2026-12-21T00:00:00.000Z",
      elderName: "新老人",
      profile: {
        age: 0,
        conditions: [],
        allergies: [],
        timeZone: "Asia/Shanghai",
        visionPreference: "standard",
        healthProfileCompleted: false,
        healthProfilePromptSeen: false,
        voiceEnabled: true,
        sex: "unknown"
      },
      consent: initial.consent,
      medications: [],
      doseEvents: [],
      riskChecks: [],
      emergencyContacts: []
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            token: "new-session",
            account: serverAccount,
            accounts: [serverAccount],
            snapshot,
            revision: 0
          }),
          {
            status: 201,
            headers: {
              "Content-Type": "application/json"
            }
          }
        )
      )
    );

    try {
      const result = await useAppStore
        .getState()
        .registerAccount({
          username: "new_elder",
          password: "secret123",
          displayName: "新老人",
          role: "elder",
          familyCode: "HOME88"
        });
      expect(result.ok).toBe(true);
      const state = useAppStore.getState();
      expect(state.familyCode).toBe("NEWELDER");
      expect(state.profile.name).toBe("新老人");
      expect(state.profile.medicalRecordSummary).toBe(
        undefined
      );
      expect(state.medications).toEqual([]);
      expect(
        state.accounts.find(
          (account) =>
            account.id === state.sessionAccountId
        )?.householdCode
      ).toBe("HOME88");
      expect(
        state.workspaces[
          workspaceKey(
            state.sessionAccountId || "",
            "NEWELDER"
          )
        ]?.medications
      ).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("medication supply tracking", () => {
  it("decrements remaining doses when taken and restores them when undone", () => {
    const initial = createInitialState({ role: "elder", familyCode: "ABC123" });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [
        {
          id: "med-supply",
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
          remainingDoses: 5,
          source: {
            type: "prescription",
            title: "已确认处方",
            capturedAt: "2026-01-01T00:00:00.000Z",
            confirmed: true
          },
          confidence: 1,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z"
        }
      ],
      doseEvents: []
    });

    useAppStore
      .getState()
      .updateDose("med-supply", "2026-12-15T00:00:00.000Z", "taken", "dose-1");
    expect(useAppStore.getState().medications[0].remainingDoses).toBe(4);

    useAppStore
      .getState()
      .updateDose("med-supply", "2026-12-15T00:00:00.000Z", "pending", "dose-1");
    expect(useAppStore.getState().medications[0].remainingDoses).toBe(5);

    useAppStore
      .getState()
      .updateDose("med-supply", "2026-12-15T00:00:00.000Z", "taken", "dose-1");
    useAppStore
      .getState()
      .cancelDoseRecord("med-supply", "2026-12-15T00:00:00.000Z", "dose-1");
    expect(useAppStore.getState().medications[0].remainingDoses).toBe(5);
  });
});

describe("medication schedule edits", () => {
  it("carries today's confirmed dose to the new time and marks the schedule update", () => {
    vi.useFakeTimers();
    vi.setSystemTime(
      new Date("2026-12-23T12:05:00+08:00")
    );
    try {
      const initial = createInitialState({
        role: "elder",
        familyCode: "SCHED88"
      });
      useAppStore.setState({
        ...initial,
        hydrated: true,
        medications: [
          {
            id: "med-schedule",
            name: "维生素D滴剂",
            genericName: "维生素D",
            ingredients: ["维生素D"],
            dosage: "2粒",
            frequency: "每日 1 次",
            times: ["08:00"],
            relation: "随餐",
            instructions: "",
            startDate: "2026-12-23",
            status: "active",
            reminderEnabled: true,
            source: {
              type: "prescription",
              title: "已确认处方",
              capturedAt: "2026-12-23T00:00:00.000Z",
              confirmed: true
            },
            confidence: 1,
            createdAt: "2026-12-23T00:00:00.000Z",
            updatedAt: "2026-12-23T00:00:00.000Z"
          }
        ],
        doseEvents: []
      });
      useAppStore
        .getState()
        .updateDose(
          "med-schedule",
          "2026-12-23T00:00:00.000Z",
          "taken",
          "2026-12-23-med-schedule-08:00"
        );
      useAppStore
        .getState()
        .updateMedication("med-schedule", {
          times: ["12:02"]
        });

      const state = useAppStore.getState();
      expect(
        state.medications[0]
          .reminderScheduleUpdatedAt
      ).toBe("2026-12-23T04:05:00.000Z");
      expect(
        state.doseEvents.find(
          (event) =>
            event.id ===
            "2026-12-23-med-schedule-08:00"
        )
      ).toBeUndefined();
      expect(state.doseEvents[0]).toMatchObject({
        id: "2026-12-23-med-schedule-12:02",
        scheduledAt: "2026-12-23T04:02:00.000Z",
        status: "taken",
        note: "更改用药时间后保留今日记录"
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("post-medication discomfort records", () => {
  it("persists a record, includes it in the cloud summary, and merges it back", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "DIS123"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    const record = {
      id: "discomfort-record-1",
      symptoms: ["dizziness", "stomach"] as const,
      note: "服药后半小时开始",
      medicationNames: ["苯磺酸氨氯地平片"],
      createdAt: "2026-12-17T08:30:00.000Z"
    };

    useAppStore.getState().addDiscomfortRecord({
      ...record,
      symptoms: [...record.symptoms]
    });
    expect(useAppStore.getState().discomfortRecords).toEqual([
      expect.objectContaining({
        id: "discomfort-record-1",
        symptoms: ["dizziness", "stomach"]
      })
    ]);

    const snapshot = useAppStore.getState().getCloudSnapshot();
    expect(snapshot.discomfortRecords).toHaveLength(1);
    expect(snapshot.discomfortRecords?.[0].note).toBe(
      "服药后半小时开始"
    );

    useAppStore.setState({ ...initial, hydrated: true });
    useAppStore.getState().mergeFamilySummary(snapshot);
    expect(useAppStore.getState().discomfortRecords?.[0]).toEqual(
      expect.objectContaining({
        id: "discomfort-record-1",
        medicationNames: ["苯磺酸氨氯地平片"]
      })
    );
  });
});

describe("care coordination records", () => {
  it("records medication changes and explicit missed-dose reasons in the cloud summary", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "CARE12"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    const medication = {
      id: "med-care",
      name: "阿托伐他汀钙片",
      genericName: "阿托伐他汀",
      ingredients: ["阿托伐他汀"],
      dosage: "1片",
      frequency: "每日 1 次",
      times: ["20:00"],
      relation: "睡前",
      instructions: "",
      startDate: "2026-01-01",
      status: "active" as const,
      reminderEnabled: true,
      source: {
        type: "prescription" as const,
        title: "已确认处方",
        capturedAt: "2026-01-01T00:00:00.000Z",
        confirmed: true
      },
      confidence: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z"
    };
    const riskCheck = {
      id: "risk-care",
      level: "low" as const,
      title: "未发现明显相互作用",
      summary: "已完成核查",
      nextStep: "按医嘱使用",
      reasons: [],
      sourceIds: [],
      involvedMedicationIds: ["med-care"],
      medicationSnapshot: ["阿托伐他汀钙片"],
      createdAt: "2026-01-01T00:00:00.000Z"
    };
    useAppStore.getState().addMedication(medication, riskCheck);
    useAppStore
      .getState()
      .updateMedication("med-care", { dosage: "半片" });
    useAppStore
      .getState()
      .updateDose(
        "med-care",
        "2026-12-17T12:00:00.000Z",
        "skipped",
        "dose-care",
        {
          reason: "ran_out",
          reasonNote: "药盒已经空了"
        }
      );

    const state = useAppStore.getState();
    expect(state.medicationChanges?.[0]).toEqual(
      expect.objectContaining({
        medicationId: "med-care",
        action: "updated",
        changedFields: ["dosage"]
      })
    );
    expect(state.medicationChanges?.[1]?.action).toBe("added");
    const snapshot = state.getCloudSnapshot();
    expect(snapshot.medicationChanges).toHaveLength(2);
    expect(
      snapshot.doseEvents.find((event) => event.id === "dose-care")
    ).toEqual(
      expect.objectContaining({
        reason: "ran_out",
        reasonNote: "药盒已经空了"
      })
    );
  });

  it("merges family replies and their read state from another device", () => {
    const initial = createInitialState({
      role: "family",
      familyCode: "CARE12"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    useAppStore.getState().addFamilyReply({
      id: "reply-1",
      message: "马上联系您",
      sentBy: "女儿",
      createdAt: "2026-12-17T08:00:00.000Z"
    });
    expect(useAppStore.getState().familyReplies?.[0].message).toBe(
      "马上联系您"
    );
    useAppStore.getState().markFamilyRepliesRead(["reply-1"]);
    expect(useAppStore.getState().familyReplies?.[0].readAt).toBeTruthy();
  });
});

describe("grouped conversations", () => {
  it("reuses one conversation for repeated visits to the same module group", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });

    const firstId =
      useAppStore.getState().ensureGroupConversation("catalog");
    const secondId =
      useAppStore.getState().ensureGroupConversation("catalog");
    const herbId =
      useAppStore.getState().ensureGroupConversation("herbs");

    expect(secondId).toBe(firstId);
    expect(herbId).not.toBe(firstId);
    const conversations = useAppStore.getState().conversations;
    expect(
      conversations.find((conversation) => conversation.id === firstId)
        ?.groupId
    ).toBe("catalog");
    expect(
      conversations.find((conversation) => conversation.id === herbId)
        ?.groupId
    ).toBe("herbs");
  });

  it("creates a custom group and immediately creates its default conversation", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });

    const groupId =
      useAppStore.getState().createConversationGroup("高血压用药");
    const conversationId =
      useAppStore.getState().ensureGroupConversation(groupId);
    const state = useAppStore.getState();

    expect(state.conversationGroups).toContainEqual(
      expect.objectContaining({
        id: groupId,
        name: "高血压用药",
        system: false
      })
    );
    expect(
      state.conversations.find(
        (conversation) => conversation.id === conversationId
      )?.groupId
    ).toBe(groupId);
  });

  it("never keeps more than 20 conversation records", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });

    for (let index = 0; index < 25; index += 1) {
      useAppStore.getState().createConversation("home");
    }
    const state = useAppStore.getState();

    expect(state.conversations).toHaveLength(20);
    expect(
      state.conversations.some(
        (conversation) => conversation.id === state.activeConversationId
      )
    ).toBe(true);
  });

  it("deletes the last conversation without creating a replacement", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });

    useAppStore
      .getState()
      .deleteConversation(initial.activeConversationId);
    const state = useAppStore.getState();

    expect(state.conversations).toHaveLength(0);
    expect(state.activeConversationId).toBe("");
  });

  it("moves conversations and deletes custom groups without losing records", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    const customGroupId =
      useAppStore.getState().createConversationGroup("哈哈哈");
    const customConversationId =
      useAppStore.getState().ensureGroupConversation(customGroupId);
    const originalConversationId = initial.activeConversationId;

    useAppStore
      .getState()
      .moveConversationToGroup(
        originalConversationId,
        customGroupId
      );
    expect(
      useAppStore
        .getState()
        .conversations.find(
          (conversation) =>
            conversation.id === originalConversationId
        )?.groupId
    ).toBe(customGroupId);

    useAppStore
      .getState()
      .deleteConversationGroup(customGroupId);
    const state = useAppStore.getState();
    expect(
      state.conversationGroups.some(
        (group) => group.id === customGroupId
      )
    ).toBe(false);
    expect(
      state.conversations
        .filter((conversation) =>
          [originalConversationId, customConversationId].includes(
            conversation.id
          )
        )
        .every(
          (conversation) =>
            conversation.groupId ===
            UNGROUPED_CONVERSATION_GROUP_ID
        )
    ).toBe(true);

    useAppStore.getState().deleteConversationGroup("assistant");
    expect(
      useAppStore
        .getState()
        .conversationGroups.some((group) => group.id === "assistant")
    ).toBe(false);
  });

  it("renames and reorders groups and conversations", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });

    useAppStore
      .getState()
      .renameConversationGroup("assistant", "我的问药");
    expect(
      useAppStore
        .getState()
        .conversationGroups.find((group) => group.id === "assistant")
        ?.name
    ).toBe("我的问药");

    useAppStore
      .getState()
      .moveConversationGroupOrder("assistant", 1);
    expect(useAppStore.getState().conversationGroups[1].id).toBe(
      "assistant"
    );
    useAppStore
      .getState()
      .placeConversationGroup("assistant", "home", "before");
    expect(useAppStore.getState().conversationGroups[0].id).toBe(
      "assistant"
    );

    const secondId =
      useAppStore.getState().createConversation("assistant");
    useAppStore
      .getState()
      .renameConversation(secondId, "我的血压记录");
    expect(
      useAppStore
        .getState()
        .conversations.find(
          (conversation) => conversation.id === secondId
        )?.title
    ).toBe("我的血压记录");

    useAppStore
      .getState()
      .moveConversationPosition(secondId, 1, "assistant");
    const second = useAppStore
      .getState()
      .conversations.find(
        (conversation) => conversation.id === secondId
      );
    expect(second?.position).toBe(1);

    const homeConversationId =
      useAppStore.getState().createConversation("home");
    useAppStore
      .getState()
      .placeConversation(
        secondId,
        "home",
        homeConversationId,
        "before"
      );
    const placed = useAppStore
      .getState()
      .conversations.find(
        (conversation) => conversation.id === secondId
      );
    expect(placed?.groupId).toBe("home");
    expect(placed?.position).toBe(0);
  });

  it("supports ungrouped conversations and deleting the final group", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });

    useAppStore
      .getState()
      .placeConversation(
        initial.activeConversationId,
        UNGROUPED_CONVERSATION_GROUP_ID
      );
    expect(
      useAppStore
        .getState()
        .conversations.find(
          (conversation) =>
            conversation.id === initial.activeConversationId
        )?.groupId
    ).toBe(UNGROUPED_CONVERSATION_GROUP_ID);
    expect(
      useAppStore
        .getState()
        .getCloudSnapshot()
        .conversations?.find(
          (conversation) =>
            conversation.id === initial.activeConversationId
        )?.groupId
    ).toBe(UNGROUPED_CONVERSATION_GROUP_ID);

    useAppStore.setState({
      conversationGroups: initial.conversationGroups.filter(
        (group) => group.id === "assistant"
      ),
      conversations: initial.conversations,
      activeConversationId: initial.activeConversationId
    });
    useAppStore
      .getState()
      .deleteConversationGroup("assistant", null);
    expect(useAppStore.getState().conversationGroups).toEqual([]);
    expect(useAppStore.getState().conversations).toEqual([]);
    expect(useAppStore.getState().activeConversationId).toBe("");

    useAppStore.getState().createConversation();
    const recreated = useAppStore.getState();
    expect(recreated.conversationGroups).toEqual([]);
    expect(recreated.conversations).toHaveLength(1);
    expect(recreated.conversations[0].groupId).toBe(
      UNGROUPED_CONVERSATION_GROUP_ID
    );
  });

  it("does not restore conversations deleted locally from a stale cloud snapshot", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    const staleRemoteSnapshot =
      useAppStore.getState().getCloudSnapshot();

    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [],
      conversationGroups: [],
      activeConversationId: "",
      lastSyncedAt: undefined,
      lastLocalSaveAt: initial.lastLocalSaveAt,
      conversationDeletedAt: new Date(
        Date.parse(staleRemoteSnapshot.updatedAt) + 1000
      ).toISOString()
    });
    useAppStore
      .getState()
      .mergeFamilySummary(staleRemoteSnapshot);

    expect(useAppStore.getState().conversations).toEqual([]);
    expect(useAppStore.getState().conversationGroups).toEqual([]);
  });

  it("keeps newer local elder changes when a stale remote snapshot arrives during sync", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "SYNC88"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [],
      lastSyncedAt: "2026-12-19T08:00:00.000Z",
      lastLocalSaveAt: "2026-12-19T08:00:05.000Z"
    });
    const staleRemote = {
      ...useAppStore.getState().getCloudSnapshot(),
      updatedAt: "2026-12-19T08:00:02.000Z",
      medications: []
    };
    const localMedication = {
      id: "med-local-new",
      name: "氨氯地平片",
      genericName: "氨氯地平",
      ingredients: ["氨氯地平"],
      dosage: "1片",
      frequency: "每日 1 次",
      times: ["08:00"],
      relation: "饭后",
      instructions: "",
      startDate: "2026-12-19",
      status: "active" as const,
      reminderEnabled: true,
      source: {
        type: "medicine-label" as const,
        title: "手动录入",
        capturedAt: "2026-12-19T08:00:05.000Z",
        confirmed: true
      },
      confidence: 1,
      createdAt: "2026-12-19T08:00:05.000Z",
      updatedAt: "2026-12-19T08:00:05.000Z"
    };
    useAppStore.setState((state) => ({
      medications: [localMedication],
      profile: {
        ...state.profile,
        name: "本地最新称呼"
      }
    }));
    useAppStore
      .getState()
      .mergeFamilySummary(staleRemote);
    expect(
      useAppStore
        .getState()
        .medications.map((item) => item.id)
    ).toEqual(["med-local-new"]);
    expect(useAppStore.getState().profile.name).toBe(
      "本地最新称呼"
    );
  });

  it("recreates the requested default group without creating a new conversation", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversationGroups: initial.conversationGroups.filter(
        (group) => group.id !== "assistant"
      ),
      conversations: [],
      activeConversationId: ""
    });
    const groupId =
      useAppStore.getState().ensureConversationGroup("assistant");
    const state = useAppStore.getState();
    expect(groupId).toBe("assistant");
    expect(
      state.conversationGroups.some(
        (group) => group.id === "assistant"
      )
    ).toBe(true);
    expect(state.conversations).toEqual([]);
  });

  it("moves only the dragged conversation into a group and leaves ungrouped conversations untouched", () => {
    const initial = createInitialState({
      role: "elder",
      familyCode: "GRP123"
    });
    const timestamp = "2026-12-17T09:00:00.000Z";
    useAppStore.setState({
      ...initial,
      hydrated: true,
      conversations: [
        {
          id: "assistant-a",
          title: "问药对话",
          groupId: "assistant",
          createdAt: timestamp,
          updatedAt: timestamp,
          messages: []
        },
        {
          id: "home-to-move",
          title: "要拖入的对话",
          groupId: "home",
          createdAt: timestamp,
          updatedAt: timestamp,
          messages: []
        },
        {
          id: "ungrouped-untouched",
          title: "不该移动的对话",
          groupId: UNGROUPED_CONVERSATION_GROUP_ID,
          createdAt: timestamp,
          updatedAt: timestamp,
          messages: []
        }
      ],
      activeConversationId: "assistant-a"
    });

    useAppStore
      .getState()
      .placeConversation(
        "home-to-move",
        "assistant",
        "assistant-a",
        "after"
      );
    const state = useAppStore.getState();
    expect(
      state.conversations.find(
        (conversation) => conversation.id === "home-to-move"
      )?.groupId
    ).toBe("assistant");
    expect(
      state.conversations.find(
        (conversation) =>
          conversation.id === "ungrouped-untouched"
      )?.groupId
    ).toBe(UNGROUPED_CONVERSATION_GROUP_ID);
  });

  it("removes stale server-backed admin accounts after syncing with the server", () => {
    const createdAt = "2026-12-19T08:00:00.000Z";
    const current: LocalAccount = {
      id: "local-manage",
      username: "manage",
      displayName: "管理员",
      role: "admin",
      familyCode: "",
      linkedFamilyCodes: [],
      serverAccountId: "server-manage",
      passwordHash: "",
      passwordSalt: "",
      createdAt
    };
    const staleTestAdmin: LocalAccount = {
      ...current,
      id: "local-e2e-admin",
      username: "e2e_admin_123456",
      displayName: "测试管理员",
      serverAccountId: "server-e2e-admin"
    };
    useAppStore.setState({
      ...createInitialState({ role: "admin" }),
      hydrated: true,
      accounts: [current, staleTestAdmin],
      sessionAccountId: current.id
    });
    const serverAccounts: ServerAccount[] = [
      {
        id: "server-manage",
        username: "manage",
        displayName: "管理员",
        role: "admin",
        familyCode: "",
        linkedFamilyCodes: [],
        createdAt
      }
    ];
    useAppStore
      .getState()
      .syncServerAccounts(serverAccounts, "admin-session");
    expect(
      useAppStore
        .getState()
        .accounts.map((account) => account.username)
    ).toEqual(["manage"]);
  });
});

describe("account switching and self-only management", () => {
  const makeAccount = (
    overrides: Partial<LocalAccount> &
      Pick<LocalAccount, "id" | "username" | "role">
  ): LocalAccount => ({
    displayName: overrides.username,
    familyCode: "HOME88",
    linkedFamilyCodes: ["HOME88"],
    serverAccountId: `server-${overrides.id}`,
    passwordHash: "",
    passwordSalt: "",
    createdAt: "2026-12-19T00:00:00.000Z",
    ...overrides
  });

  it("rejects direct switching to every other account while keeping the current session", async () => {
    const current = makeAccount({
      id: "elder-home",
      username: "elder_home",
      role: "elder"
    });
    const linkedFamily = makeAccount({
      id: "family-home",
      username: "family_home",
      role: "family"
    });
    const otherFamily = makeAccount({
      id: "elder-other",
      username: "elder_other",
      role: "elder",
      familyCode: "OTHER9",
      linkedFamilyCodes: ["OTHER9"]
    });
    const admin = makeAccount({
      id: "admin-account",
      username: "admin_account",
      role: "admin",
      familyCode: "",
      linkedFamilyCodes: []
    });
    useAppStore.setState({
      ...createInitialState({
        role: "elder",
        familyCode: "HOME88"
      }),
      hydrated: true,
      accounts: [
        current,
        linkedFamily,
        otherFamily,
        admin
      ],
      sessionAccountId: current.id,
      workspaces: {}
    });

    const otherResult = await useAppStore
      .getState()
      .switchAccount(otherFamily.id);
    expect(otherResult.ok).toBe(false);
    expect(otherResult.error).toContain("不能直接切换");

    const adminResult = await useAppStore
      .getState()
      .switchAccount(admin.id);
    expect(adminResult.ok).toBe(false);
    expect(adminResult.error).toContain("单独登录");

    const familyResult = await useAppStore
      .getState()
      .switchAccount(linkedFamily.id);
    expect(familyResult.ok).toBe(false);
    expect(familyResult.error).toContain("不能直接切换");
    expect(useAppStore.getState().role).toBe("elder");
    expect(useAppStore.getState().sessionAccountId).toBe(
      current.id
    );
  });

  it("moves a migrated elder to a clean isolated workspace when the server assigns a new data key", () => {
    const current = makeAccount({
      id: "elder-a",
      username: "elder_a",
      displayName: "刘叔叔",
      role: "elder",
      serverAccountId: "server-a",
      householdCode: "123321",
      familyCode: "123321",
      linkedFamilyCodes: ["123321"]
    });
    const initial = createInitialState({
      role: "elder",
      familyCode: "123321"
    });
    initial.profile.name = "刘叔叔";
    initial.medications = [
      {
        id: "inherited-med",
        name: "阿司匹林",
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
          title: "旧共享数据",
          capturedAt: "2026-01-01T00:00:00.000Z",
          confirmed: true
        },
        confidence: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z"
      }
    ];
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [current],
      sessionAccountId: current.id,
      workspaces: {}
    });

    useAppStore.getState().syncServerAccounts(
      [
        {
          id: "server-a",
          username: "elder_a",
          displayName: "李阿姨",
          role: "elder",
          householdCode: "123321",
          familyCode: "ELDERA01",
          linkedFamilyCodes: ["ELDERA01"],
          createdAt: "2026-01-01T00:00:00.000Z"
        }
      ],
      "session-a"
    );

    const state = useAppStore.getState();
    expect(state.familyCode).toBe("ELDERA01");
    expect(state.profile.name).toBe("李阿姨");
    expect(state.medications).toEqual([]);
    expect(
      state.workspaces[
        workspaceKey(current.id, "ELDERA01")
      ]
    ).toBeDefined();
  });

  it("rejects password verification and deletion for any non-current family account", async () => {
    const current = makeAccount({
      id: "elder-home",
      username: "elder_home",
      role: "elder"
    });
    const linkedFamily = makeAccount({
      id: "family-home",
      username: "family_home",
      role: "family"
    });
    useAppStore.setState({
      ...createInitialState({
        role: "elder",
        familyCode: "HOME88"
      }),
      hydrated: true,
      accounts: [current, linkedFamily],
      sessionAccountId: current.id,
      workspaces: {}
    });

    await expect(
      useAppStore
        .getState()
        .verifyAccountPassword(
          linkedFamily.id,
          "not-allowed"
        )
    ).resolves.toBe(false);
    await expect(
      useAppStore
        .getState()
        .deleteLinkedAccount(
          linkedFamily.id,
          "not-allowed"
        )
    ).resolves.toEqual(
      expect.objectContaining({
        ok: false,
        error: expect.stringContaining(
          "只能删除当前登录账号"
        )
      })
    );
    expect(
      useAppStore
        .getState()
        .accounts.some(
          (account) =>
            account.id === linkedFamily.id
        )
    ).toBe(true);
  });

  it("deletes the current account when its own password is confirmed", async () => {
    const passwordRecord =
      await createPasswordRecord("secret123");
    const current = makeAccount({
      id: "family-self",
      username: "family_self",
      role: "family",
      serverAccountId: undefined,
      ...passwordRecord
    });
    const other = makeAccount({
      id: "elder-home",
      username: "elder_home",
      role: "elder"
    });
    useAppStore.setState({
      ...createInitialState({
        role: "family",
        familyCode: "HOME88"
      }),
      hydrated: true,
      accounts: [current, other],
      sessionAccountId: current.id,
      workspaces: {}
    });

    await expect(
      useAppStore
        .getState()
        .deleteLinkedAccount(
          current.id,
          "secret123"
        )
    ).resolves.toEqual({ ok: true });
    expect(
      useAppStore
        .getState()
        .accounts.map((account) => account.id)
    ).toEqual([other.id]);
    expect(
      useAppStore.getState().sessionAccountId
    ).toBeUndefined();
  });
});
