import { useEffect, useRef } from "react";
import { tr } from "./i18n";
import { startSpeechWithAutoplayRecovery } from "./speechAutoplay";
import {
  speakText,
  type VoiceMode
} from "./speech";
import type { UserRole } from "../types";

const ENTRY_ANNOUNCED_PREFIX =
  "zhiyao-elder-entry-announced:";

type SpeakText = (
  text: string,
  enabled?: boolean,
  voiceMode?: VoiceMode,
  customVoiceId?: string
) => Promise<boolean>;

export function elderEntryAnnouncementText(
  wakeSupported: boolean
): string {
  return wakeSupported
    ? tr(
        "您好，我是小智用药助手。语音唤醒已经开启，直接说“小智小智”就能叫我；不需要时，可以点击页面上的语音唤醒按钮关闭。"
      )
    : tr(
        "您好，我是小智用药助手。您可以点击麦克风，直接和我说话。"
      );
}

export function useElderEntryAnnouncement(options: {
  hydrated: boolean;
  sessionAccountId?: string;
  role: UserRole;
  wakeArmed: boolean;
  wakeSupported: boolean;
  voiceEnabled: boolean;
  soundEnabled: boolean;
  voiceMode: VoiceMode;
  customVoiceId?: string;
  speak?: SpeakText;
}) {
  const previousAccountRef = useRef("");
  const activeAttemptRef = useRef("");

  useEffect(() => {
    const storageKey = options.sessionAccountId
      ? `${ENTRY_ANNOUNCED_PREFIX}${options.sessionAccountId}`
      : "";
    if (!options.sessionAccountId) {
      if (previousAccountRef.current) {
        try {
          window.sessionStorage.removeItem(
            `${ENTRY_ANNOUNCED_PREFIX}${previousAccountRef.current}`
          );
        } catch {
          // Session storage is optional.
        }
      }
      previousAccountRef.current = "";
      activeAttemptRef.current = "";
      return;
    }
    if (
      previousAccountRef.current &&
      previousAccountRef.current !==
        options.sessionAccountId
    ) {
      try {
        window.sessionStorage.removeItem(
          `${ENTRY_ANNOUNCED_PREFIX}${previousAccountRef.current}`
        );
      } catch {
        // Session storage is optional.
      }
      activeAttemptRef.current = "";
    }
    previousAccountRef.current =
      options.sessionAccountId;
    if (
      !options.hydrated ||
      options.role !== "elder" ||
      !options.wakeArmed ||
      !options.voiceEnabled ||
      !options.soundEnabled
    ) {
      return;
    }
    try {
      if (
        window.sessionStorage.getItem(storageKey) ===
        "1"
      ) {
        return;
      }
    } catch {
      // Session storage is optional.
    }
    if (activeAttemptRef.current === storageKey) return;
    activeAttemptRef.current = storageKey;
    const speak = options.speak || speakText;
    const text = elderEntryAnnouncementText(
      options.wakeSupported
    );
    const stopAttempt = startSpeechWithAutoplayRecovery({
      speak: () =>
        speak(
          text,
          true,
          options.voiceMode,
          options.customVoiceId
        ),
      onStarted: () => {
        if (activeAttemptRef.current === storageKey) {
          activeAttemptRef.current = "";
        }
        try {
          window.sessionStorage.setItem(storageKey, "1");
        } catch {
          // Session storage is optional.
        }
      }
    });
    return () => {
      stopAttempt();
      if (activeAttemptRef.current === storageKey) {
        activeAttemptRef.current = "";
      }
    };
  }, [
    options.hydrated,
    options.sessionAccountId,
    options.role,
    options.wakeArmed,
    options.wakeSupported,
    options.voiceEnabled,
    options.soundEnabled,
    options.voiceMode,
    options.customVoiceId,
    options.speak
  ]);
}
