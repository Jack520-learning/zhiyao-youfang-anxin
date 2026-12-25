import { useEffect, useRef, useState } from "react";
import { sessionAuthHeaders } from "./apiSession";
import {
  getAppLocale,
  getChineseDialect,
  getCustomDialectName,
  tr
} from "./i18n";
import { sharePlaybackAudioContext } from "./playbackAudioContext";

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
type AudioContextConstructor = typeof AudioContext;

const WAKE_AUDIO_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4"
];
const WAKE_NO_SPEECH_CYCLE_MS = 6000;
const WAKE_MAX_UTTERANCE_MS = 5500;
const WAKE_SILENCE_STOP_MS = 900;
const WAKE_MIN_SPEECH_MS = 220;
const WAKE_REQUEST_TIMEOUT_MS = 12000;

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

function getAudioContextConstructor():
  | AudioContextConstructor
  | undefined {
  if (typeof window === "undefined") return undefined;
  const audioWindow = window as typeof window & {
    webkitAudioContext?: AudioContextConstructor;
  };
  return (
    window.AudioContext || audioWindow.webkitAudioContext
  );
}

function supportsServerWake(): boolean {
  return Boolean(
    typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia ===
        "function" &&
      getAudioContextConstructor() &&
      typeof MediaRecorder !== "undefined" &&
      typeof MediaRecorder.prototype?.start === "function"
  );
}

export function isWakeWordSupported(): boolean {
  return (
    supportsServerWake() ||
    Boolean(getWakeRecognitionConstructor())
  );
}

