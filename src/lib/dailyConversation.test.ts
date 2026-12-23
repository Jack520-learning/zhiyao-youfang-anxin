import { describe, expect, it } from "vitest";
import {
  buildDailyConversationResponse,
  buildStandardAssistantResponse,
  canUseCompanionChat,
  hasCompanionChatIntent,
  isCasualNonMedicalQuery,
  isEmotionalDiscomfortQuery,
  isAssistantIdentityQuery,
  isContextualDailyReply,
  isDailyChatAnswerAcceptable,
  isDailyConversationQuery,
  resolveAdaptiveAnswerMode
} from "./dailyConversation";
import type { ElderProfile } from "../types";
import { answerWithRules } from "./riskEngine";

const profile: ElderProfile = {
  name: "王阿姨",
  age: 72,
  conditions: [],
  allergies: [],
  timeZone: "Asia/Shanghai",
  healthProfileCompleted: true,
  healthProfilePromptSeen: true,
  visionPreference: "large",
  voiceEnabled: true
};

describe("daily conversation", () => {
  it("answers everyday chat without returning a medical data-missing response", () => {
    const response = buildDailyConversationResponse(
      "我今天心情不太好",
      profile
    );
    expect(response.conversationOnly).toBe(true);
    expect(response.message).toContain("愿意陪您");
    expect(response.message).not.toContain("资料不足");
  });

  it("selects quick replies for daily chat", () => {
    expect(isDailyConversationQuery("陪我聊聊天吧")).toBe(true);
    expect(isDailyConversationQuery("你是谁")).toBe(true);
    expect(isDailyConversationQuery("嗯。")).toBe(true);
    expect(isAssistantIdentityQuery("你能做什么")).toBe(true);
    expect(resolveAdaptiveAnswerMode("陪我聊聊天吧", "safety")).toBe("quick");
    expect(resolveAdaptiveAnswerMode("你是谁", "detailed")).toBe("quick");
  });

  it("answers short acknowledgements naturally instead of using a fallback template", () => {
    const standard = buildStandardAssistantResponse(
      "嗯。",
      profile
    );
    expect(standard.message).toContain("嗯，我在");
    expect(standard.message).not.toContain("本地也没有保存");
    const chat = buildDailyConversationResponse(
      "嗯。",
      profile
    );
    expect(chat.message).toContain("我在听");
    expect(chat.message).not.toContain("资料不足");
  });

  it("handles laughter, sighs and casual presence checks without missing-data replies", () => {
    for (const query of [
      "哈哈哈哈哈",
      "哎呀……",
      "您在干什么？",
      "随便"
    ]) {
      expect(isCasualNonMedicalQuery(query)).toBe(true);
      expect(isDailyConversationQuery(query)).toBe(true);
      const standard = buildStandardAssistantResponse(
        query,
        profile
      );
      expect(standard.message).not.toMatch(
        /无法准确回答|缺少具体对象|资料不足/
      );
    }
    expect(
      buildStandardAssistantResponse("哈哈哈哈哈", profile)
        .message
    ).toContain("我也跟着高兴");
    expect(
      buildDailyConversationResponse("哈哈哈哈哈", profile)
        .message
    ).toContain("遇到什么开心事");
    expect(isCasualNonMedicalQuery("哈哈阿司匹林怎么吃")).toBe(
      false
    );
    expect(isCasualNonMedicalQuery("哈哈我突然头晕")).toBe(
      false
    );
    expect(isCasualNonMedicalQuery("哎呀胸闷")).toBe(false);
  });

  it("answers identity questions as natural daily chat without a warning", () => {
    const response = buildDailyConversationResponse("你是谁", profile);
    expect(response.conversationOnly).toBe(true);
    expect(response.groundingOnly).toBe(true);
    expect(response.message).toBe(
      "王阿姨，我是小智，智药有方·安心药伴的用药助手，会陪着您一起核对用药、记好提醒，也可以听您慢慢说。"
    );
    expect(response.message).not.toContain("普通问药");
    expect(response.message).not.toContain("回答方式");
    expect(response.message).not.toContain("温馨提示");
    expect(response.message).not.toContain("回答边界");
  });

  it("uses a warmer sentence style in chat mode than the normal assistant", () => {
    const chat = buildDailyConversationResponse(
      "你是谁",
      profile
    );
    const standard = buildStandardAssistantResponse(
      "你是谁",
      profile
    );
    expect(chat.message).toContain("陪着您");
    expect(chat.message).toContain("慢慢说");
    expect(standard.message).not.toContain("陪着您");
    expect(standard.message).not.toBe(chat.message);
  });

  it("rejects chat-mode assertions about whether medicines were actually taken", () => {
    expect(
      isDailyChatAnswerAcceptable(
        "李阿姨，我在这儿呢。药按时吃了，心也就踏实了。"
      )
    ).toBe(false);
    expect(
      isDailyChatAnswerAcceptable(
        "李阿姨，我在这儿呢。今天心里烦闷的话，可以慢慢说。"
      )
    ).toBe(true);
  });

  it("recognizes a clear wish to talk while chat mode is off and explains where to enable it", () => {
    expect(
      hasCompanionChatIntent("我总担心自己的健康怎么办？")
    ).toBe(true);
    const response = buildStandardAssistantResponse(
      "我总担心自己的健康怎么办？",
      profile
    );
    expect(response.message).toContain("当前未开启聊天模式");
    expect(response.message).toContain("输入框下方");
    expect(response.message).toContain("聊天模式");
    expect(response.message).toContain("连续语音对话");
    expect(response.message).not.toContain("健康用药无关");
  });

  it("recognizes natural requests such as 怎么能聊会天 and points to the real button location", () => {
    for (const query of [
      "怎么能聊会天",
      "我想和你说说话",
      "可以陪我聊一会儿吗"
    ]) {
      expect(hasCompanionChatIntent(query), query).toBe(true);
      expect(isDailyConversationQuery(query), query).toBe(true);
      const response = buildStandardAssistantResponse(query, profile);
      expect(response.message).toContain("当前未开启聊天模式");
      expect(response.message).toContain("输入框下方");
      expect(response.message).toContain("连续语音对话");
    }
  });

  it("answers capability questions directly without the unrelated-knowledge warning", () => {
    const response = buildDailyConversationResponse("你能干什么", profile);
    expect(response.message).toContain("拍照识药");
    expect(response.message).toContain("核对联合用药");
    expect(response.message).not.toContain("健康用药无关");
    expect(response.message).not.toContain("温馨提示");
  });

  it("prioritizes medication and alcohol safety over family-chat keywords", () => {
    const query = "我老伴吃头孢了，晚上亲戚聚餐，能不能喝点酒。";
    expect(isDailyConversationQuery(query)).toBe(false);
    const medicalFallback = answerWithRules(query, [], profile);
    expect(medicalFallback.message).not.toContain(
      "家里人确实很容易牵动心情"
    );
    expect(medicalFallback.message).toContain("不建议饮酒");
    expect(medicalFallback.message).toContain("头孢");
  });

  it("remembers the previous daily question when the reply is short", () => {
    const previousAssistant =
      "您最近吃饭、睡觉都还顺心吗？";
    expect(isContextualDailyReply("还行", previousAssistant)).toBe(true);
    const response = buildDailyConversationResponse(
      "还行",
      profile,
      previousAssistant
    );
    expect(response.conversationOnly).toBe(true);
    expect(response.message).toContain("吃饭和睡觉");
    expect(response.message).not.toContain("资料不足");
  });

  it("distinguishes emotional discomfort from medication-related physical symptoms", () => {
    expect(isEmotionalDiscomfortQuery("我心里不舒服怎么办")).toBe(true);
    expect(isEmotionalDiscomfortQuery("我心里不舒服，而且胸口痛")).toBe(false);
    const response = buildDailyConversationResponse(
      "我心里不舒服怎么办",
      profile
    );
    expect(response.message).toContain("愿意陪您");
    expect(response.message).not.toContain("仅凭头晕");
  });

  it("keeps the answer mode exactly as selected for medical questions", () => {
    expect(
      resolveAdaptiveAnswerMode("突然胸痛并且呼吸困难", "quick")
    ).toBe("quick");
    expect(
      resolveAdaptiveAnswerMode(
        "长期同时吃多种药，阿司匹林和其他药物一起用要注意什么",
        "safety"
      )
    ).toBe("safety");
    expect(
      resolveAdaptiveAnswerMode("这款药漏服了怎么办", "detailed")
    ).toBe("detailed");
  });

  it("allows open-ended companion chat while preserving medical safety", () => {
    expect(
      canUseCompanionChat("今天去公园看到花都开了")
    ).toBe(true);
    expect(
      canUseCompanionChat("我今天突然胸闷喘不上气")
    ).toBe(false);
    expect(
      canUseCompanionChat("这个药能不能少吃一片")
    ).toBe(false);
    const response = buildDailyConversationResponse(
      "我昨晚一直睡不着",
      profile
    );
    expect(response.conversationOnly).toBe(true);
    expect(response.message).toContain("睡不好");
  });

  it("uses normal assistant answers instead of companion chat when chat mode is off", () => {
    const identity = buildStandardAssistantResponse(
      "你是谁",
      profile
    );
    expect(identity.message).toContain("我是小智");
    expect(identity.message).toContain("用药助手");
    expect(identity.message).not.toContain("唠家常");
    expect(identity.conversationOnly).toBe(true);
    expect(identity.groundingOnly).toBe(true);

    const casual = buildStandardAssistantResponse(
      "今天去公园看到花都开了",
      profile
    );
    expect(casual.message).toContain("当前未开启聊天模式");
    expect(casual.message).not.toContain("今天经历了不少事");
  });
});
