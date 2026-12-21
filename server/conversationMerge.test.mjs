import { describe, expect, it } from "vitest";
import { mergeConversationRecords } from "./conversationMerge.mjs";

function conversation(updatedAt, messages) {
  return {
    id: "conversation-1",
    title: "测试对话",
    updatedAt,
    messages
  };
}

describe("conversation snapshot merge", () => {
  it("keeps a newer shorter regenerated answer instead of the older long template", () => {
    const previous = conversation(
      "2026-12-21T10:00:00.000Z",
      [
        {
          id: "answer",
          role: "assistant",
          content:
            "我暂时还不能准确回答。缺少具体对象、时间和目标时，直接回答容易变成猜测。"
        }
      ]
    );
    const incoming = conversation(
      "2026-12-21T10:04:00.000Z",
      [
        {
          id: "answer",
          role: "assistant",
          content: "看您笑得这么开心，我也跟着高兴。"
        }
      ]
    );

    expect(
      mergeConversationRecords([previous], [incoming])[0]
        .messages[0].content
    ).toBe("看您笑得这么开心，我也跟着高兴。");
  });

  it("does not resurrect messages deleted by the newer device", () => {
    const previous = conversation(
      "2026-12-21T10:00:00.000Z",
      [
        { id: "keep", role: "user", content: "保留" },
        { id: "deleted", role: "assistant", content: "已删除" }
      ]
    );
    const incoming = conversation(
      "2026-12-21T10:05:00.000Z",
      [{ id: "keep", role: "user", content: "保留" }]
    );

    expect(
      mergeConversationRecords([previous], [incoming])[0]
        .messages.map((message) => message.id)
    ).toEqual(["keep"]);
  });

  it("keeps newer local content when an older device uploads a longer old answer", () => {
    const previous = conversation(
      "2026-12-21T10:06:00.000Z",
      [{ id: "answer", role: "assistant", content: "新回答" }]
    );
    const incoming = conversation(
      "2026-12-21T10:01:00.000Z",
      [
        {
          id: "answer",
          role: "assistant",
          content: "这是旧设备里一段更长但已经过时的旧回答。"
        }
      ]
    );

    expect(
      mergeConversationRecords([previous], [incoming])[0]
        .messages[0].content
    ).toBe("新回答");
  });
});
