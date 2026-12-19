import { describe, expect, it } from "vitest";
import {
  buildContextualQuestion,
  buildDialogueState,
  buildRecentConversationQuestion,
  shouldUseConversationContext
} from "./conversationMemory";

describe("conversation memory", () => {
  it("recognizes short follow-up questions that depend on prior context", () => {
    expect(shouldUseConversationContext("那漏服呢")).toBe(true);
    expect(shouldUseConversationContext("这个药可以停吗")).toBe(true);
    expect(shouldUseConversationContext("华法林漏服怎么办")).toBe(false);
    expect(
      shouldUseConversationContext("如果漏服时间比较久，应该联系谁？")
    ).toBe(true);
    expect(shouldUseConversationContext("下一次服药提醒怎么设置？")).toBe(
      true
    );
    expect(shouldUseConversationContext("现在能喝酒吗？")).toBe(true);
    expect(
      shouldUseConversationContext("现在现在能喝酒吗？")
    ).toBe(true);
    expect(
      shouldUseConversationContext("高血压能喝酒吗？")
    ).toBe(false);
    expect(
      shouldUseConversationContext("我老伴能喝酒吗？")
    ).toBe(false);
    expect(
      shouldUseConversationContext("今天天气怎么样？")
    ).toBe(false);
    expect(
      shouldUseConversationContext("怎么核对我现在吃的药？")
    ).toBe(false);
    expect(
      shouldUseConversationContext(
        "核对我现在吃的药有没有重复成分或相互作用"
      )
    ).toBe(false);
  });

  it("adds the previous medical question without replacing the new one", () => {
    expect(
      buildContextualQuestion("那漏服呢", "华法林和阿司匹林能一起吃吗")
    ).toBe(
      "上一轮问题：华法林和阿司匹林能一起吃吗\n这一轮接着问：那漏服呢"
    );
  });

  it("uses the active medicine and recent questions to resolve follow-ups", () => {
    expect(
      buildRecentConversationQuestion({
        query: "如果漏服时间比较久，应该联系谁？",
        medicineName: "硝酸甘油片",
        recentMessages: [
          {
            role: "user",
            content: "我拍了一张药盒照片"
          },
          {
            role: "assistant",
            content: "已识别硝酸甘油片"
          }
        ]
      })
    ).toBe(
      "硝酸甘油片 如果漏服时间比较久，应该联系谁？"
    );
  });

  it("does not let an older topic override the current herb question", () => {
    expect(
      buildRecentConversationQuestion({
        query: "这种中药材和我现在吃的西药有冲突吗？",
        medicineName: "蒲公英",
        recentMessages: [
          {
            role: "user",
            content: "蒲公英的传统功用是什么？"
          }
        ]
      })
    ).toBe("蒲公英 这种中药材和我现在吃的西药有冲突吗？");
  });

  it("carries the previous medicine topic into an alcohol follow-up", () => {
    const contextual = buildRecentConversationQuestion({
      query: "现在现在能喝酒吗？",
      recentMessages: [
        {
          role: "user",
          content: "我现在在吃阿司匹林"
        },
        {
          role: "assistant",
          content: "请继续按处方服用。"
        }
      ]
    });
    expect(contextual).toContain(
      "上一轮问题：我现在在吃阿司匹林"
    );
    expect(contextual).toContain(
      "这一轮接着问：现在能喝酒吗？"
    );
  });

  it("builds a structured state for subject, medicine and the previous conclusion", () => {
    const state = buildDialogueState({
      query: "那能喝酒吗？",
      currentMedicationNames: ["阿司匹林肠溶片", "氨氯地平片"],
      recentMessages: [
        {
          role: "user",
          content: "我老伴现在在吃阿司匹林"
        },
        {
          role: "assistant",
          content: "请核对阿司匹林肠溶片的具体剂量。"
        }
      ]
    });
    expect(state).toMatchObject({
      subject: "other",
      subjectLabel: "老伴",
      followUp: true
    });
    expect(state.activeMedicineNames).toContain(
      "阿司匹林肠溶片"
    );
    expect(state.lastAssistantConclusion).toContain(
      "请核对阿司匹林肠溶片"
    );
  });

  it("restores a recent topic even after older chat messages are trimmed", () => {
    const state = buildDialogueState({
      query: "那能喝酒吗？",
      topicState: {
        subject: "other",
        subjectLabel: "老伴",
        medicineNames: ["阿司匹林肠溶片"],
        lastUserQuestion: "我老伴现在在吃阿司匹林",
        lastAssistantConclusion: "需要按老伴自己的处方核对。",
        updatedAt: new Date().toISOString()
      }
    });
    expect(state).toMatchObject({
      subject: "other",
      subjectLabel: "老伴",
      followUp: true
    });
    expect(state.activeMedicineNames).toContain(
      "阿司匹林肠溶片"
    );
  });

  it("uses every active medicine for a current-list question", () => {
    const state = buildDialogueState({
      query: "现有用药有不能一起吃的吗",
      currentMedicationNames: [
        "苯磺酸氨氯地平片",
        "阿托伐他汀钙片"
      ],
      includeAllCurrentMedications: true
    });
    expect(state.activeMedicineNames).toEqual([
      "苯磺酸氨氯地平片",
      "阿托伐他汀钙片"
    ]);
  });

  it("does not carry an old family topic into an independent question", () => {
    const state = buildDialogueState({
      query: "今天天气怎么样？",
      topicState: {
        subject: "other",
        subjectLabel: "老伴",
        medicineNames: ["阿司匹林肠溶片"],
        lastUserQuestion: "我老伴现在在吃阿司匹林",
        lastAssistantConclusion: "请按处方核对。",
        updatedAt: new Date().toISOString()
      }
    });
    expect(state.subject).toBe("unknown");
    expect(state.activeMedicineNames).toEqual([]);
    expect(state.followUp).toBe(false);
  });

  it("ignores a stale topic after the safety memory window", () => {
    const state = buildDialogueState({
      query: "那能喝酒吗？",
      topicState: {
        subject: "other",
        subjectLabel: "老伴",
        medicineNames: ["阿司匹林肠溶片"],
        lastUserQuestion: "我老伴现在在吃阿司匹林",
        lastAssistantConclusion: "请按处方核对。",
        updatedAt: new Date(
          Date.now() - 31 * 60 * 1000
        ).toISOString()
      }
    });
    expect(state.subject).toBe("unknown");
    expect(state.activeMedicineNames).toEqual([]);
  });
});
