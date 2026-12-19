import { answerFromDrugCatalog } from "../catalog/chatBridge";
import { herbs } from "../catalog/herbs";
import { medicines } from "../catalog/medicines";
import {
  reconcileMedicationList,
  type ReconciliationResult
} from "../catalog/multiDrug";
import { findBestMedicine } from "../catalog/retrieval";
import { supplements } from "../catalog/supplements";
import type {
  AssistantResponse,
  ElderProfile,
  Medication,
  RiskLevel,
  RiskCheck
} from "../types";
import { createId } from "./ids";
import type { AnswerMode } from "./riskEngine";
import { nowIso } from "./time";
import {
  buildDetailedModeAnswer,
  buildQuickModeAnswer,
  buildSafetyModeAnswer
} from "./assistantAnswer";

export type ChatSkill = "photo" | "catalog" | "herbs" | "multi-drug";

interface SkillContext {
  profile: ElderProfile;
  medications: Medication[];
  currentMedicationNames: string[];
  answerMode: AnswerMode;
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s，。,.、:：;；()（）/?？!！-]/g, "");
}

/**
 * 能力提示、接问提示中的“核对当前用药/判断冲突”应当直接调用真实的多药对账，
 * 而不是落进普通问答后返回“无法准确回答”。
 */
export function shouldUseMultiDrugReviewAutomatically(
  query: string
): boolean {
  const normalized = normalize(query);
  if (!normalized) return false;
  const medication =
    /(药|medicine|medication|drug|약)/.test(normalized);
  const review =
    /(核对|检查|判断|查看|对账|review|check|view|확인|보기)/.test(
      normalized
    );
  const interaction =
    /(重复成分|同类药|联合用药|相互作用|冲突|duplicate|interaction|conflict|중복|상호작용|충돌)/.test(
      normalized
    );
  const currentMedication =
    /(我现在.{0,4}药|当前用药|当前.{0,4}药|正在.{0,4}药|这些药|这几种药|我的药|mycurrentmedicines|medicinesitakenow|currentmedications?|지금먹는약|현재복용약|이약들)/.test(
      normalized
    );
  return (
    medication &&
    ((review && interaction) ||
      (currentMedication && (review || interaction)))
  );
}

function unique(values: string[]): string[] {
  return values
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value, index, list) => list.indexOf(value) === index);
}

function mentionedCatalogNames(query: string): string[] {
  const normalizedQuery = normalize(query);
  const referredMedicines = medicines
    .map((medicine) => ({
      label: medicine.displayName,
      matchLength: Math.max(
        ...[medicine.displayName, medicine.activeIngredient, ...medicine.aliases]
          .map(normalize)
          .filter((term) => term.length >= 2)
          .filter((term) => normalizedQuery.includes(term))
          .map((term) => term.length),
        0
      )
    }))
    .filter((item) => item.matchLength > 0)
    .sort((left, right) => right.matchLength - left.matchLength)
    .map((item) => item.label);
  const referredHerbs = herbs
    .filter((herb) =>
      [herb.name, ...herb.aliases]
        .map(normalize)
        .some((term) => term.length >= 2 && normalizedQuery.includes(term))
    )
    .map((herb) => herb.name);
  const referredSupplements = supplements
    .filter((supplement) =>
      [supplement.name, ...supplement.aliases]
        .map(normalize)
        .some((term) => term.length >= 2 && normalizedQuery.includes(term))
    )
    .map((supplement) => supplement.name);
  return unique([
    ...referredMedicines.slice(0, 8),
    ...referredHerbs.slice(0, 6),
    ...referredSupplements.slice(0, 4)
  ]);
}

function riskLevelForReconciliation(result: ReconciliationResult): RiskLevel {
  if (result.warnings.some((warning) => warning.level === "high")) return "high";
  if (
    result.warnings.some((warning) => warning.level === "medium") ||
    result.unresolved.length
  ) {
    return "medium";
  }
  return "low";
}

function riskLabel(level: RiskLevel): string {
  return level === "high"
    ? "高"
    : level === "medium"
      ? "中"
      : level === "low"
        ? "低"
        : "未明确";
}

