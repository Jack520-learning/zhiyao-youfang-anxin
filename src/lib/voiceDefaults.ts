import type { AppPreferences } from "../types";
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
  return {
    ...preferences,
    locale: isAppLocale(preferences.locale) ? preferences.locale : "zh-CN",
    chineseDialect: isChineseDialect(preferences.chineseDialect)
      ? preferences.chineseDialect
      : "mandarin",
    customDialectName:
      String(preferences.customDialectName || "").trim().slice(0, 24) ||
      undefined,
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
