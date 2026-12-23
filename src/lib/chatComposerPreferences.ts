import type { AnswerMode } from "./riskEngine";

export type PersistedComposerSkill =
  | "catalog"
  | "herbs";

export interface ChatComposerPreferences {
  answerMode: AnswerMode;
  composerSkill?: PersistedComposerSkill;
}

export const CHAT_COMPOSER_PREFERENCES_PREFIX =
  "zhiyao-chat-composer:";

const DEFAULT_PREFERENCES: ChatComposerPreferences = {
  answerMode: "safety"
};

function storageKey(accountId?: string): string {
  return `${CHAT_COMPOSER_PREFERENCES_PREFIX}${encodeURIComponent(
    accountId?.trim() || "guest"
  )}`;
}

function isAnswerMode(value: unknown): value is AnswerMode {
  return (
    value === "quick" ||
    value === "safety" ||
    value === "detailed"
  );
}

function isComposerSkill(
  value: unknown
): value is PersistedComposerSkill {
  return value === "catalog" || value === "herbs";
}

function resolveStorage(storage?: Storage): Storage | undefined {
  if (storage) return storage;
  return typeof window === "undefined"
    ? undefined
    : window.localStorage;
}

export function loadChatComposerPreferences(
  accountId?: string,
  storage?: Storage
): ChatComposerPreferences {
  try {
    const raw = resolveStorage(storage)?.getItem(
      storageKey(accountId)
    );
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as {
      answerMode?: unknown;
      composerSkill?: unknown;
    };
    return {
      answerMode: isAnswerMode(parsed.answerMode)
        ? parsed.answerMode
        : DEFAULT_PREFERENCES.answerMode,
      composerSkill: isComposerSkill(parsed.composerSkill)
        ? parsed.composerSkill
        : undefined
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function saveChatComposerPreferences(
  accountId: string | undefined,
  preferences: ChatComposerPreferences,
  storage?: Storage
): void {
  try {
    resolveStorage(storage)?.setItem(
      storageKey(accountId),
      JSON.stringify({
        answerMode: isAnswerMode(preferences.answerMode)
          ? preferences.answerMode
          : DEFAULT_PREFERENCES.answerMode,
        composerSkill: isComposerSkill(
          preferences.composerSkill
        )
          ? preferences.composerSkill
          : undefined
      })
    );
  } catch {
    // Local storage may be unavailable in private or restricted contexts.
  }
}
