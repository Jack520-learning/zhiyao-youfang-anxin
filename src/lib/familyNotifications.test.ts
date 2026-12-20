import { describe, expect, it } from "vitest";
import type {
  FamilyAlert,
  FamilyReply
} from "../types";
import { selectFamilyNotifications } from "./familyNotifications";

const alert = (
  id: string,
  handledAt?: string
): FamilyAlert => ({
  id,
  type: "concern",
  title: `提醒 ${id}`,
  message: "需要处理",
  createdAt:
    id === "new"
      ? "2026-12-20T10:00:00.000Z"
      : "2026-12-19T10:00:00.000Z",
  handledAt
});

const reply = (
  id: string,
  direction: FamilyReply["direction"],
  recipientAccountId?: string,
  readAt?: string
): FamilyReply => ({
  id,
  message: `消息 ${id}`,
  createdAt: "2026-12-20T09:00:00.000Z",
  sentBy: "测试老人",
  direction,
  recipientAccountId,
  kind: "message",
  readAt
});

describe("family notification selection", () => {
  it("combines open alerts and unread messages for the current family account", () => {
    const result = selectFamilyNotifications({
      familyAlerts: [
        alert("old"),
        alert("new"),
        alert("handled", "2026-12-20T11:00:00.000Z")
      ],
      familyReplies: [
        reply("unread-current", "elder-to-family", "account-1"),
        reply("unread-other", "elder-to-family", "account-2"),
        reply("read", "elder-to-family", "account-1", "2026-12-20T09:30:00.000Z"),
        reply("outgoing", "family-to-elder")
      ],
      currentAccountId: "account-1"
    });

    expect(result.openAlerts.map((item) => item.id)).toEqual([
      "new",
      "old"
    ]);
    expect(
      result.unreadReplies.map((item) => item.id)
    ).toEqual(["unread-current"]);
    expect(result.unreadCount).toBe(3);
  });
});
