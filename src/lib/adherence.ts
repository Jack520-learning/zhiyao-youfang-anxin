import type { DoseEvent, DoseStatus, Medication } from "../types";
import { getAppLocale, tr } from "./i18n";
import { localizeDrugNameFromDictionary } from "./nameDictionaries";
import { dateKey, getTodayDoses } from "./time";

const DAY_MS = 24 * 60 * 60 * 1000;
export const ON_TIME_WINDOW_MINUTES = 30;

export interface MissedDoseRecord {
  doseId: string;
  medicationId: string;
  medicationName: string;
  dosage: string;
  scheduledAt: string;
  dateKey: string;
  status: DoseStatus;
  note?: string;
}

export interface AdherenceReport {
  startDateKey: string;
  endDateKey: string;
  dueDoses: number;
  taken: number;
  onTime: number;
  late: number;
  early: number;
  missed: number;
  unconfirmed: number;
  unsure: number;
  onTimeRate: number | null;
  missedRecords: MissedDoseRecord[];
  weeklySentence: string;
}

function takenTiming(offsetMinutes: number): "on-time" | "late" | "early" {
  if (offsetMinutes > ON_TIME_WINDOW_MINUTES) return "late";
  if (offsetMinutes < -ON_TIME_WINDOW_MINUTES) return "early";
  return "on-time";
}

export function buildAdherenceReport(
  medications: Medication[],
  doseEvents: DoseEvent[],
  options?: {
    days?: number;
    now?: Date;
    timeZone?: string;
  }
): AdherenceReport {
  const days = Math.max(1, Math.min(options?.days ?? 7, 31));
  const now = options?.now ?? new Date();
  const timeZone = options?.timeZone ?? "Asia/Shanghai";
  let dueDoses = 0;
  let taken = 0;
  let onTime = 0;
  let late = 0;
  let early = 0;
  let missed = 0;
  let unconfirmed = 0;
  let unsure = 0;
  const missedRecords: MissedDoseRecord[] = [];

  for (let index = 0; index < days; index += 1) {
    const day = new Date(
      now.getTime() - (days - index - 1) * DAY_MS
    );
    const key = dateKey(day, timeZone);
    const doses = getTodayDoses(medications, doseEvents, day, timeZone);
    for (const dose of doses) {
      if (new Date(dose.scheduledAt).getTime() > now.getTime()) continue;
      dueDoses += 1;
      if (dose.status === "taken") {
        taken += 1;
        const offsetMinutes = dose.recordedAt
          ? (new Date(dose.recordedAt).getTime() -
              new Date(dose.scheduledAt).getTime()) /
            60_000
          : Number.POSITIVE_INFINITY;
        const timing = takenTiming(offsetMinutes);
        if (timing === "on-time") onTime += 1;
        if (timing === "late") late += 1;
        if (timing === "early") early += 1;
      } else if (dose.status === "skipped") {
        missed += 1;
        missedRecords.push({
          doseId: dose.doseId,
          medicationId: dose.medication.id,
          medicationName:
            localizeDrugNameFromDictionary(
              dose.medication.name,
              getAppLocale()
            ) || dose.medication.name,
          dosage: dose.medication.dosage,
          scheduledAt: dose.scheduledAt,
          dateKey: key,
          status: dose.status,
          note: dose.note
        });
      } else if (dose.status === "unsure") {
        unsure += 1;
      } else {
        unconfirmed += 1;
      }
    }
  }

  missedRecords.sort(
    (left, right) =>
      new Date(right.scheduledAt).getTime() -
      new Date(left.scheduledAt).getTime()
  );
  const onTimeRate = dueDoses
    ? Math.round((onTime / dueDoses) * 100)
    : null;
  const startDateKey = dateKey(
    new Date(now.getTime() - (days - 1) * DAY_MS),
    timeZone
  );
  const endDateKey = dateKey(now, timeZone);
  const sentenceParts = [
    tr("这周该吃 {count} 次，吃了 {taken} 次", {
      count: dueDoses,
      taken
    })
  ];
  if (missed) {
    sentenceParts.push(tr("明确漏服 {count} 次", { count: missed }));
  }
  if (unconfirmed) {
    sentenceParts.push(
      tr("还有 {count} 次尚未确认", { count: unconfirmed })
    );
  }
  if (unsure) {
    sentenceParts.push(
      tr("{count} 次状态不确定", { count: unsure })
    );
  }
  if (onTimeRate !== null) {
    sentenceParts.push(tr("按时率 {rate}%", { rate: onTimeRate }));
  }
  const chinese = getAppLocale() === "zh-CN";

  return {
    startDateKey,
    endDateKey,
    dueDoses,
    taken,
    onTime,
    late,
    early,
    missed,
    unconfirmed,
    unsure,
    onTimeRate,
    missedRecords,
    weeklySentence: `${sentenceParts.join(chinese ? "，" : "; ")}${
      chinese ? "。" : "."
    }`
  };
}
