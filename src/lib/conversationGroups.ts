import type {
  Conversation,
  ConversationGroup,
  ConversationTopicState
} from "../types";

export const MAX_RECENT_CONVERSATIONS = 20;
export const DEFAULT_CONVERSATION_GROUP_ID = "assistant";
export const UNGROUPED_CONVERSATION_GROUP_ID = "__ungrouped__";

const DEFAULT_GROUP_DEFINITIONS = [
  { id: "assistant", name: "问药识药" },
  { id: "home", name: "今日问药" },
  { id: "medications", name: "用药核对" },
  { id: "catalog", name: "药品百科" },
  { id: "herbs", name: "识中药材" },
  { id: "safety", name: "安全处理" }
] as const;
const REMOVED_CONVERSATION_GROUP_IDS =
  new Set<string>(["multi-drug"]);

export function createDefaultConversationGroups(
  createdAt = new Date().toISOString()
): ConversationGroup[] {
  return DEFAULT_GROUP_DEFINITIONS.map((group) => ({
    ...group,
    system: true,
    createdAt
  }));
}

export function isDefaultConversationGroupId(
  value: string | null | undefined
): boolean {
  return DEFAULT_GROUP_DEFINITIONS.some(
    (group) => group.id === value
  );
}

function validDate(value: unknown): string {
  return typeof value === "string" && Number.isFinite(Date.parse(value))
    ? value
    : new Date().toISOString();
}

export function normalizeConversationGroups(
  groups?: ConversationGroup[]
): ConversationGroup[] {
  const defaults = createDefaultConversationGroups();
  const defaultById = new Map(
    defaults.map((group) => [group.id, group])
  );
  const source = Array.isArray(groups)
    ? groups.filter(
        (group): group is ConversationGroup =>
          Boolean(group) &&
          typeof group.id === "string" &&
          Boolean(group.id.trim()) &&
          !REMOVED_CONVERSATION_GROUP_IDS.has(
            group.id.trim()
          )
      )
    : defaults;
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const normalized: ConversationGroup[] = [];
  for (const group of source) {
    const id = group.id.trim();
    if (seenIds.has(id)) continue;
    const defaultGroup = defaultById.get(id);
    let name =
      String(group.name || "").trim().slice(0, 24) ||
      defaultGroup?.name ||
      "新建分组";
    if (seenNames.has(name)) {
      if (
        defaultGroup &&
        !seenNames.has(defaultGroup.name)
      ) {
        name = defaultGroup.name;
      } else {
        continue;
      }
    }
    seenIds.add(id);
    seenNames.add(name);
    normalized.push({
      id,
      name,
      system: Boolean(defaultGroup),
      createdAt: validDate(group.createdAt)
    });
    if (normalized.length >= 60) break;
  }
  return normalized.length || Array.isArray(groups)
    ? normalized
    : defaults;
}

export function mergeConversationGroups(
  ...sources: Array<ConversationGroup[] | undefined>
): ConversationGroup[] {
  const provided = sources.filter(
    (groups): groups is ConversationGroup[] => Array.isArray(groups)
  );
  if (!provided.length) return normalizeConversationGroups();
  const primary = normalizeConversationGroups(provided[0]);
  if (!primary.length) return [];
  const defaultIds = new Set(
    createDefaultConversationGroups().map((group) => group.id)
  );
  const knownIds = new Set(primary.map((group) => group.id));
  const knownNames = new Set(primary.map((group) => group.name));
  const additions: ConversationGroup[] = [];
  for (const group of provided.slice(1).flatMap((items) => items)) {
    const id = String(group?.id || "").trim();
    const name = String(group?.name || "").trim().slice(0, 24);
    if (
      !id ||
      REMOVED_CONVERSATION_GROUP_IDS.has(id) ||
      knownIds.has(id) ||
      knownNames.has(name) ||
      defaultIds.has(id)
    ) {
      continue;
    }
    knownIds.add(id);
    knownNames.add(name);
    additions.push({
      id,
      name,
      system: false,
      createdAt: validDate(group?.createdAt)
    });
  }
  return normalizeConversationGroups([...primary, ...additions]);
}