function buildMultiDrugMessage(
  result: ReconciliationResult,
  names: string[],
  answerMode: AnswerMode
): string {
  const level = riskLevelForReconciliation(result);
  const warningLines = result.warnings.map(
    (warning) => `${warning.title}：${warning.detail} ${warning.action}`
  );
  const spacingLines = result.spacing;
  const unresolvedLine = result.unresolved.length
    ? `以下名称尚未匹配到可靠成分资料，不能据此判断安全：${result.unresolved.join("、")}。`
    : "";
  const firstWarning = result.warnings[0];
  const conclusion = firstWarning
    ? `${firstWarning.title}。${firstWarning.action}`
    : result.unresolved.length
      ? `有 ${result.unresolved.length} 个名称未能可靠匹配，暂时不能完成全部对账。`
      : `当前资料中未发现重复成分或已知相互作用，但仍需以完整包装和医生或药师核对为准。`;
  const action =
    firstWarning?.action ||
    (result.warnings.length
      ? "不要自行同时加用、停用或调整任何药物，请让医生或药师统一核对。"
      : "继续按现有处方使用，并把所有药盒、中药和保健品交给医生或药师统一核对。");

  if (answerMode === "quick") {
    return buildQuickModeAnswer(
      `当前用药已核对 ${names.length} 项，${conclusion}`,
      action
    );
  }

  if (answerMode === "detailed") {
    return buildDetailedModeAnswer({
      heading: "当前用药安全核对",
      levelLabel: riskLabel(level),
      conclusion,
      reasons: [
        `本次逐项核对 ${names.length} 项：${names.join("、")}。`,
        ...(warningLines.length
          ? warningLines
          : ["当前知识库中未发现重复成分、同类药重复或已知直接相互作用。"]),
        ...(unresolvedLine ? [unresolvedLine] : [])
      ],
      management: [
        ...spacingLines,
        action,
        "以上核对只依据当前知识库和您提供的名称，未匹配项不会被猜测成安全。"
      ].join("\n"),
      seekHelp:
        "新增、停用或调整任何药物前，请先让医生或药师核对；若出现出血、严重头晕、胸闷或呼吸困难，请及时就医。"
    });
  }

  const riskBoundary = [
    warningLines[0],
    unresolvedLine,
    spacingLines[0]
  ]
    .filter(Boolean)
    .join(" ") ||
    "当前资料未命中已知冲突，但不代表绝对安全；新增或调整药物前仍需医生或药师核对。";
  return buildSafetyModeAnswer({
    heading: "当前用药安全核对结果",
    levelLabel: riskLabel(level),
    conclusion: `已逐项核对 ${names.length} 项：${names.join("、")}。${conclusion}`,
    riskBoundary,
    nextStep: action
  });
}

