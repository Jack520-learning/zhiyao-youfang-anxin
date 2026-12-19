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

export function isMedicationScheduleQuery(query: string): boolean {
  const normalized = query.replace(/\s+/g, "");
  if (
    /(吃了(?:哪些|什么)|吃过(?:哪些|什么)|吃没吃|吃药了没|药吃没吃|用药记录|服药记录|提醒.*(?:情况|状态))/.test(
      normalized
    )
  ) {
    return false;
  }
  return (
    /(?:今天|今日).{0,10}(?:怎么用|怎么吃|如何用|如何吃|怎么安排|如何安排|用药安排|吃药安排|几点吃|什么时候吃|吃什么药)/.test(
      normalized
    ) ||
    /(?:这些药|当前药|我的药|现有用药).{0,10}(?:怎么吃|怎么用|怎么安排|如何吃|如何用|如何安排|吃几次|几点吃|什么时候吃)/.test(
      normalized
    )
  );
}

function scheduleRelation(medication: Medication): string {
  if (medication.relation === "饭前") return "饭前半小时";
  if (medication.relation === "饭后") return "饭后";
  if (medication.relation === "随餐") return "随餐";
  return medication.relation?.trim() || "";
}

function scheduleTimeLabel(medication: Medication): string {
  if (medication.times.length) return medication.times.join("、");
  return medication.frequency === "按需服用" ? "按需要时再用" : "不固定时间";
}

function schedulePhrase(medication: Medication): string {
  const relation = scheduleRelation(medication);
  const timing = relation
    ? `，${relation}吃`
    : medication.frequency === "按需服用"
      ? ""
      : "，按说明书或处方服用";
  return `${medication.name}每次${medication.dosage}，${medication.frequency}，${scheduleTimeLabel(
    medication
  )}${timing}`;
}

