import { describe, expect, it } from "vitest";
import {
  captureLongTermMemories,
  handleLongTermMemoryRequest,
  mergeLongTermMemoryState,
  removeLongTermMemoryItem,
  updateLongTermMemoryItem
} from "./longTermMemory";

describe("assistant long-term memory", () => {
  it("stores an explicit memory and recalls it in a later question", () => {
    const remembered = handleLongTermMemoryRequest(
      [],
      "请记住，我喜欢早上散步",
      "李阿姨",
      "zh-CN"
    );
    expect(remembered?.message).toContain("我记住了");
    expect(remembered?.items?.[0]?.content).toBe(
      "我喜欢早上散步"
    );
    expect(remembered?.items?.[0]?.language).toBe("zh-CN");

    const recalled = handleLongTermMemoryRequest(
      remembered?.items ?? [],
      "你还记得我喜欢什么吗",
      "李阿姨",
      "zh-CN"
    );
    expect(recalled?.message).toContain("早上散步");
  });

  it("captures ordinary preference statements without interrupting normal answers", () => {
    const captured = captureLongTermMemories(
      [],
      "我平时喜欢听老歌和戏曲。"
    );
    expect(captured.added[0]?.kind).toBe("preference");
    expect(captured.items[0]?.content).toContain(
      "听老歌和戏曲"
    );
  });

  it("supports remembering, editing, and removing a preferred form of address", () => {
    const remembered = handleLongTermMemoryRequest(
      [],
      "请记住，以后叫我李阿姨",
      "李桂兰"
    );
    expect(
      handleLongTermMemoryRequest(
        remembered?.items ?? [],
        "我叫什么",
        "李桂兰"
      )?.message
    ).toContain("李阿姨");

    const items = remembered?.items ?? [];
    const edited = updateLongTermMemoryItem(
      items,
      items[0].id,
      "以后叫我李奶奶",
      "zh-CN"
    );
    expect(edited[0]?.content).toBe("以后叫我李奶奶");
    expect(
      removeLongTermMemoryItem(edited, items[0].id)
    ).toHaveLength(0);
  });

  it("can forget one memory or clear all memories", () => {
    const first = handleLongTermMemoryRequest(
      [],
      "请记住，我喜欢早上散步"
    );
    const forgotten = handleLongTermMemoryRequest(
      first?.items ?? [],
      "忘掉我喜欢早上散步"
    );
    expect(forgotten?.changed).toBe(true);
    expect(forgotten?.items).toHaveLength(0);

    const second = handleLongTermMemoryRequest(
      [],
      "请记住，我喜欢听戏曲"
    );
    const cleared = handleLongTermMemoryRequest(
      second?.items ?? [],
      "清空所有长期记忆"
    );
    expect(cleared?.changed).toBe(true);
    expect(cleared?.items).toHaveLength(0);
  });

  it("never stores passwords or safety-critical health facts in chat memory", () => {
    const passwordReply = handleLongTermMemoryRequest(
      [],
      "请记住，我的银行卡密码是123456"
    );
    expect(passwordReply?.message).toContain("不能长期记住");

    const allergyReply = handleLongTermMemoryRequest(
      [],
      "请记住，我对青霉素过敏"
    );
    expect(allergyReply?.message).toContain("健康资料");
    expect(allergyReply?.items).toBeUndefined();
  });

  it("supports English and Korean remember, recall, and clear commands", () => {
    const english = handleLongTermMemoryRequest(
      [],
      "Remember that I like morning walks",
      "Li",
      "en-US"
    );
    expect(english?.message).toBe(
      "Okay, I will remember: “I like morning walks”."
    );
    expect(
      handleLongTermMemoryRequest(
        english?.items ?? [],
        "What do I like?",
        "Li",
        "en-US"
      )?.message
    ).toContain("I like morning walks");
    expect(
      handleLongTermMemoryRequest(
        english?.items ?? [],
        "Clear all memories",
        "Li",
        "en-US"
      )?.items
    ).toEqual([]);

    const korean = handleLongTermMemoryRequest(
      [],
      "기억해 주세요. 아침 산책을 좋아해요",
      "김",
      "ko-KR"
    );
    expect(korean?.items?.[0]?.language).toBe("ko-KR");
    expect(
      handleLongTermMemoryRequest(
        korean?.items ?? [],
        "제가 좋아하는 게 뭐예요?",
        "김",
        "ko-KR"
      )?.message
    ).toContain("아침 산책");
  });

  it("merges concurrent additions by item id and lets a newer tombstone remove an item", () => {
    const localItem = {
      id: "memory-local",
      kind: "preference" as const,
      content: "我喜欢早上散步",
      language: "zh-CN" as const,
      createdAt: "2026-12-19T08:00:00.000Z",
      updatedAt: "2026-12-19T08:00:00.000Z"
    };
    const remoteItem = {
      id: "memory-remote",
      kind: "preference" as const,
      content: "I like listening to music",
      language: "en-US" as const,
      createdAt: "2026-12-19T08:01:00.000Z",
      updatedAt: "2026-12-19T08:01:00.000Z"
    };
    const merged = mergeLongTermMemoryState({
      localItems: [localItem],
      remoteItems: [remoteItem]
    });
    expect(merged.items.map((item) => item.id)).toEqual(
      expect.arrayContaining(["memory-local", "memory-remote"])
    );

    const afterDelete = mergeLongTermMemoryState({
      localItems: merged.items,
      localTombstones: {
        "memory-local": "2026-12-19T08:02:00.000Z"
      },
      remoteItems: [localItem, remoteItem]
    });
    expect(
      afterDelete.items.some((item) => item.id === "memory-local")
    ).toBe(false);
    expect(
      afterDelete.tombstones["memory-local"]
    ).toBe("2026-12-19T08:02:00.000Z");
  });

  it("updates the language tag when an existing memory is edited", () => {
    const existing = handleLongTermMemoryRequest(
      [],
      "请记住，我喜欢早上散步",
      "",
      "zh-CN"
    );
    const edited = updateLongTermMemoryItem(
      existing?.items ?? [],
      existing!.items![0].id,
      "I like morning walks",
      "en-US"
    );
    expect(edited[0]).toMatchObject({
      content: "I like morning walks",
      language: "en-US",
      kind: "preference"
    });
  });
});
