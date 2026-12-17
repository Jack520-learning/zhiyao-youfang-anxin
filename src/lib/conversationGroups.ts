import type { Conversation, ConversationGroup } from "../types";

export const MAX_RECENT_CONVERSATIONS = 20;
export const DEFAULT_CONVERSATION_GROUP_ID = "assistant";

const DEFAULT_GROUP_DEFINITIONS = [
  { id: "assistant", name: "问药识药" },
  { id: "home", name: "今日问药" },
  { id: "medications", name: "用药核对" },
  { id: "catalog", name: "药品百科" },
  { id: "herbs", name: "识中药材" },
  { id: "multi-drug", name: "多药对账" },
  { id: "safety", name: "安全处理" }
] as const;

export function createDefaultConversationGroups(
  createdAt = new Date().toISOString()
): ConversationGroup[] {
  return DEFAULT_GROUP_DEFINITIONS.map((group) => ({
    ...group,
    system: true,
    createdAt
  }));
}

function validDate(value: unknown): string {
  return typeof value === "string" && Number.isFinite(Date.parse(value))
    ? value
    : new Date().toISOString();
}

export function normalizeConversationGroups(
  groups?: ConversationGroup[]
): ConversationGroup[] {
  const saved = Array.isArray(groups)
    ? groups.filter(
        (group): group is ConversationGroup =>
          Boolean(group) &&
          typeof group.id === "string" &&
          Boolean(group.id.trim())
      )
    : [];
  const savedById = new Map(saved.map((group) => [group.id, group]));
  const systemGroups = createDefaultConversationGroups().map((group) => {
    const existing = savedById.get(group.id);
    return {
      ...group,
      createdAt: validDate(existing?.createdAt)
    };
  });
  const systemIds = new Set(systemGroups.map((group) => group.id));
  const names = new Set(systemGroups.map((group) => group.name));
  const customGroups: ConversationGroup[] = [];
  for (const group of saved) {
    if (systemIds.has(group.id)) continue;
    const name = String(group.name || "").trim().slice(0, 24);
    if (!name || names.has(name)) continue;
    names.add(name);
    customGroups.push({
      id: group.id,
      name,
      system: false,
      createdAt: validDate(group.createdAt)
    });
    if (customGroups.length >= 30) break;
  }
  return [...systemGroups, ...customGroups];
}

export function mergeConversationGroups(
  ...sources: Array<ConversationGroup[] | undefined>
): ConversationGroup[] {
  return normalizeConversationGroups(
    sources.flatMap((groups) => groups || [])
  );
}

export function resolveConversationGroupId(
  value: string | null | undefined,
  groups?: ConversationGroup[]
): string {
  const normalized = normalizeConversationGroups(groups);
  return normalized.some((group) => group.id === value)
    ? String(value)
    : DEFAULT_CONVERSATION_GROUP_ID;
}

export function conversationGroupForPath(
  pathname: string,
  search?: URLSearchParams,
  groups?: ConversationGroup[]
): string {
  if (pathname === "/chat") {
    return resolveConversationGroupId(
      search?.get("group") || search?.get("source"),
      groups
    );
  }
  if (pathname.startsWith("/catalog")) return "catalog";
  if (pathname.startsWith("/herbs")) return "herbs";
  if (pathname.startsWith("/multi-drug")) return "multi-drug";
  if (pathname.startsWith("/safety")) return "safety";
  if (
    pathname.startsWith("/medications") ||
    pathname.startsWith("/reminder") ||
    pathname.startsWith("/add-medication")
  ) {
    return "medications";
  }
  if (pathname === "/" || pathname.startsWith("/today")) return "home";
  return DEFAULT_CONVERSATION_GROUP_ID;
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
  const normalizedGroupId = resolveConversationGroupId(
    groupId,
    normalizedGroups
  );
  return limitRecentConversations(
    conversations.filter(
      (conversation) =>
        resolveConversationGroupId(
          conversation.groupId,
          normalizedGroups
        ) === normalizedGroupId
    )
  )[0];
}

export function normalizeConversations(
  conversations: Conversation[] | undefined,
  groups?: ConversationGroup[]
): Conversation[] {
  const normalizedGroups = normalizeConversationGroups(groups);
  const validGroupIds = new Set(normalizedGroups.map((group) => group.id));
  return limitRecentConversations(
    (Array.isArray(conversations) ? conversations : []).map(
      (conversation) => ({
        ...conversation,
        groupId: validGroupIds.has(conversation.groupId || "")
          ? conversation.groupId
          : DEFAULT_CONVERSATION_GROUP_ID,
        messages: Array.isArray(conversation.messages)
          ? conversation.messages
          : []
      })
    )
  );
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
