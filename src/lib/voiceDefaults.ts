import type { AppPreferences, LearnedDialect } from "../types";
import { isAppLocale, isChineseDialect } from "./i18n";
import {
  filterDeletedLongTermMemories,
  mergeLongTermMemoryState,
  normalizeLongTermMemories,
  normalizeLongTermMemoryTombstones
} from "./longTermMemory";
import { normalizeDetectedDialect } from "./learnedDialects";

export const DEFAULT_VOICE_MODE: AppPreferences["voiceMode"] = "warm";
export const CUSTOM_VOICE_NAME_MAX_LENGTH = 24;

export const SHARED_SPEECH_PREFERENCE_KEYS = [
  "remindersEnabled",
  "soundEnabled",
  "voiceMode",
  "customVoiceId",
  "customVoiceName",
  "customVoices",
  "chineseDialect",
  "customDialectName",
  "learnedDialects",
  "activeLearnedDialectId",
  "fontScale",
  "highContrast",
  "assistantMemories",
  "assistantMemoryUpdatedAt",
  "assistantMemoryTombstones"
] as const;

export function normalizeCustomVoiceName(
  value: unknown,
  fallbackIndex = 0
): string {
  const clean = String(value || "")
    .trim()
    .slice(0, CUSTOM_VOICE_NAME_MAX_LENGTH);
  return clean || `我的专属音色 ${fallbackIndex + 1}`;
}

export function nextCustomVoiceName(
  customVoices: Array<{ name: string }>
): string {
  const names = new Set(customVoices.map((voice) => voice.name));
  let index = customVoices.length + 1;
  while (names.has(`我的专属音色 ${index}`)) index += 1;
  return `我的专属音色 ${index}`;
}

export function normalizeVoiceMode(
  value: unknown,
  customVoiceId?: string
): AppPreferences["voiceMode"] {
  if (value === "custom" && customVoiceId) return "custom";
  if (
    value === "warm" ||
    value === "clear" ||
    value === "male" ||
    value === "calm"
  ) {
    return value;
  }
  return DEFAULT_VOICE_MODE;
}

export function sanitizeVoicePreferences(
  preferences: AppPreferences
): AppPreferences {
  const seen = new Set<string>();
  const customVoices = preferences.customVoices
    .filter((voice) => {
      if (
        !/^qwen-audio-/.test(voice.id) ||
        seen.has(voice.id)
      ) {
        return false;
      }
      seen.add(voice.id);
      return true;
    })
    .map((voice, index) => ({
      ...voice,
      name: normalizeCustomVoiceName(voice.name, index)
    }));
  const customVoiceId =
    preferences.customVoiceId &&
    customVoices.some((voice) => voice.id === preferences.customVoiceId)
      ? preferences.customVoiceId
      : undefined;
  const voiceMode = normalizeVoiceMode(
    preferences.voiceMode,
    customVoiceId
  );
  const seenLearnedIds = new Set<string>();
  const seenLearnedNames = new Set<string>();
  const learnedDialects: LearnedDialect[] = (
    Array.isArray(preferences.learnedDialects)
      ? preferences.learnedDialects
      : []
  )
    .filter(
      (entry): entry is LearnedDialect =>
        Boolean(entry) &&
        typeof entry.id === "string" &&
        /^learned:[A-Za-z0-9_-]+$/.test(entry.id) &&
        isChineseDialect(entry.baseDialect)
    )
    .map((entry, index) => {
      const name =
        String(entry.name || "")
          .trim()
          .slice(0, 24) || `我的方言 ${index + 1}`;
      return {
        id: entry.id,
        name,
        baseDialect: entry.baseDialect,
        createdAt:
          typeof entry.createdAt === "string" &&
          Number.isFinite(Date.parse(entry.createdAt))
            ? entry.createdAt
            : new Date().toISOString()
      };
    })
    .filter((entry) => {
      if (
        seenLearnedIds.has(entry.id) ||
        seenLearnedNames.has(entry.name)
      ) {
        return false;
      }
      seenLearnedIds.add(entry.id);
      seenLearnedNames.add(entry.name);
      return true;
    });
  const activeLearnedDialectId = learnedDialects.some(
    (entry) => entry.id === preferences.activeLearnedDialectId
  )
    ? preferences.activeLearnedDialectId
    : undefined;
  const activeLearnedDialect = learnedDialects.find(
    (entry) => entry.id === activeLearnedDialectId
  );
  const requestedDialect = isChineseDialect(
    preferences.chineseDialect
  )
    ? preferences.chineseDialect
    : "mandarin";
  const legacyManualCustom =
    requestedDialect === "custom" &&
    !activeLearnedDialect;
  const migratedLegacyDialect = legacyManualCustom
    ? normalizeDetectedDialect(
        preferences.customDialectName
      )
    : null;
  const chineseDialect =
    activeLearnedDialect?.baseDialect ||
    (legacyManualCustom
      ? migratedLegacyDialect &&
        migratedLegacyDialect.baseDialect !== "custom"
        ? migratedLegacyDialect.baseDialect
        : "mandarin"
      : requestedDialect);
  const assistantMemoryTombstones =
    normalizeLongTermMemoryTombstones(
      preferences.assistantMemoryTombstones
    );
  return {
    ...preferences,
    locale: isAppLocale(preferences.locale) ? preferences.locale : "zh-CN",
    chineseDialect,
    customDialectName:
      activeLearnedDialect?.baseDialect === "custom"
        ? activeLearnedDialect.name
        : legacyManualCustom
          ? undefined
          : String(preferences.customDialectName || "")
              .trim()
              .slice(0, 24) || undefined,
    learnedDialects,
    activeLearnedDialectId,
    customVoices,
    customVoiceId,
    customVoiceName: customVoiceId
      ? preferences.customVoiceName ||
        customVoices.find((voice) => voice.id === customVoiceId)?.name
      : undefined,
    voiceMode,
    assistantMemories: filterDeletedLongTermMemories(
      normalizeLongTermMemories(
        preferences.assistantMemories
      ),
      assistantMemoryTombstones
    ),
    assistantMemoryTombstones
  };
}