function buildMultiDrugResponse(
  query: string,
  context: SkillContext
): AssistantResponse {
  const names = unique([
    ...context.currentMedicationNames,
    ...mentionedCatalogNames(query)
  ]);
  const result = reconcileMedicationList(names);
  const level = names.length < 2 ? "unknown" : riskLevelForReconciliation(result);
  const title =
    names.length < 2
      ? "当前用药核对至少需要两项用药信息"
      : level === "high"
        ? "当前用药核对发现高风险联合用药"
        : level === "medium"
          ? "当前用药核对发现需要专业核对的问题"
          : "当前用药核对未发现当前资料中的已知冲突";
  const summary =
    names.length < 2
      ? "请补充至少两种正在使用或准备一起使用的药、中药材或保健品名称。"
      : result.warnings.length
        ? result.warnings.map((warning) => `${warning.title}：${warning.action}`).join("；")
        : result.unresolved.length
          ? `有 ${result.unresolved.length} 个名称未能可靠匹配，不能判定为安全。`
          : "当前知识库未发现重复成分、同类药重复或已知直接相互作用，但这不等于绝对安全。";
  const involvedMedicationIds = context.medications
    .filter((medication) =>
      names.some(
        (name) =>
          medication.name.includes(name) ||
          name.includes(medication.name) ||
          medication.genericName.includes(name) ||
          name.includes(medication.genericName)
      )
    )
    .map((medication) => medication.id);

  return {
    message:
      names.length < 2
        ? context.answerMode === "quick"
          ? buildQuickModeAnswer(
              "还不能完成当前用药核对：需要至少两种具体用药名称。",
              "请逐项写出药、中药材或保健品名称；也可以拍照添加多个药盒后再核对。"
            )
          : context.answerMode === "detailed"
            ? buildDetailedModeAnswer({
                heading: "当前用药核对还缺用药信息",
                levelLabel: "未明确",
                conclusion:
                  "只写“这些药”而没有具体名称时，我不能猜测成分或给出安全结论。",
                reasons: [
                  "当前用药核对需要至少两种可识别的药物、中药材或保健品名称。",
                  "名称不足时无法核对重复成分、同类药重复或相互作用。"
                ],
                management:
                  "请逐项写出完整名称；也可以拍照添加多个药盒后再核对。",
                seekHelp:
                  "如果正在同时服用多种处方药、抗凝药、降糖药或中药，请让医生或药师核对完整清单。"
              })
            : buildSafetyModeAnswer({
                heading: "当前用药核对还缺用药信息",
                levelLabel: "未明确",
                conclusion:
                  "只写“这些药”而没有具体名称时，我不能猜测成分或给出安全结论。",
                riskBoundary:
                  "名称不足时不能把当前资料未命中冲突当成安全。",
                nextStep:
                  "请至少补充两种药、中药材或保健品的名称；也可以拍照添加多个药盒后再核对。"
              })
        : buildMultiDrugMessage(result, names, context.answerMode),
    riskCheck: {
      id: createId("skill-multi"),
      level,
      title,
      summary,
      nextStep:
        names.length < 2
          ? "请逐项写出名称；也可以拍照添加多个药盒后再核对。"
          : result.warnings[0]?.action ||
            "请保留完整药盒和成分表，新增、停用或调整剂量前让医生或药师统一核对。",
      reasons: [
        `已纳入 ${names.length} 项用药信息`,
        ...(result.warnings.length
          ? [`发现 ${result.warnings.length} 条需要核对的问题`]
          : ["当前资料未命中已知直接冲突"]),
        ...(result.unresolved.length
          ? [`未匹配名称：${result.unresolved.join("、")}`]
          : [])
      ],
      sourceIds: ["src-drug-catalog", "src-herb-catalog", "src-no-evidence"],
      involvedMedicationIds,
      medicationSnapshot: names,
      createdAt: nowIso()
    },
    stages: [
      { id: "skill-multi-items", label: "逐项识别药、中药与保健品", status: "done" },
      { id: "skill-multi-duplicates", label: "核对重复成分与同类重复", status: "done" },
      { id: "skill-multi-interactions", label: "核对相互作用与服用间隔", status: "done" }
    ],
    mode: "rules"
  };
}

function buildCatalogSkillMessage(
  medicine: NonNullable<ReturnType<typeof findBestMedicine>>["medicine"],
  riskCheck: RiskCheck,
  answerMode: AnswerMode
): string {
  const specification = medicine.strength.replace(/^常见\s*/, "");
  const introduction = `${medicine.displayName}的主要成分是${medicine.activeIngredient}，剂型为${medicine.dosageForm}，常见规格为${specification}。`;
  const personalNote =
    medicine.specialGroups?.older ||
    "老年人使用前仍需结合肝肾功能、胃溃疡风险和正在服用的其他药物核对。";
  const matchedLine = `- 已匹配：${medicine.displayName}`;
  const usageLines = [
    medicine.howToTake,
    `每日上限：${medicine.maxDaily}`,
    `服用时机：${medicine.timing}`,
    medicine.food
  ].map((line) => line.trim());

  if (answerMode === "quick") {
    return buildQuickModeAnswer(
      `${medicine.displayName}：${riskCheck.summary}`,
      riskCheck.nextStep
    );
  }

  if (answerMode === "detailed") {
    return [
      buildDetailedModeAnswer({
        heading: `${medicine.displayName}介绍`,
        levelLabel: riskLabel(riskCheck.level),
        conclusion: `${introduction}${riskCheck.summary}`,
        reasons: [
          `已匹配：${medicine.displayName}。`,
          ...medicine.keyWarnings,
          ...medicine.sideEffects.map((item) => `可能的不良反应：${item}`)
        ],
        management: [
          ...usageLines,
          personalNote,
          riskCheck.nextStep
        ].join("\n"),
        seekHelp:
          "出现持续或加重的不适、疑似过敏、明显出血或其他异常时，请及时联系医生或药师。"
      }),
      "### 本次技能依据",
      `${matchedLine}\n- 药品知识版本：${medicine.knowledgeVersion}（待专业复核）`
    ].join("\n\n");
  }

  return buildSafetyModeAnswer({
    heading: `${medicine.displayName}介绍与安全边界`,
    levelLabel: riskLabel(riskCheck.level),
    conclusion: `${introduction}${riskCheck.summary}（已匹配：${medicine.displayName}）`,
    riskBoundary: [
      ...medicine.keyWarnings.slice(0, 2),
      personalNote
    ].join("；"),
    nextStep: riskCheck.nextStep
  });
}

