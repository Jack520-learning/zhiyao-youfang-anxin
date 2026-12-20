import { useEffect, useMemo, useState } from "react";
import {
  getAppLocale,
  translateStaticText,
  type AppLocale
} from "./i18n";
import { translateNameNodeSync } from "./nameDictionaries";
import { sessionAuthHeaders } from "./apiSession";

export type ContentTranslationKind =
  | "content"
  | "drug"
  | "herb"
  | "name";

const contentCache = new Map<string, string>();

function cacheKey(
  locale: AppLocale,
  text: string,
  kind: ContentTranslationKind
): string {
  return `${locale}:${kind}\u0000${text}`;
}

function needsTranslation(text: string): boolean {
  return /\p{Script=Han}/u.test(text);
}

function cachedValue(
  locale: AppLocale,
  text: string,
  kind: ContentTranslationKind
): string | undefined {
  return contentCache.get(cacheKey(locale, text, kind));
}

function directTranslation(
  locale: AppLocale,
  text: string
): string {
  if (locale === "zh-CN" || !needsTranslation(text)) return text;
  const staticTranslation = translateStaticText(text, locale);
  if (staticTranslation !== text) return staticTranslation;
  return translateNameNodeSync(text, locale) || "";
}

export function readLocalizedContent(
  locale: AppLocale,
  text: string,
  kind: ContentTranslationKind = "content"
): string {
  if (locale === "zh-CN" || !needsTranslation(text)) return text;
  return cachedValue(locale, text, kind) || "";
}

export function storeLocalizedContent(
  locale: AppLocale,
  source: string,
  translated: string,
  kind: ContentTranslationKind = "content"
): void {
  if (!source || !translated) return;
  contentCache.set(cacheKey(locale, source, kind), translated);
}

export async function translateContentOnce(
  text: string,
  locale: AppLocale = getAppLocale(),
  kind: ContentTranslationKind = "content"
): Promise<string | null> {
  if (locale === "zh-CN" || !needsTranslation(text)) return text;
  const cached = cachedValue(locale, text, kind);
  if (cached) return cached;
  try {
    const response = await fetch("/api/localize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...sessionAuthHeaders()
      },
      body: JSON.stringify({ locale, texts: [text], kind })
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      translations?: string[];
      available?: boolean;
    };
    if (payload.available === false) return null;
    const translated = payload.translations?.[0];
    if (!translated) return null;
    contentCache.set(cacheKey(locale, text, kind), translated);
    return translated;
  } catch {
    return null;
  }
}

export interface LocalizedContentState {
  values: string[];
  loading: boolean;
  failed: boolean;
}

export function useLocalizedTexts(
  texts: string[],
  locale: AppLocale = getAppLocale(),
  kind: ContentTranslationKind = "content"
): LocalizedContentState {
  const serialized = useMemo(() => JSON.stringify(texts), [texts]);
  const stableTexts = useMemo(
    () => JSON.parse(serialized) as string[],
    [serialized]
  );
  const computeValues = (translatedMap?: Map<string, string>) =>
    stableTexts.map((text) => {
      if (locale === "zh-CN" || !needsTranslation(text)) return text;
      const direct = directTranslation(locale, text);
      if (direct) return direct;
      const translated =
        translatedMap?.get(text) ?? cachedValue(locale, text, kind);
      return translated || "";
    });
  const [state, setState] = useState<LocalizedContentState>(() => {
    const values = computeValues();
    return {
      values,
      loading:
        locale !== "zh-CN" &&
        stableTexts.some(
          (text) =>
            needsTranslation(text) &&
            !directTranslation(locale, text) &&
            !cachedValue(locale, text, kind)
        ),
      failed: false
    };
  });

  useEffect(() => {
    const uniqueMissing = Array.from(
      new Set(
        stableTexts.filter(
          (text) =>
            text &&
            needsTranslation(text) &&
            !directTranslation(locale, text) &&
            !cachedValue(locale, text, kind)
        )
      )
    );
    if (locale === "zh-CN" || !uniqueMissing.length) {
      setState({
        values: computeValues(),
        loading: false,
        failed: false
      });
      return;
    }
    const controller = new AbortController();
    setState({
      values: computeValues(),
      loading: true,
      failed: false
    });
    void fetch("/api/localize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...sessionAuthHeaders()
      },
      signal: controller.signal,
      body: JSON.stringify({ locale, texts: uniqueMissing, kind })
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("localize failed");
        return (await response.json()) as {
          translations?: string[];
          available?: boolean;
          translated?: boolean;
        };
      })
      .then((payload) => {
        const translatedMap = new Map<string, string>();
        const translations = Array.isArray(payload.translations)
          ? payload.translations
          : [];
        uniqueMissing.forEach((source, index) => {
          const translated = translations[index];
          if (translated && translated !== source) {
            contentCache.set(
              cacheKey(locale, source, kind),
              translated
            );
            translatedMap.set(source, translated);
          }
        });
        setState({
          values: computeValues(translatedMap),
          loading: false,
          failed:
            payload.available === false ||
            uniqueMissing.some(
              (source) => !cachedValue(locale, source, kind)
            )
        });
      })
      .catch((error) => {
        if ((error as Error)?.name === "AbortError") return;
        setState({
          values: computeValues(),
          loading: false,
          failed: true
        });
      });
    return () => controller.abort();
    // `serialized` captures the array contents; `locale` captures language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, serialized, kind]);

  return state;
}
