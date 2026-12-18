// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import {
  captureLongTermMemories,
  clearLongTermMemories,
  handleLongTermMemoryRequest,
  loadLongTermMemories
} from "./longTermMemory";

describe("assistant long-term memory", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("stores an explicit memory and recalls it in a later question", () => {
    const remembered = handleLongTermMemoryRequest(
      "FAMILY01",
      "请记住，我喜欢早上散步",
      "李阿姨"
    );
    expect(remembered?.message).toContain("我记住了");
    expect(loadLongTermMemories("FAMILY01")[0]?.content).toBe(
      "我喜欢早上散步"
    );

    const recalled = handleLongTermMemoryRequest(
      "FAMILY01",
      "你还记得我喜欢什么吗",
      "李阿姨"
    );
    expect(recalled?.message).toContain("早上散步");
  });

  it("captures ordinary preference statements without interrupting normal answers", () => {
    const captured = captureLongTermMemories(
      "FAMILY01",
      "我平时喜欢听老歌和戏曲。"
    );
    expect(captured[0]?.kind).toBe("preference");
    expect(loadLongTermMemories("FAMILY01")[0]?.content).toContain(
      "听老歌和戏曲"
    );
  });

  it("supports remembering a preferred form of address", () => {
    handleLongTermMemoryRequest(
      "FAMILY01",
      "请记住，以后叫我李阿姨",
      "李桂兰"
    );
    expect(
      handleLongTermMemoryRequest(
        "FAMILY01",
        "我叫什么",
        "李桂兰"
      )?.message
    ).toContain("李阿姨");
  });

  it("can forget one memory or clear all memories", () => {
    handleLongTermMemoryRequest(
      "FAMILY01",
      "请记住，我喜欢早上散步"
    );
    const forgotten = handleLongTermMemoryRequest(
      "FAMILY01",
      "忘掉我喜欢早上散步"
    );
    expect(forgotten?.changed).toBe(true);
    expect(loadLongTermMemories("FAMILY01")).toHaveLength(0);

    handleLongTermMemoryRequest(
      "FAMILY01",
      "请记住，我喜欢听戏曲"
    );
    handleLongTermMemoryRequest(
      "FAMILY01",
      "请记住，我喜欢早上散步"
    );
    const cleared = handleLongTermMemoryRequest(
      "FAMILY01",
      "清空所有长期记忆"
    );
    expect(cleared?.changed).toBe(true);
    expect(loadLongTermMemories("FAMILY01")).toHaveLength(0);
    clearLongTermMemories("FAMILY01");
  });

  it("never stores passwords or safety-critical health facts in chat memory", () => {
    const passwordReply = handleLongTermMemoryRequest(
      "FAMILY01",
      "请记住，我的银行卡密码是123456"
    );
    expect(passwordReply?.message).toContain("不能长期记住");

    const allergyReply = handleLongTermMemoryRequest(
      "FAMILY01",
      "请记住，我对青霉素过敏"
    );
    expect(allergyReply?.message).toContain("健康资料");
    expect(loadLongTermMemories("FAMILY01")).toHaveLength(0);
  });
});
