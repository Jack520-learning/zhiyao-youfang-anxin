import { discomfortSymptomLabel } from "./discomfort";
import { tr } from "./i18n";
import type {
  FamilyAlert,
  FamilyAlertAcknowledgement
} from "../types";

export interface FamilyAlertActionChoice {
  key: string;
  label: string;
  reply?: string;
  acknowledgement: FamilyAlertAcknowledgement;
}

export interface FamilyAlertActionPlan {
  prompt: string;
  quickReplies: FamilyAlertActionChoice[];
  outcomes: FamilyAlertActionChoice[];
  replyPlaceholder: string;
}

function symptomText(alert: FamilyAlert): string {
  return (alert.symptomCodes || [])
    .map(discomfortSymptomLabel)
    .filter(Boolean)
    .join("、");
}

function hasDangerousSymptom(alert: FamilyAlert): boolean {
  return Boolean(
    alert.type === "sos" ||
      alert.symptomCodes?.includes("chest_tightness") ||
      alert.symptomCodes?.includes("bleeding")
  );
}

function actualContext(alert: FamilyAlert): string {
  const raw = (alert.note || alert.message || "").trim();
  const clean = raw
    .replace(
      /^(?:老人说[:：]\s*|[^:：]{1,30}给[^:：]{1,30}发送[:：]\s*)/u,
      ""
    )
    .trim();
  return clean.length > 48
    ? `${clean.slice(0, 47)}…`
    : clean;
}

function textSuggestsUrgency(context: string): boolean {
  return /(胸痛|胸闷|呼吸困难|喘不上气|心慌|脸红|晕厥|意识|严重过敏|出血)/u.test(
    context
  );
}

function safetyActions(
  alert: FamilyAlert
): Pick<FamilyAlertActionPlan, "prompt" | "quickReplies" | "replyPlaceholder"> {
  const symptoms = symptomText(alert);
  const context = actualContext(alert);
  const dangerous =
    alert.type === "sos" ||
    hasDangerousSymptom(alert) ||
    textSuggestsUrgency(context);

  if (dangerous) {
    return {
      prompt:
        symptoms || context
          ? tr("老人反映：{context}", {
              context: symptoms || context
            })
          : tr("老人发起紧急求助，请立即确认状态"),
      quickReplies: [
        {
          key: "call-now",
          label: tr("马上联系您，危险时先打 120"),
          reply: tr("马上联系您，危险时先打 120"),
          acknowledgement: "contacting"
        },
        {
          key: "care-arranged",
          label: tr("已经联系并安排就医"),
          reply: tr("已经联系并安排就医"),
          acknowledgement: "sent_to_care"
        }
      ],
      replyPlaceholder: tr(
        "回复老人，说明现在怎么处理"
      )
    };
  }

  return {
    prompt:
      symptoms || context
        ? tr("老人反映：{context}", {
            context: symptoms || context
          })
        : tr("老人身体不舒服，联系后记录处理"),
    quickReplies: [
      {
        key: "call-now",
        label: tr("我马上联系您"),
        reply: tr("我马上联系您"),
        acknowledgement: "contacting"
      },
      {
        key: "contacted",
        label: tr("已经联系过，先观察"),
        reply: tr("已经联系过，先观察"),
        acknowledgement: "contacted"
      },
      {
        key: "care",
        label: tr("已经安排就医"),
        reply: tr("已经安排就医"),
        acknowledgement: "sent_to_care"
      }
    ],
    replyPlaceholder: tr(
      "回复老人，说明现在怎么处理"
    )
  };
}

