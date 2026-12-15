import type { AppPreferences, LearnedDialect } from "../types";
import { isAppLocale, isChineseDialect } from "./i18n";

export const DEFAULT_VOICE_MODE: AppPreferences["voiceMode"] = "warm";
export const CUSTOM_VOICE_NAME_MAX_LENGTH = 24;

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
  const chineseDialect =
    activeLearnedDialect?.baseDialect ||
    (isChineseDialect(preferences.chineseDialect)
      ? preferences.chineseDialect
      : "mandarin");
  return {
    ...preferences,
    locale: isAppLocale(preferences.locale) ? preferences.locale : "zh-CN",
    chineseDialect,
    customDialectName:
      activeLearnedDialect?.baseDialect === "custom"
        ? activeLearnedDialect.name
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
    voiceMode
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