function wakeErrorName(error: unknown): string {
  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    typeof error.name === "string"
  ) {
    return error.name;
  }
  return "";
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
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
  preservePlaybackContext?: boolean;
}) {
  const callbackRef = useRef(options.onWake);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const serverWakeSupported = supportsServerWake();
  const supported = isWakeWordSupported();

  useEffect(() => {
    callbackRef.current = options.onWake;
  }, [options.onWake]);

  useEffect(() => {
    if (!options.enabled || !supported) {
      setListening(false);
      if (!options.enabled) setError("");
      return;
    }

    let disposed = false;
    let detected = false;
    const preservePlaybackContext =
      options.preservePlaybackContext === true;

    if (serverWakeSupported) {
      let connecting = false;
      let hasStartedListening = false;
      let retryAfterGesture = false;
      let retryTimer = 0;
      let recorderCycleTimer = 0;
      let analyserTimer = 0;
      let stream: MediaStream | null = null;
      let audioContext: AudioContext | null = null;
      let sourceNode: MediaStreamAudioSourceNode | null =
        null;
      let recorder: MediaRecorder | null = null;
      let requestController: AbortController | null =
        null;
      let recorderStartedAt = 0;
      let speechStarted = false;
      let speechStartedAt = 0;
      let lastVoiceAt = 0;
      let noiseFloor = 0.012;
      let speechFrames = 0;

      const clearRecorderCycle = () => {
        if (recorderCycleTimer) {
          window.clearTimeout(recorderCycleTimer);
          recorderCycleTimer = 0;
        }
      };

      const clearRetry = () => {
        if (retryTimer) {
          window.clearTimeout(retryTimer);
          retryTimer = 0;
        }
      };

      const stopRecorderSilently = () => {
        clearRecorderCycle();
        const activeRecorder = recorder;
        recorder = null;
        if (!activeRecorder) return;
        activeRecorder.ondataavailable = null;
        activeRecorder.onstop = null;
        activeRecorder.onerror = null;
        try {
          if (activeRecorder.state !== "inactive") {
            activeRecorder.stop();
          }
        } catch {
          // The recorder may already have stopped.
        }
      };

      const releaseMedia = (keepPlaybackContext = false) => {
        clearRecorderCycle();
        if (analyserTimer) {
          window.clearInterval(analyserTimer);
          analyserTimer = 0;
        }
        stopRecorderSilently();
        if (
          keepPlaybackContext &&
          audioContext &&
          audioContext.state !== "closed" &&
          sourceNode &&
          stream
        ) {
          const retainedContext = audioContext;
          const retainedSource = sourceNode;
          const retainedStream = stream;
          audioContext = null;
          sourceNode = null;
          stream = null;
          for (const track of retainedStream.getTracks()) {
            track.onended = null;
          }
          sharePlaybackAudioContext(retainedContext, () => {
            try {
              retainedSource.disconnect();
            } catch {
              // The wake audio graph may already be disconnected.
            }
            for (const track of retainedStream.getTracks()) {
              track.stop();
            }
            if (retainedContext.state !== "closed") {
              void retainedContext.close().catch(() => undefined);
            }
          });
          setListening(false);
          return;
        }
        if (sourceNode) {
          try {
            sourceNode.disconnect();
          } catch {
            // The audio graph may already be disconnected.
          }
          sourceNode = null;
        }
        if (audioContext) {
          void audioContext.close().catch(() => undefined);
          audioContext = null;
        }
        if (stream) {
          for (const track of stream.getTracks()) {
            track.onended = null;
            track.stop();
          }
          stream = null;
        }
        setListening(false);
      };

      const handleConnectionFailure = (
        connectionError: unknown,
        keepListening = false
      ) => {
        if (disposed || detected) return;
        const name = wakeErrorName(connectionError);
        if (
          name === "NotAllowedError" ||
          name === "PermissionDeniedError" ||
          name === "SecurityError"
        ) {
          setListening(false);
          retryAfterGesture = true;
          setError(
            tr("麦克风权限未开启，无法监听“小智小智”。")
          );
          return;
        }
        if (
          name === "NotFoundError" ||
          name === "DevicesNotFoundError"
        ) {
          setListening(false);
          setError(
            tr("没有找到可用的麦克风，无法监听语音唤醒。")
          );
          retryTimer = window.setTimeout(
            connectMicrophone,
            3000
          );
          return;
        }
        setError("");
        setListening(keepListening);
        retryTimer = window.setTimeout(
          connectMicrophone,
          name === "NotReadableError" ||
            name === "TrackStartError"
            ? 2200
            : 1400
        );
      };

      const detectWake = () => {
        if (disposed || detected) return;
        detected = true;
        clearRetry();
        requestController?.abort();
        requestController = null;
        releaseMedia(preservePlaybackContext);
        setError("");
        callbackRef.current();
      };

      const transcribeWakeAudio = async (blob: Blob) => {
        const controller = new AbortController();
        requestController = controller;
        const timeout = window.setTimeout(
          () => controller.abort(),
          WAKE_REQUEST_TIMEOUT_MS
        );
        try {
          const audioDataUrl = await blobToDataUrl(blob);
          if (disposed || detected) return;
          const response = await fetch("/api/transcribe", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...sessionAuthHeaders()
            },
            signal: controller.signal,
            body: JSON.stringify({
              audioDataUrl,
              mimeType: blob.type,
              locale: getAppLocale(),
              dialect: getChineseDialect(),
              customDialectName: getCustomDialectName(),
              autoLanguage: true,
              detectDialect: false,
              wakeWord: true
            })
          });
          const payload = (await response
            .json()
            .catch(() => null)) as {
            text?: string;
          } | null;
          if (disposed || detected) return;
          if (!response.ok) {
            throw new Error("voice wake transcription failed");
          }
          const transcript = String(payload?.text || "");
          if (containsWakePhrase(transcript)) {
            detectWake();
            return;
          }
          setError("");
        } catch {
          if (
            disposed ||
            detected ||
            controller.signal.aborted
          ) {
            return;
          }
        } finally {
          window.clearTimeout(timeout);
          if (requestController === controller) {
            requestController = null;
          }
        }
      };

      const requestRecorderStop = (
        currentRecorder: MediaRecorder
      ) => {
        if (recorder !== currentRecorder) return;
        clearRecorderCycle();
        try {
          if (currentRecorder.state !== "inactive") {
            currentRecorder.stop();
          }
        } catch {
          if (recorder === currentRecorder) {
            recorder = null;
          }
          window.setTimeout(startRecorder, 250);
        }
      };

      function startRecorder() {
        if (
          disposed ||
          detected ||
          !stream ||
          recorder
        ) {
          return;
        }
        let recorderMimeType: string | undefined;
        if (typeof MediaRecorder.isTypeSupported === "function") {
          recorderMimeType = WAKE_AUDIO_MIME_TYPES.find(
            (type) => MediaRecorder.isTypeSupported(type)
          );
        }
        let currentRecorder: MediaRecorder;
        try {
          currentRecorder = new MediaRecorder(
            stream,
            recorderMimeType
              ? { mimeType: recorderMimeType }
              : undefined
          );
        } catch {
          setError("");
          releaseMedia();
          if (hasStartedListening) setListening(true);
          retryTimer = window.setTimeout(
            connectMicrophone,
            1400
          );
          return;
        }
        recorder = currentRecorder;
        recorderStartedAt = Date.now();
        speechStarted = false;
        speechStartedAt = 0;
        lastVoiceAt = 0;
        speechFrames = 0;
        const chunks: Blob[] = [];

        currentRecorder.ondataavailable = (event) => {
          if (event.data.size) chunks.push(event.data);
        };
        currentRecorder.onerror = () => {
          if (recorder !== currentRecorder) return;
          requestRecorderStop(currentRecorder);
        };
        currentRecorder.onstop = () => {
          if (recorder !== currentRecorder) return;
          recorder = null;
          clearRecorderCycle();
          if (disposed || detected) return;
          const blob = new Blob(chunks, {
            type:
              currentRecorder.mimeType ||
              recorderMimeType ||
              "audio/webm"
          });
          if (!speechStarted || !blob.size) {
            startRecorder();
            return;
          }
          void transcribeWakeAudio(blob).finally(() => {
            if (disposed || detected) return;
            startRecorder();
          });
        };

        try {
          currentRecorder.start();
        } catch {
          if (recorder === currentRecorder) recorder = null;
          setError("");
          releaseMedia();
          if (hasStartedListening) setListening(true);
          retryTimer = window.setTimeout(
            connectMicrophone,
            1400
          );
          return;
        }
        recorderCycleTimer = window.setTimeout(() => {
          if (recorder === currentRecorder && !speechStarted) {
            requestRecorderStop(currentRecorder);
          }
        }, WAKE_NO_SPEECH_CYCLE_MS);
      }

      function connectMicrophone() {
        if (
          disposed ||
          detected ||
          connecting ||
          stream
        ) {
          return;
        }
        connecting = true;
        void (async () => {
          try {
            const nextStream =
              await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true
                },
                video: false
              });
            if (disposed || detected) {
              nextStream
                .getTracks()
                .forEach((track) => track.stop());
              return;
            }
            const Context = getAudioContextConstructor();
            if (!Context) {
              nextStream
                .getTracks()
                .forEach((track) => track.stop());
              throw new DOMException(
                "AudioContext unavailable",
                "NotSupportedError"
              );
            }
            stream = nextStream;
            const track = nextStream.getAudioTracks()[0];
            if (track) {
              track.onended = () => {
                if (disposed || detected) return;
                setError("");
                releaseMedia();
                if (hasStartedListening) setListening(true);
                retryTimer = window.setTimeout(
                  connectMicrophone,
                  1800
                );
              };
            }
            audioContext = new Context();
            sourceNode =
              audioContext.createMediaStreamSource(
                nextStream
              );
            const analyser =
              audioContext.createAnalyser();
            analyser.fftSize = 1024;
            analyser.smoothingTimeConstant = 0.2;
            sourceNode.connect(analyser);
            await audioContext.resume().catch(() => undefined);
            if (disposed || detected) {
              releaseMedia();
              return;
            }
            const samples = new Uint8Array(
              analyser.fftSize
            );
            noiseFloor = 0.012;
            speechFrames = 0;
            analyserTimer = window.setInterval(() => {
              if (
                disposed ||
                detected ||
                !recorder ||
                !recorderStartedAt
              ) {
                return;
              }
              analyser.getByteTimeDomainData(samples);
              let energy = 0;
              for (const sample of samples) {
                const normalized =
                  (sample - 128) / 128;
                energy += normalized * normalized;
              }
              const rms = Math.sqrt(
                energy / samples.length
              );
              const threshold = Math.max(
                0.016,
                Math.min(0.08, noiseFloor * 2.7)
              );
              const now = Date.now();
              if (!speechStarted) {
                if (rms < threshold * 0.65) {
                  noiseFloor =
                    noiseFloor * 0.92 + rms * 0.08;
                }
                speechFrames =
                  rms >= threshold
                    ? speechFrames + 1
                    : 0;
                if (speechFrames >= 2) {
                  speechStarted = true;
                  speechStartedAt = now;
                  lastVoiceAt = now;
                }
                return;
              }
              if (rms >= threshold * 0.6) {
                lastVoiceAt = now;
              }
              const speechDuration =
                now - speechStartedAt;
              if (
                (speechDuration >= WAKE_MIN_SPEECH_MS &&
                  now - lastVoiceAt >=
                    WAKE_SILENCE_STOP_MS) ||
                speechDuration >= WAKE_MAX_UTTERANCE_MS
              ) {
                requestRecorderStop(recorder);
              }
            }, 80);
            hasStartedListening = true;
            setListening(true);
            setError("");
            retryAfterGesture = false;
            startRecorder();
          } catch (connectionError) {
            const keepListening = hasStartedListening;
            releaseMedia();
            handleConnectionFailure(
              connectionError,
              keepListening
            );
          } finally {
            connecting = false;
          }
        })();
      }

      const retryFromGesture = () => {
        if (disposed || detected) return;
        if (audioContext?.state === "suspended") {
          void audioContext
            .resume()
            .catch(() => undefined);
        }
        if (!retryAfterGesture) return;
        retryAfterGesture = false;
        clearRetry();
        setError("");
        connectMicrophone();
      };

      const reconnectForDeviceChange = () => {
        if (
          disposed ||
          detected ||
          stream ||
          connecting ||
          retryAfterGesture
        ) {
          return;
        }
        clearRetry();
        connectMicrophone();
      };

      window.addEventListener(
        "pointerdown",
        retryFromGesture,
        true
      );
      window.addEventListener(
        "keydown",
        retryFromGesture,
        true
      );
      navigator.mediaDevices.addEventListener?.(
        "devicechange",
        reconnectForDeviceChange
      );
      connectMicrophone();

      return () => {
        disposed = true;
        clearRetry();
        requestController?.abort();
        requestController = null;
        window.removeEventListener(
          "pointerdown",
          retryFromGesture,
          true
        );
        window.removeEventListener(
          "keydown",
          retryFromGesture,
          true
        );
        navigator.mediaDevices.removeEventListener?.(
          "devicechange",
          reconnectForDeviceChange
        );
        releaseMedia();
      };
    }

    const Constructor =
      getWakeRecognitionConstructor();
    if (!Constructor) return;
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

    const retryFromGesture = () => {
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
    window.addEventListener("pointerdown", retryFromGesture, true);
    window.addEventListener("keydown", retryFromGesture, true);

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
        retryFromGesture,
        true
      );
      window.removeEventListener(
        "keydown",
        retryFromGesture,
        true
      );
      try {
        recognition.abort();
      } catch {
        // Recognition may already have stopped.
      }
      setListening(false);
    };
  }, [
    options.enabled,
    options.preservePlaybackContext,
    serverWakeSupported,
    supported
  ]);

  return {
    supported,
    listening,
    error
  };
}
