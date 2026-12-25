import { useEffect, useRef, useState } from "react";
import { toChineseErrorMessage } from "./userMessage";
import { sessionAuthHeaders } from "./apiSession";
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

interface ActiveSpeechSession {
  version: number;
  stream: MediaStream;
  recorder: MediaRecorder;
  chunks: Blob[];
  startedAt: number;
  abortController?: AbortController;
  cleanup?: () => void;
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
  credentialMode?: boolean;
  autoLanguage?: boolean;
  context?: string;
  speechStartFrames?: number;
  silenceStopMs?: number;
  maxDurationMs?: number;
}

function microphoneConstraints(): MediaStreamConstraints {
  return {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    },
    video: false
  };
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
  const activeSessionRef =
    useRef<ActiveSpeechSession | null>(null);
  const processingSessionsRef = useRef<
    Set<ActiveSpeechSession>
  >(new Set());
  const holdingRef = useRef(false);
  const sessionVersionRef = useRef(0);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [starting, setStarting] = useState(false);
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
    options.credentialMode,
    options.autoLanguage,
    options.context,
    options.speechStartFrames,
    options.maxDurationMs,
    options.silenceStopMs
  ]);

  function cleanupSession(session: ActiveSpeechSession) {
    const cleanup = session.cleanup;
    session.cleanup = undefined;
    cleanup?.();
    session.stream.getTracks().forEach((track) => track.stop());
    if (activeSessionRef.current === session) {
      activeSessionRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      sessionVersionRef.current += 1;
      holdingRef.current = false;
      const session = activeSessionRef.current;
      activeSessionRef.current = null;
      const sessions = new Set<
        ActiveSpeechSession
      >(processingSessionsRef.current);
      if (session) sessions.add(session);
      processingSessionsRef.current.clear();
      for (const active of sessions) {
        active.abortController?.abort();
        active.cleanup?.();
        active.cleanup = undefined;
        try {
          if (active.recorder.state === "recording") {
            active.recorder.stop();
          }
        } catch {
          // The recorder may already have stopped during unmount.
        }
        active.stream
          .getTracks()
          .forEach((track) => track.stop());
      }
    };
  }, []);

  async function start() {
    if (!supported || holdingRef.current) return;
    const sessionVersion = sessionVersionRef.current + 1;
    sessionVersionRef.current = sessionVersion;
    setError("");
    setStarting(true);
    holdingRef.current = true;
    let openingStream: MediaStream | undefined;
    try {
      const stream =
        await navigator.mediaDevices.getUserMedia(
          microphoneConstraints()
        );
      openingStream = stream;
      if (
        !holdingRef.current ||
        sessionVersion !== sessionVersionRef.current
      ) {
        stream.getTracks().forEach((track) => track.stop());
        if (sessionVersion === sessionVersionRef.current) {
          setStarting(false);
        }
        return;
      }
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
      const session: ActiveSpeechSession = {
        version: sessionVersion,
        stream,
        recorder,
        chunks: [],
        startedAt: Date.now()
      };
      activeSessionRef.current = session;

      recorder.ondataavailable = (event) => {
        if (event.data.size) session.chunks.push(event.data);
      };
      recorder.onstop = async () => {
        cleanupSession(session);
        if (sessionVersion !== sessionVersionRef.current) {
          return;
        }
        const blob = new Blob(session.chunks, {
          type: recorder.mimeType || mimeType || "audio/webm"
        });
        const audioDurationMs = Math.max(
          0,
          Date.now() - session.startedAt
        );
        const emptyAudio =
          !blob.size ||
          isTooShortVoiceCapture(audioDurationMs);
        if (emptyAudio) {
          let audioDataUrl: string | undefined;
          if (blob.size) {
            try {
              audioDataUrl = await blobToDataUrl(blob);
            } catch {
              audioDataUrl = undefined;
            }
          }
          if (sessionVersion !== sessionVersionRef.current) {
            return;
          }
          callbackRef.current("", {
            audioDataUrl,
            audioMimeType: blob.size
              ? blob.type
              : undefined,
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
        const abortController = new AbortController();
        session.abortController = abortController;
        processingSessionsRef.current.add(session);
        try {
          const audioDataUrl = await blobToDataUrl(blob);
          if (
            sessionVersion !== sessionVersionRef.current ||
            abortController.signal.aborted
          ) {
            return;
          }
          const response = await fetch("/api/transcribe", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...sessionAuthHeaders()
            },
            body: JSON.stringify({
              audioDataUrl,
              mimeType: blob.type,
              locale: getAppLocale(),
              dialect: getChineseDialect(),
              customDialectName: getCustomDialectName(),
              autoLanguage:
                optionsRef.current.autoLanguage !== false,
              detectDialect:
                optionsRef.current.detectDialect === true,
              credentialMode:
                optionsRef.current.credentialMode === true,
              context: String(
                optionsRef.current.context || ""
              )
                .replace(/[\u0000-\u001f\u007f]/g, " ")
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, 500)
            }),
            signal: abortController.signal
          });
          const payload = (await response.json()) as {
            text?: string;
            detectedDialect?: string;
            error?: string;
          };
          if (!response.ok) {
            throw new Error(
              payload.error || tr("语音识别服务没有返回文字")
            );
          }
          const recognizedText = String(
            payload.text || ""
          ).trim();
          if (
            sessionVersion !== sessionVersionRef.current ||
            abortController.signal.aborted
          ) {
            return;
          }
          if (!recognizedText) {
            callbackRef.current("", {
              audioDataUrl,
              audioMimeType: blob.type,
              audioDurationMs,
              emptyAudio: true
            });
            setError(
              tr(
                "没有识别到说话内容，请再说一次。"
              )
            );
            return;
          }
          callbackRef.current(recognizedText, {
            detectedDialect: payload.detectedDialect,
            audioDataUrl,
            audioMimeType: blob.type,
            audioDurationMs
          });
        } catch (transcriptionError) {
          if (
            sessionVersion !== sessionVersionRef.current ||
            abortController.signal.aborted
          ) {
            return;
          }
          setError(
            toChineseErrorMessage(
              transcriptionError,
              tr("语音识别失败，请检查网络后重试。")
            )
          );
        } finally {
          if (session.abortController === abortController) {
            session.abortController = undefined;
          }
          processingSessionsRef.current.delete(session);
          if (sessionVersion === sessionVersionRef.current) {
            setProcessing(false);
            setInterim("");
          }
        }
      };

      recorder.start(180);
      openingStream = undefined;
      const silenceStopMs =
        optionsRef.current.silenceStopMs;
      const maxDurationMs =
        optionsRef.current.maxDurationMs;
      const speechStartFrames = Math.max(
        1,
        Math.min(
          10,
          Math.round(
            optionsRef.current.speechStartFrames || 4
          )
        )
      );
      if (
        typeof maxDurationMs === "number" &&
        maxDurationMs > 0
      ) {
        const maxTimer = window.setTimeout(() => {
          if (
            activeSessionRef.current === session &&
            sessionVersion === sessionVersionRef.current
          ) {
            stop();
          }
        }, maxDurationMs);
        const previousCleanup = session.cleanup;
        session.cleanup = () => {
          window.clearTimeout(maxTimer);
          previousCleanup?.();
        };
      }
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
            const audioContext =
              new AudioContextConstructor();
            const source =
              audioContext.createMediaStreamSource(stream);
            const analyser =
              audioContext.createAnalyser();
            analyser.fftSize = 1024;
            source.connect(analyser);
            const samples = new Uint8Array(
              analyser.fftSize
            );
            let noiseFloor = 0.012;
            let speechFrames = 0;
            let speechStarted = false;
            let lastVoiceAt = Date.now();
            const detectionStartedAt = Date.now();
            const timer = window.setInterval(() => {
              if (
                !holdingRef.current ||
                sessionVersion !== sessionVersionRef.current
              ) {
                return;
              }
              analyser.getByteTimeDomainData(samples);
              let energy = 0;
              for (const sample of samples) {
                const normalized = (sample - 128) / 128;
                energy += normalized * normalized;
              }
              const rms = Math.sqrt(
                energy / samples.length
              );
              const now = Date.now();
              const threshold = Math.max(
                0.022,
                Math.min(0.08, noiseFloor * 3)
              );
              if (!speechStarted) {
                if (rms < threshold * 0.58) {
                  noiseFloor =
                    noiseFloor * 0.92 + rms * 0.08;
                  speechFrames = 0;
                } else if (rms >= threshold) {
                  speechFrames += 1;
                  if (speechFrames >= speechStartFrames) {
                    speechStarted = true;
                    lastVoiceAt = now;
                  }
                } else {
                  speechFrames = 0;
                }
                if (
                  !speechStarted &&
                  now - detectionStartedAt >= 8000
                ) {
                  stop();
                }
                return;
              }
              if (rms >= threshold * 0.58) {
                lastVoiceAt = now;
              }
              if (
                now - lastVoiceAt >= silenceStopMs ||
                (typeof maxDurationMs === "number" &&
                  maxDurationMs > 0 &&
                  now - detectionStartedAt >=
                    maxDurationMs)
              ) {
                stop();
              }
            }, 100);
            const previousCleanup = session.cleanup;
            session.cleanup = () => {
              window.clearInterval(timer);
              previousCleanup?.();
              void audioContext.close().catch(() => undefined);
            };
          } catch {
            // Keep the simple max-duration timer when audio analysis is unavailable.
          }
        }
      }
      setListening(true);
      setStarting(false);
    } catch {
      if (
        sessionVersion !==
        sessionVersionRef.current
      ) {
        return;
      }
      holdingRef.current = false;
      openingStream?.getTracks().forEach((track) => track.stop());
      if (
        activeSessionRef.current?.stream ===
        openingStream
      ) {
        activeSessionRef.current = null;
      }
      setListening(false);
      setStarting(false);
      setError(tr("无法使用麦克风，请检查浏览器权限。"));
    }
  }

  function stop() {
    holdingRef.current = false;
    setStarting(false);
    const session = activeSessionRef.current;
    if (session) {
      const cleanup = session.cleanup;
      session.cleanup = undefined;
      cleanup?.();
      if (session.recorder.state === "recording") {
        session.recorder.stop();
      } else {
        cleanupSession(session);
      }
    }
    setListening(false);
  }

  function cancel() {
    sessionVersionRef.current += 1;
    holdingRef.current = false;
    setStarting(false);
    const session = activeSessionRef.current;
    activeSessionRef.current = null;
    const sessions = new Set<ActiveSpeechSession>(
      processingSessionsRef.current
    );
    if (session) sessions.add(session);
    processingSessionsRef.current.clear();
    for (const active of sessions) {
      active.abortController?.abort();
      active.abortController = undefined;
      active.cleanup?.();
      active.cleanup = undefined;
      try {
        if (active.recorder.state === "recording") {
          active.recorder.stop();
        }
      } catch {
        // Recorder shutdown errors do not need to interrupt the next recording.
      }
      active.stream
        .getTracks()
        .forEach((track) => track.stop());
    }
    setListening(false);
    setProcessing(false);
    setInterim("");
  }

  return {
    supported,
    listening,
    processing,
    starting,
    interim,
    error,
    clearError: () => setError(""),
    start,
    stop,
    cancel
  };
}
