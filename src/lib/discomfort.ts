import type {
  DiscomfortRecord,
  DiscomfortSymptomCode,
  FamilyAlert
} from "../types";
import {
  getAppLocale,
  listSeparator,
  tr
} from "./i18n";
import { localizeDrugNameFromDictionary } from "./nameDictionaries";

const symptomCodes = new Set<DiscomfortSymptomCode>([
  "dizziness",
  "chest_tightness",
  "stomach",
  "bleeding",
  "other"
]);

export const DISCOMFORT_SYMPTOM_OPTIONS: Array<{
  code: DiscomfortSymptomCode;
  label: string;
}> = [
  { code: "dizziness", label: "头晕" },
  { code: "chest_tightness", label: "胸闷" },
  { code: "stomach", label: "胃不舒服" },
  { code: "bleeding", label: "出血" },
  { code: "other", label: "其他" }
];

export function discomfortSymptomLabel(
  code: DiscomfortSymptomCode
): string {
  switch (code) {
    case "dizziness":
      return tr("头晕");
    case "chest_tightness":
      return tr("胸闷");
    case "stomach":
      return tr("胃不舒服");
    case "bleeding":
      return tr("出血");
    default:
      return tr("其他");
  }
}

function uniqueStrings(
  values: unknown,
  maxLength: number
): string[] {
  if (!Array.isArray(values)) return [];
  return Array.from(
    new Set(
      values
        .map((value) => String(value || "").trim().slice(0, maxLength))
        .filter(Boolean)
    )
  );
}

export function normalizeDiscomfortRecords(
  records: unknown
): DiscomfortRecord[] {
  if (!Array.isArray(records)) return [];
  const normalized = records
    .filter(
      (record): record is Partial<DiscomfortRecord> =>
        Boolean(record) && typeof record === "object"
    )
    .map((record) => ({
      id: String(record.id || "").slice(0, 80),
      symptoms: Array.isArray(record.symptoms)
        ? Array.from(
            new Set(
              record.symptoms.filter(
                (code): code is DiscomfortSymptomCode =>
                  symptomCodes.has(code as DiscomfortSymptomCode)
              )
            )
          )
        : [],
      note:
        typeof record.note === "string" && record.note.trim()
          ? record.note.trim().slice(0, 500)
          : undefined,
      medicationNames: uniqueStrings(record.medicationNames, 80),
      createdAt:
        typeof record.createdAt === "string" &&
        Number.isFinite(new Date(record.createdAt).getTime())
          ? record.createdAt
          : new Date(0).toISOString()
    }))
    .filter((record) => record.id);
  return normalized.sort(
    (left, right) =>
      new Date(right.createdAt).getTime() -
      new Date(left.createdAt).getTime()
  );
}

export function mergeDiscomfortRecords(
  localRecords: DiscomfortRecord[] = [],
  remoteRecords: DiscomfortRecord[] = []
): DiscomfortRecord[] {
  const records = new Map<string, DiscomfortRecord>();
  for (const record of [
    ...normalizeDiscomfortRecords(localRecords),
    ...normalizeDiscomfortRecords(remoteRecords)
  ]) {
    const existing = records.get(record.id);
    if (
      !existing ||
      new Date(record.createdAt).getTime() >=
        new Date(existing.createdAt).getTime()
    ) {
      records.set(record.id, record);
    }
  }
  return Array.from(records.values())
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, 100);
}

export function formatDiscomfortRecordSummary(
  record: DiscomfortRecord,
  resolveMedicationName: (name: string) => string = (name) =>
    localizeDrugNameFromDictionary(name, getAppLocale()) || name
): string {
  const symptoms = record.symptoms.length
    ? record.symptoms
        .map((code) => discomfortSymptomLabel(code))
        .join(listSeparator())
    : tr("其他");
  const medicationNames = Array.from(
    new Set(
      record.medicationNames
        .map((name) => resolveMedicationName(name))
        .filter(Boolean)
    )
  );
  const separator = getAppLocale() === "zh-CN" ? "；" : "; ";
  const parts = [symptoms];
  if (medicationNames.length) {
    parts.push(
      tr("当时在用：{names}", {
        names: medicationNames.join(listSeparator())
      })
    );
  }
  if (record.note?.trim()) {
    parts.push(
      tr("补充说明：{note}", {
        note: record.note.trim()
      })
    );
  }
  return parts.join(separator);
}

export function formatDiscomfortAlertCopy(
  alert: FamilyAlert
): { title: string; message: string } {
  return {
    title: tr("服药后不舒服"),
    message: formatDiscomfortRecordSummary({
      id: alert.referenceId || alert.id,
      symptoms: alert.symptomCodes || [],
      note: alert.note,
      medicationNames: alert.medicationNames || [],
      createdAt: alert.createdAt
    })
  };
}

export function createDiscomfortAlert(input: {
  id: string;
  record: DiscomfortRecord;
}): FamilyAlert {
  const alert: FamilyAlert = {
    id: input.id,
    type: "discomfort",
    title: tr("服药后不舒服"),
    message: "",
    createdAt: input.record.createdAt,
    referenceId: input.record.id,
    symptomCodes: [...input.record.symptoms],
    note: input.record.note,
    medicationNames: [...input.record.medicationNames]
  };
  return {
    ...alert,
    ...formatDiscomfortAlertCopy(alert)
  };
}
