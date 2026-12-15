import type { AppLocale } from "./i18n";
import { detectDeviceLocale } from "./deviceLocale";

export type InputLanguage = AppLocale;

function firstScriptIndex(text: string, pattern: RegExp): number {
  const match = pattern.exec(text);
  return match ? match.index : Number.POSITIVE_INFINITY;
}

export function normalizeInputLanguage(
  value: string | null | undefined
): InputLanguage | null {
  const source = String(value || "").trim().toLowerCase().replace("_", "-");
  if (!source) return null;
  if (
    source === "chinese" ||
    source === "中文" ||
    source === "zh" ||
    source.startsWith("zh-")
  ) {
    return "zh-CN";
  }
  if (
    source === "english" ||
    source === "英语" ||
    source === "en" ||
    source.startsWith("en-")
  ) {
    return "en-US";
  }
  if (
    source === "korean" ||
    source === "韩语" ||
    source === "朝鲜语" ||
    source === "ko" ||
    source.startsWith("ko-")
  ) {
    return "ko-KR";
  }
  return null;
}

export function detectTextLanguage(text: string): InputLanguage | null {
  const source = String(text || "").normalize("NFKC");
  if (!source.trim()) return null;
  const languageText = source.replace(
    /\b(?:mg|ml|mcg|μg|ug|kg|g|l)\b/gi,
    " "
  );
  const hanCount =
    languageText.match(/\p{Script=Han}/gu)?.length || 0;
  const hangulCount =
    languageText.match(/\p{Script=Hangul}/gu)?.length || 0;
  const latinCount =
    languageText.match(/\p{Script=Latin}/gu)?.length || 0;
  const candidates: Array<{
    language: InputLanguage;
    score: number;
    index: number;
  }> = [];
  if (hanCount) {
    candidates.push({
      language: "zh-CN",
      score: hanCount / 2.2,
      index: firstScriptIndex(languageText, /\p{Script=Han}/u)
    });
  }
  if (hangulCount) {
    candidates.push({
      language: "ko-KR",
      score: hangulCount / 2.4,
      index: firstScriptIndex(languageText, /\p{Script=Hangul}/u)
    });
  }
  if (latinCount) {
    candidates.push({
      language: "en-US",
      score: latinCount / 4.5,
      index: firstScriptIndex(languageText, /\p{Script=Latin}/u)
    });
  }
  candidates.sort(
    (left, right) =>
      right.score - left.score || left.index - right.index
  );
  return candidates[0]?.score >= 0.35
    ? candidates[0].language
    : null;
}

export function resolveInputLanguage(
  text: string,
  fallback: InputLanguage = detectDeviceLocale()
): InputLanguage {
  return detectTextLanguage(text) || fallback;
}

export function resolveVisualInputLanguage(
  options: {
    detectedLanguage?: string | null;
    texts?: string[];
  },
  fallback: InputLanguage = detectDeviceLocale()
): InputLanguage {
  const explicit = normalizeInputLanguage(
    options.detectedLanguage
  );
  if (explicit) return explicit;
  return resolveInputLanguage(
    (options.texts || []).join(" "),
    fallback
  );
}
