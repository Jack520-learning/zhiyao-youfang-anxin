import { useEffect, useRef, useState } from "react";
import { DEFAULT_VOICE_MODE } from "./voiceDefaults";
import {
  GENERAL_KNOWLEDGE_NOTICE,
  stripGeneralKnowledgeNotices
} from "./generalNotice";
import {
  getAppLocale,
  getChineseDialect,
  getCustomDialectName,
  getDialectDefinition,
  getSpeechRecognitionLanguageTag,
  tr,
  type AppLocale,
  type ChineseDialect
} from "./i18n";
import { formatVoicePreviewSpeech } from "./localizedFallback";

interface SpeechRecognitionResultLike {
  readonly transcript: string;
}

interface SpeechRecognitionEventLike extends Event {
  readonly results: {
    readonly length: number;
    [index: number]: {
      readonly isFinal: boolean;
      [index: number]: SpeechRecognitionResultLike;
    };
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechConstructor(): SpeechRecognitionConstructor | undefined {
  const speechWindow = window as typeof window & {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export function useSpeechRecognition(
  onFinalTranscript: (transcript: string) => void
) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callbackRef = useRef(onFinalTranscript);
  const holdingRef = useRef(false);
  const finalTextRef = useRef("");
  const retryTimerRef = useRef<number | undefined>(undefined);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const supported = Boolean(getSpeechConstructor());

  useEffect(() => {
    callbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    const Constructor = getSpeechConstructor();
    if (!Constructor) return;
    const recognition = new Constructor();
    recognition.lang = getSpeechRecognitionLanguageTag();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0].transcript;
        else interimText += result[0].transcript;
      }
      setInterim(interimText);
      if (finalText.trim()) {
        finalTextRef.current = `${finalTextRef.current}${finalText}`;
        callbackRef.current(finalTextRef.current.trim());
      }
    };
    recognition.onerror = (event) => {
      if (!holdingRef.current && event.error === "aborted") return;
      const fatalErrors = [
        "not-allowed",
        "service-not-allowed",
        "audio-capture",
        "language-not-supported"
      ];
      if (holdingRef.current && !fatalErrors.includes(event.error)) {
        setError(
          event.error === "network"
            ? tr("语音服务短暂中断，正在继续聆听；松开按钮结束。")
            : ""
        );
        return;
      }
      holdingRef.current = false;
      setError(
        event.error === "not-allowed"
          ? tr("麦克风权限未开启，可以改用文字输入。")
          : tr("没有听清，请再说一次或改用文字。")
      );
      setListening(false);
    };
    recognition.onend = () => {
      if (holdingRef.current) {
        const restart = () => {
          if (!holdingRef.current) return;
          try {
            recognition.start();
          } catch {
            retryTimerRef.current = window.setTimeout(restart, 250);
          }
        };
        retryTimerRef.current = window.setTimeout(restart, 100);
      } else {
        setListening(false);
        setInterim("");
      }
    };
    recognitionRef.current = recognition;
    return () => {
      holdingRef.current = false;
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
      recognition.stop();
      recognitionRef.current = null;
    };
  }, []);

  return {
    supported,
    listening,
    interim,
    error,
    clearError: () => setError(""),
    start: () => {
      setError("");
      if (!recognitionRef.current) {
        setError(tr("当前浏览器不支持语音输入，可以改用文字输入。"));
        return;
      }
      try {
        holdingRef.current = true;
        if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
        finalTextRef.current = "";
        recognitionRef.current.lang = getSpeechRecognitionLanguageTag();
        recognitionRef.current.start();
        setListening(true);
      } catch {
        holdingRef.current = false;
        setError(tr("语音功能正在使用中，请稍后再试。"));
      }
    },
    stop: () => {
      holdingRef.current = false;
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = undefined;
      }
      recognitionRef.current?.stop();
      setListening(false);
    }
  };
}

