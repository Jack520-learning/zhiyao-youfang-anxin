import type { Medication } from "../types";
import { isAsNeededFrequency } from "./dosage";
import { getAppLocale, tr } from "./i18n";
import { localizeDrugNameFromDictionary } from "./nameDictionaries";

export const DEFAULT_REFILL_REMINDER_DAYS = 7;

function normalizeMedicationIdentity(value: string | undefined): string {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[，。,.、:：;；()（）/\\-]/g, "");
}

export function findMatchingActiveMedication(
  medications: Medication[],
  candidate: Pick<Medication, "name" | "genericName"> & {
    strength?: string;
  }
): Medication | undefined {
  const candidateName = normalizeMedicationIdentity(candidate.name);
  const candidateGeneric = normalizeMedicationIdentity(
    candidate.genericName
  );
  const candidateStrength = normalizeMedicationIdentity(
    candidate.strength
  );
  return medications.find((medication) => {
    if (medication.status !== "active") return false;
    const existingStrength = normalizeMedicationIdentity(
      medication.strength
    );
    const strengthsCompatible =
      !candidateStrength ||
      !existingStrength ||
      candidateStrength === existingStrength;
    if (!strengthsCompatible) return false;
    if (
      candidateName &&
      normalizeMedicationIdentity(medication.name) === candidateName
    ) {
      return strengthsCompatible;
    }
    const sameGeneric =
      candidateGeneric &&
      normalizeMedicationIdentity(medication.genericName) ===
        candidateGeneric;
    if (!sameGeneric) return false;
    return Boolean(
      candidateStrength &&
        existingStrength &&
        candidateStrength === existingStrength
    );
  });
}

export interface MedicationSupplyStatus {
  medicationId: string;
  medicationName: string;
  remainingDoses?: number;
  dailyDoses: number | null;
  daysRemaining: number | null;
  thresholdDays: number;
  level: "unknown" | "ok" | "soon" | "urgent";
  message: string;
}

export function getMedicationSupplyStatus(
  medication: Medication
): MedicationSupplyStatus {
  const localizedMedicationName =
    localizeDrugNameFromDictionary(
      medication.name,
      getAppLocale()
    ) || medication.name;
  const threshold = Number(medication.refillReminderDays);
  const thresholdDays =
    Number.isFinite(threshold) && threshold >= 1 && threshold <= 30
      ? Math.round(threshold)
      : DEFAULT_REFILL_REMINDER_DAYS;
  const dailyDoses =
    isAsNeededFrequency(medication.frequency) ||
    !Array.isArray(medication.times) ||
    medication.times.length === 0
      ? null
      : medication.times.length;
  const remaining = Number(medication.remainingDoses);
  if (
    medication.remainingDoses === undefined ||
    !Number.isFinite(remaining) ||
    remaining < 0
  ) {
    return {
      medicationId: medication.id,
      medicationName: localizedMedicationName,
      dailyDoses,
      daysRemaining: null,
      thresholdDays,
      level: "unknown",
      message: dailyDoses
        ? tr("尚未填写剩余可服次数")
        : tr("按需服用，无法按固定计划估算天数")
    };
  }
  const roundedRemaining = Math.max(0, Math.floor(remaining));
  if (!dailyDoses) {
    return {
      medicationId: medication.id,
      medicationName: localizedMedicationName,
      remainingDoses: roundedRemaining,
      dailyDoses: null,
      daysRemaining: null,
      thresholdDays,
      level: "unknown",
      message: tr("按需服用，无法按固定计划估算天数")
    };
  }

  const daysRemaining = roundedRemaining / dailyDoses;
  const level =
    roundedRemaining <= dailyDoses || daysRemaining <= 1
      ? "urgent"
      : daysRemaining <= thresholdDays
        ? "soon"
        : "ok";
  const approxDays = Math.max(0, Math.ceil(daysRemaining));
  return {
    medicationId: medication.id,
    medicationName: localizedMedicationName,
    remainingDoses: roundedRemaining,
    dailyDoses,
    daysRemaining,
    thresholdDays,
    level,
    message:
      level === "urgent"
        ? tr(
            "只剩 {count} 次，按当前计划今天或明天可能吃完，请尽快联系医生或药师开药。",
            { count: roundedRemaining }
          )
        : level === "soon"
          ? tr(
              "只剩 {count} 次，按当前计划约够 {days} 天，请提前联系医生或药师开药。",
              { count: roundedRemaining, days: approxDays }
            )
          : tr("还剩 {count} 次，按当前计划约够 {days} 天。", {
              count: roundedRemaining,
              days: approxDays
            })
  };
}

export function getMedicationSupplyAlerts(
  medications: Medication[]
): MedicationSupplyStatus[] {
  return medications
    .filter(
      (medication) =>
        medication.status === "active" &&
        isAsNeededFrequency(medication.frequency) === false
    )
    .map(getMedicationSupplyStatus)
    .filter(
      (status) => status.level === "soon" || status.level === "urgent"
    )
    .sort((left, right) => {
      if (left.level !== right.level) {
        return left.level === "urgent" ? -1 : 1;
      }
      return (left.daysRemaining ?? 0) - (right.daysRemaining ?? 0);
    });
}
