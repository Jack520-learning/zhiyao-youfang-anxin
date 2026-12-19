import type {
  AssistantResponse,
  DoseEvent,
  ElderProfile,
  Medication
} from "../types";
import {
  buildDetailedModeAnswer,
  buildQuickModeAnswer,
  buildSafetyModeAnswer,
  type AnswerMode
} from "./assistantAnswer";
import {
  dateKey,
  formatTime,
  scheduledDateTime
} from "./time";

export function isMedicationActivityQuery(query: string): boolean {
  const normalized = query.replace(/\s+/g, "");
  return /(今天|今日).*(吃(了|过)?(哪些|什么|哪几种|几种)?药|服药|用药|吃没吃|吃了没)|(吃(了|过)?哪些药)|(吃过什么药)|用药记录|服药记录|提醒.*(情况|状态)|今天吃药了吗|药吃没吃|吃药了没|吃没吃药|吃了没.*药/i.test(
    normalized
  );
}

export function buildMedicationActivityResponse(
  query: string,
  medications: Medication[],
  doseEvents: DoseEvent[],
  profile: ElderProfile,
  now = new Date(),
  answerMode: AnswerMode = "safety"
): AssistantResponse {
  const active = medications.filter((item) => item.status === "active");
  const key = dateKey(now, profile.timeZone);
  const scheduled = active.flatMap((medication) =>
    medication.times.map((time) => {
      const scheduledAt = scheduledDateTime(
        time,
        now,
        profile.timeZone
      ).toISOString();
      const doseId = `${key}-${medication.id}-${time}`;
      const event = doseEvents.find((item) => item.id === doseId);
      return {
        medication,
        scheduledAt,
        status: event?.status || "pending",
        recordedAt: event?.updatedAt
      };
    })
  );
  const taken = scheduled.filter((item) => item.status === "taken");
  const pending = scheduled.filter((item) => item.status === "pending");
  const later = scheduled.filter((item) => item.status === "later");
  const skipped = scheduled.filter((item) => item.status === "skipped");
  const unsure = scheduled.filter((item) => item.status === "unsure");
  const asNeeded = active.filter((item) => item.frequency === "按需服用");
  const reminderOff = active.filter(
    (item) => item.reminderEnabled === false && item.frequency !== "按需服用"
  );
  const title = /提醒/.test(query)
    ? "今天的用药与提醒状态"
    : "今天的服药记录";
  const summary = !active.length
    ? "当前用药档案中没有已确认的在用药物，因此无法判断今天服用过哪些药。"
    : !scheduled.length
      ? "当前用药没有设置固定服用时间。"
      : `今天共有 ${scheduled.length} 个固定用药窗口，已确认服用 ${taken.length} 个，尚未确认 ${pending.length} 个。`;
  const nextStep =
    "如果刚服用了药但还没有记录，请到“今日”页面确认；在确认前不要因为忘记是否服用而自行重复服药。";
  const takenDetails = taken.map((item) => {
    const planned = formatTime(
      new Date(item.scheduledAt),
      profile.timeZone
    );
    const recorded = item.recordedAt
      ? formatTime(new Date(item.recordedAt), profile.timeZone)
      : "未记录";
    return `${item.medication.name}每次 ${item.medication.dosage}，计划 ${planned}，记录 ${recorded}`;
  });
  const pendingDetails = [...pending, ...later].map((item) => {
    const planned = formatTime(
      new Date(item.scheduledAt),
      profile.timeZone
    );
    return `${item.medication.name}计划 ${planned}，${
      item.status === "later" ? "已选择稍后提醒" : "尚未点击确认"
    }`;
  });
  const reasons = [
    `读取日期：${key}`,
    `今日固定用药窗口：${scheduled.length}`,
    `已完成确认：${taken.length}`,
    `尚未确认：${pending.length + later.length}`,
    `提醒已关闭药物：${reminderOff.length}`
  ];
  const riskBoundary = !active.length
    ? "当前没有已确认的在用药物，不能凭记忆猜测药物名称或剂量。"
    : taken.length
      ? `已经确认服用了${takenDetails.join("；")}。未确认的剂量不要因为记不清而自行重复服用。`
      : "今天还没有已确认的服药记录；未记录不等于没吃，也不要直接重复服用。";
  const message =
    answerMode === "quick"
      ? buildQuickModeAnswer(
          `${summary}${takenDetails.length ? `已经确认服用了${takenDetails.join("；")}。` : ""}`,
          nextStep
        )
      : answerMode === "detailed"
        ? buildDetailedModeAnswer({
            heading: title,
            levelLabel: "低",
            conclusion: summary,
            reasons,
            management: [
              takenDetails.length
                ? `已经确认服用的是${takenDetails.join("；")}。`
                : "今天还没有已确认的服药记录。",
              pendingDetails.length
                ? `还没有确认的是${pendingDetails.join("；")}。`
                : "",
              skipped.length
                ? `已经标记为跳过的是${skipped
                    .map((item) => item.medication.name)
                    .join("、")}。`
                : "",
              unsure.length
                ? `不确定是否已经服用的是${unsure
                    .map((item) => item.medication.name)
                    .join("、")}。`
                : "",
              asNeeded.length
                ? `按需服用的药有${asNeeded
                    .map((item) => item.name)
                    .join("、")}，这些药不产生固定提醒。`
                : "",
              reminderOff.length
                ? `目前关闭提醒的是${reminderOff
                    .map((item) => item.name)
                    .join("、")}。`
                : "",
              nextStep
            ]
              .filter(Boolean)
              .join("\n"),
            seekHelp:
              "如果您确实记不清是否服药，或同时使用华法林、胰岛素等高风险药物，请先联系医生或药师，不要自行补双倍剂量。"
          })
        : buildSafetyModeAnswer({
            heading: title,
            levelLabel: "低",
            conclusion: `${summary}${
              takenDetails.length
                ? `今天已经确认服用了${takenDetails.join("；")}。`
                : ""
            }`,
            riskBoundary,
            nextStep
          });

  return {
    message,
    riskCheck: {
      id: `medication-activity-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      level: "low",
      title: "已结合今日计划和服药确认记录",
      summary,
      nextStep,
      reasons,
      sourceIds: ["src-user-profile"],
      involvedMedicationIds: active.map((item) => item.id),
      medicationSnapshot: active.map((item) => item.name),
      createdAt: now.toISOString()
    },
    stages: [
      { id: "medication-records", label: "读取当前用药记录", status: "done" },
      { id: "dose-events", label: "核对今日服药确认状态", status: "done" },
      { id: "reminders", label: "合并提醒设置", status: "done" }
    ],
    mode: "rules",
    groundingOnly: true
  };
}