function buildMissingSkillInput(
  skill: "catalog" | "herbs",
  query: string,
  answerMode: AnswerMode
): AssistantResponse {
  const isCatalog = skill === "catalog";
  const subject = isCatalog ? "药品名称" : "中药材名称";
  const title = isCatalog ? "请补充具体药品名称" : "请补充具体中药材名称";
  const summary = isCatalog
    ? "药品百科需要完整药名或通用名，不能只根据“这个药”猜测用法、禁忌或副作用。"
    : "中药材辨识需要药材名、别名或清晰照片，不能只根据“这个药材”猜测性味和搭配风险。";
  const nextStep = isCatalog
    ? "请告诉我药盒上的完整名称，例如“布洛芬颗粒”；也可以直接拍药盒。"
    : "请输入药材名或常见别名，例如“黄芪”；也可以拍清根茎、叶、花或果实特征。";
  const message =
    answerMode === "quick"
      ? buildQuickModeAnswer(summary, nextStep)
      : answerMode === "detailed"
        ? buildDetailedModeAnswer({
            heading: title,
            levelLabel: "未明确",
            conclusion: summary,
            reasons: [
              `当前问题没有可唯一匹配的${subject}。`,
              "只写“这个药”或“这个药材”时，不能猜测具体名称、成分或风险。"
            ],
            management: nextStep,
            seekHelp:
              "如果已经服用该药或出现不适，请携带实物包装直接咨询医生或药师。"
          })
        : buildSafetyModeAnswer({
            heading: title,
            levelLabel: "未明确",
            conclusion: summary,
            riskBoundary:
              "名称不明确时不能猜测成分、剂量或禁忌，也不能把未发现风险当成安全。",
            nextStep
          });

  return {
    message,
    riskCheck: {
      id: createId("skill-input"),
      level: "unknown",
      title,
      summary,
      nextStep: `请补充${subject}后再问。`,
      reasons: [`当前问题没有可唯一匹配的${subject}`],
      sourceIds: ["src-no-evidence"],
      involvedMedicationIds: [],
      medicationSnapshot: [],
      createdAt: nowIso()
    },
    stages: [
      { id: "skill-focus", label: isCatalog ? "确认药品百科技能" : "确认识中药材技能", status: "done" },
      { id: "skill-input", label: `等待${subject}`, status: "done" }
    ],
    mode: "rules"
  };
}

