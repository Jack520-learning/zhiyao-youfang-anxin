import type {
  MedicationChange,
  MedicationChangeAction
} from "../types";
import { listSeparator, tr } from "./i18n";

const actions = new Set<MedicationChangeAction>([
  "added",
  "updated",
  "stopped",
  "deleted"
]);

const fieldLabels: Record<string, string> = {
  name: "药名",
  genericName: "通用名",
  ingredients: "有效成分",
  dosage: "剂量",
  frequency: "每日次数",
  times: "服药时间",
  relation: "与进餐关系",
  instructions: "用药说明",
  remainingDoses: "剩余药量",
  refillReminderDays: "开药提醒天数",
  reminderEnabled: "吃药提醒",
  status: "用药状态",
  startDate: "开始日期",
  endDate: "结束日期"
};

export function normalizeMedicationChanges(
  changes: unknown
): MedicationChange[] {
  if (!Array.isArray(changes)) return [];
  return changes
    .filter(
      (change): change is Partial<MedicationChange> =>
        Boolean(change) && typeof change === "object"
    )
    .map((change) => ({
      id: String(change.id || "").slice(0, 80),
      medicationId: String(change.medicationId || "").slice(0, 80),
      medicationName: String(change.medicationName || "").slice(0, 100),
      action: actions.has(change.action as MedicationChangeAction)
        ? (change.action as MedicationChangeAction)
        : "updated",
      changedFields: Array.isArray(change.changedFields)
        ? Array.from(
            new Set(
              change.changedFields
                .map((field) => String(field || "").slice(0, 40))
                .filter(Boolean)
            )
          ).slice(0, 12)
        : [],
      changedBy: String(change.changedBy || "").slice(0, 30),
      createdAt:
        typeof change.createdAt === "string" &&
        Number.isFinite(new Date(change.createdAt).getTime())
          ? change.createdAt
          : new Date(0).toISOString()
    }))
    .filter((change) => change.id && change.medicationId)
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, 100);
}

export function mergeMedicationChanges(
  localChanges: MedicationChange[] = [],
  remoteChanges: MedicationChange[] = []
): MedicationChange[] {
  const merged = new Map<string, MedicationChange>();
  for (const change of [
    ...normalizeMedicationChanges(localChanges),
    ...normalizeMedicationChanges(remoteChanges)
  ]) {
    merged.set(change.id, change);
  }
  return Array.from(merged.values())
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, 100);
}

export function medicationChangeSummary(
  change: MedicationChange
): string {
  if (change.action === "added") return tr("新增药物");
  if (change.action === "stopped") return tr("停用药物");
  if (change.action === "deleted") return tr("删除药物");
  const fields = (change.changedFields || [])
    .map((field) => fieldLabels[field])
    .filter(Boolean)
    .map((label) => tr(label));
  return fields.length
    ? tr("修改：{fields}", {
        fields: fields.join(listSeparator())
      })
    : tr("修改药物信息");
}