export function buildFamilyAlertActionPlan(
  alert: FamilyAlert
): FamilyAlertActionPlan {
  if (
    alert.type === "sos" ||
    alert.type === "discomfort" ||
    alert.type === "concern"
  ) {
    return {
      ...safetyActions(alert),
      outcomes: [
        {
          key: "contacted",
          label: tr("已联系老人"),
          acknowledgement: "contacted"
        },
        {
          key: "sent-to-care",
          label: tr("已安排就医"),
          acknowledgement: "sent_to_care"
        },
        {
          key: "unable",
          label: tr("暂时联系不上"),
          acknowledgement: "unable_to_reach"
        }
      ]
    };
  }

  if (alert.type === "refill") {
    const medication = alert.medicationName?.trim();
    const remaining =
      typeof alert.remainingDoses === "number"
        ? alert.remainingDoses
        : undefined;
    return {
      prompt: medication
        ? remaining === 0
          ? tr("{name}已经用完了，记录如何补药", {
              name: medication
            })
          : typeof remaining === "number"
            ? tr("{name}只剩{count}次，记录如何补药", {
                name: medication,
                count: remaining
              })
            : tr("{name}快用完了，记录如何补药", {
                name: medication
              })
        : tr("药快用完了，记录如何补药"),
      quickReplies: [
        {
          key: "arrange",
          label: medication
            ? tr("我来安排{name}", {
                name: medication
              })
            : tr("我来安排补药"),
          reply: medication
            ? tr("我来安排{name}", {
                name: medication
              })
            : tr("我来安排补药"),
          acknowledgement: "refill_arranged"
        },
        {
          key: "ready",
          label: tr("已经开好药"),
          reply: tr("已经开好药"),
          acknowledgement: "refill_arranged"
        },
        {
          key: "deliver",
          label: medication
            ? tr("{name}我下午送过去", {
                name: medication
              })
            : tr("我下午送过去"),
          reply: medication
            ? tr("{name}我下午送过去", {
                name: medication
              })
            : tr("我下午送过去"),
          acknowledgement: "refill_arranged"
        }
      ],
      outcomes: [
        {
          key: "refill",
          label: tr("已开药或取药"),
          acknowledgement: "refill_arranged"
        },
        {
          key: "contacted",
          label: tr("已联系老人"),
          acknowledgement: "contacted"
        },
        {
          key: "unable",
          label: tr("暂时联系不上"),
          acknowledgement: "unable_to_reach"
        }
      ],
      replyPlaceholder: medication
        ? tr("例如：{name}已经开好，晚上送过去", {
            name: medication
          })
        : tr("说明药物安排和送达时间")
    };
  }

  if (alert.type === "contact") {
    const context = actualContext(alert);
    return {
      prompt: context
        ? tr("老人请求：{context}", { context })
        : alert.urgent
          ? tr("老人正在等回电")
          : tr("回电后记录处理"),
      quickReplies: [
        {
          key: "call-soon",
          label: tr("我马上回电话"),
          reply: tr("我马上回电话"),
          acknowledgement: "contacting"
        },
        {
          key: "called",
          label: tr("已经回过电话"),
          reply: tr("已经回过电话"),
          acknowledgement: "contacted"
        }
      ],
      outcomes: [
        {
          key: "contacted",
          label: tr("已回电联系"),
          acknowledgement: "contacted"
        },
        {
          key: "unable",
          label: tr("暂时联系不上"),
          acknowledgement: "unable_to_reach"
        }
      ],
      replyPlaceholder: tr(
        "例如：我十分钟后给您回电话"
      )
    };
  }

  const context = actualContext(alert);
  return {
    prompt: context
      ? tr("老人请求：{context}", { context })
      : tr("记录老人的开药或取药请求"),
    quickReplies: [
      {
        key: "refill",
        label: tr("我来帮您开药"),
        reply: tr("我来帮您开药"),
        acknowledgement: "refill_arranged"
      },
      {
        key: "pickup",
        label: tr("我去帮您取药"),
        reply: tr("我去帮您取药"),
        acknowledgement: "refill_arranged"
      },
      {
        key: "confirm",
        label: tr("先和您确认需要哪种"),
        reply: tr("先和您确认需要哪种"),
        acknowledgement: "contacting"
      }
    ],
    outcomes: [
      {
        key: "arranged",
        label: tr("已安排开药或取药"),
        acknowledgement: "refill_arranged"
      },
      {
        key: "contacted",
        label: tr("已联系老人确认"),
        acknowledgement: "contacted"
      },
      {
        key: "unable",
        label: tr("暂时联系不上"),
        acknowledgement: "unable_to_reach"
      }
    ],
    replyPlaceholder: tr(
      "回复老人，说明开药或取药安排"
    )
  };
}