export type VoiceMode = "warm" | "clear" | "male" | "calm" | "custom";
export type SpeechPlaybackState = "idle" | "speaking" | "paused";
export type SpeechStatus = SpeechPlaybackState | "loading";
export interface SpeechScenarioOptions {
  locale?: AppLocale;
  dialect?: ChineseDialect;
  customDialectName?: string;
}

interface ResolvedSpeechScenario {
  locale: AppLocale;
  dialect: ChineseDialect;
  customDialectName: string;
  key: string;
  languageTag: string;
  browserLanguageTag: string;
  promptLabel: string;
  dialectKeywords: string[];
  isDefaultChinese: boolean;
}

let preferredVoiceMode: VoiceMode = DEFAULT_VOICE_MODE;
let currentAudio: HTMLAudioElement | null = null;
let speechRequestVersion = 0;
let speechPending = false;
let speechSequenceActive = false;
let speechAbortController: AbortController | null = null;
const speechUrlCache = new Map<
  string,
  { audioUrl: string; createdAt: number; voice: string }
>();
const speechAudioRequests = new Map<
  string,
  Promise<{ audioUrl: string; voice: string }>
>();
const unavailableCustomVoiceIds = new Set<string>();
let speechFallbackNotice = "";
let speechFallbackResetsVoice = false;
let browserSpeechActive = false;
const expectedSystemVoices: Record<
  Exclude<VoiceMode, "custom">,
  string
> = {
  warm: "longanhuan_v3.1",
  clear: "longxiaoxia_v3.1",
  male: "longanyang_v3.1",
  calm: "longcheng_v3.1"
};

function resolveSpeechScenario(
  options?: SpeechScenarioOptions
): ResolvedSpeechScenario {
  const locale = options?.locale ?? getAppLocale();
  const dialect =
    locale === "zh-CN"
      ? options?.dialect ?? getChineseDialect()
      : "mandarin";
  const customDialectName =
    locale === "zh-CN"
      ? options?.customDialectName ?? getCustomDialectName()
      : "";
  const definition = getDialectDefinition(dialect);
  const languageTag =
    locale === "en-US"
      ? "en-US"
      : locale === "ko-KR"
        ? "ko-KR"
        : definition.bcp47;
  const browserLanguageTag =
    locale === "en-US"
      ? "en-US"
      : locale === "ko-KR"
        ? "ko-KR"
        : dialect === "cantonese"
          ? "zh-HK"
          : dialect === "taiwan"
            ? "zh-TW"
            : "zh-CN";
  const promptLabel =
    locale === "en-US"
      ? "English"
      : locale === "ko-KR"
        ? "Korean"
        : dialect === "custom" && customDialectName
          ? customDialectName
          : definition.serverHint;
  return {
    locale,
    dialect,
    customDialectName,
    key: `${locale}:${dialect}:${customDialectName}`,
    languageTag,
    browserLanguageTag,
    promptLabel,
    dialectKeywords: definition.keywords,
    isDefaultChinese:
      locale === "zh-CN" && dialect === "mandarin"
  };
}

function emitSpeechState() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("speech-state-change"));
  }
}

function finishSpeechSequence() {
  if (!speechSequenceActive) return;
  speechSequenceActive = false;
  emitSpeechState();
}

function naturalSpeechText(
  text: string,
  scenario: ResolvedSpeechScenario = resolveSpeechScenario()
): string {
  const hadNotice =
    scenario.locale === "zh-CN" &&
    scenario.dialect === "mandarin" &&
    text.includes("温馨提示");
  const cleanText = stripGeneralKnowledgeNotices(text);
  const spoken = cleanText
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_#>`~]/g, "")
    .replace(
      /\r?\n+/g,
      scenario.locale === "zh-CN" ? "。" : " "
    )
    .replace(/。{2,}/g, "。")
    .replace(/\s+/g, " ")
    .trim();
  return hadNotice
    ? `${GENERAL_KNOWLEDGE_NOTICE}${spoken ? ` ${spoken}` : ""}`
    : spoken;
}

function speechProfileKey(scenario: ResolvedSpeechScenario): string {
  return scenario.key;
}

