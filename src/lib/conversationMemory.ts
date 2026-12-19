import { findBestMedicine, matchMedicines } from "../catalog/retrieval";
import type { ConversationTopicState } from "../types";
import { normalizeDialogueInput } from "./dialogueNormalization";
import {
  detectDialogueSubject,
  type DialogueSubjectContext
} from "./dialogueSubject";

export const CONVERSATION_TOPIC_TTL_MS = 30 * 60 * 1000;

export interface DialogueStateSnapshot {
  subject: DialogueSubjectContext["kind"];
  subjectLabel?: string;
  activeMedicineNames: string[];
  lastUserQuestion: string;
  lastAssistantConclusion: string;
  followUp: boolean;
}

export function shouldUseConversationContext(query: string): boolean {
  const normalized = normalizeDialogueInput(query)
    .trim()
    .replace(/\s+/g, "");
  if (!normalized) return false;
  const explicitMedicine =
    (findBestMedicine(query)?.score || 0) >= 0.68 &&
    !/这个|这种|它|这盒药|刚才|上面/.test(normalized);
  if (explicitMedicine) return false;
  const standaloneCurrentMedicationQuestion =
    !/^(那|那么|还有|另外|这个|这种|它|这盒药|刚才|上面)/.test(
      normalized
    ) &&
    /((?:我现在|我目前|我当前|现在|目前|当前|正在).{0,6}药|现有用药|目前用药|当前用药|这些药|这几种药|我的药|药物之间|不同药物)/.test(
      normalized
    ) &&
    /(核对|检查|查看|怎么安排|怎么用药|怎么吃|重复成分|同类药|相互作用|冲突|一起吃|同服|联合用药)/.test(
      normalized
    );
  if (standaloneCurrentMedicationQuestion) return false;
  const subject = detectDialogueSubject(query);
  const introducesIndependentTopic =
    subject.kind === "other" ||
    subject.kind === "mixed" ||
    /(高血压|糖尿病|心衰|房颤|肾病|肝病|哮喘|慢阻肺|痴呆|帕金森|癫痫|甲状腺|癌症|失眠|感冒|发烧|咳嗽|腹泻|腹痛|头痛|胸痛|胸闷|过敏)/.test(
      normalized
    ) ||
    /(天气|新闻|孩子|孙子|孙女|散步|电视|音乐|戏曲)/.test(
      normalized
    );
  if (introducesIndependentTopic) return false;
  return (
    (normalized.length <= 32 &&
      /^(那|那么|还有|另外|如果|那如果|这个|这种|它|这盒药|刚才|上面|可以|能不能|要不要|该不该|怎么|为什么|然后呢|还有呢)/.test(
        normalized
      )) ||
    /漏服|忘记吃|联系谁|找谁|提醒.*设置|高危.*漏服|副作用|不良反应|相互作用|一起吃|同服|喝酒|饮酒|酒精|饭前|饭后|空腹|停药|换药|补服|剂量|用量/.test(
      normalized
    )
  );
}

export function buildContextualQuestion(
  query: string,
  previousUserQuestion: string
): string {
  if (!previousUserQuestion.trim() || query.includes(previousUserQuestion)) {
    return query;
  }
  return `上一轮问题：${previousUserQuestion.trim()}\n这一轮接着问：${query.trim()}`;
}

export function buildRecentConversationQuestion(input: {
  query: string;
  medicineName?: string;
  recentMessages?: Array<{ role: "user" | "assistant"; content: string }>;
}): string {
  const query = normalizeDialogueInput(input.query).trim();
  if (!shouldUseConversationContext(query)) return query;
  const medicineName = input.medicineName?.trim() || "";
  const resolvedQuery =
    medicineName && !query.includes(medicineName)
      ? `${medicineName} ${query}`
      : query;
  if (medicineName) return resolvedQuery;
  const previousUserQuestion = [...(input.recentMessages || [])]
    .reverse()
    .find((message) => message.role === "user")?.content;
  return previousUserQuestion
    ? buildContextualQuestion(resolvedQuery, previousUserQuestion)
    : resolvedQuery;
}

