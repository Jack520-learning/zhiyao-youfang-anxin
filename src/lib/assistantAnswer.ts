import { isEmotionalDiscomfortQuery } from "./dailyConversation";

export type AnswerMode = "quick" | "safety" | "detailed";

const EMERGENCY_ACTION =
  "出现胸痛、呼吸困难、意识不清、抽搐或大出血等紧急情况，立即拨打 120 并请身边的人帮忙。";

function plainText(value: string): string {
  return value
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/^\s*\d+[.)、]\s+/gm, "")
    .replace(/^\s*\|.*\|\s*$/gm, "")
    .replace(/^\s*[-:| ]{3,}\s*$/gm, "")
    .trim();
}

function ensureSentence(value: string): string {
  const clean = plainText(value)
    .replace(/\s+/g, " ")
    .replace(/([。！？.!?])[。！？.!?]+$/u, "$1")
    .trim();
  if (!clean) return "";
  return /[。！？.!?]$/.test(clean) ? clean : `${clean}。`;
}

function humanizeSentence(value: string): string {
  let text = plainText(value)
    .replace(
      /（\s*(?:已匹配|匹配到|知识版本|药品版本)[：:][^）]*）/g,
      ""
    )
    .replace(
      /\(\s*(?:已匹配|匹配到|知识版本|药品版本)[：:][^)]*\)/g,
      ""
    )
    .replace(
      /(?:个人风险提醒|风险等级|结论|判断依据|原因与判断依据|风险边界|现在先做|日常管理|详细说明)[：:]\s*/g,
      ""
    )
    .replace(/[。！？.!?]+$/u, "")
    .trim();

  const rewrites: Array<[RegExp, string]> = [
    [/^资料不足[：:]\s*/, "目前资料还不够，"],
    [/^涉及药物[：:]\s*(.+)$/, "需要重点核对的是$1。"],
    [
      /^命中慢病知识卡[：:]\s*(.+)$/,
      "这次参考的是$1相关注意事项。"
    ],
    [
      /^来自个人档案[：:]\s*(.+)$/,
      "您的健康资料中填写了$1。"
    ],
    [/^问题关键词[：:]\s*(.+)$/, "您这次问到的关键词是$1。"],
    [/^资料依据[：:]\s*(.+)$/, "这次参考的资料是$1。"],
    [
      /^当前档案[：:]\s*(.+)$/,
      "这份用药信息来自您档案里的$1。"
    ],
    [
      /^已核对当前用药档案中的\s*(\d+)\s*种药物$/,
      "我看了您当前用药档案里的$1种药物。"
    ],
    [/^每日次数[：:]\s*(.+)$/, "按当前记录，每天$1。"],
    [
      /^提醒时间[：:]\s*(.+)$/,
      "目前设定的提醒时间是$1。"
    ],
    [
      /^用药时间[：:]\s*(.+)$/,
      "目前记录的用药安排是$1。"
    ],
    [/^读取日期[：:]\s*.+$/, ""],
    [
      /^今日固定用药窗口[：:]\s*(\d+)$/,
      "今天共有$1次固定服药安排。"
    ],
    [
      /^已完成确认[：:]\s*(\d+)$/,
      "其中$1次已经确认服用。"
    ],
    [
      /^尚未确认[：:]\s*(\d+)$/,
      "还有$1次尚未确认。"
    ],
    [/^提醒已关闭药物[：:]\s*0$/, ""],
    [
      /^提醒已关闭药物[：:]\s*(\d+)$/,
      "有$1种药关闭了提醒。"
    ],
    [
      /^已纳入\s*(\d+)\s*项用药信息$/,
      "这次一共核对了$1项用药信息。"
    ],
    [
      /^当前档案药物数量为\s*0$/,
      "您的用药档案里目前还没有已确认的药物。"
    ],
    [
      /^已匹配药品资料[：:]\s*([^，,。]+)[，,].*$/,
      "我按当前药品资料核对了$1，这些资料仍需要医生或药师确认。"
    ],
    [
      /^已匹配(?:中药)?材?条目[：:]\s*([^，,。]+)[。]?$/,
      "我核对到了$1的相关资料。"
    ],
    [
      /^已分别?核?对?中药材[：:]\s*(.+)$/,
      "这次也分别核对了$1。"
    ],
    [
      /^已分别核对(.+)$/,
      "这次也分别核对了$1。"
    ],
    [
      /^当前基础疾病为(.+)$/,
      "您健康资料里填写的慢性病是$1。"
    ],
    [
      /^识别到紧急身体状态关键词$/,
      "这是需要马上处理的紧急情况。"
    ],
    [/^识别为(?:服药)?记录功能使用问题$/, ""],
    [/^回答依据当前产品实际提醒功能$/, ""],
    [/^问题中没有可唯一匹配的药物名称$/, "您还没有说清具体是哪一种药。"],
    [/^缺少经确认的漏服规则$/, "目前没有查到这款药经确认的漏服规则。"],
    [
      /^每日上限[：:]\s*(.+)$/,
      "关于每天最多能用多少，$1"
    ],
    [/^服用时机[：:]\s*(.+)$/, "服用时机方面，$1"]
  ];

  for (const [pattern, replacement] of rewrites) {
    if (pattern.test(text)) {
      text = text.replace(pattern, replacement).trim();
      break;
    }
  }
  return text;
}

