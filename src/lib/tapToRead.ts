import {
  getAppLocale,
  getChineseDialect,
  getCustomDialectName,
  type AppLocale,
  type ChineseDialect
} from "./i18n";
import { resolveInputLanguage } from "./inputLanguage";

const READABLE_BLOCK_SELECTOR = [
  "button",
  "a",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "li",
  "dt",
  "dd",
  "blockquote",
  "summary",
  "label",
  "th",
  "td"
].join(",");

const EXCLUDED_SELECTOR = [
  "input",
  "textarea",
  "select",
  "option",
  "script",
  "style",
  "[contenteditable='true']",
  "[data-tap-read-toggle]",
  "[data-no-tap-read]"
].join(",");

export function isTapToReadExcluded(
  target: EventTarget | null
): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest(EXCLUDED_SELECTOR))
  );
}

export function extractTapReadText(
  target: EventTarget | null,
  limit = 220
): string {
  if (!(target instanceof Element)) return "";
  if (isTapToReadExcluded(target)) return "";
  const block = target.closest(READABLE_BLOCK_SELECTOR);
  const inline = target.closest("strong, small, em, b, span");
  const candidate = block || inline || target;
  const raw =
    (candidate instanceof HTMLElement
      ? candidate.innerText
      : "") ||
    candidate.textContent ||
    "";
  return raw.replace(/\s+/g, " ").trim().slice(0, limit);
}

export interface TapReadSpeechScenario {
  locale: AppLocale;
  dialect: ChineseDialect;
  customDialectName: string;
}

export function tapToReadSpeechScenario(
  text: string
): TapReadSpeechScenario {
  const locale = resolveInputLanguage(text, getAppLocale());
  return {
    locale,
    dialect: locale === "zh-CN" ? getChineseDialect() : "mandarin",
    customDialectName:
      locale === "zh-CN" ? getCustomDialectName() : ""
  };
}
