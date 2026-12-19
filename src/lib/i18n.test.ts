import { afterEach, describe, expect, it } from "vitest";
import type { AssistantResponse, RiskCheck } from "../types";
import {
  CHINESE_DIALECTS,
  configureLanguage,
  dialectDisplayLabel,
  getActiveDialectDefinition,
  getBrowserSpeechLanguageTag,
  getSpeechLanguageTag,
  getSpeechRecognitionLanguageTag,
  getSpeechScenarioLabel,
  languageScenarioPromptLabel,
  listSeparator,
  tr
} from "./i18n";
import {
  formatDoseConfirmationSpeech,
  formatReminderSpeech,
  localizeFallbackResponse
} from "./localizedFallback";
import { localizeQueryForRuleAnalysis } from "./queryLanguage";

function emergencyRiskCheck(): RiskCheck {
  return {
    id: "risk-emergency",
    level: "emergency",
    title: "紧急情况",
    summary: "请立即获得急救帮助。",
    nextStep: "马上拨打 120。",
    reasons: ["识别到紧急身体状态关键词"],
    sourceIds: ["src-emergency"],
    involvedMedicationIds: ["med-1"],
    medicationSnapshot: ["氨氯地平"],
    createdAt: "2026-12-15T00:00:00.000Z"
  };
}

function emergencyResponse(): AssistantResponse {
  return {
    message: "请立即获得急救帮助。",
    riskCheck: emergencyRiskCheck(),
    stages: [],
    mode: "rules"
  };
}

afterEach(() => {
  configureLanguage("zh-CN", "mandarin", "");
});

