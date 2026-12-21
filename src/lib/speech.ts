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
import { sessionAuthHeaders } from "./apiSession";
import { getRunningPlaybackAudioContext } from "./playbackAudioContext";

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
  allowBrowserFallback?: boolean;
  resolveBrowserFallbackOnStart?: boolean;
  preferSharedAudioContext?: boolean;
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
  allowBrowserFallback: boolean;
  resolveBrowserFallbackOnStart: boolean;
  preferSharedAudioContext: boolean;
}

let preferredVoiceMode: VoiceMode = DEFAULT_VOICE_MODE;
let currentAudio: HTMLAudioElement | null = null;
let currentBufferSource: AudioBufferSourceNode | null = null;
let currentBufferContext: AudioContext | null = null;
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
      locale === "zh-CN" && dialect === "mandarin",
    allowBrowserFallback:
      options?.allowBrowserFallback === true,
    resolveBrowserFallbackOnStart:
      options?.resolveBrowserFallbackOnStart === true,
    preferSharedAudioContext:
      options?.preferSharedAudioContext === true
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

function firstSpeechChunkLimit(
  scenario: ResolvedSpeechScenario
): number {
  return scenario.locale === "zh-CN" ? 28 : 44;
}

function splitSpeechChunks(
  text: string,
  maxLength = 180,
  scenario: ResolvedSpeechScenario = resolveSpeechScenario(),
  firstChunkMaxLength = maxLength
): string[] {
  const sentencePattern =
    scenario.locale === "zh-CN"
      ? /[^。！？；!?;]+[。！？；!?;]?/g
      : /[^.!?;\n]+[.!?;]*/g;
  const clausePattern =
    scenario.locale === "zh-CN"
      ? /[^，,、：:。！？；!?;]+[，,、：:。！？；!?;]?/g
      : /[^,.;:!?]+[,.;:!?]?/g;
  const sentences =
    naturalSpeechText(text, scenario).match(sentencePattern) || [];
  const clauses = sentences.flatMap((sentence) => {
    const pieces = sentence.match(clausePattern) || [sentence];
    return pieces.flatMap((piece) => {
      const clean = piece.trim();
      if (!clean) return [];
      if (clean.length <= maxLength) return [clean];
      const hardPieces: string[] = [];
      for (let offset = 0; offset < clean.length; offset += maxLength) {
        hardPieces.push(clean.slice(offset, offset + maxLength));
      }
      return hardPieces;
    });
  });
  const chunks: string[] = [];
  let current = "";
  for (const clause of clauses) {
    const limit =
      chunks.length === 0
        ? Math.min(firstChunkMaxLength, maxLength)
        : maxLength;
    if (current && current.length + clause.length > limit) {
      chunks.push(current);
      current = clause;
    } else {
      current += clause;
    }
  }
  if (current) chunks.push(current);
  const firstLimit = Math.min(firstChunkMaxLength, maxLength);
  if (chunks[0] && chunks[0].length > firstLimit) {
    const first = chunks[0];
    const rest = first.slice(firstLimit).trim();
    chunks.splice(
      0,
      1,
      first.slice(0, firstLimit),
      ...(rest ? [rest] : [])
    );
  }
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
  let voice: SpeechSynthesisVoice | undefined;
  try {
    voice = findBrowserVoice(
      scenario.browserLanguageTag,
      scenario.dialectKeywords,
      specificOnly
    );
  } catch {
    finishSpeechSequence();
    return Promise.resolve(false);
  }
  if (!voice && specificOnly) {
    finishSpeechSequence();
    return Promise.resolve(false);
  }
  if (voice) utterance.voice = voice;

  return new Promise((resolve) => {
    let resolved = false;
    let playbackFinished = false;
    const settle = (ok: boolean) => {
      if (resolved) return;
      resolved = true;
      resolve(ok);
    };
    const finishPlayback = (ok: boolean) => {
      if (playbackFinished) return;
      playbackFinished = true;
      browserSpeechActive = false;
      utterance.onend = null;
      utterance.onerror = null;
      if (requestVersion === speechRequestVersion) {
        finishSpeechSequence();
      }
      settle(ok);
    };
    utterance.onend = () => finishPlayback(true);
    utterance.onerror = () => finishPlayback(false);
    if (requestVersion !== speechRequestVersion) {
      settle(false);
      return;
    }
    browserSpeechActive = true;
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
      if (scenario.resolveBrowserFallbackOnStart) {
        settle(true);
      }
    } catch {
      finishPlayback(false);
    }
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
  const sharedPlaybackContext =
    scenario.preferSharedAudioContext
      ? getRunningPlaybackAudioContext()
      : null;
  const cached = getCachedSpeechAudio(
    text,
    voiceMode,
    customVoiceId,
    scenario
  );
  try {
    if (sharedPlaybackContext) {
      return await playServerAudioViaContext(
        text,
        voiceMode,
        customVoiceId,
        requestVersion,
        abortController.signal,
        scenario,
        sharedPlaybackContext
      );
    }
    if (cached) {
      return await playAudioUrl(
        cached.audioUrl,
        requestVersion,
        finishSpeechSequence
      );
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
    if (requestVersion !== speechRequestVersion) {
      return false;
    }
    if (
      !isDefaultChineseScenario(scenario) ||
      scenario.allowBrowserFallback
    ) {
      try {
        const browserPlayed = await playBrowserSpeech(
          text,
          requestVersion,
          scenario
        );
        if (browserPlayed) return true;
      } catch {
        // Browser speech synthesis is only a last-resort fallback.
      }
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
  const releaseAudio = () => {
    if (currentAudio === audio) currentAudio = null;
    audio.onended = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors from an interrupted audio element.
    }
  };
  audio.onended = () => {
    const isCurrentRequest =
      requestVersion === speechRequestVersion && currentAudio === audio;
    if (isCurrentRequest) {
      currentAudio = null;
      audio.onended = null;
      audio.onerror = null;
    }
    emitSpeechState();
    if (isCurrentRequest) onEnded?.();
  };
  audio.onerror = () => {
    const isCurrentRequest = currentAudio === audio;
    if (requestVersion === speechRequestVersion) {
      finishSpeechSequence();
    }
    if (isCurrentRequest) {
      currentAudio = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore media teardown errors after a failed load.
      }
    }
    emitSpeechState();
  };
  try {
    await audio.play();
  } catch (error) {
    releaseAudio();
    emitSpeechState();
    throw error;
  }
  if (requestVersion !== speechRequestVersion || currentAudio !== audio) {
    releaseAudio();
    emitSpeechState();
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
  // 首段保持短小，让第一段语音尽快开始播放；后续段会在首段播放
  // 期间并行预取，既缩短等待，也避免长回答分段间出现停顿。
  const chunks = splitSpeechChunks(
    text,
    96,
    scenario,
    firstSpeechChunkLimit(scenario)
  );
  const audio = new Audio();
  let released = false;
  function releaseAudio() {
    if (released) return;
    released = true;
    if (currentAudio === audio) currentAudio = null;
    audio.onended = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors from an interrupted audio element.
    }
    emitSpeechState();
  }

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
    if (
      requestVersion !== speechRequestVersion ||
      released ||
      (currentAudio && currentAudio !== audio)
    ) {
      return false;
    }
    // Keep exposing a loading state while the first chunk is still being
    // synthesized. Only attach the shared audio element once real bytes are
    // ready to play.
    currentAudio = audio;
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
    if (nextPrepared) {
      // 后续分段会在当前音频结束后才被等待。若此时用户停止朗读，
      // 预取请求会随 signal 一起中止；提前挂接拒绝处理，避免留下
      // 未被观察的 AbortError。
      void nextPrepared.catch(() => undefined);
    }
    audio.onended = () => {
      if (
        released ||
        requestVersion !== speechRequestVersion ||
        currentAudio !== audio
      ) {
        return;
      }
      if (index + 1 >= chunks.length) {
        releaseAudio();
        finishSpeechSequence();
        return;
      }
      void playChunk(index + 1, nextPrepared).catch(() => {
        releaseAudio();
        if (requestVersion === speechRequestVersion) {
          finishSpeechSequence();
        }
      });
    };
    audio.onerror = () => {
      releaseAudio();
      if (requestVersion === speechRequestVersion) {
        finishSpeechSequence();
      }
    };
    audio.src = payload.audioUrl;
    try {
      await audio.play();
    } catch (error) {
      releaseAudio();
      throw error;
    }
    if (
      requestVersion !== speechRequestVersion ||
      currentAudio !== audio
    ) {
      releaseAudio();
      return false;
    }
    emitSpeechState();
    return true;
  }
  try {
    return await playChunk(0);
  } catch (error) {
    releaseAudio();
    throw error;
  }
}

function sameOriginPlaybackUrl(audioUrl: string): string {
  return /^https?:\/\//i.test(audioUrl)
    ? `/api/tts-audio?url=${encodeURIComponent(audioUrl)}`
    : audioUrl;
}

async function playServerAudioViaContext(
  text: string,
  voiceMode: VoiceMode,
  customVoiceId: string | undefined,
  requestVersion: number,
  signal: AbortSignal,
  scenario: ResolvedSpeechScenario,
  context: AudioContext
): Promise<boolean> {
  const isRunning = () =>
    String(context.state) === "running";
  if (!isRunning()) {
    await Promise.race([
      context.resume().catch(() => undefined),
      new Promise((resolve) =>
        window.setTimeout(resolve, 800)
      )
    ]);
    if (!isRunning()) {
      throw new Error("唤醒音频上下文尚未就绪");
    }
  }
  const chunks = splitSpeechChunks(
    text,
    96,
    scenario,
    firstSpeechChunkLimit(scenario)
  );

  function releaseSource(source: AudioBufferSourceNode) {
    source.onended = null;
    if (currentBufferSource === source) {
      currentBufferSource = null;
      currentBufferContext = null;
    }
    try {
      source.disconnect();
    } catch {
      // The source may already be disconnected after stopping.
    }
  }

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
    const audioResponse = await fetch(
      sameOriginPlaybackUrl(payload.audioUrl),
      { signal }
    );
    if (!audioResponse.ok) {
      throw new Error("登录页语音音频读取失败");
    }
    const encodedAudio = await audioResponse.arrayBuffer();
    if (requestVersion !== speechRequestVersion) return false;
    const decodedAudio = await context.decodeAudioData(
      encodedAudio.slice(0)
    );
    if (
      requestVersion !== speechRequestVersion ||
      !decodedAudio.length
    ) {
      return false;
    }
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
    if (nextPrepared) {
      void nextPrepared.catch(() => undefined);
    }
    const source = context.createBufferSource();
    source.buffer = decodedAudio;
    source.connect(context.destination);
    currentBufferSource = source;
    currentBufferContext = context;
    source.onended = () => {
      releaseSource(source);
      if (requestVersion !== speechRequestVersion) return;
      if (index + 1 >= chunks.length) {
        finishSpeechSequence();
        return;
      }
      void playChunk(index + 1, nextPrepared).catch(() => {
        if (requestVersion === speechRequestVersion) {
          finishSpeechSequence();
        }
      });
    };
    try {
      source.start();
    } catch (error) {
      releaseSource(source);
      throw error;
    }
    if (requestVersion !== speechRequestVersion) {
      try {
        source.stop();
      } catch {
        // Ignore shutdown after a newer speech request replaced this one.
      }
      releaseSource(source);
      return false;
    }
    emitSpeechState();
    return true;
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
      headers: {
        "Content-Type": "application/json",
        ...sessionAuthHeaders()
      },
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
        throw new Error("服务端方言音色不可用，尝试使用兼容语音");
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
      const knownSystemVoices = new Set(
        Object.values(expectedSystemVoices)
      );
      if (!payload.voice || !knownSystemVoices.has(payload.voice)) {
        throw new Error("语音服务返回了不匹配的音色");
      }
    } else if (!payload.voice) {
      throw new Error("语音服务没有返回语言音色");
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
  const scenario = resolveSpeechScenario(scenarioOptions);
  const firstChunk = splitSpeechChunks(
    text,
    96,
    scenario,
    firstSpeechChunkLimit(scenario)
  )[0];
  if (!firstChunk) return;
  await getSpeechAudioUrl(
    firstChunk,
    voiceMode,
    customVoiceId,
    undefined,
    scenario
  );
}

export function getSpeechPlaybackState(): SpeechPlaybackState {
  if (currentBufferSource) {
    return currentBufferContext?.state === "suspended"
      ? "paused"
      : "speaking";
  }
  if (currentAudio) return currentAudio.paused ? "paused" : "speaking";
  if (
    browserSpeechActive &&
    typeof window !== "undefined" &&
    "speechSynthesis" in window
  ) {
    return window.speechSynthesis.paused ? "paused" : "speaking";
  }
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
  if (
    currentBufferSource &&
    currentBufferContext?.state === "running"
  ) {
    void currentBufferContext
      .suspend()
      .then(() => emitSpeechState())
      .catch(() => undefined);
    return true;
  }
  if (currentAudio) {
    try {
      currentAudio.pause();
      emitSpeechState();
      return true;
    } catch {
      return false;
    }
  }
  if (
    browserSpeechActive &&
    typeof window !== "undefined" &&
    "speechSynthesis" in window
  ) {
    try {
      window.speechSynthesis.pause();
      emitSpeechState();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function resumeSpeaking(): Promise<boolean> {
  if (
    currentBufferSource &&
    currentBufferContext?.state === "suspended"
  ) {
    try {
      await currentBufferContext.resume();
      emitSpeechState();
      return true;
    } catch {
      emitSpeechState();
      return false;
    }
  }
  if (currentAudio?.paused) {
    try {
      await currentAudio.play();
      emitSpeechState();
      return true;
    } catch {
      emitSpeechState();
      return false;
    }
  }
  if (
    browserSpeechActive &&
    typeof window !== "undefined" &&
    "speechSynthesis" in window
  ) {
    try {
      window.speechSynthesis.resume();
      emitSpeechState();
      return true;
    } catch {
      emitSpeechState();
      return false;
    }
  }
  return false;
}

export function stopSpeaking() {
  speechRequestVersion += 1;
  speechPending = false;
  speechSequenceActive = false;
  speechAudioRequests.clear();
  speechAbortController?.abort();
  speechAbortController = null;
  if (browserSpeechActive && typeof window !== "undefined") {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Ignore browser speech-synthesis shutdown errors.
    }
    browserSpeechActive = false;
  }
  if (currentBufferSource) {
    const source = currentBufferSource;
    currentBufferSource = null;
    currentBufferContext = null;
    source.onended = null;
    try {
      source.stop();
    } catch {
      // Ignore an already stopped audio buffer source.
    }
    try {
      source.disconnect();
    } catch {
      // Ignore an already disconnected audio buffer source.
    }
  }
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // Ignore media teardown errors from expired or interrupted audio.
    }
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
    {
      method: "DELETE",
      headers: sessionAuthHeaders()
    }
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(payload?.error || tr("专属音色删除失败"));
  }
}