export function isLocalSpeechSettingNewer(
  remoteUpdatedAt?: string,
  localUpdatedAt?: string
): boolean {
  if (!localUpdatedAt) return false;
  if (!remoteUpdatedAt) return true;
  const remoteTime = new Date(remoteUpdatedAt).getTime();
  const localTime = new Date(localUpdatedAt).getTime();
  if (!Number.isFinite(localTime)) return false;
  if (!Number.isFinite(remoteTime)) return true;
  return localTime > remoteTime;
}

export function updateTouchesSharedSpeech(
  preferences: Partial<AppPreferences>
): boolean {
  return SHARED_SPEECH_PREFERENCE_KEYS.some(
    (key) => key in preferences
  );
}

export function sharedSpeechPreferences(
  preferences: AppPreferences
): Partial<AppPreferences> {
  return {
    remindersEnabled: preferences.remindersEnabled,
    soundEnabled: preferences.soundEnabled,
    speechUpdatedAt: preferences.speechUpdatedAt,
    voiceMode: preferences.voiceMode,
    customVoiceId: preferences.customVoiceId || "",
    customVoiceName: preferences.customVoiceName || "",
    customVoices: preferences.customVoices.map((voice) => ({
      ...voice
    })),
    chineseDialect: preferences.chineseDialect,
    customDialectName: preferences.customDialectName || "",
    learnedDialects: (preferences.learnedDialects ?? []).map(
      (entry) => ({ ...entry })
    ),
    activeLearnedDialectId:
      preferences.activeLearnedDialectId || "",
    fontScale: preferences.fontScale,
    highContrast: preferences.highContrast,
    assistantMemories: normalizeLongTermMemories(
      preferences.assistantMemories
    ).map((item) => ({ ...item })),
    assistantMemoryUpdatedAt:
      preferences.assistantMemoryUpdatedAt || "",
    assistantMemoryTombstones: {
      ...normalizeLongTermMemoryTombstones(
        preferences.assistantMemoryTombstones
      )
    }
  };
}

export function sharedSpeechFingerprint(
  preferences: AppPreferences
): string {
  const shared = sharedSpeechPreferences(preferences);
  return JSON.stringify({
    remindersEnabled: shared.remindersEnabled,
    soundEnabled: shared.soundEnabled,
    voiceMode: shared.voiceMode,
    customVoiceId: shared.customVoiceId,
    customVoiceName: shared.customVoiceName,
    customVoices: shared.customVoices,
    chineseDialect: shared.chineseDialect,
    customDialectName: shared.customDialectName,
    learnedDialects: shared.learnedDialects,
    activeLearnedDialectId: shared.activeLearnedDialectId,
    fontScale: shared.fontScale,
    highContrast: shared.highContrast,
    assistantMemories: shared.assistantMemories,
    assistantMemoryUpdatedAt:
      shared.assistantMemoryUpdatedAt,
    assistantMemoryTombstones:
      shared.assistantMemoryTombstones
  });
}

/**
 * 同步共享的方言、语音和适老化显示设置，同时保留本机专属的语言和通知权限。
 * speechUpdatedAt 用于解决老人端与家属端同时修改时的冲突。
 */
export function mergeSharedSpeechPreferencesFromCloud(
  local: AppPreferences,
  remote?: AppPreferences
): AppPreferences {
  if (!remote) return local;
  const keepLocal = isLocalSpeechSettingNewer(
    remote.speechUpdatedAt,
    local.speechUpdatedAt
  );
  const source = keepLocal ? local : remote;
  const keepLocalMemory = isLocalSpeechSettingNewer(
    remote.assistantMemoryUpdatedAt,
    local.assistantMemoryUpdatedAt
  );
  const memorySource = keepLocalMemory ? local : remote;
  const mergedMemory = mergeLongTermMemoryState({
    localItems: local.assistantMemories ?? [],
    localTombstones:
      local.assistantMemoryTombstones,
    remoteItems: remote.assistantMemories ?? [],
    remoteTombstones:
      remote.assistantMemoryTombstones
  });
  return sanitizeVoicePreferences({
    ...local,
    remindersEnabled:
      source.remindersEnabled ?? local.remindersEnabled,
    soundEnabled: source.soundEnabled ?? local.soundEnabled,
    speechUpdatedAt:
      source.speechUpdatedAt ?? local.speechUpdatedAt,
    voiceMode: source.voiceMode ?? local.voiceMode,
    customVoiceId: source.customVoiceId,
    customVoiceName: source.customVoiceName,
    customVoices:
      source.customVoices ?? local.customVoices,
    chineseDialect:
      source.chineseDialect ?? local.chineseDialect,
    customDialectName: source.customDialectName,
    learnedDialects:
      source.learnedDialects ?? local.learnedDialects,
    activeLearnedDialectId: source.activeLearnedDialectId,
    notificationsEnabled: local.notificationsEnabled,
    fontScale: source.fontScale ?? local.fontScale,
    highContrast: source.highContrast ?? local.highContrast,
    assistantMemories: mergedMemory.items,
    assistantMemoryUpdatedAt:
      memorySource.assistantMemoryUpdatedAt ??
      local.assistantMemoryUpdatedAt,
    assistantMemoryTombstones: mergedMemory.tombstones,
    locale: local.locale
  });
}
