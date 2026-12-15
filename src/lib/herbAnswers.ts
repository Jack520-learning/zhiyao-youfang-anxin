import type { HerbEntry } from "../catalog/herbs";
import type {
  AssistantResponse,
  ElderProfile,
  Medication
} from "../types";
import {
  buildDetailedModeAnswer,
  buildQuickModeAnswer,
  buildSafetyModeAnswer,
  type AnswerMode
} from "./assistantAnswer";
import { nowIso } from "./time";

export type HerbAnswerContext = Pick<
  HerbEntry,
  | "aliases"
  | "nature"
  | "flavor"
  | "meridians"
  | "functions"
  | "traditionalUse"
  | "safety"
  | "identification"
>;

interface HerbAnswerContent {
  subject: string;
  conclusion: string;
  reasons: string[];
  management: string;
  riskBoundary: string;
  seekHelp: string;
}

function composeHerbAnswer(
  mode: AnswerMode,
  content: HerbAnswerContent
): string {
  if (mode === "quick") {
    return buildQuickModeAnswer(content.conclusion, content.management);
  }
  if (mode === "detailed") {
    return buildDetailedModeAnswer({
      heading: content.subject,
      conclusion: content.conclusion,
      reasons: content.reasons,
      management: content.management,
      seekHelp: content.seekHelp
    });
  }
  return buildSafetyModeAnswer({
    heading: `${content.subject}安全提醒`,
    conclusion: content.conclusion,
    riskBoundary: content.riskBoundary,
    nextStep: content.management
  });
}

export function answerHerbQuestion(
  herbName: string,
  question: string,
  hasHighRiskMedication: boolean,
  herb?: HerbAnswerContext,
  answerMode: AnswerMode = "safety"
): string {
  const normalized = question.trim();
  if (!normalized) return "";
  if (/成分|有效成分|含什么|化学组成/.test(normalized)) {
    return composeHerbAnswer(answerMode, {
      subject: herbName,
      conclusion: `当前药材资料主要收录${herbName}的性味、归经、传统功用、辨识和安全提醒，没有足够可靠数据列出完整化学成分。`,
      reasons: [
        `当前药材条目只提供传统功用：${herb?.functions.join("、") || "需结合具体品种和炮制方法理解"}。`,
        "现有资料没有可核验的化学成分、含量或质量标准数据。"
      ],
      management:
        "如需核对化学成分、质量标准或含量，请以《中国药典》、正式饮片包装和中药师审核结果为准，不要凭网传成分表自行使用。",
      riskBoundary:
        "资料未列出完整化学成分，不代表可以随意长期服用或自行加量。",
      seekHelp:
        "需要确认成分、含量或质量标准时，请咨询中药师；不要凭网传成分表自行使用。"
    });
  }
  if (/是什么|功效|作用|有什么用|治什么|传统功用/.test(normalized)) {
    return composeHerbAnswer(answerMode, {
      subject: herbName,
      conclusion: `${herbName}${herb ? `性${herb.nature}、味${herb.flavor}，归${herb.meridians.join("、")}经` : ""}，传统功用为${herb?.functions.join("、") || "需查看当前药材条目"}。`,
      reasons: [
        `已匹配药材条目：${herbName}。`,
        herb?.traditionalUse ||
          "这些资料用于传统知识参考，不能替代诊断或处方。"
      ],
      management:
        "是否适合您需要结合体质、症状、炮制方法和正在使用的药物，由中医师或药师判断。",
      riskBoundary: `传统功用不能替代医生对具体疾病的诊断和治疗。${herb?.safety[0] || "使用前应先核对是否适合自己。"}`,
      seekHelp:
        "准备长期服用、与其他药同用或用于具体疾病时，请咨询中医师或药师。"
    });
  }
  if (/辨识|怎么认|长什么样|外观|别名/.test(normalized)) {
    return composeHerbAnswer(answerMode, {
      subject: `${herbName}辨识`,
      conclusion: `辨识${herbName}不能只看颜色或单一特征，需要结合形态、气味、质地和来源。`,
      reasons: [
        `辨识要点：${herb?.identification.join("；") || "请查看当前药材条目的辨识说明"}。`,
        `别名参考：${herb?.aliases.join("、") || "暂无别名资料"}。`
      ],
      management:
        "不确定品种时不要食用；饮片应保留正规包装并让药师核对。",
      riskBoundary:
        "只凭图片、颜色或网传名称不能确认品种，误认后食用可能带来风险。",
      seekHelp:
        "无法确认品种、饮片来源或包装信息时，请让中药师核对后再使用。"
    });
  }
  if (/禁忌|副作用|安全|不能吃|哪些人不能|注意什么/.test(normalized)) {
    return composeHerbAnswer(answerMode, {
      subject: `${herbName}安全提醒`,
      conclusion: `${herbName}不是人人都适合，也不能因为属于传统药材就认为没有风险。`,
      reasons: [
        `安全提醒：${herb?.safety.join("；") || "使用前需要专业评估"}。`,
        hasHighRiskMedication
          ? "您当前有需要重点关注的处方药，合用前必须核对出血或慢病风险。"
          : "同时使用西药、慢病用药或保健品时，需要核对是否存在合用风险。"
      ],
      management: hasHighRiskMedication
        ? "您当前有需要重点关注的处方药，使用前必须让医生或药师核对，不要自行叠加。"
        : "同时使用西药、慢病用药或保健品时，应先让医生或药师核对。",
      riskBoundary: `未经医生或药师核对，不要自行叠加、加量或长期服用；${herb?.safety[0] || "出现不适应立即停用并就医。"}`,
      seekHelp:
        "出现严重不适、出血、呼吸困难或意识异常时立即就医；准备合用西药或慢病药前，请先咨询医生或药师。"
    });
  }
  if (/多少钱|价格|价钱|哪里买|购买|最便宜/.test(normalized)) {
    return composeHerbAnswer(answerMode, {
      subject: `${herbName}价格与购买`,
      conclusion:
        "目前没有可靠的中药材实时价格数据，不能自动判断哪里购买最便宜。",
      reasons: [
        "药材价格会随产地、等级、炮制方法和销售渠道变化，当前资料无法核实实时价格。"
      ],
      management:
        "请到正规医疗机构药房或正规药店核对品种、产地和规格。",
      riskBoundary:
        "不要因价格便宜购买来源不明、没有正规包装或无法确认品种的药材。",
      seekHelp:
        "无法确认来源、规格或炮制方法时，请让中药师核对后再购买。"
    });
  }
  if (/量|几克|吃多少|喝多少|剂量/.test(normalized)) {
    return composeHerbAnswer(answerMode, {
      subject: `${herbName}用量`,
      conclusion: `不能仅凭“${herbName}”名称给您推荐自行用量。`,
      reasons: [
        "中药用量需要结合品种、炮制方法、年龄、体重、肝肾功能、疾病和正在服用的药物。"
      ],
      management:
        "请让中医师或药师根据具体情况开具和核对，不要按短视频或网传配方自行加量。",
      riskBoundary:
        "自行加量、长期服用或把药材替代处方药都可能延误治疗或增加不良反应。",
      seekHelp:
        "需要确定用量、疗程或是否适合您时，请咨询中医师或药师；出现严重不适应立即就医。"
    });
  }
  if (/一起吃|同服|相互作用|西药|能不能配/.test(normalized)) {
    return composeHerbAnswer(answerMode, {
      subject: `${herbName}中西药同用`,
      conclusion: hasHighRiskMedication
        ? "您当前使用了需要重点关注出血或慢病风险的处方药，不能自行把中药叠加进去。"
        : "当前知识库不足以判断这组中西药组合是否安全。",
      reasons: [
        "药材成分复杂，保健品、饮片和中成药的规格也可能不同。",
        hasHighRiskMedication
          ? "当前用药包含需要重点关注出血或慢病风险的处方药。"
          : "现有资料没有覆盖这组中西药组合的全部相互作用。"
      ],
      management:
        "把药材实物、包装和全部西药清单交给医生或药师核对，不要自行同时加用。",
      riskBoundary:
        "资料不足或存在高风险用药时，不能把“暂时没不舒服”当成可以同服的依据。",
      seekHelp:
        "同服前请咨询医生或药师；如出现出血、严重头晕或呼吸困难，立即就医。"
    });
  }
  return composeHerbAnswer(answerMode, {
    subject: herbName,
    conclusion: `使用${herbName}前，应先核对它的传统功用、安全提醒和辨识要点。`,
    reasons: [
      "当前问题没有指明更具体的用途，不能仅凭症状替您确定体质或推荐用法。"
    ],
    management:
      "不要用单一症状自行确定体质，也不要把它替代处方药。",
    riskBoundary:
      "中药材也可能与慢病药、处方药或保健品发生相互作用。",
    seekHelp:
      "需要个体化建议时，请让中医师或药师查看实物后再判断。"
  });
}

