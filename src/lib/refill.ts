import type { FamilyAlert } from "../types";
import {
  getAppLocale,
  tr
} from "./i18n";
import type { MedicationSupplyStatus } from "./medicationSupply";
import { localizeDrugNameFromDictionary } from "./nameDictionaries";

export function findPendingRefillAlert(
  alerts: FamilyAlert[],
  medicationId: string
): FamilyAlert | undefined {
  return alerts.find(
    (alert) =>
      alert.type === "refill" &&
      alert.referenceId === medicationId &&
      !alert.handledAt
  );
}

export function formatRefillAlertCopy(alert: FamilyAlert): {
  title: string;
  message: string;
} {
  const medicationName =
    localizeDrugNameFromDictionary(
      alert.medicationName || "",
      getAppLocale()
    ) ||
    alert.medicationName ||
    tr("当前药物");
  const remaining = alert.remainingDoses;
  const days =
    typeof alert.daysRemaining === "number" &&
    Number.isFinite(alert.daysRemaining)
      ? Math.max(0, Math.ceil(alert.daysRemaining))
      : null;
  return {
    title: tr("药快吃完了"),
    message:
      remaining === undefined
        ? tr("请帮老人给{name}开药，药快吃完了。", {
            name: medicationName
          })
        : alert.urgent
          ? tr(
              "请给{name}开药：只剩 {count} 次，按当前计划今天或明天可能吃完。",
              { name: medicationName, count: remaining }
            )
          : days !== null
            ? tr(
                "请给{name}开药：只剩 {count} 次，按当前计划约够 {days} 天。",
                { name: medicationName, count: remaining, days }
              )
            : tr("请帮老人给{name}开药，只剩 {count} 次。", {
                name: medicationName,
                count: remaining
              })
  };
}

export function createRefillAlert(input: {
  id: string;
  supply: MedicationSupplyStatus;
  createdAt?: string;
}): FamilyAlert {
  const alert: FamilyAlert = {
    id: input.id,
    type: "refill",
    title: tr("药快吃完了"),
    message: "",
    createdAt: input.createdAt || new Date().toISOString(),
    referenceId: input.supply.medicationId,
    medicationName: input.supply.medicationName,
    remainingDoses: input.supply.remainingDoses,
    daysRemaining: input.supply.daysRemaining,
    urgent: input.supply.level === "urgent"
  };
  return {
    ...alert,
    ...formatRefillAlertCopy(alert)
  };
}
