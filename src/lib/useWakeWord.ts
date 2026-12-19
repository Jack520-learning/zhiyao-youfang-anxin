import { useEffect, useRef, useState } from "react";
import { tr } from "./i18n";

interface WakeRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: { readonly transcript: string };
}

interface WakeRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: WakeRecognitionResult;
  };
}

interface WakeRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: WakeRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type WakeRecognitionConstructor = new () => WakeRecognition;

function getWakeRecognitionConstructor():
  | WakeRecognitionConstructor
  | undefined {
  if (typeof window === "undefined") return undefined;
  const speechWindow = window as typeof window & {
    SpeechRecognition?: WakeRecognitionConstructor;
    webkitSpeechRecognition?: WakeRecognitionConstructor;
  };
  return (
    speechWindow.SpeechRecognition ||
    speechWindow.webkitSpeechRecognition
  );
}

export function normalizeWakeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
}

export const WAKE_PHRASES = [
  "小智小智",
  "小志小志",
  "小智小志",
  "小志小智",
  "xiaozhixiaozhi"
];

export function containsWakePhrase(value: string): boolean {
  const normalized = normalizeWakeText(value);
  return WAKE_PHRASES.some((phrase) => normalized.includes(phrase));
}

/**
 * 唤醒之后的这句话里经常还会带着“小智小智”，识别命令前先把它剥掉，
 * 避免“小智小智关闭用药提醒”因为多了前缀而匹配不上。
 */
export function stripWakePhrase(value: string): string {
  let text = value.trim();
  for (let round = 0; round < 3; round += 1) {
    const next = text
      .replace(
        /^(?:小智小智|小志小志|小智小志|小志小智|小智|小志|xiaozhixiaozhi)[\s，,。.!！?？、:：]*/i,
        ""
      )
      .trim();
    if (next === text) break;
    text = next;
  }
  return text;
}

export function isWakeWordEnabledByDefault(
  storedValue: string | null
): boolean {
  return storedValue !== "0";
}

export function useWakeWord(options: {
  enabled: boolean;
  onWake: () => void;
}) {
  const callbackRef = useRef(options.onWake);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const supported = Boolean(getWakeRecognitionConstructor());

  useEffect(() => {
    callbackRef.current = options.onWake;
  }, [options.onWake]);

  useEffect(() => {
    if (!options.enabled || !supported) {
      setListening(false);
      if (!options.enabled) setError("");
      return;
    }
    const Constructor = getWakeRecognitionConstructor();
    if (!Constructor) return;
    let disposed = false;
    let detected = false;
    let fatal = false;
    let restartTimer = 0;
    const recognition = new Constructor();
    recognition.lang = "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = true;

    const scheduleRestart = () => {
      if (disposed || detected || fatal) return;
      window.clearTimeout(restartTimer);
      restartTimer = window.setTimeout(() => {
        if (disposed || detected || fatal) return;
        try {
          recognition.start();
        } catch {
          scheduleRestart();
        }
      }, 350);
    };

    recognition.onstart = () => {
      if (disposed) return;
      fatal = false;
      setListening(true);
      setError("");
    };
    recognition.onresult = (event) => {
      if (disposed) return;
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0]?.transcript || "";
      }
      if (!containsWakePhrase(transcript) || detected) return;
      detected = true;
      setListening(false);
      setError("");
      try {
        recognition.stop();
      } catch {
        // Ignore shutdown errors after a successful wake.
      }
      callbackRef.current();
    };
    recognition.onerror = (event) => {
      if (disposed || detected) return;
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed" ||
        event.error === "audio-capture"
      ) {
        fatal = true;
        setListening(false);
        setError(
          event.error === "audio-capture"
            ? tr("没有找到可用的麦克风，无法监听语音唤醒。")
            : tr("麦克风权限未开启，无法监听“小智小智”。")
        );
        return;
      }
      if (event.error !== "no-speech" && event.error !== "aborted") {
        setError(tr("语音唤醒暂时中断，正在重新监听。"));
      }
    };
    recognition.onend = () => {
      if (disposed) return;
      setListening(false);
      scheduleRestart();
    };

    const retryAfterGesture = () => {
      if (disposed || detected || !fatal) return;
      fatal = false;
      window.clearTimeout(restartTimer);
      setError("");
      try {
        recognition.start();
      } catch {
        scheduleRestart();
      }
    };
    window.addEventListener("pointerdown", retryAfterGesture, true);
    window.addEventListener("keydown", retryAfterGesture, true);

    try {
      recognition.start();
    } catch {
      scheduleRestart();
    }

    return () => {
      disposed = true;
      window.clearTimeout(restartTimer);
      window.removeEventListener(
        "pointerdown",
        retryAfterGesture,
        true
      );
      window.removeEventListener(
        "keydown",
        retryAfterGesture,
        true
      );
      try {
        recognition.abort();
      } catch {
        // Recognition may already have stopped.
      }
      setListening(false);
    };
  }, [options.enabled, supported]);

  return {
    supported,
    listening,
    error
  };
}
