import { getAppLocale, type AppLocale } from "./i18n";
import {
  localizeDrugNameFromDictionary,
  localizeHerbNameFromDictionary,
  localizeMedicationValueFromDictionary,
  localizePersonNameFromDictionary
} from "./nameDictionaries";
import {
  useLocalizedTexts,
  type ContentTranslationKind
} from "./contentTranslation";

function hasHan(value: string): boolean {
  return /\p{Script=Han}/u.test(value);
}

function uniqueNames(names: string[]): string[] {
  return Array.from(
    new Set(
      names
        .map((name) => String(name || "").trim())
        .filter(Boolean)
    )
  );
}

function useResolvedNames(
  names: string[],
  locale: AppLocale,
  kind: Extract<ContentTranslationKind, "drug" | "herb" | "name">
) {
  const normalize = (value: string): string =>
    kind === "drug"
      ? localizeDrugNameFromDictionary(value, locale) || ""
      : kind === "herb"
        ? localizeHerbNameFromDictionary(value, locale) || ""
        : localizePersonNameFromDictionary(value, locale) || "";
  const unknown = uniqueNames(
    names.filter(
      (name) =>
        locale !== "zh-CN" &&
        hasHan(name) &&
        !normalize(name)
    )
  );
  const remote = useLocalizedTexts(unknown, locale, kind);
  const remoteMap = new Map(
    unknown.map((name, index) => [
      name,
      remote.values[index] || ""
    ])
  );
  return {
    values: names.map((name) => {
      if (locale === "zh-CN" || !hasHan(name)) return name;
      return normalize(name) || remoteMap.get(name) || "";
    }),
    loading: remote.loading && unknown.length > 0,
    failed: remote.failed && unknown.length > 0
  };
}

export function useLocalizedDrugNames(
  names: string[],
  locale: AppLocale = getAppLocale()
) {
  return useResolvedNames(names, locale, "drug");
}

export function useLocalizedHerbNames(
  names: string[],
  locale: AppLocale = getAppLocale()
) {
  return useResolvedNames(names, locale, "herb");
}

export function useLocalizedPersonNames(
  names: string[],
  locale: AppLocale = getAppLocale()
) {
  return useResolvedNames(names, locale, "name");
}

export function localizeDrugName(
  name: string,
  locale: AppLocale = getAppLocale()
): string {
  return (
    localizeDrugNameFromDictionary(name, locale) ||
    String(name || "")
  );
}

export function localizeHerbName(
  name: string,
  locale: AppLocale = getAppLocale()
): string {
  return (
    localizeHerbNameFromDictionary(name, locale) ||
    String(name || "")
  );
}

export function localizePersonName(
  name: string,
  locale: AppLocale = getAppLocale()
): string {
  return (
    localizePersonNameFromDictionary(name, locale) ||
    String(name || "")
  );
}

export function localizeMedicationValue(
  value: string,
  locale: AppLocale = getAppLocale()
): string {
  return (
    localizeMedicationValueFromDictionary(value, locale) ||
    String(value || "")
  );
}

export function localizeMedicationValues(
  values: string[],
  locale: AppLocale = getAppLocale()
): string[] {
  return values.map((value) => localizeMedicationValue(value, locale));
}
