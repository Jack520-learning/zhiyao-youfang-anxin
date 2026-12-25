import {
  useEffect,
  useRef,
  useState
} from "react";
import { tr } from "./i18n";
import { startSpeechWithAutoplayRecovery } from "./speechAutoplay";
import {
  speakText,
  type VoiceMode
} from "./speech";
import type { UserRole } from "../types";

const ENTRY_ANNOUNCED_PREFIX =
  "zhiyao-elder-entry-announced:";
const WAKE_RESUME_AFTER_SPEECH_MS = 450;
const WAKE_HOLD_MAX_MS = 30000;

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
        "您好，我是小智用药助手。语音唤醒已开启，说“小智小智”即可唤醒，点语音唤醒按钮可关闭。"
      )
    : tr(
        "您好，我是小智用药助手。您可以点击麦克风，直接和我说话。"
      );
}

type ElderEntryAnnouncementOptions = {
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
};

function shouldHoldWakeForEntrySpeech(
  options: ElderEntryAnnouncementOptions
): boolean {
  if (
    !options.hydrated ||
    !options.sessionAccountId ||
    options.role !== "elder" ||
    !options.wakeArmed ||
    !options.wakeSupported ||
    !options.voiceEnabled ||
    !options.soundEnabled
  ) {
    return false;
  }
  try {
    return (
      window.sessionStorage.getItem(
        `${ENTRY_ANNOUNCED_PREFIX}${options.sessionAccountId}`
      ) !== "1"
    );
  } catch {
    return true;
  }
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
}): boolean {
  const previousAccountRef = useRef("");
  const activeAttemptRef = useRef("");
  const wakeReleaseTimerRef = useRef(0);
  const [wakeHold, setWakeHold] = useState(
    () => shouldHoldWakeForEntrySpeech(options)
  );
  const shouldHoldNow =
    shouldHoldWakeForEntrySpeech(options);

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
      setWakeHold(false);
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
      setWakeHold(false);
      return;
    }
    try {
      if (
        window.sessionStorage.getItem(storageKey) ===
        "1"
      ) {
        setWakeHold(false);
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
    setWakeHold(
      shouldHoldWakeForEntrySpeech(options)
    );
    window.clearTimeout(
      wakeReleaseTimerRef.current
    );
    wakeReleaseTimerRef.current =
      window.setTimeout(
        () => setWakeHold(false),
        WAKE_HOLD_MAX_MS
      );
    const releaseWake = () => {
      window.clearTimeout(
        wakeReleaseTimerRef.current
      );
      wakeReleaseTimerRef.current =
        window.setTimeout(
          () => setWakeHold(false),
          WAKE_RESUME_AFTER_SPEECH_MS
        );
    };
    const stopAttempt = startSpeechWithAutoplayRecovery({
      speak: () =>
        speak(
          text,
          true,
          options.voiceMode,
          options.customVoiceId
        ),
      onFinished: releaseWake,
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
      window.clearTimeout(
        wakeReleaseTimerRef.current
      );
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

  return wakeHold || shouldHoldNow;
}