function buildUnknownSkillKnowledgeGap(
  skill: "catalog" | "herbs",
  query: string,
  candidateName: string,
  answerMode: AnswerMode
): AssistantResponse {
  const subject = skill === "catalog" ? "药品" : "中药材";
  const summary = `资料不足：本地${subject}资料中没有可靠命中“${candidateName}”，需要检索公开资料后再回答。`;
  const nextStep =
    "请核对名称是否正确；如名称无误，将以可追溯公开资料补充回答。";
  const message =
    answerMode === "quick"
      ? buildQuickModeAnswer(summary, nextStep)
      : answerMode === "detailed"
        ? buildDetailedModeAnswer({
            heading: `${candidateName}的资料正在核对`,
            levelLabel: "未明确",
            conclusion: summary,
            reasons: [
              `本地${subject}资料没有唯一匹配到“${candidateName}”。`,
              "名称可能不完整、存在同音字，或尚未收录在当前知识库中。"
            ],
            management: nextStep,
            seekHelp:
              "如果这是正在服用的药物，请直接核对药盒并咨询医生或药师，不要等待资料补全后再处理。"
          })
        : buildSafetyModeAnswer({
            heading: `${candidateName}的资料正在核对`,
            levelLabel: "未明确",
            conclusion: summary,
            riskBoundary:
              "资料不足时不能对用法、禁忌或相互作用给出确定性结论。",
            nextStep
          });
  return {
    message,
    riskCheck: {
      id: createId("skill-gap"),
      level: "unknown",
      title: `暂未收录这个${subject}`,
      summary,
      nextStep,
      reasons: [`未在本地${subject}资料中可靠匹配`],
      sourceIds: ["src-no-evidence"],
      involvedMedicationIds: [],
      medicationSnapshot: [],
      createdAt: nowIso()
    },
    stages: [
      { id: "skill-focus", label: `使用${skill === "catalog" ? "药品百科" : "识中药材"}技能`, status: "done" },
      { id: "skill-gap", label: `发现${subject}知识缺口`, status: "done" }
    ],
    mode: "rules"
  };
}

function candidateForKnowledgeLookup(query: string, skill: "catalog" | "herbs") {
  return query
    .replace(
      /请问|请|帮我|查一下|介绍一下|介绍|说明书|怎么|如何|什么|哪些|注意|用途|功效|用法|用量|剂量|副作用|禁忌|可以|能不能|是否|这个|这种|这味|药材|中药|药|片剂|胶囊|颗粒|丸|散|膏|口服液/g,
      ""
    )
    .replace(/[，。,.、:：;；()（）/?？!！]/g, "")
    .trim();
}

function looksLikeConcreteName(candidate: string): boolean {
  return candidate.length >= 2 && /[\u4e00-\u9fa5A-Za-z]/.test(candidate);
}

