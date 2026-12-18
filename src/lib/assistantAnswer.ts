import { isEmotionalDiscomfortQuery } from "./dailyConversation";

export type AnswerMode = "quick" | "safety" | "detailed";

const EMERGENCY_ACTION =
  "出现胸痛、呼吸困难、意识不清、抽搐或大出血等紧急情况，立即拨打 120 并请身边的人帮忙。";

function plainText(value: string): string {
  return value
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*/g, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .trim();
}

function firstSentence(value: string): string {
  const clean = plainText(value).replace(/\s+/g, " ");
  if (!clean) return "";
  const match = clean.match(/^(.+?[。！？.!?])/);
  return (match?.[1] || clean).trim();
}

function ensureSentence(value: string): string {
  const clean = plainText(value).replace(/\s+/g, " ");
  if (!clean) return "";
  return /[。！？.!?]$/.test(clean) ? clean : `${clean}。`;
}

export function buildQuickModeAnswer(
  conclusion: string,
  nextStep: string,
  prefix = ""
): string {
  const first = ensureSentence(firstSentence(conclusion));
  const action = ensureSentence(firstSentence(nextStep));
  return `${prefix}${first}${action && action !== first ? action : ""}`.trim();
}

export function buildSafetyModeAnswer(input: {
  heading?: string;
  levelLabel?: string;
  conclusion: string;
  riskBoundary: string;
  nextStep: string;
}): string {
  return [
    input.heading ? `## ${plainText(input.heading)}` : "",
    input.levelLabel ? `**风险等级：${input.levelLabel}**` : "",
    plainText(input.conclusion),
    "### 风险边界",
    `- ${plainText(input.riskBoundary)}`,
    "### 现在先做",
    `- ${plainText(input.nextStep)}`
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildDetailedModeAnswer(input: {
  heading?: string;
  levelLabel?: string;
  conclusion: string;
  reasons: string[];
  management: string;
  seekHelp: string;
  hideHeading?: boolean;
}): string {
  const reasons = input.reasons.map(plainText).filter(Boolean);
  return [
    input.hideHeading
      ? ""
      : `## ${plainText(input.heading || "本次问题")}的详细说明`,
    input.levelLabel ? `**风险等级：${input.levelLabel}**` : "",
    plainText(input.conclusion),
    "### 原因与判断依据",
    ...(reasons.length
      ? reasons.map((reason) => `- ${reason}`)
      : ["- 当前档案和知识库没有提供更具体的原因信息，因此只给出可确认的安全结论。"]),
    "### 日常管理与具体做法",
    `- ${plainText(input.management)}`,
    "### 何时联系医生或药师",
    `- ${plainText(input.seekHelp)}`,
    "### 何时立即拨打 120",
    `- ${EMERGENCY_ACTION}`
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function isQuestionFocusedAnswer(
  candidate: string,
  groundingText: string
): boolean {
  const text = candidate.trim();
  if (!text) return false;

  // The legacy answer shape replaced every question with the same safety report.
  if (/^#{1,4}\s*(?:⚠️\s*)?风险核对\s*$/m.test(text)) return false;
  if (
    /^#{1,4}\s*结论\s*$/m.test(text) &&
    /^#{1,4}\s*下一步\s*$/m.test(text)
  ) {
    return false;
  }

  // Do not let the model invent an age that is absent from the grounded context.
  const agePattern =
    /(?:[0-9]{1,3}|[一二三四五六七八九十百]{1,4})岁(?:高龄)?/;
  if (agePattern.test(text) && !agePattern.test(groundingText)) {
    return false;
  }

  return true;
}

export function isAnswerModeCompliant(
  candidate: string,
  mode: AnswerMode
): boolean {
  const text = candidate.trim();
  if (!text) return false;
  const headingCount = (text.match(/^#{2,4}\s+\S+/gm) || []).length;
  const listCount = (text.match(/^\s*(?:[-*]|\d+[.)、])\s+\S+/gm) || [])
    .length;
  const paragraphCount = text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean).length;
  const sentenceCount = text
    .replace(/\d+\.\d+/g, "0")
    .split(/[。！？.!?]+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean).length;
  const hasAction =
    /(现在先做|现在应该做|请先|请补充|请说明|请选择|请直接说|请提供|请核对|请按|请让|请查看|请改|先核|先查看|先看|先确认|先瞅|先睇|不要自行|拿不准|拿唔准|无清楚|不清楚|唔好|甭|嫑|莫|覅|毋通|伓通|无通|赶紧|紧问|立即|马上|拨打|联系|求助|now|first|call|contact|provide|check|confirm|do not|지금|먼저|전화|연락|확인|알려|추가|하지\s*마)/i.test(
      text
    );
  const hasReason =
    /(原因|判断依据|依据|为什么|咋回事|为啥|为啥子|啥子原因|为哪样|为么事|为么|甚原因|门儿清|掰扯|细说|细细|完整解释|说明|why|reason|basis|explanation|이유|근거|판단|설명)/i.test(
      text
    );
  const hasHelpBoundary =
    /(120|医生|药师|大夫|先生|就医|医院|急诊|求助|call|emergency|doctor|pharmacist|hospital|help|의사|약사|병원|응급|도움)/i.test(
      text
    );

  if (mode === "quick") {
    return (
      text.length >= 8 &&
      text.length <= 360 &&
      headingCount === 0 &&
      listCount === 0 &&
      paragraphCount === 1 &&
      sentenceCount <= 3
    );
  }
  if (mode === "safety") {
    const naturalParagraph =
      headingCount === 0 && paragraphCount >= 1 && paragraphCount <= 4;
    return (
      text.length >= 50 &&
      text.length <= 2600 &&
      (naturalParagraph || (headingCount >= 2 && headingCount <= 6)) &&
      hasAction &&
      (hasHelpBoundary ||
        /补充|核对|查看|确认|风险|注意|不要|边界|条件|不会|不能|明确/.test(
          text
        )) &&
      !/详细说明|完整解释/.test(text)
    );
  }
  const naturalDetailed =
    headingCount === 0 && paragraphCount >= 2 && paragraphCount <= 6;
  return (
    text.length >= 100 &&
    text.length <= 7000 &&
    (naturalDetailed || headingCount >= 3) &&
    hasReason &&
    hasAction &&
    (hasHelpBoundary ||
      /(下一步|适用条件|限制|补充|条件|不会|不能|明确|next step|limitation|다음|제한)/i.test(
        text
      ))
  );
}

export function isResponseRelevantToQuestion(
  query: string,
  candidate: string
): boolean {
  const answer = candidate.trim();
  if (!answer) return false;
  if (isEmotionalDiscomfortQuery(query)) {
    return (
      /(心里|心情|情绪|难受|烦|压抑|陪伴|陪您|愿意|担心)/.test(answer) &&
      !/仅凭头晕|药物引起|相互作用|调整剂量|资料不足/.test(answer)
    );
  }
  if (
    /(今天.*(吃|服).*药|用药记录|服药记录|提醒.*(情况|状态))/.test(
      query.replace(/\s+/g, "")
    )
  ) {
    return /(服药|用药|确认|提醒|药名|药物)/.test(answer);
  }
  return true;
}
