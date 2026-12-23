import type {
  EmergencyContact,
  FamilyAlertAcknowledgement,
  FamilyReply,
  LocalAccount
} from "../types";
import { tr } from "./i18n";

const acknowledgements = new Set<FamilyAlertAcknowledgement>([
  "seen",
  "contacting",
  "contacted",
  "refill_arranged",
  "sent_to_care",
  "unable_to_reach"
]);

export function isFamilyAlertAcknowledgement(
  value: unknown
): value is FamilyAlertAcknowledgement {
  return acknowledgements.has(value as FamilyAlertAcknowledgement);
}

export function familyAcknowledgementLabel(
  acknowledgement?: FamilyAlertAcknowledgement
): string {
  switch (acknowledgement) {
    case "seen":
      return tr("家人已收到");
    case "contacting":
      return tr("家人正在联系");
    case "contacted":
      return tr("家人已联系老人");
    case "refill_arranged":
      return tr("家人已安排开药");
    case "sent_to_care":
      return tr("家人已安排送医");
    case "unable_to_reach":
      return tr("家人暂时联系不上");
    default:
      return "";
  }
}

export function resolveEmergencyContactDisplayName(
  contact: EmergencyContact | undefined,
  accounts: readonly LocalAccount[],
  fallback = ""
): string {
  const storedName = contact?.name?.trim() || "";
  let linkedAccount = contact?.linkedAccountId
    ? accounts.find(
        (account) =>
          account.id === contact.linkedAccountId ||
          account.serverAccountId === contact.linkedAccountId
      )
    : undefined;
  if (!linkedAccount && storedName) {
    const matchingAccounts = accounts.filter(
      (account) =>
        account.role === "family" &&
        account.displayName
          .trim()
          .startsWith(storedName)
    );
    if (matchingAccounts.length === 1) {
      linkedAccount = matchingAccounts[0];
    }
  }
  const linkedName =
    linkedAccount?.displayName?.trim() ||
    linkedAccount?.username?.trim() ||
    "";
  if (!storedName) return linkedName || fallback;
  if (
    linkedName &&
    storedName.length === 1 &&
    linkedName.startsWith(storedName)
  ) {
    return linkedName;
  }
  return storedName;
}

function normalizedIdentity(value: string): string {
  return value.trim().toLocaleLowerCase("zh-CN");
}

export function findFamilyAccountForRecipient(
  accounts: readonly LocalAccount[],
  familyCode: string,
  recipient: {
    recipientAccountId?: string;
    recipientName?: string;
    recipientLabel?: string;
  }
): LocalAccount | undefined {
  const cleanFamilyCode = familyCode
    .trim()
    .toUpperCase();
  const familyAccounts = accounts.filter((account) => {
    if (account.role !== "family") return false;
    const codes =
      Array.isArray(account.linkedFamilyCodes) &&
      account.linkedFamilyCodes.length
        ? account.linkedFamilyCodes
        : [account.familyCode];
    return codes.some(
      (code) =>
        String(code || "").trim().toUpperCase() ===
        cleanFamilyCode
    );
  });
  if (recipient.recipientAccountId) {
    const direct = familyAccounts.find(
      (account) =>
        account.id === recipient.recipientAccountId ||
        account.serverAccountId ===
          recipient.recipientAccountId
    );
    if (direct) return direct;
  }
  const recipientNames = [
    recipient.recipientName,
    recipient.recipientLabel
  ]
    .map((name) => normalizedIdentity(name || ""))
    .filter(Boolean);
  if (!recipientNames.length) return undefined;
  const exactMatches = familyAccounts.filter(
    (account) =>
      recipientNames.includes(
        normalizedIdentity(account.displayName)
      ) ||
      recipientNames.includes(
        normalizedIdentity(account.username)
      )
  );
  if (exactMatches.length === 1) {
    return exactMatches[0];
  }
  const prefixMatches = familyAccounts.filter((account) => {
    const displayName = normalizedIdentity(
      account.displayName
    );
    return recipientNames.some(
      (name) =>
        displayName.length > name.length &&
        displayName.startsWith(name)
    );
  });
  return prefixMatches.length === 1
    ? prefixMatches[0]
    : undefined;
}

export const FAMILY_MESSAGE_CENTER_SOURCE =
  "message-center" as const;

export function isMisroutedAlertReply(
  reply: Pick<FamilyReply, "alertId" | "source">
): boolean {
  return Boolean(
    reply.alertId &&
      reply.source !== FAMILY_MESSAGE_CENTER_SOURCE
  );
}

export function normalizeFamilyReplies(replies: unknown): FamilyReply[] {
  if (!Array.isArray(replies)) return [];
  return replies
    .filter(
      (reply): reply is Partial<FamilyReply> =>
        Boolean(reply) && typeof reply === "object"
    )
    .map((reply): FamilyReply => ({
      id: String(reply.id || "").slice(0, 80),
      alertId: reply.alertId
        ? String(reply.alertId).slice(0, 80)
        : undefined,
      source:
        reply.source === FAMILY_MESSAGE_CENTER_SOURCE
          ? FAMILY_MESSAGE_CENTER_SOURCE
          : undefined,
      message: String(reply.message || "").trim().slice(0, 500),
      createdAt:
        typeof reply.createdAt === "string" &&
        Number.isFinite(new Date(reply.createdAt).getTime())
          ? reply.createdAt
          : new Date(0).toISOString(),
      sentBy: String(reply.sentBy || "").slice(0, 30),
      direction:
        reply.direction === "elder-to-family"
          ? "elder-to-family"
          : "family-to-elder",
      recipientName: reply.recipientName
        ? String(reply.recipientName).trim().slice(0, 30)
        : undefined,
      recipientAccountId: reply.recipientAccountId
        ? String(reply.recipientAccountId).slice(0, 80)
        : undefined,
      recipientAccountName: reply.recipientAccountName
        ? String(reply.recipientAccountName)
            .trim()
            .slice(0, 30)
        : undefined,
      kind:
        reply.kind === "callback" ||
        reply.kind === "refill-request"
          ? reply.kind
          : "message",
      replyToId: reply.replyToId
        ? String(reply.replyToId).slice(0, 80)
        : undefined,
      deliveryStatus: ["local", "sending", "sent", "failed"].includes(
        String(reply.deliveryStatus)
      )
        ? reply.deliveryStatus
        : reply.direction === "elder-to-family"
          ? "local"
          : "sent",
      readAt:
        typeof reply.readAt === "string" &&
        Number.isFinite(new Date(reply.readAt).getTime())
          ? reply.readAt
          : undefined
    }))
    .filter(
      (reply) =>
        reply.id &&
        reply.message &&
        !isMisroutedAlertReply(reply)
    )
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, 100);
}

export function mergeFamilyReplies(
  localReplies: FamilyReply[] = [],
  remoteReplies: FamilyReply[] = []
): FamilyReply[] {
  const merged = new Map<string, FamilyReply>();
  for (const reply of normalizeFamilyReplies(localReplies)) {
    merged.set(reply.id, reply);
  }
  for (const reply of normalizeFamilyReplies(remoteReplies)) {
    const existing = merged.get(reply.id);
    merged.set(reply.id, {
      ...existing,
      ...reply,
      readAt: reply.readAt || existing?.readAt
    });
  }
  return Array.from(merged.values())
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, 100);
}