export function buildSkillResponse(
  skill: ChatSkill | undefined,
  query: string,
  context: SkillContext
): AssistantResponse | null {
  if (!skill || skill === "photo") return null;

  if (skill === "catalog") {
    const catalogResponse = answerFromDrugCatalog(
      query,
      context.profile,
      context.currentMedicationNames,
      undefined,
      context.answerMode
    );
    const medicine = findBestMedicine(query)?.medicine;
    if (catalogResponse && medicine) {
      return {
        ...catalogResponse,
        message: buildCatalogSkillMessage(
          medicine,
          catalogResponse.riskCheck,
          context.answerMode
        )
      };
    }
    const candidate = candidateForKnowledgeLookup(query, "catalog");
    return looksLikeConcreteName(candidate)
      ? buildUnknownSkillKnowledgeGap(
          "catalog",
          query,
          candidate,
          context.answerMode
        )
      : buildMissingSkillInput("catalog", query, context.answerMode);
  }

  if (skill === "herbs") {
    const normalizedQuery = normalize(query);
    const matchedHerbs = herbs
      .map((herb) => {
        const indexes = [herb.name, ...herb.aliases]
          .map((term) => normalizedQuery.indexOf(normalize(term)))
          .filter((index) => index >= 0);
        return {
          herb,
          mentionIndex: indexes.length ? Math.min(...indexes) : Number.POSITIVE_INFINITY
        };
      })
      .filter((item) => Number.isFinite(item.mentionIndex))
      .sort((left, right) => left.mentionIndex - right.mentionIndex)
      .map((item) => item.herb);
    if (!matchedHerbs.length) {
      const candidate = candidateForKnowledgeLookup(query, "herbs");
      return looksLikeConcreteName(candidate)
        ? buildUnknownSkillKnowledgeGap(
            "herbs",
            query,
            candidate,
            context.answerMode
          )
        : buildMissingSkillInput("herbs", query, context.answerMode);
    }
    const hasAnticoagulant = context.currentMedicationNames.some((name) =>
      /华法林|阿司匹林|氯吡格雷|利伐沙班/.test(name)
    );
    const hasBleedingRiskHerb = matchedHerbs.some((herb) =>
      /三七|丹参|当归|人参/.test(herb.name)
    );
    const level: RiskLevel =
      hasAnticoagulant && hasBleedingRiskHerb
        ? "high"
        : hasAnticoagulant
          ? "medium"
          : "low";
    const nextStep = hasAnticoagulant
      ? "不要自行同服。请携带药材实物和全部处方药，让医生或药师评估。"
      : "不要用单一症状自行确定体质，也不能用中药材替代处方药。";
    const herbNames = matchedHerbs.map((herb) => herb.name).join("、");

    if (matchedHerbs.length > 1) {
      const quickAnswer = buildQuickModeAnswer(
        `${matchedHerbs
          .map((herb) => `${herb.name}的传统作用为${herb.functions.join("、")}`)
          .join("；")}。`,
        "这些作用不能替代医生对具体疾病的诊断和治疗。"
      );
      const herbSections = matchedHerbs.flatMap((herb) => [
        `### ${herb.name}`,
        `传统作用：${herb.functions.join("、")}`,
        `性味归经：${herb.nature} · ${herb.flavor} · 归${herb.meridians.join("、")}经`,
        `辨识要点：${herb.identification.join(" ")}`,
        ...herb.safety.map((item) => `- ${item}`)
      ]);
      return {
        message:
          context.answerMode === "quick"
            ? quickAnswer
            : context.answerMode === "detailed"
              ? [
                  `## ${matchedHerbs.length} 种中药材的详细说明`,
                  `**风险等级：${riskLabel(level)}**`,
                  ...herbSections,
                  "### 共同注意",
                  hasAnticoagulant
                    ? "您当前有需要关注凝血风险的处方药，不要自行把上述药材加入日常服用；请先让医生或药师逐项核对。"
                    : "中药材也需要结合体质、炮制方法和正在服用的药物判断，不能仅凭“补益”或“清热”自行长期服用。",
                  `老人特别说明：${context.profile.age >= 65 ? "您年龄较大，更应避免自行叠加药材和保健品。" : "使用前仍需核对年龄和基础疾病。"}`,
                  "### 判断依据",
                  `- 已分别匹配中药材：${herbNames}`,
                  `- 当前基础疾病：${context.profile.conditions.join("、") || "未填写"}`,
                  "### 下一步",
                  `- ${nextStep}`
                ].join("\n\n")
              : [
                  `## ${matchedHerbs.length} 种中药材安全问药`,
                  `**风险等级：${riskLabel(level)}**`,
                  `风险边界：${hasAnticoagulant ? "您当前有需要关注凝血风险的处方药，不能自行把下列药材叠加进去。" : "下列药材各有禁忌和合用风险，不能仅凭传统功用自行长期服用。"}使用前请让医生或药师核对。`,
                  ...herbSections,
                  "### 现在先做",
                  `- ${nextStep}`
                ].join("\n\n"),
        riskCheck: {
          id: createId("skill-herbs"),
          level,
          title: `${matchedHerbs.length} 种中药材需要分别判断用途与风险`,
          summary: matchedHerbs
            .map((herb) => `${herb.name}：${herb.functions.join("、")}`)
            .join("；"),
          nextStep,
          reasons: [
            `已分别匹配中药材：${herbNames}`,
            `当前基础疾病：${context.profile.conditions.join("、") || "未填写"}`
          ],
          sourceIds: ["src-herb-catalog"],
          involvedMedicationIds: [],
          medicationSnapshot: context.currentMedicationNames,
          createdAt: nowIso()
        },
        stages: [
          {
            id: "skill-herb-matches",
            label: `分别识别中药材：${herbNames}`,
            status: "done"
          },
          {
            id: "skill-herb-safety",
            label: "逐项核对用途、辨识与安全提醒",
            status: "done"
          },
          {
            id: "skill-herb-answer",
            label: "生成多种药材对应解答",
            status: "done"
          }
        ],
        mode: "rules"
      };
    }

    const herb = matchedHerbs[0];
    const singleHerbMessage =
      context.answerMode === "quick"
        ? buildQuickModeAnswer(
            `${herb.name}的传统作用是${herb.functions.join("、")}。`,
            herb.safety[0] || nextStep
          )
        : context.answerMode === "detailed"
          ? [
              `## ${herb.name}的详细说明`,
              `**风险等级：${riskLabel(level)}**`,
              "### 药材基本信息",
              `性味归经：${herb.nature} · ${herb.flavor} · 归${herb.meridians.join("、")}经`,
              `传统作用：${herb.functions.join("、")}`,
              herb.traditionalUse,
              "### 辨识要点",
              ...herb.identification.map((item) => `- ${item}`),
              "### 安全提醒",
              ...herb.safety.map((item) => `- ${item}`),
              "### 判断依据",
              `- 已匹配中药材：${herb.name}`,
              `- 当前基础疾病：${context.profile.conditions.join("、") || "未填写"}`,
              "### 下一步",
              `- ${nextStep}`
            ].join("\n\n")
          : buildSafetyModeAnswer({
              heading: `${herb.name}安全问药`,
              levelLabel: riskLabel(level),
              conclusion: `${herb.name}的传统作用是${herb.functions.join("、")}。`,
              riskBoundary:
                herb.safety.slice(0, 2).join("；") ||
                "使用前需要核对体质、用药和配伍风险。",
              nextStep
            });
    return {
      message: singleHerbMessage,
      riskCheck: {
        id: createId("skill-herb"),
        level,
        title: hasAnticoagulant
          ? `${herb.name}与当前抗凝用药需要专业核对`
          : `${herb.name}使用前需要核对`,
        summary: herb.traditionalUse,
        nextStep,
        reasons: [
          `已匹配中药材：${herb.name}`,
          `当前基础疾病：${context.profile.conditions.join("、") || "未填写"}`
        ],
        sourceIds: ["src-herb-catalog"],
        involvedMedicationIds: [],
        medicationSnapshot: context.currentMedicationNames,
        createdAt: nowIso()
      },
      stages: [
        { id: "skill-herb-match", label: `识别中药材：${herb.name}`, status: "done" },
        { id: "skill-herb-safety", label: "核对辨识要点与当前用药", status: "done" },
        { id: "skill-herb-answer", label: "生成中药材针对性解答", status: "done" }
      ],
      mode: "rules"
    };
  }

  return buildMultiDrugResponse(query, context);
}

