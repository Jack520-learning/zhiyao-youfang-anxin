import type { AssistantResponse } from "../types";
import { findBestMedicine } from "../catalog/retrieval";
import { herbs } from "../catalog/herbs";
import {
  hasMedicationTopicIntent,
  isDailyConversationQuery
} from "./dailyConversation";
import { nowIso } from "./time";
import {
  addGeneralKnowledgeNotice,
  GENERAL_KNOWLEDGE_NOTICE
} from "./generalNotice";
import {
  analyzeUnavailableQuestion,
  buildUnavailableAnswerFromAnalysis
} from "./unavailableAnswer";

const medicalTerms =
  /(药|胶囊|片剂|分散片|缓释片|控释片|肠溶片|泡腾片|咀嚼片|含片|滴丸|口服液|糖浆|混悬液|喷雾剂|乳膏|软膏|贴剂|注射剂|针剂|颗粒|剂量|用量|服用|服药|吃药|用药|漏服|补服|停药|换药|同服|相互作用|副作用|不良反应|每次.*吃多少|一次吃多少|吃几片|吃几粒|一天吃几次|每天吃几次|每日.*次|每天.*次|怎么吃|怎么服用|怎么用药|(?:分散片|缓释片|控释片|肠溶片|泡腾片|咀嚼片|含片|薄膜衣片|糖衣片|胶囊|颗粒|口服液|糖浆|混悬液|软膏|乳膏|贴剂|喷雾剂|栓剂|滴丸|丸剂).{0,8}(?:吃多少|吃几片|吃几粒|吃几次|怎么吃|怎么用|什么时候吃|饭前|饭后|用量|剂量)|喝酒|饮酒|酒精|病|高血压|糖尿病|心衰|房颤|肾病|肝病|哮喘|慢阻肺|痴呆|帕金森|癫痫|甲状腺|癌症|痛|晕|咳|喘|恶心|呕吐|腹泻|发热|发烧|不舒服|心慌|胸闷|过敏|医生|药师|医院|保健|中药|草本|饮食|忌口|空腹|饭前|饭后)/i;

export { GENERAL_KNOWLEDGE_NOTICE };

export function isGeneralKnowledgeQuestion(
  query: string,
  hasExplicitSkill = false
): boolean {
  if (hasExplicitSkill) return false;
  const normalized = query.trim().replace(/\s+/g, "");
  const mentionsKnownHerb = herbs.some((herb) =>
    [herb.name, ...herb.aliases].some((term) =>
      normalized.includes(term.replace(/\s+/g, ""))
    )
  );
  if (
    normalized.length < 3 ||
    hasMedicationTopicIntent(query) ||
    medicalTerms.test(normalized) ||
    (findBestMedicine(query)?.score || 0) >= 0.65 ||
    mentionsKnownHerb ||
    isDailyConversationQuery(query) ||
    /(页面|网页|网站).*(功能|能做什么|能干什么|怎么用|有什么)/.test(
      normalized
    ) ||
    /(你能做什么|你能干什么|所有功能|全部功能)/.test(normalized)
  ) {
    return false;
  }
  return /(是什么|为什么|怎么|多少|区别|原理|意思|谁|哪里|什么时候|介绍|解释|计算|换算|可以.*[吗么]|能不能|能.*[吗么]|会不会|会.*[吗么]|是不是|是否|有没有|有什么|有哪些|如何|还是|等于几|\d+\s*[+\-*/]\s*\d+)/.test(
    normalized
  );
}

export function withGeneralKnowledgeNotice(text: string): string {
  return addGeneralKnowledgeNotice(text);
}

export function isHealthAdjacentQuestion(query: string): boolean {
  const normalized = query
    .toLowerCase()
    .replace(/\s+/g, "");
  return /(睡眠|睡得好|睡不着|饮食|吃饭|空腹|喝茶|咖啡|喝水|运动|锻炼|减肥|体重|吸烟|戒烟|喝酒|饮酒|老人|孩子|孕妇|健康|身体|保健|养生|情绪|心情)/.test(
    normalized
  ) ||
    /(sleep|diet|food|coffee|tea|exercise|weight|smok|alcohol|pregnan|elder|health|wellbeing)/.test(
      normalized
    ) ||
    /(수면|잠|음식|커피|차|운동|체중|흡연|술|건강|임신|노인)/.test(
      normalized
    );
}

export function buildGeneralKnowledgeResponse(
  query: string,
  answerMode: "quick" | "safety" | "detailed" = "quick"
): AssistantResponse {
  const analysis = analyzeUnavailableQuestion(query, {
    domainHint: "general"
  });
  const message = buildUnavailableAnswerFromAnalysis(
    analysis,
    answerMode
  );
  return {
    message,
    riskCheck: {
      id: `general-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      level: "low",
      title: analysis.heading,
      summary: analysis.conclusion,
      nextStep: analysis.nextStep,
      reasons: [
        analysis.boundary,
        "当前本地没有可直接引用的一般知识资料"
      ],
      sourceIds: ["src-chat"],
      involvedMedicationIds: [],
      medicationSnapshot: [],
      createdAt: nowIso(),
      trackInRiskSummary: false
    },
    stages: [
      { id: "general-intent", label: "识别为一般常识问题", status: "done" },
      { id: "general-answer", label: "组织常识性回答", status: "done" }
    ],
    mode: "rules",
    conversationOnly: true
  };
}
