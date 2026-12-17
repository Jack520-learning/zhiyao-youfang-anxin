import type { MissedDoseReason } from "../types";
import { tr } from "./i18n";

export const MISSED_DOSE_REASON_OPTIONS: Array<{
  value: MissedDoseReason;
  label: string;
}> = [
  { value: "forgot", label: "忘了" },
  { value: "ran_out", label: "药吃完了" },
  { value: "side_effect", label: "吃药后不舒服" },
  { value: "clinician_paused", label: "医生让暂停" },
  { value: "refused", label: "不想吃" },
  { value: "other", label: "其他原因" }
];

export function missedDoseReasonLabel(
  reason?: MissedDoseReason
): string {
  const label = MISSED_DOSE_REASON_OPTIONS.find(
    (option) => option.value === reason
  )?.label;
  return label ? tr(label) : "";
}