function isDefaultChineseScenario(
  scenario: ResolvedSpeechScenario
): boolean {
  return scenario.isDefaultChinese;
}

function splitSpeechChunks(
  text: string,
  maxLength = 180,
  scenario: ResolvedSpeechScenario = resolveSpeechScenario()
): string[] {
  const sentences =
    naturalSpeechText(text, scenario).match(
      scenario.locale === "zh-CN"
        ? /[^。！？；!?;]+[。！？；!?;]?/g
        : /[^.!?;\n]+[.!?;]*/g
    ) || [];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    const clean = sentence.trim();
    if (!clean) continue;
    if (current && current.length + clean.length > maxLength) {
      chunks.push(current);
      current = clean;
    } else {
      current += clean;
    }
  }
  if (current) chunks.push(current);
  return chunks.length
    ? chunks
    : [naturalSpeechText(text, scenario)];
}

function findBrowserVoice(
  languageTag: string,
  dialectKeywords: string[],
  specificOnly = false
): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return undefined;
  }
  const voices = window.speechSynthesis.getVoices();
  const exact = voices.find(
    (voice) => voice.lang.toLowerCase() === languageTag.toLowerCase()
  );
  if (exact && dialectKeywords.length === 0) return exact;
  const keywordMatch = voices.find((voice) => {
    const combined = `${voice.name} ${voice.lang}`.toLowerCase();
    return dialectKeywords.some((keyword) =>
      combined.includes(keyword.toLowerCase())
    );
  });
  if (keywordMatch) return keywordMatch;
  if (specificOnly) return undefined;
  const dialectName = exact?.name.toLowerCase() || "";
  if (
    exact &&
    dialectKeywords.some((keyword) =>
      dialectName.includes(keyword.toLowerCase())
    )
  ) {
    return exact;
  }
  const baseLanguage = languageTag.split("-")[0].toLowerCase();
  return (
    exact ||
    voices.find((voice) =>
      voice.lang.toLowerCase().startsWith(`${baseLanguage}-`)
    ) ||
    voices.find((voice) =>
      voice.lang.toLowerCase().startsWith(baseLanguage)
    )
  );
}

function findPreferredBrowserScenarioVoice(
  scenario: ResolvedSpeechScenario = resolveSpeechScenario()
):
  | SpeechSynthesisVoice
  | undefined {
  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    isDefaultChineseScenario(scenario)
  ) {
    return undefined;
  }
  if (scenario.locale === "en-US" || scenario.locale === "ko-KR") {
    return findBrowserVoice(
      scenario.browserLanguageTag,
      [],
      true
    );
  }
  if (
    scenario.dialect === "cantonese" ||
    scenario.dialect === "taiwan"
  ) {
    return findBrowserVoice(
      scenario.browserLanguageTag,
      [],
      true
    );
  }
  return findBrowserVoice(
    scenario.browserLanguageTag,
    scenario.dialectKeywords,
    true
  );
}

function playBrowserSpeech(
  text: string,
  requestVersion: number,
  scenario: ResolvedSpeechScenario = resolveSpeechScenario(),
  specificOnly = false
): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    return Promise.resolve(false);
  }
  const spokenText = naturalSpeechText(text, scenario);
  if (!spokenText) return Promise.resolve(false);
  const utterance = new SpeechSynthesisUtterance(spokenText);
  utterance.lang = scenario.browserLanguageTag;
  utterance.rate = 0.95;
  utterance.pitch = 1;
  const voice = findBrowserVoice(
    scenario.browserLanguageTag,
    scenario.dialectKeywords,
    specificOnly
  );
  if (!voice && specificOnly) {
    finishSpeechSequence();
    return Promise.resolve(false);
  }
  if (voice) utterance.voice = voice;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      browserSpeechActive = false;
      if (requestVersion === speechRequestVersion) {
        finishSpeechSequence();
      }
      resolve(ok);
    };
    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);
    if (requestVersion !== speechRequestVersion) {
      finish(false);
      return;
    }
    browserSpeechActive = true;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

