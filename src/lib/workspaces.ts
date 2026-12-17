import { createInitialState } from "../data/seed";
import { collectTrackableRiskChecks } from "./riskTracking";
import {
  isLocalSpeechSettingNewer,
  sanitizeVoicePreferences
} from "./voiceDefaults";
import {
  mergeConversationGroups,
  normalizeConversationGroups,
  normalizeConversations
} from "./conversationGroups";
import { normalizeDiscomfortRecords } from "./discomfort";
import { normalizeMedicationChanges } from "./medicationChanges";
import { normalizeFamilyReplies } from "./familyCare";
import type {
  AccountWorkspace,
  AppPreferences,
  AppState,
  CloudSnapshot,
  ElderProfile,
  LocalAccount
} from "../types";

export function normalizeFamilyCode(value: string): string {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export function getLinkedFamilyCodes(account: LocalAccount): string[] {
  const storedCodes = Array.isArray(account.linkedFamilyCodes)
    ? account.linkedFamilyCodes
    : [account.familyCode];
  return Array.from(
    new Set(
      storedCodes
        .map(normalizeFamilyCode)
        .filter(Boolean)
    )
  );
}

export function workspaceKey(accountId: string, familyCode: string): string {
  return `${accountId}::${normalizeFamilyCode(familyCode)}`;
}

export function captureWorkspace(state: AppState): AccountWorkspace {
  return {
    familyCode: state.familyCode,
    profile: { ...state.profile },
    emergencyContacts: [...state.emergencyContacts],
    consent: { ...state.consent },
    medications: [...state.medications],
    doseEvents: [...state.doseEvents],
    riskChecks: [...state.riskChecks],
    conversations: [...state.conversations],
    conversationGroups: [...state.conversationGroups],
    activeConversationId: state.activeConversationId,
    intakeDraft: state.intakeDraft,
    auditEvents: [...state.auditEvents],
    familyAlerts: [...state.familyAlerts],
    discomfortRecords: [...(state.discomfortRecords ?? [])],
    medicationChanges: [...(state.medicationChanges ?? [])],
    familyReplies: [...(state.familyReplies ?? [])],
    preferences: {
      ...state.preferences,
      customVoices: [...state.preferences.customVoices],
      learnedDialects: [
        ...(state.preferences.learnedDialects ?? [])
      ]
    },
    lastLocalSaveAt: state.lastLocalSaveAt,
    conversationDeletedAt: state.conversationDeletedAt,
    lastSyncedAt: state.lastSyncedAt,
    cloudRevision: state.cloudRevision
  };
}

export function workspacePatch(
  workspace: AccountWorkspace
): Pick<
  AppState,
  | "familyCode"
  | "profile"
  | "emergencyContacts"
  | "consent"
  | "medications"
  | "doseEvents"
  | "riskChecks"
  | "conversations"
  | "conversationGroups"
  | "activeConversationId"
  | "intakeDraft"
  | "auditEvents"
  | "familyAlerts"
  | "discomfortRecords"
  | "medicationChanges"
  | "familyReplies"
  | "preferences"
  | "lastLocalSaveAt"
  | "conversationDeletedAt"
  | "lastSyncedAt"
  | "cloudRevision"
> {
  return {
    familyCode: workspace.familyCode,
    profile: workspace.profile,
    emergencyContacts: workspace.emergencyContacts,
    consent: workspace.consent,
    medications: workspace.medications,
    doseEvents: workspace.doseEvents,
    riskChecks: workspace.riskChecks,
    conversations: workspace.conversations,
    conversationGroups: normalizeConversationGroups(
      workspace.conversationGroups
    ),
    activeConversationId: workspace.activeConversationId,
    intakeDraft: workspace.intakeDraft,
    auditEvents: workspace.auditEvents,
    familyAlerts: workspace.familyAlerts,
    discomfortRecords: normalizeDiscomfortRecords(
      workspace.discomfortRecords
    ),
    medicationChanges: normalizeMedicationChanges(
      workspace.medicationChanges
    ),
    familyReplies: normalizeFamilyReplies(
      workspace.familyReplies
    ),
    preferences: workspace.preferences,
    lastLocalSaveAt: workspace.lastLocalSaveAt,
    conversationDeletedAt: workspace.conversationDeletedAt,
    lastSyncedAt: workspace.lastSyncedAt,
    cloudRevision: workspace.cloudRevision
  };
}

export function createBlankWorkspace(
  familyCode: string,
  devicePreferences?: AppPreferences
): AccountWorkspace {
  const initial = createInitialState({ familyCode });
  return captureWorkspace({
    ...initial,
    preferences: devicePreferences
      ? sanitizeVoicePreferences({
          ...initial.preferences,
          ...devicePreferences,
          customVoices: [...(devicePreferences.customVoices || [])]
        })
      : initial.preferences
  });
}

export function workspaceFromCloud(
  snapshot: CloudSnapshot,
  cloudRevision?: number,
  localPreferences?: AppPreferences,
  localProfile?: ElderProfile
): AccountWorkspace {
  const workspace = createBlankWorkspace(snapshot.familyCode);
  const devicePreferences = localPreferences ?? workspace.preferences;
  const keepLocalSpeechSetting = isLocalSpeechSettingNewer(
    snapshot.preferences?.speechUpdatedAt,
    devicePreferences.speechUpdatedAt
  );
  const conversationGroups = mergeConversationGroups(
    workspace.conversationGroups,
    snapshot.conversationGroups
  );
  return {
    ...workspace,
    profile: {
      ...workspace.profile,
      name: snapshot.elderName || "",
      age: snapshot.profile.age || 0,
      conditions: snapshot.profile.conditions || [],
      allergies: snapshot.profile.allergies || [],
      timeZone: snapshot.profile.timeZone || workspace.profile.timeZone,
      visionPreference:
        snapshot.profile.visionPreference ?? workspace.profile.visionPreference,
      sex: snapshot.profile.sex ?? workspace.profile.sex,
      heightCm: snapshot.profile.heightCm ?? workspace.profile.heightCm,
      weightKg: snapshot.profile.weightKg ?? workspace.profile.weightKg,
      kidneyFunction:
        snapshot.profile.kidneyFunction ?? workspace.profile.kidneyFunction,
      liverFunction:
        snapshot.profile.liverFunction ?? workspace.profile.liverFunction,
      swallowingDifficulty:
        snapshot.profile.swallowingDifficulty ??
        workspace.profile.swallowingDifficulty,
      alcoholUse:
        snapshot.profile.alcoholUse ?? workspace.profile.alcoholUse,
      medicalRecordSummary:
        snapshot.profile.medicalRecordSummary ??
        localProfile?.medicalRecordSummary ??
        workspace.profile.medicalRecordSummary,
      updatedAt:
        snapshot.profile.updatedAt ??
        localProfile?.updatedAt ??
        workspace.profile.updatedAt,
      healthProfileCompleted:
        snapshot.profile.healthProfileCompleted ??
        Boolean(snapshot.elderName),
      healthProfilePromptSeen:
        snapshot.profile.healthProfilePromptSeen ?? Boolean(snapshot.elderName),
      voiceEnabled:
        snapshot.profile.voiceEnabled ?? workspace.profile.voiceEnabled
    },
    emergencyContacts: snapshot.emergencyContacts || [],
    consent: snapshot.consent,
    medications: snapshot.medications || [],
    doseEvents: snapshot.doseEvents || [],
    riskChecks: collectTrackableRiskChecks(
      snapshot.riskChecks || [],
      snapshot.conversations || []
    ),
    familyAlerts: snapshot.familyAlerts || [],
    discomfortRecords: normalizeDiscomfortRecords(
      snapshot.discomfortRecords
    ),
    medicationChanges: normalizeMedicationChanges(
      snapshot.medicationChanges
    ),
    familyReplies: normalizeFamilyReplies(
      snapshot.familyReplies
    ),
    conversationGroups,
    conversations: normalizeConversations(
      snapshot.conversations || workspace.conversations,
      conversationGroups
    ),
    preferences: snapshot.preferences
      ? sanitizeVoicePreferences({
          ...workspace.preferences,
          ...snapshot.preferences,
          soundEnabled: keepLocalSpeechSetting
            ? devicePreferences.soundEnabled
            : snapshot.preferences.soundEnabled ??
              devicePreferences.soundEnabled,
          speechUpdatedAt: keepLocalSpeechSetting
            ? devicePreferences.speechUpdatedAt
            : snapshot.preferences.speechUpdatedAt,
          voiceMode: keepLocalSpeechSetting
            ? devicePreferences.voiceMode
            : snapshot.preferences.voiceMode ?? devicePreferences.voiceMode,
          customVoiceId: keepLocalSpeechSetting
            ? devicePreferences.customVoiceId
            : snapshot.preferences.customVoiceId,
          customVoiceName: keepLocalSpeechSetting
            ? devicePreferences.customVoiceName
            : snapshot.preferences.customVoiceName,
          customVoices:
            keepLocalSpeechSetting
              ? devicePreferences.customVoices
              : snapshot.preferences.customVoices ??
                devicePreferences.customVoices,
          notificationsEnabled: devicePreferences.notificationsEnabled,
          remindersEnabled: devicePreferences.remindersEnabled,
          fontScale: devicePreferences.fontScale,
          highContrast: devicePreferences.highContrast,
          locale: devicePreferences.locale,
          chineseDialect: devicePreferences.chineseDialect,
          customDialectName: devicePreferences.customDialectName,
          learnedDialects: [
            ...(devicePreferences.learnedDialects ?? [])
          ],
          activeLearnedDialectId:
            devicePreferences.activeLearnedDialectId
        })
      : devicePreferences,
    intakeDraft: snapshot.intakeDraft ?? workspace.intakeDraft,
    lastSyncedAt: snapshot.updatedAt,
    cloudRevision
  };
}

export function saveActiveWorkspace(
  state: AppState
): Record<string, AccountWorkspace> {
  if (!state.sessionAccountId) return state.workspaces;
  return {
    ...state.workspaces,
    [workspaceKey(state.sessionAccountId, state.familyCode)]:
      captureWorkspace(state)
  };
}