function isInternalAuditSentence(value: string): boolean {
  return /^(?:识别到|识别为|命中安全主题|命中高危|命中慢病知识卡|关键词|逐项读取|读取日期|系统不会生成|回答依据|不用其他症状的模板|饮酒问题按用药安全|问题重点|本回答为非处方建议|核查范围|当前问题属于)/.test(
    value.trim()
  );
}

function sentences(value: string): string[] {
  const clean = plainText(value);
  if (!clean) return [];
  return clean
    .split(/\n+/)
    .flatMap((line) =>
      line.split(
        /(?<=[。！？])\s*|(?<=[.!?])(?=\s|$)\s*/u
      )
    )
    .map((item) => {
      const natural = humanizeSentence(
        item
          .replace(/^[；;，,、\s]+/u, "")
          .replace(
            /^(?:结论|下一步|建议|原因|说明|风险边界|判断依据|处理规则)[：:]\s*/u,
            ""
          )
          .trim()
      );
      if (!natural || isInternalAuditSentence(natural)) return "";
      return ensureSentence(natural);
    })
    .filter(Boolean);
}

function sentenceKey(value: string): string {
  return plainText(value)
    .toLowerCase()
    .replace(/[\s，,。！？.!?；;：:]/g, "");
}

function appendUnique(
  target: string[],
  incoming: string[]
): void {
  for (const sentence of incoming) {
    const key = sentenceKey(sentence);
    if (!key) continue;
    const duplicate = target.some((existing) => {
      const existingKey = sentenceKey(existing);
      return (
        existingKey === key ||
        existingKey.includes(key) ||
        key.includes(existingKey)
      );
    });
    if (!duplicate) target.push(sentence);
  }
}

function appendWithinBudget(
  target: string[],
  incoming: string[],
  maxCharacters: number,
  maxSentences = Number.POSITIVE_INFINITY
): void {
  const source: string[] = [];
  appendUnique(source, incoming);
  for (const sentence of source) {
    if (target.length >= maxSentences) break;
    const nextLength =
      target.join("").length +
      sentence.trim().length;
    if (nextLength > maxCharacters) continue;
    const key = sentenceKey(sentence);
    if (
      !key ||
      target.some((existing) => {
        const existingKey = sentenceKey(existing);
        return (
          existingKey === key ||
          existingKey.includes(key) ||
          key.includes(existingKey)
        );
      })
    ) {
      continue;
    }
    target.push(sentence);
  }
}

function joinNatural(items: string[]): string {
  if (!items.length) return "";
  const separator = items.some((item) =>
    /\p{Script=Han}/u.test(item)
  )
    ? ""
    : " ";
  return items.join(separator).trim();
}

function naturalParagraphs(
  items: string[],
  maxSentencesPerParagraph = 5,
  minimumParagraphs = 1
): string {
  if (!items.length) return "";
  const paragraphCount = Math.min(
    items.length,
    Math.max(
      minimumParagraphs,
      Math.ceil(items.length / maxSentencesPerParagraph)
    )
  );
  const sentencesPerParagraph = Math.ceil(
    items.length / paragraphCount
  );
  const paragraphs: string[] = [];
  for (
    let index = 0;
    index < items.length;
    index += sentencesPerParagraph
  ) {
    const paragraph = joinNatural(
      items.slice(index, index + sentencesPerParagraph)
    );
    if (paragraph) paragraphs.push(paragraph);
  }
  return paragraphs.join("\n\n");
}

export function buildQuickModeAnswer(
  conclusion: string,
  nextStep: string,
  prefix = ""
): string {
  const selected: string[] = [];
  appendUnique(selected, sentences(conclusion).slice(0, 1));
  appendUnique(selected, sentences(nextStep).slice(0, 1));
  return `${prefix}${joinNatural(selected.slice(0, 2))}`.trim();
}