export async function speakText(
  text: string,
  enabled = true,
  voiceMode: VoiceMode = "warm",
  customVoiceId?: string,
  scenarioOptions?: SpeechScenarioOptions
): Promise<boolean> {
  if (!enabled || !text.trim()) return Promise.resolve(false);
  const scenario = resolveSpeechScenario(scenarioOptions);
  stopSpeaking();
  speechSequenceActive = true;
  preferredVoiceMode = voiceMode;
  const requestVersion = speechRequestVersion;
  const abortController = new AbortController();
  speechAbortController = abortController;
  speechPending = true;
  emitSpeechState();
  const cached = getCachedSpeechAudio(
    text,
    voiceMode,
    customVoiceId,
    scenario
  );
  try {
    if (cached) {
      return await playAudioUrl(
        cached.audioUrl,
        requestVersion,
        finishSpeechSequence
      );
    }
    if (
      voiceMode !== "custom" &&
      findPreferredBrowserScenarioVoice(scenario)
    ) {
      const browserPlayed = await playBrowserSpeech(
        text,
        requestVersion,
        scenario
      );
      if (browserPlayed) return true;
    }
    return await playServerAudio(
      text,
      voiceMode,
      customVoiceId,
      requestVersion,
      abortController.signal,
      scenario
    );
  } catch {
    if (!isDefaultChineseScenario(scenario)) {
      const browserPlayed = await playBrowserSpeech(
        text,
        requestVersion,
        scenario,
        scenario.locale === "zh-CN" && scenario.dialect !== "mandarin"
      );
      if (browserPlayed) return true;
    }
    finishSpeechSequence();
    return false;
  } finally {
    if (speechAbortController === abortController) {
      speechAbortController = null;
    }
    if (requestVersion === speechRequestVersion) {
      speechPending = false;
      emitSpeechState();
    }
  }
}

export function consumeSpeechFallbackNotice(): string {
  const notice = speechFallbackNotice;
  speechFallbackNotice = "";
  return notice;
}

export function consumeSpeechFallbackVoiceReset(): boolean {
  const shouldReset = speechFallbackResetsVoice;
  speechFallbackResetsVoice = false;
  return shouldReset;
}

function getCachedSpeechAudio(
  text: string,
  voiceMode: VoiceMode,
  customVoiceId: string | undefined,
  scenario: ResolvedSpeechScenario = resolveSpeechScenario()
) {
  const spokenText = naturalSpeechText(text, scenario);
  const cacheKey = `${speechProfileKey(scenario)}:${voiceMode}:${customVoiceId || "default"}:${spokenText}`;
  const cached = speechUrlCache.get(cacheKey);
  if (!cached || Date.now() - cached.createdAt >= 10 * 60 * 1000) {
    return null;
  }
  return cached;
}

async function playAudioUrl(
  audioUrl: string,
  requestVersion: number,
  onEnded?: () => void
): Promise<boolean> {
  if (requestVersion !== speechRequestVersion) return false;
  const audio = new Audio(audioUrl);
  currentAudio = audio;
  audio.onended = () => {
    const isCurrentRequest =
      requestVersion === speechRequestVersion && currentAudio === audio;
    if (isCurrentRequest) currentAudio = null;
    emitSpeechState();
    if (isCurrentRequest) onEnded?.();
  };
  audio.onerror = () => {
    if (requestVersion === speechRequestVersion) {
      finishSpeechSequence();
    }
    if (currentAudio === audio) currentAudio = null;
    emitSpeechState();
  };
  await audio.play();
  if (requestVersion !== speechRequestVersion || currentAudio !== audio) {
    audio.pause();
    audio.currentTime = 0;
    return false;
  }
  emitSpeechState();
  return true;
}

