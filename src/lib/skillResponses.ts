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
    /(重复成分|同类药|联合用药|相互作用|冲突|一起吃|能不能一起吃|不能一起吃|同服|duplicate|interaction|conflict|중복|상호작용|충돌)/.test(
      normalized
    );
  const currentMedication =
    /(我现在.{0,4}药|现有用药|目前用药|现在用药|当前用药|当前.{0,4}药|正在.{0,4}药|这些药|这几种药|我的药|mycurrentmedicines|medicinesitakenow|currentmedications?|지금먹는약|현재복용약|이약들)/.test(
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

type MultiDrugQuestionIntent =
  | "how-to"
  | "duplicates"
  | "interactions"
  | "overall";

function classifyMultiDrugQuestionIntent(
  query: string
): MultiDrugQuestionIntent {
  const normalized = normalize(query);
  const asksHowTo =
    /(?:怎么|如何|怎样|怎么才能).{0,16}(?:核对|检查|查看|判断|看)/.test(
      normalized
    ) ||
    /(?:核对|检查|查看|判断).{0,12}(?:入口|方法|步骤|怎么做)/.test(
      normalized
    ) ||
    /(?:how|where).{0,24}(?:review|check|view|find)/.test(normalized) ||
    /(?:어떻게|어디).{0,16}(?:확인|검사|보다|찾)/.test(normalized);
  const asksDuplicates =
    /(?:重复成分|成分重复|重复用药|同类药|相同成分|duplicate|중복)/.test(
      normalized
    );
  const asksInteractions =
    /(?:相互作用|合用冲突|冲突|一起吃|能不能一起|同服|联合用药|合用|interaction|conflict|상호작용|충돌)/.test(
      normalized
    );
  if (asksHowTo) return "how-to";
  if (asksDuplicates && asksInteractions) return "overall";
  if (asksDuplicates) return "duplicates";
  if (asksInteractions) return "interactions";
  return "overall";
}

function isDuplicateWarning(
  warning: ReconciliationResult["warnings"][number]
): boolean {
  return /(?:重复|同类药|相同成分|成分.*叠加|核对成分)/.test(
    warning.title
  );
}

function warningText(
  warning: ReconciliationResult["warnings"][number]
): string {
  const title = warning.title
    .replace(/需严格遵医嘱/g, "要按医嘱")
    .replace(/需要核对|需核对/g, "要核对")
    .replace(/不可省略/g, "不能省");
  const detail = warning.detail
    .replace(/联合使用时/g, "一起用时")
    .replace(/联合使用/g, "一起用")
    .replace(/同时服用/g, "一起吃")
    .replace(/可能导致/g, "也许会引起");
  const action = warning.action
    .replace(/不要自行同服/g, "先别自己一起吃")
    .replace(/不要自行叠加/g, "先别自己叠着吃")
    .replace(/请医生或药师/g, "让医生或药师")
    .replace(/请先/g, "先");
  return `${title}：${detail}${action}`;
}

function buildHowToMultiDrugMessage(
  names: string[],
  answerMode: AnswerMode
): string {
  const currentList = names.length
    ? `现在这里登记了 ${names.length} 种药`
    : "现在这里还没有登记正在吃的药";
  const conclusion = `想核对现在吃的药，可以先到“用药”页查看完整清单，${currentList}。`;
  const riskBoundary =
    "逐项对照药名、每次剂量、一天几次、服用时间和饭前饭后；查重复成分要看通用名，查相互作用要连中药、保健品和偶尔吃的药一起看。";
  const nextStep =
    "拿不准时，就在“问药识药”里说“帮我整体核对当前用药”，我会按这份清单检查；发现重复或冲突时先别自己加药、停药，带药盒问医生或药师。";

  if (answerMode === "quick") {
    return buildQuickModeAnswer(conclusion, nextStep);
  }
  if (answerMode === "detailed") {
    return buildDetailedModeAnswer({
      heading: "核对当前用药的方法",
      levelLabel: "未明确",
      conclusion,
      reasons: [
        "先用“用药”页把正在吃的处方药、非处方药、中药和保健品看完整。",
        "重复成分重点看每种药的通用名和有效成分；相互作用重点看准备一起吃或最近新加的药。"
      ],
      management: `${riskBoundary}\n${nextStep}`,
      seekHelp:
        "如果已经发现成分重复、医生曾提示不能同服，或出现异常出血、头晕、心慌等情况，先别自行调整，尽快联系医生或药师。"
    });
  }
  return buildSafetyModeAnswer({
    heading: "核对当前用药的方法",
    levelLabel: "未明确",
    conclusion,
    riskBoundary,
    nextStep
  });
}

function buildDuplicateMultiDrugMessage(
  result: ReconciliationResult,
  names: string[],
  answerMode: AnswerMode
): string {
  const duplicates = result.warnings.filter(isDuplicateWarning);
  const duplicateText = duplicates.map(warningText).join(" ");
  const unresolved = result.unresolved.length
    ? `还有 ${result.unresolved.length} 个名称没对上成分资料：${result.unresolved.join("、")}，这些暂时不能确认有没有重复。`
    : "";
  const conclusion = duplicates.length
    ? `我按现在登记的 ${names.length} 种药查了重复成分和同类药，发现：${duplicateText}`
    : `我看了现在登记的 ${names.length} 种药，按目前录入的药名和成分，暂时没发现重复成分或同类药重复。`;
  const riskBoundary = `这次只按已经录入的 ${names.length} 种药判断；没录入的中成药、保健品或偶尔吃的止痛药还没算进去。${unresolved}`;
  const nextStep = duplicates.length
    ? `${duplicates[0].action} 带上药盒和成分表，让医生或药师核对是否需要调整。`
    : "如果家里还有没录入的药，先把药盒补进去；准备新加药时，再核对一次通用名和总剂量。";

  if (answerMode === "quick") {
    const quickConclusion = duplicates.length
      ? `我查了现在登记的 ${names.length} 种药，发现${duplicates[0].title}。`
      : conclusion;
    return buildQuickModeAnswer(quickConclusion, nextStep);
  }
  if (answerMode === "detailed") {
    return buildDetailedModeAnswer({
      heading: "重复成分和同类药核对",
      levelLabel: duplicates.length ? "需要核对" : "暂时未见重复",
      conclusion,
      reasons: [
        `这次逐项看了：${names.join("、")}。`,
        duplicates.length
          ? `发现 ${duplicates.length} 项重复成分或同类药问题。`
          : "目前录入的药名中没有命中相同成分或同类药重复。"
      ],
      management: `${riskBoundary}\n${nextStep}`,
      seekHelp:
        "如果已经同时吃过重复成分的药，或出现明显不适、异常出血、头晕心慌，请尽快联系医生或药师。"
    });
  }
  return buildSafetyModeAnswer({
    heading: "重复成分和同类药核对",
    levelLabel: duplicates.length ? "需要核对" : "暂时未见重复",
    conclusion,
    riskBoundary,
    nextStep
  });
}

function buildInteractionMultiDrugMessage(
  result: ReconciliationResult,
  names: string[],
  answerMode: AnswerMode
): string {
  const interactions = result.warnings.filter(
    (warning) => !isDuplicateWarning(warning)
  );
  const interactionText = interactions.map(warningText).join(" ");
  const unresolved = result.unresolved.length
    ? `其中有 ${result.unresolved.length} 个名称没匹配到可靠资料：${result.unresolved.join("、")}，还不能判断。`
    : "";
  const conclusion = interactions.length
    ? `我按现在登记的 ${names.length} 种药查了相互作用，发现：${interactionText}`
    : `我按现在登记的 ${names.length} 种药核对了已知相互作用，目前没发现明确的合用冲突。`;
  const riskBoundary = `这个结果只限于已经录入的药；中成药、保健品和偶尔吃的止痛药、感冒药还没有算在里面。${unresolved}`;
  const nextStep = interactions.length
    ? `${interactions[0].action} 带上完整药盒和处方，让医生或药师确认怎么安排。`
    : "准备新加药或几样药一起吃前，把完整药盒给医生或药师确认，尤其要把中药和保健品也一起说明。";

  if (answerMode === "quick") {
    const quickConclusion = interactions.length
      ? `我查了现在登记的 ${names.length} 种药，发现${interactions[0].title}。`
      : conclusion;
    return buildQuickModeAnswer(quickConclusion, nextStep);
  }
  if (answerMode === "detailed") {
    return buildDetailedModeAnswer({
      heading: "药物相互作用核对",
      levelLabel: interactions.length ? "需要核对" : "暂未发现明确冲突",
      conclusion,
      reasons: [
        `这次一起看了：${names.join("、")}。`,
        interactions.length
          ? `发现 ${interactions.length} 项需要留意的相互作用。`
          : "当前录入的药名和成分没有命中已知的直接相互作用。"
      ],
      management: `${riskBoundary}\n${nextStep}`,
      seekHelp:
        "如果已经一起服用并出现黑便、异常出血、剧烈头晕、胸闷或呼吸困难，请尽快就医；紧急时立即拨打 120。"
    });
  }
  return buildSafetyModeAnswer({
    heading: "药物相互作用核对",
    levelLabel: interactions.length ? "需要核对" : "暂未发现明确冲突",
    conclusion,
    riskBoundary,
    nextStep
  });
}

function buildOverallMultiDrugMessage(
  result: ReconciliationResult,
  names: string[],
  answerMode: AnswerMode
): string {
  const level = riskLevelForReconciliation(result);
  const warningLines = result.warnings.map(warningText);
  const spacingLines = result.spacing;
  const unresolvedLine = result.unresolved.length
    ? `还有 ${result.unresolved.length} 个名称没匹配到可靠成分资料，暂时不能判断：${result.unresolved.join("、")}。`
    : "";
  const firstWarning = result.warnings[0];
  const conclusion = firstWarning
    ? `我按现在登记的 ${names.length} 种药逐项看了一下，先要留意的是${firstWarning.title}。`
    : result.unresolved.length
      ? `我按现在登记的 ${names.length} 种药看了，有 ${result.unresolved.length} 个名称没匹配上，所以这次还不能全部确认。`
      : `我看了现在登记的 ${names.length} 种药，按目前录入的药名和成分，暂时没发现重复成分或明确的相互作用。`;
  const action =
    firstWarning?.action ||
    (result.warnings.length
      ? "先别自行加药、停药或改剂量，让医生或药师把整份清单一起核对。"
      : "先按现在的处方吃，新增药、中药或保健品前再核对一次；有拿不准的地方，统一问医生或药师。");

  if (answerMode === "quick") {
    return buildQuickModeAnswer(
      conclusion,
      firstWarning ? `${firstWarning.action}` : action
    );
  }

  if (answerMode === "detailed") {
    return buildDetailedModeAnswer({
      heading: "当前用药整体核对",
      levelLabel: riskLabel(level),
      conclusion,
      reasons: [
        `这次一起看了：${names.join("、")}。`,
        ...(warningLines.length
          ? warningLines
          : ["目前录入的药名中没有发现重复成分、同类药重复或明确的合用冲突。"]),
        ...(unresolvedLine ? [unresolvedLine] : [])
      ],
      management: [
        ...spacingLines,
        action,
        "这份结果只按已经录入的药名和成分判断，没录入的药不会被当成安全。"
      ].join("\n"),
      seekHelp:
        "新增、停用或调整药物前，先让医生或药师核对；若出现出血、严重头晕、胸闷或呼吸困难，请及时就医。"
    });
  }

  const riskBoundary = [
    warningLines[0],
    unresolvedLine,
    spacingLines[0]
  ]
    .filter(Boolean)
    .join(" ") ||
    "没发现冲突不等于绝对安全；没录入的药、中药和保健品也可能有影响，新增或调整药物前仍要让医生或药师核对。";
  return buildSafetyModeAnswer({
    heading: "当前用药整体核对",
    levelLabel: riskLabel(level),
    conclusion,
    riskBoundary,
    nextStep: action
  });
}

function buildMultiDrugResponse(
  query: string,
  context: SkillContext
): AssistantResponse {
  const intent = classifyMultiDrugQuestionIntent(query);
  const names = unique([
    ...context.currentMedicationNames,
    ...mentionedCatalogNames(query)
  ]);
  const result = reconcileMedicationList(names);
  const relevantWarnings =
    intent === "duplicates"
      ? result.warnings.filter(isDuplicateWarning)
      : intent === "interactions"
        ? result.warnings.filter((warning) => !isDuplicateWarning(warning))
        : intent === "overall"
          ? result.warnings
          : [];
  const scopedResult = {
    ...result,
    warnings: relevantWarnings
  };
  const level: RiskLevel =
    intent === "how-to" || names.length < 2
      ? "unknown"
      : riskLevelForReconciliation(scopedResult);
  const title =
    intent === "how-to"
      ? "核对当前用药的方法"
      : names.length < 2
        ? "当前用药核对至少需要两项用药信息"
        : intent === "duplicates"
          ? relevantWarnings.length
            ? "当前用药中发现重复成分或同类药"
            : "当前用药暂时未发现重复成分"
          : intent === "interactions"
            ? relevantWarnings.length
              ? "当前用药中发现需要核对的相互作用"
              : "当前用药暂未发现明确的合用冲突"
            : level === "high"
              ? "当前用药核对发现高风险联合用药"
              : level === "medium"
                ? "当前用药核对发现需要专业核对的问题"
                : "当前用药核对未发现当前资料中的已知冲突";
  const summary =
    intent === "how-to"
      ? "先查看完整用药清单，再按重复成分和相互作用分别核对。"
      : names.length < 2
        ? "需要至少两种具体的药、中药材或保健品名称才能核对。"
        : relevantWarnings.length
          ? relevantWarnings
              .map(
                (warning) =>
                  `${warning.title}：${warning.action}`
              )
              .join("；")
          : result.unresolved.length
            ? `有 ${result.unresolved.length} 个名称没匹配到可靠资料，暂时不能确认。`
            : intent === "duplicates"
              ? "按目前录入的药名和成分，暂时没有发现重复成分或同类药重复。"
              : intent === "interactions"
                ? "按目前录入的药名和成分，暂时没有发现明确的合用冲突。"
                : "目前录入的药名和成分中，没有发现重复成分、同类药重复或明确的合用冲突。";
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
  const missingMessage =
    context.answerMode === "quick"
      ? buildQuickModeAnswer(
          "现在清单里的具体药名还不够，暂时没法判断重复成分和相互作用。",
          "请把正在吃的药逐项写清楚，或者拍药盒添加后再核对。"
        )
      : context.answerMode === "detailed"
        ? buildDetailedModeAnswer({
            heading: "还缺具体用药信息",
            levelLabel: "未明确",
            conclusion:
              "现在的清单里还没有至少两种明确的药、中药材或保健品，我不能凭“这些药”去猜成分。",
            reasons: [
              "核对重复成分需要看清每种药的通用名和有效成分。",
              "核对相互作用需要至少两种准备同时使用的具体产品。"
            ],
            management: "请把药名逐项写清楚，也可以拍药盒添加后再核对。",
            seekHelp:
              "如果已经在同时服用多种处方药、抗凝药、降糖药或中药，请让医生或药师核对完整清单。"
          })
        : buildSafetyModeAnswer({
            heading: "还缺具体用药信息",
            levelLabel: "未明确",
            conclusion:
              "现在清单里还没有至少两种明确的药，我不能凭“这些药”去猜成分。",
            riskBoundary:
              "名称不够时，查不到冲突不等于安全，重复成分和相互作用都不能确认。",
            nextStep:
              "请至少补充两种具体药名或保健品名称，也可以拍药盒添加后再核对。"
          });
  const message =
    intent === "how-to"
      ? buildHowToMultiDrugMessage(names, context.answerMode)
      : names.length < 2
        ? missingMessage
        : intent === "duplicates"
          ? buildDuplicateMultiDrugMessage(
              result,
              names,
              context.answerMode
            )
          : intent === "interactions"
            ? buildInteractionMultiDrugMessage(
                result,
                names,
                context.answerMode
              )
            : buildOverallMultiDrugMessage(
                result,
                names,
                context.answerMode
              );
  const nextStep =
    intent === "how-to"
      ? "在“用药”页查看完整清单，再到“问药识药”里说“帮我整体核对当前用药”。"
      : names.length < 2
        ? "请逐项写出药名；也可以拍照添加多个药盒后再核对。"
        : relevantWarnings[0]?.action ||
          (intent === "duplicates"
            ? "准备新增或叠加药物前，再次核对通用名、有效成分和总剂量。"
            : intent === "interactions"
              ? "准备一起使用新药前，把完整药盒让医生或药师确认。"
              : "保留完整药盒和成分表，新增、停用或调整剂量前让医生或药师核对。");

  return {
    message,
    riskCheck: {
      id: createId("skill-multi"),
      level,
      title,
      summary,
      nextStep,
      reasons: [
        intent === "how-to"
          ? "说明当前用药清单的核对入口和具体做法"
          : `已纳入 ${names.length} 项用药信息`,
        ...(intent === "how-to"
          ? []
          : relevantWarnings.length
            ? [`发现 ${relevantWarnings.length} 条需要核对的问题`]
            : ["当前录入资料中未命中对应问题"]),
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
      {
        id: "skill-multi-focus",
        label:
          intent === "how-to"
            ? "整理核对入口与步骤"
            : intent === "duplicates"
              ? "核对重复成分与同类重复"
              : intent === "interactions"
                ? "核对相互作用与服用间隔"
                : "核对重复成分与相互作用",
        status: "done"
      }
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
  const usageLines = [
    medicine.howToTake,
    `每日上限：${medicine.maxDaily}`,
    `服用时机：${medicine.timing}`,
    medicine.food
  ].map((line) => line.trim());

  if (answerMode === "quick") {
    return buildQuickModeAnswer(
      `关于${medicine.displayName}，${riskCheck.summary}`,
      riskCheck.nextStep
    );
  }

  if (answerMode === "detailed") {
    return buildDetailedModeAnswer({
      conclusion: `${introduction}${riskCheck.summary}`,
      reasons: [
        `已匹配药品资料：${medicine.displayName}，知识版本为${medicine.knowledgeVersion}，仍待专业复核。`,
        ...medicine.keyWarnings,
        medicine.sideEffects.length
          ? `可能的不良反应包括${medicine.sideEffects.join("、")}。`
          : ""
      ],
      management: [
        ...usageLines,
        personalNote,
        riskCheck.nextStep
      ].join("\n"),
      seekHelp:
        "出现持续或加重的不适、疑似过敏、明显出血或其他异常时，请及时联系医生或药师。"
    });
  }

  return buildSafetyModeAnswer({
    conclusion: `${introduction}${riskCheck.summary}`,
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
      const herbDetailsText = matchedHerbs
        .map(
          (herb) =>
            `${herb.name}的传统作用是${herb.functions.join("、")}，性味为${herb.nature}、${herb.flavor}，归${herb.meridians.join("、")}经，辨识时要注意${herb.identification.join(" ")}。${herb.safety.join("；")}。`
        )
        .join("");
      const herbSummaryText = matchedHerbs
        .map(
          (herb) =>
            `${herb.name}的传统作用是${herb.functions.join("、")}，${(herb.safety[0] || "使用前也要核对体质和合用风险").replace(/[。；;]+$/u, "")}`
        )
        .join("；");
      const commonSafety =
        hasAnticoagulant
          ? "您当前有需要关注凝血风险的处方药，不要自行把上述药材加入日常服用；请先让医生或药师逐项核对。"
          : "中药材也需要结合体质、炮制方法和正在服用的药物判断，不能仅凭“补益”或“清热”自行长期服用。";
      const ageNote =
        context.profile.age >= 65
          ? "您年龄较大，更应避免自行叠加药材和保健品。"
          : "使用前仍需核对年龄和基础疾病。";
      return {
        message:
          context.answerMode === "quick"
            ? quickAnswer
            : context.answerMode === "detailed"
              ? buildDetailedModeAnswer({
                  heading: `${matchedHerbs.length}种中药材`,
                  conclusion: herbDetailsText,
                  reasons: [
                    `已分别核对${herbNames}。`,
                    `当前基础疾病为${context.profile.conditions.join("、") || "未填写"}。`
                  ],
                  management: `${commonSafety}${ageNote}`,
                  seekHelp: nextStep
                })
              : buildSafetyModeAnswer({
                  heading: `${matchedHerbs.length}种中药材`,
                  conclusion: herbSummaryText,
                  riskBoundary: `${commonSafety}${ageNote}`,
                  nextStep
                }),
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
    const herbIntroduction = `${herb.name}的传统作用是${herb.functions.join("、")}，性味为${herb.nature}、${herb.flavor}，归${herb.meridians.join("、")}经。${herb.traditionalUse}。辨识时可以留意${herb.identification.join(" ")}。`;
    const singleHerbMessage =
      context.answerMode === "quick"
        ? buildQuickModeAnswer(
            `${herb.name}的传统作用是${herb.functions.join("、")}。`,
            herb.safety[0] || nextStep
          )
        : context.answerMode === "detailed"
          ? buildDetailedModeAnswer({
              heading: herb.name,
              conclusion: herbIntroduction,
              reasons: [
                `已匹配中药材：${herb.name}。`,
                `当前基础疾病为${context.profile.conditions.join("、") || "未填写"}。`
              ],
              management: `${herb.safety.join("；")}。`,
              seekHelp: nextStep
            })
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
            (groundingText.includes(herb.name) &&
              groundingText.includes("中药材"))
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

  if (
    /(?:想核对现在吃的药|查了重复成分和同类药|暂时没发现重复成分|查了相互作用|核对了已知相互作用|逐项看了一下)/.test(
      groundingText
    )
  ) {
    if (/想核对现在吃的药/.test(groundingText)) {
      return (
        /(?:用药[”"']?页|完整清单)/.test(text) &&
        /(?:问药识药|核对|查看)/.test(text) &&
        !/出血风险明显增加/.test(text)
      );
    }
    if (/(?:查了重复成分和同类药|暂时没发现重复成分)/.test(groundingText)) {
      return (
        /(?:重复成分|同类药|成分重复)/.test(text) &&
        !/我按现在登记的.{0,8}查了相互作用/.test(text)
      );
    }
    if (/(?:查了相互作用|核对了已知相互作用)/.test(groundingText)) {
      return (
        /(?:相互作用|合用冲突|一起吃|同服)/.test(text) &&
        !/我按现在登记的.{0,8}查了重复成分/.test(text)
      );
    }
    return /(?:逐项|重复成分|同类药|相互作用|合用|一起服用|用药清单)/.test(
      text
    );
  }

  return /(对账|重复成分|成分重复|同类药|相互作用|合用|一起吃|同服|联合用药|错开服用|正在用|用药清单|完整清单|用药.*页|问药识药|整体核对)/.test(
    text
  );
}
