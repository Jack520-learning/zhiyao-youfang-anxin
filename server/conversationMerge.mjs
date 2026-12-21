function recordTime(value) {
  const time = Date.parse(value || "");
  return Number.isFinite(time) ? time : 0;
}

export function mergeConversationRecords(
  previous = [],
  incoming = [],
  deletionTime = ""
) {
  const deletedAt = recordTime(deletionTime);
  const records = new Map();
  for (const conversation of previous) {
    if (!conversation?.id) continue;
    if (
      deletedAt &&
      recordTime(conversation.updatedAt) <= deletedAt &&
      !incoming.some((item) => item.id === conversation.id)
    ) {
      continue;
    }
    records.set(conversation.id, conversation);
  }
  for (const conversation of incoming) {
    if (!conversation?.id) continue;
    const existing = records.get(conversation.id);
    if (!existing) {
      records.set(conversation.id, {
        ...conversation,
        messages: Array.isArray(conversation.messages)
          ? conversation.messages.slice(-120)
          : []
      });
      continue;
    }
    const incomingTime = recordTime(conversation.updatedAt);
    const existingTime = recordTime(existing.updatedAt);
    if (incomingTime === existingTime) {
      const mergedMessages = new Map();
      for (const message of existing.messages || []) {
        if (message?.id) mergedMessages.set(message.id, message);
      }
      for (const message of conversation.messages || []) {
        if (!message?.id) continue;
        const previousMessage = mergedMessages.get(message.id);
        const preferIncoming =
          !previousMessage ||
          message.pending !== true ||
          previousMessage.pending === true;
        mergedMessages.set(
          message.id,
          preferIncoming ? message : previousMessage
        );
      }
      records.set(conversation.id, {
        ...conversation,
        messages: Array.from(mergedMessages.values()).slice(-120)
      });
      continue;
    }
    // 同一对话采用更新时间较新的完整消息列表。旧版按“内容更长”选消息，
    // 会把较短的新回答覆盖回旧模板，也会让已删除消息重新出现。
    const newer =
      incomingTime > existingTime ? conversation : existing;
    records.set(conversation.id, {
      ...newer,
      messages: Array.isArray(newer.messages)
        ? newer.messages.slice(-120)
        : []
    });
  }
  return Array.from(records.values())
    .sort(
      (left, right) =>
        recordTime(right.updatedAt) -
        recordTime(left.updatedAt)
    )
    .slice(0, 50);
}