export function buildHerbChatResponse(
  herb: HerbEntry,
  query: string,
  medications: Medication[],
  _profile: ElderProfile,
  answerMode: AnswerMode = "safety"
): AssistantResponse {
  const activeMedications = medications.filter(
    (medication) => medication.status === "active"
  );
  const highRiskMedication = activeMedications.some((medication) =>
    /华法林|阿司匹林|氯吡格雷|胰岛素/.test(
      `${medication.name}${medication.genericName}`
    )
  );
  const answer = answerHerbQuestion(
    herb.name,
    query,
    highRiskMedication,
    herb,
    answerMode
  );
  const interactionQuery = /一起吃|同服|相互作用|西药|能不能配/.test(query);
  const level =
    interactionQuery && highRiskMedication ? "medium" : "unknown";
  const nextStep =
    interactionQuery && highRiskMedication
      ? "不要自行同服。请携带药材实物和全部处方药，让医生或药师评估。"
      : "涉及体质、剂量和中西药同用时，请咨询中医师或药师。";
  return {
    message: answer,
    riskCheck: {
      id: `herb-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      level,
      title: `${herb.name}中药材资料`,
      summary: answer,
      nextStep,
      reasons: [
        `已匹配中药材条目：${herb.name}`,
        "回答仅使用当前本草资料和安全边界"
      ],
      sourceIds: ["src-herb-catalog"],
      involvedMedicationIds: activeMedications.map(
        (medication) => medication.id
      ),
      medicationSnapshot: activeMedications.map(
        (medication) => medication.name
      ),
      createdAt: nowIso(),
      trackInRiskSummary: false
    },
    stages: [
      { id: "herb-match", label: `匹配中药材：${herb.name}`, status: "done" },
      { id: "herb-question", label: "识别当前问题的资料字段", status: "done" },
      { id: "herb-safety", label: "核对安全边界与当前用药", status: "done" }
    ],
    mode: "rules",
    conversationOnly: true
  };
}
