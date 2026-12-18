import type { AssistantResponse, RiskCheck } from "../types";
import { nowIso } from "./time";
import {
  analyzeUnavailableQuestion,
  buildUnavailableAnswerFromAnalysis
} from "./unavailableAnswer";
import {
  buildDetailedModeAnswer,
  buildQuickModeAnswer,
  buildSafetyModeAnswer,
  type AnswerMode
} from "./assistantAnswer";

export interface PublicKnowledgeSource {
  title: string;
  url: string;
}

export interface PublicKnowledgeResult {
  found: boolean;
  query: string;
  title: string;
  summary: string;
  plainText?: string;
  nextStep?: string;
  sources: PublicKnowledgeSource[];
  fetchedAt: string;
  cached: boolean;
}

function cleanVisibleText(value: string): string {
  return value.replaceAll("\u5343\u95ee", "公开资料服务");
}

export function isKnowledgeGap(response: AssistantResponse): boolean {
  return (
    !response.conversationOnly &&
    response.riskCheck.level === "unknown" &&
    (response.riskCheck.reasons?.some((reason) =>
      reason.includes("本地知识库未覆盖当前具体问题")
    ) ||
      response.riskCheck.title.includes("暂未收录") ||
      response.riskCheck.summary.includes("资料不足"))
  );
}

export async function lookupPublicKnowledge(
  query: string,
  context?: {
    age?: number;
    conditions?: string[];
    allergies?: string[];
    medicationNames?: string[];
  }
): Promise<PublicKnowledgeResult> {
  const response = await fetch("/api/knowledge/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, profile: context || {} })
  });
  if (!response.ok) throw new Error("公开资料检索暂时不可用");
  return (await response.json()) as PublicKnowledgeResult;
}

export function buildPublicKnowledgeResponse(
  result: PublicKnowledgeResult,
  context?: {
    age?: number;
    conditions?: string[];
    allergies?: string[];
    medicationNames?: string[];
    answerMode?: AnswerMode;
  }
): AssistantResponse {
  const sources = (result.sources || [])
    .filter((source) => /^https:\/\//i.test(source.url))
    .slice(0, 4);
  if (!result.found) {
    const gapContext = {
      currentMedicationNames: context?.medicationNames,
      age: context?.age,
      conditions: context?.conditions,
      allergies: context?.allergies,
      sourceChecked: "public" as const
    };
    const analysis = analyzeUnavailableQuestion(
      result.query,
      gapContext
    );
    const message = buildUnavailableAnswerFromAnalysis(
      analysis,
      context?.answerMode || "quick"
    );
    return {
      message,
      riskCheck: {
        id: `web-knowledge-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        level: "unknown",
        title: analysis.heading,
        summary: analysis.conclusion,
        nextStep: analysis.nextStep,
        reasons: [
          analysis.boundary,
          "公开资料检索没有返回足够可靠的来源",
          ...analysis.missing.slice(0, 2).map((item) => `尚缺：${item}`)
        ],
        sourceIds: ["src-no-evidence"],
        involvedMedicationIds: [],
        medicationSnapshot: [],
        createdAt: nowIso(),
        trackInRiskSummary: false
      },
      stages: [
        { id: "knowledge-gap", label: "发现本地知识缺口", status: "done" },
        { id: "public-search", label: "核对可追溯公开资料", status: "done" }
      ],
      mode: "rules",
      groundingOnly: true
    };
  }
  const riskCheck: RiskCheck = {
    id: `web-knowledge-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    level: "medium",
    title: cleanVisibleText(result.title),
    summary: cleanVisibleText(result.summary),
    nextStep:
      cleanVisibleText(
        result.nextStep ||
          "如问题涉及诊断、处方或剂量调整，请咨询医生或药师。"
      ),
    reasons: [
      result.cached
        ? "使用此前已更新的公示资料"
        : "已检索并写入动态知识库",
      `更新时间：${new Date(result.fetchedAt).toLocaleString("zh-CN")}`
    ],
    sourceIds: ["src-dynamic-public-web"],
    involvedMedicationIds: [],
    medicationSnapshot: [],
    createdAt: nowIso(),
    trackInRiskSummary: false
  };
  const sourceBlock = sources.length
    ? [
        "",
        "### 公开资料来源",
        ...sources.map((source) => `- ${cleanVisibleText(source.title)}：${source.url}`)
      ]
    : [
        "",
        "### 检索说明",
        "本次回答使用了搜索增强资料；服务未返回可点击链接，内容已标记为待专业复核。"
      ];
  const profileFactors = [
    context?.age ? `${context.age}岁` : "",
    ...(context?.conditions || []),
    ...(context?.allergies || []).map((item) => `过敏：${item}`),
    ...(context?.medicationNames || []).slice(0, 8).map((item) => `正在用药：${item}`)
  ].filter(Boolean);
  const profileLine = profileFactors.length
    ? `结合您的档案（${profileFactors.join("、")}），以下内容按老年人安全视角整理。`
    : "以下内容按老年人一般安全视角整理，未填写的年龄和慢病情况仍需补充。";
  const updateLine = result.cached
    ? "知识库中已有这一主题的动态资料，本次直接复用并更新了回答。"
    : "知识库已根据公开资料完成更新，本次回答已同步使用新增内容。";
  const sourceLines = sources.length
    ? [
        `- ${cleanVisibleText(sources[0].title)}：${sources[0].url}`,
        ...sources
          .slice(1)
          .map((source) => `- ${cleanVisibleText(source.title)}：${source.url}`)
      ]
    : ["- 本次使用了搜索增强资料，但服务未返回可点击链接。"];
  const modeMessage =
    context?.answerMode === "quick"
      ? buildQuickModeAnswer(riskCheck.summary, riskCheck.nextStep)
      : context?.answerMode === "detailed"
        ? [
            buildDetailedModeAnswer({
              heading: riskCheck.title,
              levelLabel: "中",
              conclusion: riskCheck.summary,
              reasons: [...riskCheck.reasons, profileLine],
              management: result.plainText
                ? cleanVisibleText(result.plainText)
                : updateLine,
              seekHelp: riskCheck.nextStep
            }),
            "### 公开资料来源",
            ...sourceLines
          ].join("\n\n")
        : context?.answerMode === "safety"
          ? buildSafetyModeAnswer({
              heading: riskCheck.title,
              levelLabel: "中",
              conclusion: riskCheck.summary,
              riskBoundary: `${profileLine} ${updateLine}`,
              nextStep: riskCheck.nextStep
            })
          : "";
  return {
    message:
      modeMessage ||
      [
        `## ${riskCheck.title}`,
        cleanVisibleText(result.summary),
        profileLine,
        result.plainText
          ? `### 补充说明\n${cleanVisibleText(result.plainText)}`
          : "",
        "### 下一步",
        riskCheck.nextStep,
        ...sourceBlock,
        "",
        updateLine
      ]
        .filter(Boolean)
        .join("\n\n"),
    riskCheck,
    stages: [
      { id: "knowledge-gap", label: "发现本地知识缺口", status: "done" },
      { id: "public-search", label: "检索可追溯公开资料", status: "done" },
      { id: "knowledge-update", label: "更新动态知识库", status: "done" }
    ],
    mode: "rules",
    groundingOnly: true
  };
}