function sortForDailySchedule(medications: Medication[]): Medication[] {
  return [...medications].sort((left, right) => {
    const leftTime = left.times[0] || "99:99";
    const rightTime = right.times[0] || "99:99";
    return leftTime.localeCompare(rightTime);
  });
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
  const isScheduleQuestion = isMedicationScheduleQuery(query);
  if (isScheduleQuestion) {
    const orderedMedications = sortForDailySchedule(active);
    const planLines = orderedMedications.map(schedulePhrase);
    const confirmedText =
      taken.length > 0
        ? `今天已经确认了 ${taken.length} 次，还有 ${pending.length + later.length} 次没确认。`
        : scheduled.length
          ? "今天还没有点过“已服用”的确认。"
          : "";
    const conclusion = orderedMedications.length
      ? `按您现在的用药档案，今天这样安排：${planLines.join("；")}。`
      : "现在用药档案里还没有正在吃的药，所以今天没法列出具体用法。";
    const riskBoundary = orderedMedications.length
      ? `这是按您档案里的药名、剂量、次数和时间整理的，真正吃药前请再对一下药盒或处方。${confirmedText}`
      : "没有具体药名和剂量时，我不能凭记忆猜您今天该吃什么药。";
    const nextStep = orderedMedications.length
      ? "今天吃完后，记得到“今日”点一下确认；要是记不清有没有吃，先别重复服用，问清楚再处理。"
      : "请先拍药盒或手动添加正在吃的药，把药名、每次剂量、次数和时间填好，我再帮您整理今天的安排。";
    const summary = orderedMedications.length
      ? `今天共 ${orderedMedications.length} 种在用药物，分别安排了具体剂量、次数和服用时间。`
      : "当前用药档案中没有已确认的在用药物。";
    const nextStepText =
      "若对剂量、时间或饭前饭后有疑问，请对照处方或咨询医生、药师；记不清是否服药时不要自行补双倍剂量。";
    let message: string;
    if (answerMode === "quick") {
      const compactLines = planLines.map((line) =>
        line
          .replace(/，每日\s*\d+\s*次/gi, "")
          .replace(/，按说明书或处方服用/g, "")
      );
      let quickPlan = compactLines.join("；");
      if (quickPlan.length > 170 && compactLines.length > 2) {
        const visible: string[] = [];
        for (const line of compactLines) {
          if (
            [...visible, line].join("；").length >
            Math.min(170, quickPlan.length)
          ) {
            break;
          }
          visible.push(line);
        }
        quickPlan = `${visible.join("；")}等${compactLines.length}种药`;
      }
      message = buildQuickModeAnswer(
        orderedMedications.length
          ? `今天按档案是：${quickPlan}。`
          : conclusion,
        orderedMedications.length
          ? taken.length
            ? `今天已确认 ${taken.length} 次，吃完记得在“今日”确认。`
            : "吃完记得到“今日”确认，记不清时先别重复吃。"
          : nextStep
      );
    } else if (answerMode === "detailed") {
      message = buildDetailedModeAnswer({
        heading: "今天的用药安排",
        levelLabel: "低",
        conclusion,
        reasons: [
          `这次按当前档案里的 ${orderedMedications.length} 种在用药物整理。`,
          orderedMedications.length
            ? "每种药的剂量、次数和时间分别来自您录入的用药档案。"
            : "当前档案药物数量为 0。"
        ],
        management: [
          confirmedText,
          nextStep
        ]
          .filter(Boolean)
          .join("\n"),
        seekHelp: nextStepText
      });
    } else {
      message = buildSafetyModeAnswer({
        heading: "今天的用药安排",
        levelLabel: "低",
        conclusion,
        riskBoundary,
        nextStep
      });
    }
    return {
      message,
      riskCheck: {
        id: `medication-schedule-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        level: active.length ? "low" : "unknown",
        title: "今天的具体用药安排",
        summary,
        nextStep,
        reasons: [
          `按当前 ${orderedMedications.length} 种在用药物整理`,
          `今日已确认 ${taken.length} 次`,
          `今日尚未确认 ${pending.length + later.length} 次`
        ],
        sourceIds: ["src-user-profile"],
        involvedMedicationIds: orderedMedications.map((item) => item.id),
        medicationSnapshot: orderedMedications.map((item) => item.name),
        createdAt: now.toISOString(),
        trackInRiskSummary: false
      },
      stages: [
        { id: "medication-plan", label: "读取当前用药安排", status: "done" },
        { id: "dose-events", label: "合并今日确认状态", status: "done" },
        { id: "schedule-answer", label: "整理今天的用法", status: "done" }
      ],
      mode: "rules",
      groundingOnly: true
    };
  }
  const reminderOff = active.filter(
    (item) => item.reminderEnabled === false && item.frequency !== "按需服用"
  );
  const title = /提醒/.test(query)
    ? "今天的用药与提醒状态"
    : "今天的服药记录";
  const summary = !active.length
    ? "您现在没有登记正在吃的药，所以还看不出今天有哪些服药记录。"
    : !scheduled.length
      ? "您现在的药没有设置固定服用时间。"
      : `今天按计划有 ${scheduled.length} 次服药安排，已经确认了 ${taken.length} 次，还有 ${pending.length + later.length} 次没确认。`;
  const nextStep =
    "刚吃过的话，到“今日”里点一下确认；记不清有没有吃时先别重复服用，也别自行补双倍剂量。";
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
    `这次读取了 ${active.length} 种在用药物和今天的确认记录。`,
    reminderOff.length
      ? `目前有 ${reminderOff.length} 种药关闭了提醒。`
      : "需要按时吃的药都保持着提醒。"
  ];
  const riskBoundary = !active.length
    ? "没有登记正在吃的药时，我不能凭记忆猜您吃过什么药。"
    : taken.length
      ? "还没确认的药先别因为记不清而重复吃。"
      : "今天还没有点过确认；没记录不等于没吃，先别直接补吃一次。";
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
                ? `今天确认吃过的是${takenDetails.join("；")}。`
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
