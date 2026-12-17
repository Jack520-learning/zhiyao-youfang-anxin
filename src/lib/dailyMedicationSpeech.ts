import type { AppLocale } from "./i18n";
import type { DoseStatus } from "../types";

export interface DailyMedicationSpeechItem {
  timeLabel: string;
  medicationName: string;
  dosage: string;
  relationLabel: string;
  status: DoseStatus;
}

export function formatMedicationSpeechTime(
  scheduledAt: string,
  timeZone: string,
  locale: AppLocale
): string {
  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime())) return "";
  if (locale === "zh-CN") {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(date);
    const hour = Number(
      parts.find((part) => part.type === "hour")?.value || 0
    );
    const minute = Number(
      parts.find((part) => part.type === "minute")?.value || 0
    );
    return minute ? `${hour}点${minute}分` : `${hour}点`;
  }
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: locale === "en-US"
  }).format(date);
}

function statusLabel(status: DoseStatus, locale: AppLocale): string {
  if (locale === "en-US") {
    return status === "taken"
      ? "confirmed"
      : status === "later"
        ? "remind later"
        : status === "skipped"
          ? "not taken"
          : status === "unsure"
            ? "unsure"
            : "not yet confirmed";
  }
  if (locale === "ko-KR") {
    return status === "taken"
      ? "확인 완료"
      : status === "later"
        ? "나중에 알림"
        : status === "skipped"
          ? "복용하지 않음"
          : status === "unsure"
            ? "확인 불확실"
            : "아직 확인되지 않음";
  }
  return status === "taken"
    ? "已经确认"
    : status === "later"
      ? "稍后提醒"
      : status === "skipped"
        ? "没有服用"
        : status === "unsure"
          ? "还不确定"
          : "尚未确认";
}

function itemSentence(
  item: DailyMedicationSpeechItem,
  locale: AppLocale
): string {
  const dosage = item.dosage.trim();
  if (locale === "en-US") {
    return [
      item.timeLabel,
      item.relationLabel,
      `take ${item.medicationName}${dosage ? `, ${dosage}` : ""}`,
      statusLabel(item.status, locale)
    ].join(", ");
  }
  if (locale === "ko-KR") {
    return [
      item.timeLabel,
      item.relationLabel,
      `${item.medicationName}${dosage ? `, ${dosage}` : ""} 복용`,
      statusLabel(item.status, locale)
    ].join(", ");
  }
  return [
    item.timeLabel,
    item.relationLabel,
    `吃${item.medicationName}${dosage ? `，${dosage}` : ""}`,
    statusLabel(item.status, locale)
  ].join("，");
}

export function buildDailyMedicationSpeech(input: {
  locale: AppLocale;
  items: DailyMedicationSpeechItem[];
}): string {
  const { locale, items } = input;
  if (!items.length) {
    if (locale === "en-US") {
      return "There are no scheduled medications to take today.";
    }
    if (locale === "ko-KR") {
      return "오늘 예정된 복약은 없습니다.";
    }
    return "今天暂时没有需要按时服用的药物。";
  }

  const nextPending = items.find((item) => item.status === "pending");
  const schedule = items.map((item) => itemSentence(item, locale));
  if (locale === "en-US") {
    const next = nextPending
      ? `Your next dose is at ${nextPending.timeLabel}: ${nextPending.relationLabel}, take ${nextPending.medicationName}${nextPending.dosage ? `, ${nextPending.dosage}` : ""}. `
      : "";
    return `${next}Today's full medication schedule is: ${schedule.join("; ")}.`;
  }
  if (locale === "ko-KR") {
    const next = nextPending
      ? `다음 복약은 ${nextPending.timeLabel}입니다. ${nextPending.relationLabel}, ${nextPending.medicationName}${nextPending.dosage ? `, ${nextPending.dosage}` : ""} 복용입니다. `
      : "";
    return `${next}오늘 전체 복약 일정은 다음과 같습니다. ${schedule.join("; ")}.`;
  }
  const next = nextPending
    ? `下一次用药是${nextPending.timeLabel}，${nextPending.relationLabel}，吃${nextPending.medicationName}${nextPending.dosage ? `，${nextPending.dosage}` : ""}。`
    : "今天的用药都已经确认好了。";
  return `${next}今天的完整安排是：${schedule.join("；")}。`;
}
