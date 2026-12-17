import { describe, expect, it } from "vitest";
import type { Conversation } from "../types";
import {
  conversationGroupForPath,
  createDefaultConversationGroups,
  latestConversationForGroup,
  limitRecentConversations,
  MAX_RECENT_CONVERSATIONS,
  normalizeConversationGroups,
  normalizeConversations
} from "./conversationGroups";

function conversation(index: number): Conversation {
  const timestamp = new Date(
    Date.UTC(2026, 11, 15, 8, 0, index)
  ).toISOString();
  return {
    id: `conversation-${index}`,
    title: `对话 ${index}`,
    createdAt: timestamp,
    updatedAt: timestamp,
    messages: []
  };
}

describe("conversation grouping and retention", () => {
  it("includes every functional module as a default group", () => {
    const groups = createDefaultConversationGroups(
      "2026-12-15T08:00:00.000Z"
    );
    expect(groups.map((group) => group.id)).toEqual([
      "assistant",
      "home",
      "medications",
      "catalog",
      "herbs",
      "multi-drug",
      "safety"
    ]);
    expect(groups.every((group) => group.system)).toBe(true);
  });

  it("maps each entry module to its own default group", () => {
    expect(conversationGroupForPath("/today")).toBe("home");
    expect(conversationGroupForPath("/catalog/aspirin")).toBe("catalog");
    expect(conversationGroupForPath("/herbs")).toBe("herbs");
    expect(conversationGroupForPath("/multi-drug")).toBe("multi-drug");
    expect(conversationGroupForPath("/reminder/med-1")).toBe("medications");
    expect(conversationGroupForPath("/safety")).toBe("safety");
    expect(conversationGroupForPath("/chat")).toBe("assistant");
    expect(
      conversationGroupForPath(
        "/chat",
        new URLSearchParams("group=herbs")
      )
    ).toBe("herbs");
  });

  it("keeps only the latest 20 conversation records", () => {
    const input = Array.from({ length: 25 }, (_, index) =>
      conversation(index)
    );
    const limited = limitRecentConversations(input);
    expect(limited).toHaveLength(MAX_RECENT_CONVERSATIONS);
    expect(limited[0].id).toBe("conversation-24");
    expect(limited.at(-1)?.id).toBe("conversation-5");
  });

  it("finds the latest conversation in the selected group", () => {
    const latest = latestConversationForGroup(
      [
        { ...conversation(1), groupId: "catalog" },
        { ...conversation(3), groupId: "herbs" },
        { ...conversation(2), groupId: "catalog" }
      ],
      "catalog"
    );
    expect(latest?.id).toBe("conversation-2");
  });

  it("migrates legacy conversations into the default module group", () => {
    const normalized = normalizeConversations(
      Array.from({ length: 22 }, (_, index) =>
        conversation(index)
      ).map((item) => ({ ...item, groupId: "unknown-group" }))
    );
    expect(normalized).toHaveLength(20);
    expect(normalized.every((item) => item.groupId === "assistant")).toBe(
      true
    );
  });

  it("keeps system groups and custom groups while removing duplicate names", () => {
    const groups = normalizeConversationGroups([
      {
        id: "group-custom",
        name: "高血压用药",
        system: false,
        createdAt: "2026-12-15T08:00:00.000Z"
      },
      {
        id: "group-duplicate",
        name: "高血压用药",
        system: false,
        createdAt: "2026-12-15T08:01:00.000Z"
      }
    ]);
    expect(groups.filter((group) => group.name === "高血压用药")).toHaveLength(
      1
    );
    expect(groups.some((group) => group.id === "group-custom")).toBe(true);
    expect(groups.some((group) => group.id === "group-duplicate")).toBe(false);
  });
});