export function isSkillAnswerCompliant(
  skill: ChatSkill | undefined,
  candidate: string,
  groundingText: string
): boolean {
  const text = candidate.trim();
  if (!skill || skill === "photo" || !text) return true;

  if (skill === "catalog") {
    const match =
      groundingText.match(/已匹配：([^\n]+)/)?.[1]?.trim() ||
      groundingText.match(/^## (.+?)(?:介绍|详细说明)/m)?.[1]?.trim();
    const medicine = match ? findBestMedicine(match)?.medicine : undefined;
    if (!medicine) {
      return /(药品|通用名|药名|用法|用量|剂量|禁忌|副作用|不良反应|服用)/.test(text);
    }
    return [medicine.displayName, medicine.activeIngredient, ...medicine.aliases]
      .filter(Boolean)
      .some((term) => text.includes(term));
  }

  if (skill === "herbs") {
    const matchedLine = groundingText.match(
      /已(?:分别)?匹配中药材：([^\n]+)/
    )?.[1];
    const expectedNames = matchedLine
      ? matchedLine.split(/[、，,]/).map((name) => name.trim()).filter(Boolean)
      : [];
    const expectedHerbs = expectedNames.length
      ? expectedNames
          .map((name) =>
            herbs.find(
              (herb) => herb.name === name || herb.aliases.includes(name)
            )
          )
          .filter((herb): herb is (typeof herbs)[number] => Boolean(herb))
      : herbs.filter(
          (herb) =>
            groundingText.includes(`识别到中药材：${herb.name}`) ||
            groundingText.includes(`### ${herb.name}`)
        );
    if (!expectedHerbs.length) {
      return /(中药材|药材|性味|归经|辨识|传统用途|配伍)/.test(text);
    }
    return (
      expectedHerbs.every((herb) =>
        [herb.name, ...herb.aliases].some((term) => text.includes(term))
      ) &&
      /(作用|功效|传统|性味|归经|辨识|安全|注意)/.test(text)
    );
  }

  return /(对账|重复成分|同类药|相互作用|同服|联合用药|错开服用|正在用|用药清单)/.test(
    text
  );
}
