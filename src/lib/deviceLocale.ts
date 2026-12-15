import type { AppLocale } from "./i18n";

const DEVICE_LANGUAGE_LABELS: Record<AppLocale, string> = {
  "zh-CN": "中文",
  "en-US": "English",
  "ko-KR": "한국어"
};

export function normalizeDeviceLocaleTag(
  value: string | null | undefined
): AppLocale | null {
  const tag = String(value || "").trim().toLowerCase().replace("_", "-");
  if (!tag) return null;
  if (tag === "zh" || tag.startsWith("zh-")) return "zh-CN";
  if (tag === "en" || tag.startsWith("en-")) return "en-US";
  if (tag === "ko" || tag.startsWith("ko-")) return "ko-KR";
  return null;
}

export function detectDeviceLocale(
  languages?: readonly string[]
): AppLocale {
  const candidates =
    languages && languages.length
      ? languages
      : typeof navigator !== "undefined"
        ? navigator.languages?.length
          ? navigator.languages
          : navigator.language
            ? [navigator.language]
            : []
        : [];
  for (const candidate of candidates) {
    const locale = normalizeDeviceLocaleTag(candidate);
    if (locale) return locale;
  }
  return "zh-CN";
}

export function deviceLanguageLabel(locale: AppLocale): string {
  return DEVICE_LANGUAGE_LABELS[locale];
}

export function watchDeviceLocale(
  onChange: (locale: AppLocale) => void
): () => void {
  if (typeof window === "undefined") return () => undefined;
  const update = () => onChange(detectDeviceLocale());
  window.addEventListener("languagechange", update);
  return () => window.removeEventListener("languagechange", update);
}
