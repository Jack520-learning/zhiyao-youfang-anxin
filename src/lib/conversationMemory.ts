import { findBestMedicine } from "../catalog/retrieval";
import { normalizeDialogueInput } from "./dialogueNormalization";
import {
  detectDialogueSubject,
  type DialogueSubjectContext
} from "./dialogueSubject";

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
  return (
    (normalized.length <= 32 &&
      /^(那|那么|还有|另外|如果|那如果|这个|这种|它|这盒药|刚才|上面|可以|能不能|要不要|该不该|怎么|为什么|然后呢|还有呢)/.test(
        normalized
      )) ||
    /漏服|忘记吃|联系谁|找谁|提醒.*设置|高危.*漏服|副作用|不良反应|相互作用|一起吃|同服|喝酒|饮酒|酒精|饭前|饭后|空腹|停药|换药|补服|剂量|用量/.test(
      normalized
    ) ||
    (normalized.length <= 26 &&
      /(吗|么|呢|怎么办|能不能|可以|要不要|该不该|多少)/.test(
        normalized
      ))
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

export function buildDialogueState(input: {
  query: string;
  subject?: DialogueSubjectContext;
  medicineName?: string;
  currentMedicationNames?: string[];
  recentMessages?: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
}): DialogueStateSnapshot {
  const query = normalizeDialogueInput(input.query);
  const recentMessages = input.recentMessages || [];
  const previousUserQuestion =
    [...recentMessages]
      .reverse()
      .find((message) => message.role === "user")
      ?.content.trim() || "";
  const lastAssistantConclusion = conciseConclusion(
    [...recentMessages]
      .reverse()
      .find((message) => message.role === "assistant")
      ?.content || ""
  );
  let subject =
    input.subject || detectDialogueSubject(query);
  if (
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

  const contextText = `${query} ${previousUserQuestion} ${lastAssistantConclusion}`;
  const activeMedicineNames = Array.from(
    new Set(
      [
        input.medicineName || "",
        ...(input.currentMedicationNames || []).filter(
          (name) =>
            name.length >= 2 &&
            contextText.includes(name)
        )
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
    followUp: shouldUseConversationContext(query)
  };
}