async function playServerAudio(
  text: string,
  voiceMode: VoiceMode,
  customVoiceId: string | undefined,
  requestVersion: number,
  signal: AbortSignal,
  scenario: ResolvedSpeechScenario
): Promise<boolean> {
  const chunks = splitSpeechChunks(text, 180, scenario);
  async function playChunk(
    index: number,
    preparedUrl?: Promise<{ audioUrl: string; voice: string }>
  ): Promise<boolean> {
    const payload = await (
      preparedUrl ||
      getSpeechAudioUrl(
        chunks[index],
        voiceMode,
        customVoiceId,
        signal,
        scenario
      )
    );
    if (requestVersion !== speechRequestVersion) return false;
    const nextPrepared =
      index + 1 < chunks.length
        ? getSpeechAudioUrl(
            chunks[index + 1],
            voiceMode,
            customVoiceId,
            signal,
            scenario
          )
        : undefined;
    return playAudioUrl(payload.audioUrl, requestVersion, () => {
      if (
        requestVersion !== speechRequestVersion ||
        index + 1 >= chunks.length
      ) {
        if (requestVersion === speechRequestVersion) {
          finishSpeechSequence();
        }
        return;
      }
      void playChunk(index + 1, nextPrepared).catch(() => {
        finishSpeechSequence();
      });
    });
  }
  return playChunk(0);
}

async function getSpeechAudioUrl(
  text: string,
  voiceMode: VoiceMode,
  customVoiceId?: string,
  signal?: AbortSignal,
  scenario: ResolvedSpeechScenario = resolveSpeechScenario()
): Promise<{
  audioUrl: string;
  voice: string;
  voiceSource?: string;
  dialectVoiceConfigured?: boolean;
}> {
  if (
    voiceMode === "custom" &&
    customVoiceId &&
    unavailableCustomVoiceIds.has(customVoiceId)
  ) {
    return getSpeechAudioUrl(
      text,
      "warm",
      undefined,
      signal,
      scenario
    );
  }
  const spokenText = naturalSpeechText(text, scenario);
  const cacheKey = `${speechProfileKey(scenario)}:${voiceMode}:${customVoiceId || "default"}:${spokenText}`;
  const cached = getCachedSpeechAudio(
    text,
    voiceMode,
    customVoiceId,
    scenario
  );
  if (cached) return cached;
  const pendingRequest = speechAudioRequests.get(cacheKey);
  if (pendingRequest) return pendingRequest;

  const request = (async () => {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        text: spokenText,
        voiceMode,
        customVoiceId,
        locale: scenario.locale,
        dialect: scenario.dialect,
        customDialectName: scenario.customDialectName,
        language: scenario.languageTag,
        dialectLabel: scenario.promptLabel
      })
    });
    if (!response.ok) {
      const errorPayload = (await response
        .clone()
        .json()
        .catch(() => ({}))) as {
        code?: string;
      };
      if (errorPayload.code === "DIALECT_VOICE_UNAVAILABLE") {
        speechFallbackResetsVoice = false;
        speechFallbackNotice = tr(
          "当前方言没有可用的方言音色，已停止朗读，不会用普通话替代。请在设备或服务端配置该方言音色。"
        );
        throw new Error("方言音色尚未配置");
      }
      if (
        voiceMode === "custom" &&
        customVoiceId &&
        response.status === 422
      ) {
        unavailableCustomVoiceIds.add(customVoiceId);
        speechFallbackResetsVoice = true;
        speechFallbackNotice =
          tr(
            "当前专属音色已失效，已切换到温和女声。可在“我的”中重新录制专属音色。"
          );
        return getSpeechAudioUrl(
          text,
          "warm",
          undefined,
          signal,
          scenario
        );
      }
      throw new Error("服务端语音合成不可用");
    }
    const payload = (await response.json()) as {
      audioUrl?: string;
      voice?: string;
      voiceSource?: string;
      dialectVoiceConfigured?: boolean;
    };
    if (!payload.audioUrl) throw new Error("没有返回音频");
    if (voiceMode === "custom") {
      if (
        !customVoiceId ||
        !/^qwen-audio-/.test(customVoiceId) ||
        payload.voice !== customVoiceId
      ) {
        if (customVoiceId) {
          unavailableCustomVoiceIds.add(customVoiceId);
          speechFallbackResetsVoice = true;
          speechFallbackNotice =
            tr(
              "当前专属音色不可用，已切换到温和女声。可在“我的”中重新录制专属音色。"
            );
        }
        return getSpeechAudioUrl(
          text,
          "warm",
          undefined,
          signal,
          scenario
        );
      }
    } else if (isDefaultChineseScenario(scenario)) {
      const expectedVoice = expectedSystemVoices[voiceMode];
      if (payload.voice !== expectedVoice) {
        throw new Error("语音服务返回了不匹配的音色");
      }
    } else if (!payload.voice) {
      throw new Error("语音服务没有返回语言音色");
    }
    if (
      scenario.locale === "zh-CN" &&
      scenario.dialect !== "mandarin" &&
      payload.dialectVoiceConfigured === false
    ) {
      speechFallbackResetsVoice = false;
      speechFallbackNotice = tr(
        "当前方言没有可用的方言音色，已停止朗读，不会用普通话替代。请在设备或服务端配置该方言音色。"
      );
      throw new Error("方言音色尚未配置");
    }
    return {
      audioUrl: payload.audioUrl,
      voice: payload.voice || voiceMode,
      voiceSource: payload.voiceSource,
      dialectVoiceConfigured: payload.dialectVoiceConfigured
    };
  })();
  speechAudioRequests.set(cacheKey, request);
  try {
    const result = await request;
    speechUrlCache.set(cacheKey, {
      ...result,
      createdAt: Date.now()
    });
    return result;
  } finally {
    if (speechAudioRequests.get(cacheKey) === request) {
      speechAudioRequests.delete(cacheKey);
    }
  }
}

