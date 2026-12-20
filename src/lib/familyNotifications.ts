import type {
  FamilyAlert,
  FamilyReply
} from "../types";

function newestFirst<T extends { createdAt: string }>(
  items: T[]
): T[] {
  return [...items].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() -
      new Date(left.createdAt).getTime()
  );
}

export function selectFamilyNotifications({
  familyAlerts,
  familyReplies,
  currentAccountId
}: {
  familyAlerts: FamilyAlert[];
  familyReplies: FamilyReply[];
  currentAccountId: string;
}): {
  openAlerts: FamilyAlert[];
  unreadReplies: FamilyReply[];
  unreadCount: number;
} {
  const openAlerts = newestFirst(
    familyAlerts.filter((alert) => !alert.handledAt)
  );
  const unreadReplies = newestFirst(
    familyReplies.filter(
      (reply) =>
        reply.direction === "elder-to-family" &&
        !reply.readAt &&
        (!reply.recipientAccountId ||
          reply.recipientAccountId === currentAccountId)
    )
  );
  return {
    openAlerts,
    unreadReplies,
    unreadCount:
      openAlerts.length + unreadReplies.length
  };
}