describe("global language and dialect registry", () => {
  it("keeps all Chinese labels unchanged by default", () => {
    expect(tr("问药识药")).toBe("问药识药");
    expect(getSpeechScenarioLabel()).toBe("普通话");
    expect(listSeparator()).toBe("、");
  });

  it("covers major regional dialect families and custom dialects", () => {
    const ids = CHINESE_DIALECTS.map((dialect) => dialect.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(
      expect.arrayContaining([
        "mandarin",
        "northeastern",
        "beijing",
        "henanese",
        "shandong",
        "sichuan",
        "chongqing",
        "shaanxi",
        "shanxi",
        "hubei",
        "hunan",
        "jiangxi",
        "anhui",
        "jiangsu",
        "zhejiang",
        "shanghainese",
        "minnan",
        "fuzhou",
        "putian",
        "cantonese",
        "chaoshan",
        "hakka",
        "hainan",
        "guangxi",
        "taiwan",
        "custom"
      ])
    );
  });

  it("switches interface, speech, recognition and prompt labels together", () => {
    configureLanguage("en-US", "mandarin");
    expect(tr("问药识药")).toBe("Ask & Identify");
    expect(getSpeechLanguageTag()).toBe("en-US");
    expect(getBrowserSpeechLanguageTag()).toBe("en-US");
    expect(getSpeechRecognitionLanguageTag()).toBe("en-US");
    expect(languageScenarioPromptLabel()).toBe("English");
    expect(listSeparator()).toBe(", ");
    expect(
      dialectDisplayLabel(
        CHINESE_DIALECTS.find((dialect) => dialect.id === "sichuan")!
      )
    ).toBe("Sichuanese");

    configureLanguage("ko-KR", "mandarin");
    expect(tr("问药识药")).toBe("약 문의·식별");
    expect(getSpeechLanguageTag()).toBe("ko-KR");
    expect(languageScenarioPromptLabel()).toBe("Korean");
  });

  it("keeps a selected dialect for recognition, prompts and display", () => {
    configureLanguage("zh-CN", "sichuan");
    expect(getSpeechScenarioLabel()).toBe("四川话");
    expect(getActiveDialectDefinition().serverHint).toBe("Sichuanese");
    expect(languageScenarioPromptLabel()).toBe("Sichuanese");

    configureLanguage("zh-CN", "cantonese");
    expect(getSpeechLanguageTag()).toBe("zh-HK");
    expect(getBrowserSpeechLanguageTag()).toBe("zh-HK");
    expect(getSpeechRecognitionLanguageTag()).toBe("zh-HK");

    configureLanguage("zh-CN", "custom", "  温州话  ");
    expect(getSpeechScenarioLabel()).toBe("温州话");
    expect(languageScenarioPromptLabel()).toBe("温州话");
  });
});

describe("localized safety fallback", () => {
  const response = emergencyResponse();
  const options = {
    query: "胸痛，喘不上气",
    medications: [],
    generalKnowledge: false,
    dailyConversation: false
  };

  it("uses English for emergency fallback and preserves safety fields", () => {
    configureLanguage("en-US", "mandarin");
    const localized = localizeFallbackResponse(response, options);
    expect(localized.message).toContain("Call 120");
    expect(localized.message).not.toMatch(/\p{Script=Han}/u);
    expect(localized.riskCheck.level).toBe("emergency");
    expect(localized.riskCheck.sourceIds).toEqual(["src-emergency"]);
    expect(localized.riskCheck.title).toBe("Emergency: Get Help Now");
  });

  it("uses Korean for missed-dose fallback", () => {
    configureLanguage("ko-KR", "mandarin");
    const localized = localizeFallbackResponse(
      {
        ...response,
        riskCheck: {
          ...response.riskCheck,
          level: "unknown",
          title: "漏服处理",
          summary: "不要自行补双倍"
        }
      },
      {
        ...options,
        query: "약을 잊었는데 지금 먹어도 되나요?"
      }
    );
    expect(localized.message).toContain("두 배로 먹지 마세요");
    expect(localized.riskCheck.title).toBe("정보 부족");
  });

  it("keeps third-party private health records separated in English and Korean", () => {
    configureLanguage("en-US", "mandarin");
    const english = localizeFallbackResponse(
      {
        ...response,
        riskCheck: {
          ...response.riskCheck,
          level: "unknown",
          title: "老伴的独立用药记录不能代查"
        }
      },
      {
        ...options,
        query: "Has my wife taken her medicine today?",
        subject: {
          kind: "other",
          label: "wife",
          hasSelfReference: false,
          hasOtherReference: true
        }
      }
    );
    expect(english.message).toContain("your wife");
    expect(english.message).toContain("cannot check");
    expect(english.message).not.toMatch(/\p{Script=Han}/u);

    configureLanguage("ko-KR", "mandarin");
    const korean = localizeFallbackResponse(
      {
        ...response,
        riskCheck: {
          ...response.riskCheck,
          level: "medium",
          title: "老伴的饮酒问题"
        }
      },
      {
        ...options,
        query: "제 아내가 술을 마셔도 되나요?",
        subject: {
          kind: "other",
          label: "아내",
          hasSelfReference: false,
          hasOtherReference: true
        }
      }
    );
    expect(korean.message).toContain("아내");
    expect(korean.message).toContain("건강 정보를 적용하지 않았습니다");
    expect(korean.message).not.toMatch(/\p{Script=Han}/u);
  });

  it("uses the selected Chinese dialect for local spoken safety fallback", () => {
    configureLanguage("zh-CN", "sichuan");
    const localized = localizeFallbackResponse(response, options);
    expect(localized.message).toContain("莫耽搁");
    expect(localized.message).toContain("120");
    expect(localized.riskCheck.level).toBe("emergency");

    configureLanguage("zh-CN", "cantonese");
    expect(formatReminderSpeech("氨氯地平", "1片", "饭后")).toContain(
      "够钟食药啦"
    );
    expect(formatDoseConfirmationSpeech("氨氯地平", "taken")).toContain(
      "食咗"
    );
  });

  it("formats reminder and confirmation speech for English and Korean", () => {
    configureLanguage("en-US", "mandarin");
    expect(formatReminderSpeech("amlodipine", "1 tablet", "after meals")).toContain(
      "It's time to take your medicine"
    );
    configureLanguage("ko-KR", "mandarin");
    expect(formatReminderSpeech("암로디핀", "1정", "식후")).toContain(
      "약 먹을 시간입니다"
    );
  });
});

describe("localized wake instructions", () => {
  it("uses English and Korean transliterations instead of leaking Chinese into the interface", () => {
    configureLanguage("en-US", "mandarin");
    const english = tr(
      "在登录页说“小智小智”即可唤醒，确认姓名或称呼后，后台实时匹配账号并自动填入，密码默认隐藏"
    );
    expect(english).toContain("Xiaozhi, Xiaozhi");
    expect(english).not.toMatch(/\p{Script=Han}/u);

    configureLanguage("ko-KR", "mandarin");
    const korean = tr(
      "在登录页说“小智小智”即可唤醒，确认姓名或称呼后，后台实时匹配账号并自动填入，密码默认隐藏"
    );
    expect(korean).toContain("샤오즈샤오즈");
    expect(korean).not.toMatch(/\p{Script=Han}/u);

    configureLanguage("en-US", "mandarin");
    expect(
      tr("语音输入设置")
    ).toBe("Voice Input Settings");
    expect(
      tr(
        "好的，已把方言切换到{dialect}。之后的中文回答和朗读会使用这个方言。",
        { dialect: "Sichuanese" }
      )
    ).toContain("Sichuanese");
    expect(
      tr("语音输入设置")
    ).not.toMatch(/\p{Script=Han}/u);

    configureLanguage("ko-KR", "mandarin");
    expect(
      tr("语音输入设置")
    ).toBe("음성 입력 설정");
    expect(
      tr("语音输入设置")
    ).not.toMatch(/\p{Script=Han}/u);
  });
});

describe("multilingual rule analysis", () => {
  it("maps English safety intents and common drug names", () => {
    const normalized = localizeQueryForRuleAnalysis(
      "I forgot to take warfarin. Can I take it with aspirin?",
      "en-US"
    );
    expect(normalized).toContain("漏服");
    expect(normalized).toContain("华法林");
    expect(normalized).toContain("阿司匹林");
    expect(normalized).toContain("一起吃");
    expect(
      localizeQueryForRuleAnalysis(
        "Can my wife drink alcohol?",
        "en-US"
      )
    ).toContain("喝酒");
  });

  it("maps Korean symptom and dose questions", () => {
    const symptom = localizeQueryForRuleAnalysis(
      "어지럽고 메스꺼워요",
      "ko-KR"
    );
    expect(symptom).toContain("头晕");
    expect(symptom).toContain("恶心");
    const dose = localizeQueryForRuleAnalysis(
      "암로디핀은 어떻게 먹나요?",
      "ko-KR"
    );
    expect(dose).toContain("氨氯地平");
    expect(dose).toContain("怎么吃");
    expect(
      localizeQueryForRuleAnalysis(
        "제 아내가 술을 마셔도 되나요?",
        "ko-KR"
      )
    ).toContain("喝酒");
  });
});