function conciseConclusion(value: string): string {
  return value
    .replace(/[*_#>`~]/g, "")
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function compactMedicineText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[（(].*?[）)]/g, "")
    .replace(/[，。,.、·:：;；\s\-_/]/g, "")
    .replace(/(片|胶囊|颗粒|口服液|肠溶片|缓释胶囊|散|说明书|药盒)/g, "");
}

function explicitMedicineName(text: string): string {
  const compact = compactMedicineText(text);
  if (!compact) return "";
  const match = matchMedicines(text, 6).find((candidate) => {
    if (
      candidate.score < 0.68 ||
      candidate.matchedField === "警示说明"
    ) {
      return false;
    }
    const names = [
      candidate.matchedAlias,
      candidate.medicine.displayName,
      candidate.medicine.activeIngredient,
      ...candidate.medicine.aliases
    ]
      .map(compactMedicineText)
      .filter((name) => name.length >= 2);
    return names.some((name) => compact.includes(name));
  });
  return match?.medicine.displayName || "";
}

export function buildDialogueState(input: {
  query: string;
  subject?: DialogueSubjectContext;
  medicineName?: string;
  currentMedicationNames?: string[];
  includeAllCurrentMedications?: boolean;
  topicState?: ConversationTopicState;
  recentMessages?: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
}): DialogueStateSnapshot {
  const query = normalizeDialogueInput(input.query);
  const followUp = shouldUseConversationContext(query);
  const recentMessages = input.recentMessages || [];
  const recentPreviousUserQuestion =
    [...recentMessages]
      .reverse()
      .find((message) => message.role === "user")
      ?.content.trim() || "";
  const recentAssistantConclusion = conciseConclusion(
    [...recentMessages]
      .reverse()
      .find((message) => message.role === "assistant")
      ?.content || ""
  );
  const topicUpdatedAt = Date.parse(
    input.topicState?.updatedAt || ""
  );
  const topicIsFresh =
    Boolean(input.topicState) &&
    Number.isFinite(topicUpdatedAt) &&
    Date.now() - topicUpdatedAt <=
      CONVERSATION_TOPIC_TTL_MS;
  const topicIsUsable = followUp && topicIsFresh;
  const previousUserQuestion =
    recentPreviousUserQuestion ||
    (topicIsUsable
      ? input.topicState?.lastUserQuestion.trim() || ""
      : "");
  const lastAssistantConclusion =
    recentAssistantConclusion ||
    (topicIsUsable
      ? conciseConclusion(
          input.topicState?.lastAssistantConclusion || ""
        )
      : "");
  let subject =
    input.subject || detectDialogueSubject(query);
  if (
    followUp &&
    subject.kind === "unknown" &&
    previousUserQuestion
  ) {
    const inherited = detectDialogueSubject(
      previousUserQuestion
    );
    if (inherited.kind !== "unknown") {
      subject = inherited;
    }
  }
  if (
    followUp &&
    subject.kind === "unknown" &&
    topicIsFresh &&
    input.topicState?.subject &&
    input.topicState.subject !== "unknown"
  ) {
    const kind = input.topicState.subject;
    subject = {
      kind,
      ...(input.topicState.subjectLabel
        ? { label: input.topicState.subjectLabel }
        : {}),
      hasSelfReference:
        kind === "self" || kind === "mixed",
      hasOtherReference:
        kind === "other" || kind === "mixed"
    };
  }

  const currentMedicine = explicitMedicineName(query);
  const previousMedicine =
    explicitMedicineName(previousUserQuestion);
  const contextText = [
    query,
    previousUserQuestion,
    lastAssistantConclusion,
    ...(topicIsUsable
      ? input.topicState?.medicineNames || []
      : [])
  ].join(" ");
  const activeMedicineNames = Array.from(
    new Set(
      [
        subject.kind === "other"
          ? ""
          : input.medicineName || "",
        currentMedicine,
        previousMedicine,
        ...(topicIsUsable
          ? input.topicState?.medicineNames || []
          : []),
        ...(input.includeAllCurrentMedications
          ? input.currentMedicationNames || []
          : (input.currentMedicationNames || []).filter(
              (name) =>
                name.length >= 2 &&
                contextText.includes(name)
            ))
      ].filter(Boolean)
    )
  ).slice(0, 8);

  return {
    subject: subject.kind,
    ...(subject.label
      ? { subjectLabel: subject.label }
      : {}),
    activeMedicineNames,
    lastUserQuestion: previousUserQuestion.slice(0, 220),
    lastAssistantConclusion,
    followUp
  };
}