export function buildSafetyModeAnswer(input: {
  heading?: string;
  levelLabel?: string;
  conclusion: string;
  riskBoundary: string;
  nextStep: string;
}): string {
  const selected: string[] = [];
  appendWithinBudget(
    selected,
    sentences(input.conclusion),
    420,
    2
  );
  appendWithinBudget(
    selected,
    sentences(input.riskBoundary),
    650,
    4
  );
  appendWithinBudget(
    selected,
    sentences(input.nextStep),
    860,
    5
  );
  if (
    !/120|急救|急诊|emergency/i.test(joinNatural(selected))
  ) {
    const critical = [
      ...sentences(input.conclusion),
      ...sentences(input.riskBoundary),
      ...sentences(input.nextStep)
    ].find((sentence) =>
      /120|急救|急诊|emergency/i.test(sentence)
    );
    if (
      critical &&
      joinNatural(selected).length + critical.length <= 900
    ) {
      selected.push(critical);
    }
  }
  return joinNatural(selected);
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
  const selected: string[] = [];
  appendWithinBudget(
    selected,
    sentences(input.conclusion),
    1800,
    14
  );
  appendWithinBudget(
    selected,
    input.reasons.flatMap((reason) =>
      sentences(reason)
    ),
    2400,
    19
  );
  appendWithinBudget(
    selected,
    sentences(input.management),
    2950,
    24
  );
  appendWithinBudget(
    selected,
    sentences(input.seekHelp).filter(
      (sentence) =>
        !(
          /120|急救|急诊|emergency/i.test(
            joinNatural(selected)
          ) &&
          /120|急救|急诊|emergency/i.test(sentence)
        )
    ),
    3150,
    28
  );
  const currentText = joinNatural(selected);
  if (
    /\p{Script=Han}/u.test(currentText) &&
    !/120|急救|急诊|emergency/i.test(currentText)
  ) {
    appendWithinBudget(
      selected,
      [ensureSentence(EMERGENCY_ACTION)],
      3200,
      30
    );
  }
  return naturalParagraphs(selected, 5, 2);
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
    .split(/\n+/)
    .flatMap((line) =>
      line.split(
        /(?<=[。！？])\s*|(?<=[.!?])(?=\s|$)\s*/u
      )
    )
    .map((sentence) => sentence.trim())
    .filter(Boolean).length;
  const hasAction =
    /(请|不要|先别|别自行|别自己|别把|别加|别停|别重复|也别|不可以|应该|应当|需要|避免|及时|尽快|现在先做|请先|请补充|请说明|请选择|请直接说|请提供|请核对|请按|请让|请查看|请改|咨询|先核|先查看|先看|先确认|先瞅|先睇|不建议|不宜|不能替代|建议|拿不准|拿唔准|无清楚|不清楚|唔好|甭|嫑|莫|覅|毋通|伓通|无通|赶紧|紧问|立即|马上|拨打|联系|求助|now|first|call|contact|provide|check|confirm|do not|should|recommend|지금|먼저|전화|연락|확인|알려|추가|하지\s*마|권장|필요)/i.test(
      text
    );
  const hasReason =
    /(因为|由于|原因|判断依据|依据|为什么|咋回事|为啥|为啥子|啥子原因|为哪样|为么事|为么|甚原因|门儿清|掰扯|细说|细细|完整解释|说明|原理|机制|why|because|reason|basis|explanation|이유|때문|근거|판단|설명)/i.test(
      text
    );
  const hasHelpBoundary =
    /(120|医生|药师|大夫|先生|就医|医院|急诊|求助|call|emergency|doctor|pharmacist|hospital|help|의사|약사|병원|응급|도움)/i.test(
      text
    );
  const hasTemplateStructure =
    /^#{1,6}\s+\S+/m.test(text) ||
    /^\s*\|.+\|\s*$/m.test(text) ||
    /^\s*[-*_| ]{3,}\s*$/m.test(text) ||
    /^\s*(?:快速回答|安全问药|详细解释|风险等级|结论|下一步|建议|原因|判断依据|原因与判断依据|风险边界|说明|现在先做|日常管理|何时联系医生|何时立即拨打|资料来源|公开资料来源)[：:]/m.test(
      text
    );
  const hasStructuredList =
    listCount > 0 ||
    /^\s*(?:[-*]|\d+[.)、])\s+\S+/m.test(text);

  if (mode === "quick") {
    return (
      text.length >= 8 &&
      text.length <= 240 &&
      !hasTemplateStructure &&
      !hasStructuredList &&
      paragraphCount === 1 &&
      sentenceCount >= 1 &&
      sentenceCount <= 2
    );
  }
  if (mode === "safety") {
    return (
      !hasTemplateStructure &&
      !hasStructuredList &&
      text.length >= 36 &&
      text.length <= 900 &&
      paragraphCount >= 1 &&
      paragraphCount <= 3 &&
      sentenceCount >= 2 &&
      sentenceCount <= 6 &&
      hasAction &&
      (hasHelpBoundary ||
        /补充|核对|查看|确认|风险|注意|不要|边界|条件|不会|不能|明确/.test(
          text
        )) &&
      !/详细说明|完整解释/.test(text)
    );
  }
  return (
    !hasTemplateStructure &&
    !hasStructuredList &&
    text.length >= 110 &&
    text.length <= 3200 &&
    paragraphCount >= 1 &&
    paragraphCount <= 8 &&
    (sentenceCount >= 4 ||
      (paragraphCount >= 2 && sentenceCount >= 3)) &&
    sentenceCount <= 30 &&
    (hasReason ||
      sentenceCount >= 5 ||
      paragraphCount >= 2) &&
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