export function resolveConversationGroupId(
  value: string | null | undefined,
  groups?: ConversationGroup[]
): string {
  const normalized = normalizeConversationGroups(groups);
  if (!normalized.length) return "";
  if (normalized.some((group) => group.id === value)) {
    return String(value);
  }
  return (
    normalized.find(
      (group) => group.id === DEFAULT_CONVERSATION_GROUP_ID
    )?.id ||
    normalized[0]?.id ||
    DEFAULT_CONVERSATION_GROUP_ID
  );
}

/**
 * 解析一条对话当前实际所在的分组：
 * - 未分组保持不变；
 * - 有效分组保持不变；
 * - 历史数据没有 groupId 时归入默认分组；
 * - 指向已删除分组的对话归入未分组，不能冒充其他分组。
 */
export function effectiveConversationGroupId(
  value: string | null | undefined,
  groups?: ConversationGroup[]
): string {
  const normalized = normalizeConversationGroups(groups);
  if (value === UNGROUPED_CONVERSATION_GROUP_ID) {
    return UNGROUPED_CONVERSATION_GROUP_ID;
  }
  if (value && normalized.some((group) => group.id === value)) {
    return value;
  }
  if (value) return UNGROUPED_CONVERSATION_GROUP_ID;
  return (
    normalized.find(
      (group) => group.id === DEFAULT_CONVERSATION_GROUP_ID
    )?.id ||
    normalized[0]?.id ||
    UNGROUPED_CONVERSATION_GROUP_ID
  );
}

export function conversationGroupForPath(
  pathname: string,
  search?: URLSearchParams,
  groups?: ConversationGroup[]
): string {
  if (pathname === "/chat") {
    const requested = search?.get("group") || search?.get("source");
    if (requested) {
      const exists =
        groups === undefined
          ? isDefaultConversationGroupId(requested)
          : normalizeConversationGroups(groups).some(
              (group) => group.id === requested
            );
      if (exists || isDefaultConversationGroupId(requested)) {
        return requested;
      }
      // 请求的分组已经被删除时，不再假装它变成了其他分组。
      return UNGROUPED_CONVERSATION_GROUP_ID;
    }
    return resolveConversationGroupId(undefined, groups);
  }
  if (pathname.startsWith("/catalog")) {
    return "catalog";
  }
  if (pathname.startsWith("/herbs")) {
    return "herbs";
  }
  if (pathname.startsWith("/safety")) {
    return "safety";
  }
  if (
    pathname.startsWith("/medications") ||
    pathname.startsWith("/reminder") ||
    pathname.startsWith("/add-medication")
  ) {
    return "medications";
  }
  if (pathname === "/" || pathname.startsWith("/today")) {
    return "home";
  }
  return resolveConversationGroupId(undefined, groups);
}

export function limitRecentConversations(
  conversations: Conversation[]
): Conversation[] {
  return [...conversations]
    .sort((left, right) => {
      const rightTime = Date.parse(right.updatedAt || right.createdAt) || 0;
      const leftTime = Date.parse(left.updatedAt || left.createdAt) || 0;
      if (rightTime !== leftTime) return rightTime - leftTime;
      return right.id.localeCompare(left.id);
    })
    .slice(0, MAX_RECENT_CONVERSATIONS);
}

export function latestConversationForGroup(
  conversations: Conversation[],
  groupId: string,
  groups?: ConversationGroup[]
): Conversation | undefined {
  const normalizedGroups = normalizeConversationGroups(groups);
  const normalizedGroupId =
    groupId === UNGROUPED_CONVERSATION_GROUP_ID
      ? UNGROUPED_CONVERSATION_GROUP_ID
      : resolveConversationGroupId(groupId, normalizedGroups);
  if (!normalizedGroupId) return undefined;
  return sortConversationGroup(
    limitRecentConversations(
      conversations.filter(
        (conversation) =>
          normalizedGroupId ===
          UNGROUPED_CONVERSATION_GROUP_ID
            ? conversation.groupId ===
              UNGROUPED_CONVERSATION_GROUP_ID
            : conversation.groupId !==
                UNGROUPED_CONVERSATION_GROUP_ID &&
              effectiveConversationGroupId(
                conversation.groupId,
                normalizedGroups
              ) === normalizedGroupId
      )
    )
  )[0];
}

