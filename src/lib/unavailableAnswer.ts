import {
  buildDetailedModeAnswer,
  buildQuickModeAnswer,
  buildSafetyModeAnswer,
  type AnswerMode
} from "./assistantAnswer";

function unavailableCore(query: string): {
  conclusion: string;
  management: string;
} {
  const normalized = query.replace(/\s+/g, "");
  if (
    /(药|胶囊|片|颗粒|剂量|服用|同服|副作用|漏服|停药|mg|毫升)/i.test(
      normalized
    )
  ) {
    return {
      conclusion: "这个问题目前无法准确回答。",
      management:
        "请补充具体药名、规格、实际服用剂量和正在同服的药物。"
    };
  }
  if (
    /(痛|晕|咳|喘|恶心|呕吐|腹泻|发热|发烧|不舒服|心慌|胸闷|麻|肿)/.test(
      normalized
    )
  ) {
    return {
      conclusion: "这个问题目前无法准确判断。",
      management:
        "请补充症状开始时间、严重程度和正在使用的药物；出现胸痛、呼吸困难、意识异常或明显出血时请立即拨打 120。"
    };
  }
  if (
    /(病|高血压|糖尿病|心衰|房颤|肾病|肝病|哮喘|慢阻肺|痴呆|帕金森|癫痫|甲状腺|癌症)/.test(
      normalized
    )
  ) {
    return {
      conclusion: "这个问题目前无法准确回答。",
      management:
        "请补充医生确认的疾病名称、当前用药和您最想了解的具体方面。"
    };
  }
  return {
    conclusion: "这个问题目前无法准确回答。",
    management:
      "请再说明具体场景、已经发生的情况和您希望我重点回答的内容。"
  };
}

export function buildUnavailableAnswer(
  query: string,
  answerMode: AnswerMode = "quick"
): string {
  const core = unavailableCore(query);
  if (answerMode === "quick") {
    return buildQuickModeAnswer(
      core.conclusion,
      core.management,
      ""
    );
  }
  if (answerMode === "detailed") {
    return buildDetailedModeAnswer({
      heading: "当前无法准确回答的问题",
      levelLabel: "未明确",
      conclusion: core.conclusion,
      reasons: [
        "当前问题缺少足以可靠判断的药名、规格、症状背景或适用条件。",
        "在信息不足时不能替您猜测药物、剂量或诊断。"
      ],
      management: core.management,
      seekHelp:
        "如果已经服药、症状持续或情况紧急，请直接联系医生、药师或拨打 120，不要等待补充信息后再处理。"
    });
  }
  return buildSafetyModeAnswer({
    heading: "当前回答边界",
    levelLabel: "未明确",
    conclusion: core.conclusion,
    riskBoundary:
      "信息不足时不能猜测药名、剂量或诊断，也不能把未发现风险当成安全。",
    nextStep: core.management
  });
}
