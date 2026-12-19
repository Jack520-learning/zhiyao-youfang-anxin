import { useEffect, useRef, useState } from "react";
import { toChineseErrorMessage } from "./userMessage";
import {
  getAppLocale,
  getChineseDialect,
  getCustomDialectName,
  tr
} from "./i18n";
import { isTooShortVoiceCapture } from "./voiceCapture";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export interface QwenSpeechMetadata {
  detectedDialect?: string;
  audioDataUrl?: string;
  audioMimeType?: string;
  audioDurationMs?: number;
  emptyAudio?: boolean;
}

export interface QwenSpeechOptions {
  detectDialect?: boolean;
  silenceStopMs?: number;
  maxDurationMs?: number;
}

export function useQwenSpeechRecognition(
  onFinalTranscript: (
    text: string,
    metadata?: QwenSpeechMetadata
  ) => void,
  options: QwenSpeechOptions = {}
) {
  const callbackRef = useRef(onFinalTranscript);
  const optionsRef = useRef(options);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const holdingRef = useRef(false);
  const sessionVersionRef = useRef(0);
  const silenceCleanupRef = useRef<(() => void) | undefined>(
    undefined
  );
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const supported =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";

  useEffect(() => {
    callbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    optionsRef.current = options;
  }, [
    options.detectDialect,
    options.maxDurationMs,
    options.silenceStopMs
  ]);

  useEffect(() => {
    return () => {
      holdingRef.current = false;
      silenceCleanupRef.current?.();
      silenceCleanupRef.current = undefined;
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function releaseStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  async function start() {
    if (!supported || holdingRef.current) return;
    const sessionVersion = sessionVersionRef.current + 1;
    sessionVersionRef.current = sessionVersion;
    setError("");
    holdingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true
        },
        video: false
      });
      if (!holdingRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (sessionVersion !== sessionVersionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4"
      ];
      const mimeType = preferredTypes.find((type) =>
        MediaRecorder.isTypeSupported(type)
      );
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined
      );
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        silenceCleanupRef.current?.();
        silenceCleanupRef.current = undefined;
        releaseStream();
        if (sessionVersion !== sessionVersionRef.current) {
          setProcessing(false);
          setInterim("");
          return;
        }
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || mimeType || "audio/webm"
        });
        const audioDurationMs = Math.max(
          0,
          Date.now() - startedAtRef.current
        );
        const emptyAudio =
          !blob.size || isTooShortVoiceCapture(audioDurationMs);
        if (emptyAudio) {
          let audioDataUrl: string | undefined;
          if (blob.size) {
            try {
              audioDataUrl = await blobToDataUrl(blob);
            } catch {
              audioDataUrl = undefined;
            }
          }
          callbackRef.current("", {
            audioDataUrl,
            audioMimeType: blob.size ? blob.type : undefined,
            audioDurationMs,
            emptyAudio: true
          });
          setError(
            tr("没有录到声音，请再按住说一次。")
          );
          return;
        }
        setProcessing(true);
        setInterim(`${tr("正在识别语音")}…`);
        try {
          const audioDataUrl = await blobToDataUrl(blob);
          const response = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioDataUrl,
              mimeType: blob.type,
              locale: getAppLocale(),
              dialect: getChineseDialect(),
              customDialectName: getCustomDialectName(),
              autoLanguage: true,
              detectDialect:
                optionsRef.current.detectDialect === true
            })
          });
          const payload = (await response.json()) as {
            text?: string;
            detectedDialect?: string;
            error?: string;
          };
          if (!response.ok || !payload.text) {
            throw new Error(
              payload.error || tr("语音识别服务没有返回文字")
            );
          }
          if (sessionVersion !== sessionVersionRef.current) {
            return;
          }
          callbackRef.current(payload.text, {
            detectedDialect: payload.detectedDialect,
            audioDataUrl,
            audioMimeType: blob.type,
            audioDurationMs
          });
        } catch (transcriptionError) {
          setError(
            toChineseErrorMessage(
              transcriptionError,
              tr("语音识别失败，请检查网络后重试。")
            )
          );
        } finally {
          setProcessing(false);
          setInterim("");
        }
      };
      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      recorder.start(180);
      const silenceStopMs =
        optionsRef.current.silenceStopMs;
      const maxDurationMs =
        optionsRef.current.maxDurationMs;
      if (
        typeof silenceStopMs === "number" &&
        silenceStopMs > 0 &&
        typeof window !== "undefined"
      ) {
        const AudioContextConstructor =
          window.AudioContext ||
          (
            window as typeof window & {
              webkitAudioContext?: typeof AudioContext;
            }
          ).webkitAudioContext;
        if (AudioContextConstructor) {
          try {
            const audioContext = new AudioContextConstructor();
            const source =
              audioContext.createMediaStreamSource(stream);
            const analyser = audioContext.createAnalyser();
            analyser.fftSize = 1024;
            source.connect(analyser);
            const samples = new Uint8Array(analyser.fftSize);
            let speechStarted = false;
            let lastVoiceAt = Date.now();
            const detectionStartedAt = Date.now();
            const timer = window.setInterval(() => {
              if (!holdingRef.current) return;
              analyser.getByteTimeDomainData(samples);
              let energy = 0;
              for (const sample of samples) {
                const normalized = (sample - 128) / 128;
                energy += normalized * normalized;
              }
              const rms = Math.sqrt(energy / samples.length);
              const now = Date.now();
              if (rms >= 0.025) {
                speechStarted = true;
                lastVoiceAt = now;
              }
              if (
                (speechStarted &&
                  now - lastVoiceAt >= silenceStopMs) ||
                (typeof maxDurationMs === "number" &&
                  maxDurationMs > 0 &&
                  now - detectionStartedAt >= maxDurationMs)
              ) {
                window.clearInterval(timer);
                stop();
              }
            }, 100);
            silenceCleanupRef.current = () => {
              window.clearInterval(timer);
              void audioContext.close().catch(() => undefined);
            };
          } catch {
            silenceCleanupRef.current = undefined;
          }
        }
      }
      setListening(true);
    } catch {
      holdingRef.current = false;
      setListening(false);
      setError(tr("无法使用麦克风，请检查浏览器权限。"));
    }
  }

  function stop() {
    holdingRef.current = false;
    silenceCleanupRef.current?.();
    silenceCleanupRef.current = undefined;
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    } else {
      releaseStream();
    }
    setListening(false);
  }

  function cancel() {
    sessionVersionRef.current += 1;
    holdingRef.current = false;
    silenceCleanupRef.current?.();
    silenceCleanupRef.current = undefined;
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    } else {
      releaseStream();
    }
    setListening(false);
    setProcessing(false);
    setInterim("");
  }

  return {
    supported,
    listening,
    processing,
    interim,
    error,
    clearError: () => setError(""),
    start,
    stop,
    cancel
  };
}
