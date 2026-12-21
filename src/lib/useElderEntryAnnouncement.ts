import { useEffect, useRef } from "react";
import { tr } from "./i18n";
import {
  speakText,
  type VoiceMode
} from "./speech";
import type { UserRole } from "../types";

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
        "您好，我是小智用药助手。语音唤醒已开启，说“小智小智”就能叫我。"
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
  const lastAnnouncedAccountRef = useRef("");

  useEffect(() => {
    if (!options.sessionAccountId) {
      lastAnnouncedAccountRef.current = "";
      return;
    }
    if (
      !options.hydrated ||
      options.role !== "elder" ||
      !options.wakeArmed ||
      !options.voiceEnabled ||
      !options.soundEnabled
    ) {
      return;
    }
    if (
      lastAnnouncedAccountRef.current ===
      options.sessionAccountId
    ) {
      return;
    }

    lastAnnouncedAccountRef.current =
      options.sessionAccountId;
    let cancelled = false;
    let retryBound = false;
    const speak = options.speak || speakText;
    const text = elderEntryAnnouncementText(
      options.wakeSupported
    );

    function removeRetryListeners() {
      if (!retryBound) return;
      window.removeEventListener(
        "pointerdown",
        retry
      );
      window.removeEventListener("keydown", retry);
      retryBound = false;
    }
    function retry() {
      removeRetryListeners();
      if (!cancelled) void attempt();
    }
    function bindRetry() {
      if (retryBound || cancelled) return;
      retryBound = true;
      window.addEventListener("pointerdown", retry);
      window.addEventListener("keydown", retry);
    }
    async function attempt() {
      try {
        const started = await speak(
          text,
          true,
          options.voiceMode,
          options.customVoiceId
        );
        if (!started && !cancelled) bindRetry();
      } catch {
        if (!cancelled) bindRetry();
      }
    }

    void attempt();
    return () => {
      cancelled = true;
      removeRetryListeners();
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