export function sortConversationGroup(
  conversations: Conversation[]
): Conversation[] {
  return conversations
    .map((conversation, index) => ({ conversation, index }))
    .sort((left, right) => {
      const leftPosition =
        typeof left.conversation.position === "number"
          ? left.conversation.position
          : Number.POSITIVE_INFINITY;
      const rightPosition =
        typeof right.conversation.position === "number"
          ? right.conversation.position
          : Number.POSITIVE_INFINITY;
      if (leftPosition !== rightPosition) {
        return leftPosition - rightPosition;
      }
      return left.index - right.index;
    })
    .map(({ conversation }) => conversation);
}

export function normalizeConversations(
  conversations: Conversation[] | undefined,
  groups?: ConversationGroup[]
): Conversation[] {
  const normalizedGroups = normalizeConversationGroups(groups);
  const validGroupIds = new Set(normalizedGroups.map((group) => group.id));
  const fallbackDefaultGroupId =
    normalizedGroups.find(
      (group) => group.id === DEFAULT_CONVERSATION_GROUP_ID
    )?.id ||
    normalizedGroups[0]?.id ||
    UNGROUPED_CONVERSATION_GROUP_ID;
  return limitRecentConversations(
    (Array.isArray(conversations) ? conversations : []).map(
      (conversation) => {
        const groupId = conversation.groupId;
        const resolvedGroupId =
          groupId === UNGROUPED_CONVERSATION_GROUP_ID
            ? UNGROUPED_CONVERSATION_GROUP_ID
            : groupId && validGroupIds.has(groupId)
              ? groupId
              : groupId
                ? UNGROUPED_CONVERSATION_GROUP_ID
                : fallbackDefaultGroupId;
        return {
          ...conversation,
          groupId: resolvedGroupId,
          topicState: normalizeConversationTopicState(
            conversation.topicState
          ),
          messages: Array.isArray(conversation.messages)
            ? conversation.messages
            : []
        };
      }
    )
  );
}

export function normalizeConversationTopicState(
  value: unknown
): ConversationTopicState | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const candidate = value as Partial<ConversationTopicState>;
  const subject = candidate.subject;
  const updatedAt =
    typeof candidate.updatedAt === "string" &&
    Number.isFinite(Date.parse(candidate.updatedAt))
      ? candidate.updatedAt
      : "";
  if (
    !updatedAt ||
    !["self", "other", "mixed", "unknown"].includes(
      String(subject)
    )
  ) {
    return undefined;
  }
  const medicineNames = Array.from(
    new Set(
      (Array.isArray(candidate.medicineNames)
        ? candidate.medicineNames
        : []
      )
        .map((name) => String(name || "").trim().slice(0, 80))
        .filter(Boolean)
    )
  ).slice(0, 8);
  return {
    subject: subject as ConversationTopicState["subject"],
    ...(typeof candidate.subjectLabel === "string" &&
    candidate.subjectLabel.trim()
      ? {
          subjectLabel: candidate.subjectLabel
            .trim()
            .slice(0, 40)
        }
      : {}),
    medicineNames,
    lastUserQuestion:
      typeof candidate.lastUserQuestion === "string"
        ? candidate.lastUserQuestion.trim().slice(0, 220)
        : "",
    lastAssistantConclusion:
      typeof candidate.lastAssistantConclusion === "string"
        ? candidate.lastAssistantConclusion
            .trim()
            .slice(0, 1000)
        : "",
    updatedAt
  };
}

export function conversationGroupName(
  groupId: string | undefined,
  groups: ConversationGroup[]
): string {
  const normalizedId = resolveConversationGroupId(groupId, groups);
  return (
    groups.find((group) => group.id === normalizedId)?.name ||
    "问药识药"
  );
}

export function chatPathForGroup(
  groupId: string,
  options?: { query?: string; concern?: boolean }
): string {
  const params = new URLSearchParams({
    group: resolveConversationGroupId(groupId)
  });
  if (options?.query?.trim()) {
    params.set("q", options.query.trim());
  }
  if (options?.concern) {
    params.set("concern", "1");
  }
  return `/chat?${params.toString()}`;
}
