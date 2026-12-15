import type { DoseStatus } from "../types";
import { tr } from "./i18n";
import { formatTime } from "./time";

export interface DoseTimingNotice {
  kind: "early" | "late" | "mismatch";
  title: string;
  detail: string;
  differenceMinutes: number;
}

interface DoseTimingInput {
  scheduledAt: string;
  status: DoseStatus;
  now: Date;
  recordedAt?: string;
  timeZone: string;
}

function durationLabel(minutes: number): string {
  const rounded = Math.max(1, Math.round(Math.abs(minutes)));
  if (rounded < 60) {
    return tr("{count} 分钟", { count: rounded });
  }
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest
    ? tr("{hours} 小时 {minutes} 分钟", {
        hours,
        minutes: rest
      })
    : tr("{hours} 小时", { hours });
}

export function buildDoseTimingNotice({
  scheduledAt,
  status,
  now,
  recordedAt,
  timeZone
}: DoseTimingInput): DoseTimingNotice | null {
  const scheduled = new Date(scheduledAt);
  if (!Number.isFinite(scheduled.getTime())) return null;

  if (
    status !== "pending" &&
    recordedAt &&
    Number.isFinite(new Date(recordedAt).getTime())
  ) {
    const recorded = new Date(recordedAt);
    const differenceMinutes =
      (recorded.getTime() - scheduled.getTime()) / 60000;
    if (Math.abs(differenceMinutes) <= 60) return null;
    return {
      kind: "mismatch",
      title: tr("记录时间与计划时间不一致"),
      detail: tr(
        "计划 {scheduled}，记录于 {recorded}，相差约 {duration}。请核对是否点错了时间。",
        {
          scheduled: formatTime(scheduled, timeZone),
          recorded: formatTime(recorded, timeZone),
          duration: durationLabel(differenceMinutes)
        }
      ),
      differenceMinutes
    };
  }

  const differenceMinutes =
    (now.getTime() - scheduled.getTime()) / 60000;
  if (differenceMinutes < -60) {
    return {
      kind: "early",
      title: tr("还没到计划服药时间"),
      detail: tr(
        "计划 {scheduled}，当前 {current}，提前约 {duration}。确认已服前请先核对时间。",
        {
          scheduled: formatTime(scheduled, timeZone),
          current: formatTime(now, timeZone),
          duration: durationLabel(differenceMinutes)
        }
      ),
      differenceMinutes
    };
  }
  if (differenceMinutes > 90) {
    return {
      kind: "late",
      title: tr("已超过计划服药时间"),
      detail: tr(
        "计划 {scheduled}，当前 {current}，已延后约 {duration}。请先核对此前是否已经服用，不要自行加倍。",
        {
          scheduled: formatTime(scheduled, timeZone),
          current: formatTime(now, timeZone),
          duration: durationLabel(differenceMinutes)
        }
      ),
      differenceMinutes
    };
  }
  return null;
}