export async function preloadSpeech(
  text: string,
  voiceMode: VoiceMode = "warm",
  customVoiceId?: string,
  scenarioOptions?: SpeechScenarioOptions
): Promise<void> {
  if (!text.trim()) return;
  await getSpeechAudioUrl(
    text,
    voiceMode,
    customVoiceId,
    undefined,
    resolveSpeechScenario(scenarioOptions)
  );
}

export function getSpeechPlaybackState(): SpeechPlaybackState {
  if (currentAudio) return currentAudio.paused ? "paused" : "speaking";
  return "idle";
}

export function getSpeechStatus(): SpeechStatus {
  const playbackState = getSpeechPlaybackState();
  if (playbackState !== "idle") return playbackState;
  if (speechPending) return "loading";
  if (speechSequenceActive) return "speaking";
  return playbackState;
}

export function pauseSpeaking(): boolean {
  if (currentAudio) {
    currentAudio.pause();
    emitSpeechState();
    return true;
  }
  return false;
}

export function resumeSpeaking(): boolean {
  if (currentAudio?.paused) {
    void currentAudio.play();
    emitSpeechState();
    return true;
  }
  return false;
}

export function stopSpeaking() {
  speechRequestVersion += 1;
  speechPending = false;
  speechSequenceActive = false;
  speechAbortController?.abort();
  speechAbortController = null;
  if (browserSpeechActive && typeof window !== "undefined") {
    window.speechSynthesis?.cancel();
    browserSpeechActive = false;
  }
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  emitSpeechState();
}

export function testVoiceMode(
  mode: VoiceMode,
  customVoiceId?: string
): Promise<boolean> {
  return speakText(
    formatVoicePreviewSpeech(mode),
    true,
    mode,
    customVoiceId
  );
}

export function getVoiceModeLabel(mode: VoiceMode): string {
  return tr(
    mode === "warm"
      ? "温和女声"
      : mode === "clear"
        ? "明亮女声"
        : mode === "male"
          ? "清晰男声"
          : mode === "calm"
            ? "沉稳男声"
            : "我的专属音色"
  );
}

export function currentPreferredVoiceMode(): VoiceMode {
  return preferredVoiceMode;
}

export async function deleteCustomVoiceRemote(voiceId: string): Promise<void> {
  const response = await fetch(
    `/api/voice-clone/${encodeURIComponent(voiceId)}`,
    { method: "DELETE" }
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(payload?.error || tr("专属音色删除失败"));
  }
}
