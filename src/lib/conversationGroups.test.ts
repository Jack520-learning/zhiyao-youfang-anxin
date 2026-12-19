import { describe, expect, it } from "vitest";
import type { Conversation } from "../types";
import {
  conversationGroupForPath,
  createDefaultConversationGroups,
  latestConversationForGroup,
  limitRecentConversations,
  MAX_RECENT_CONVERSATIONS,
  mergeConversationGroups,
  normalizeConversationGroups,
  normalizeConversations,
  normalizeConversationTopicState,
  resolveConversationGroupId,
  sortConversationGroup,
  UNGROUPED_CONVERSATION_GROUP_ID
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
      "safety"
    ]);
    expect(groups.every((group) => group.system)).toBe(true);
  });

  it("maps each entry module to its own default group", () => {
    expect(conversationGroupForPath("/today")).toBe("home");
    expect(conversationGroupForPath("/catalog/aspirin")).toBe("catalog");
    expect(conversationGroupForPath("/herbs")).toBe("herbs");
    expect(conversationGroupForPath("/multi-drug")).not.toBe(
      "multi-drug"
    );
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

  it("migrates away the removed multi-drug group without resurrecting it", () => {
    const legacyGroups = [
      ...createDefaultConversationGroups(),
      {
        id: "multi-drug",
        name: "多药对账",
        system: true,
        createdAt: "2026-12-15T08:00:00.000Z"
      }
    ];
    const normalizedGroups =
      normalizeConversationGroups(legacyGroups);
    expect(
      normalizedGroups.some(
        (group) => group.id === "multi-drug"
      )
    ).toBe(false);
    const merged = mergeConversationGroups(
      normalizedGroups,
      legacyGroups
    );
    expect(
      merged.some(
        (group) => group.id === "multi-drug"
      )
    ).toBe(false);
    const normalizedConversations = normalizeConversations(
      [
        {
          ...conversation(1),
          groupId: "multi-drug"
        }
      ],
      normalizedGroups
    );
    expect(
      normalizedConversations[0].groupId
    ).toBe(UNGROUPED_CONVERSATION_GROUP_ID);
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

  it("keeps conversations with missing groups ungrouped instead of moving them to another group", () => {
    const normalized = normalizeConversations(
      Array.from({ length: 22 }, (_, index) =>
        conversation(index)
      ).map((item) => ({ ...item, groupId: "unknown-group" }))
    );
    expect(normalized).toHaveLength(20);
    expect(
      normalized.every(
        (item) =>
          item.groupId === UNGROUPED_CONVERSATION_GROUP_ID
      )
    ).toBe(true);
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

  it("persists renamed, reordered and deleted default groups", () => {
    const defaults = createDefaultConversationGroups(
      "2026-12-17T08:00:00.000Z"
    );
    const modified = defaults
      .filter((group) => group.id !== "home")
      .map((group) =>
        group.id === "assistant"
          ? { ...group, name: "我的问药" }
          : group
      );
    const reordered = [modified[1], modified[0], ...modified.slice(2)];
    const normalized = normalizeConversationGroups(reordered);

    expect(normalized[0].id).toBe("medications");
    expect(normalized[1].id).toBe("assistant");
    expect(normalized.find((group) => group.id === "assistant")?.name).toBe(
      "我的问药"
    );
    expect(normalized.some((group) => group.id === "home")).toBe(false);
    expect(resolveConversationGroupId("home", normalized)).toBe(
      "assistant"
    );
  });

  it("sorts a conversation group by saved manual position", () => {
    const ordered = sortConversationGroup([
      { ...conversation(1), position: 2 },
      { ...conversation(2), position: 0 },
      { ...conversation(3), position: 1 }
    ]);
    expect(ordered.map((item) => item.id)).toEqual([
      "conversation-2",
      "conversation-3",
      "conversation-1"
    ]);
  });

  it("does not restore a deleted default group during cloud merge", () => {
    const defaults = createDefaultConversationGroups(
      "2026-12-17T08:00:00.000Z"
    );
    const local = defaults.filter((group) => group.id !== "assistant");
    const merged = mergeConversationGroups(local, [
      ...defaults,
      {
        id: "group-remote",
        name: "远程分组",
        system: false,
        createdAt: "2026-12-17T08:10:00.000Z"
      }
    ]);

    expect(merged.some((group) => group.id === "assistant")).toBe(false);
    expect(merged.some((group) => group.id === "group-remote")).toBe(true);
  });

  it("supports deleting all groups and preserving ungrouped conversations", () => {
    expect(normalizeConversationGroups([])).toEqual([]);
    expect(resolveConversationGroupId("assistant", [])).toBe("");
    const normalized = normalizeConversations(
      [
        {
          ...conversation(1),
          groupId: "deleted-group"
        },
        {
          ...conversation(2),
          groupId: UNGROUPED_CONVERSATION_GROUP_ID
        }
      ],
      []
    );
    expect(normalized).toHaveLength(2);
    expect(
      normalized.every(
        (item) =>
          item.groupId === UNGROUPED_CONVERSATION_GROUP_ID
      )
    ).toBe(true);
  });

  it("keeps module default group ids so an explicit module entry can recreate its own group", () => {
    const groupsWithoutAssistant = createDefaultConversationGroups().filter(
      (group) => group.id !== "assistant"
    );
    expect(
      conversationGroupForPath(
        "/chat",
        new URLSearchParams("group=assistant"),
        groupsWithoutAssistant
      )
    ).toBe("assistant");
    expect(
      conversationGroupForPath("/catalog", undefined, [])
    ).toBe("catalog");
  });

  it("sanitizes persisted conversation topic state for old and synced records", () => {
    expect(normalizeConversationTopicState(null)).toBeUndefined();
    expect(
      normalizeConversationTopicState({
        subject: "other",
        subjectLabel: " 老伴 ",
        medicineNames: [
          "阿司匹林肠溶片",
          "阿司匹林肠溶片",
          "",
          "氨氯地平片"
        ],
        lastUserQuestion: " 我老伴吃阿司匹林 ",
        lastAssistantConclusion: " 请按处方核对 ",
        updatedAt: "2026-12-19T08:00:00.000Z"
      })
    ).toEqual({
      subject: "other",
      subjectLabel: "老伴",
      medicineNames: [
        "阿司匹林肠溶片",
        "氨氯地平片"
      ],
      lastUserQuestion: "我老伴吃阿司匹林",
      lastAssistantConclusion: "请按处方核对",
      updatedAt: "2026-12-19T08:00:00.000Z"
    });
    const normalized = normalizeConversations([
      {
        ...conversation(1),
        topicState: {
          subject: "other",
          subjectLabel: "老伴",
          medicineNames: ["阿司匹林肠溶片"],
          lastUserQuestion: "上一轮",
          lastAssistantConclusion: "结论",
          updatedAt: "2026-12-19T08:00:00.000Z"
        }
      }
    ]);
    expect(normalized[0].topicState?.subjectLabel).toBe("老伴");
  });
});
