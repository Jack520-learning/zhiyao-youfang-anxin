import {
  buildQuickModeAnswer,
  type AnswerMode
} from "./assistantAnswer";

export interface UnavailableAnswerContext {
  currentMedicationNames?: string[];
  age?: number;
  conditions?: string[];
  allergies?: string[];
  sourceChecked?: "local" | "public";
  domainHint?: "medical" | "operation" | "general";
}

export interface UnavailableQuestionAnalysis {
  domain: "medical" | "operation" | "general";
  heading: string;
  understood: string;
  conclusion: string;
  missing: string[];
  boundary: string;
  nextStep: string;
  urgent?: string;
}

const SYMPTOM_GUIDES: Array<{
  pattern: RegExp;
  name: string;
  missing: string[];
  urgent: string;
}> = [
  {
    pattern: /头晕|头昏|眩晕/,
    name: "头晕",
    missing: [
      "什么时候开始、持续多久",
      "当时血压和是否起身后加重",
      "是否伴心慌、恶心、出汗、言语不清或单侧无力",
      "头晕前最近一次服药时间和剂量"
    ],
    urgent:
      "如果出现单侧无力、说话含糊、晕厥、胸痛或呼吸困难，请立即拨打 120。"
  },
  {
    pattern: /胸痛|胸口痛|胸闷|心慌|心悸/,
    name: "胸部不适",
    missing: [
      "胸痛或胸闷的位置、持续时间和严重程度",
      "是否向手臂、肩背或下颌放射",
      "是否伴大汗、恶心、呼吸困难或快晕倒",
      "最近一次服药时间和药物名称"
    ],
    urgent:
      "胸痛持续不缓解、喘不上气、大汗或快晕倒时，请立即拨打 120，不要自行开车。"
  },
  {
    pattern: /咳嗽|咳痰|干咳/,
    name: "咳嗽",
    missing: [
      "干咳还是有痰，以及痰的颜色",
      "持续了几天，是否发热",
      "是否气短、胸痛或夜间加重",
      "近期是否使用止咳药、抗生素或降压药"
    ],
    urgent:
      "出现呼吸困难、胸痛、咳血、嘴唇发紫或意识异常时，请及时就医。"
  },
  {
    pattern: /恶心|呕吐|腹痛|胃痛|肚子疼|腹泻/,
    name: "胃肠道不适",
    missing: [
      "具体部位、开始时间和疼痛或不适程度",
      "与进食、服药的时间关系",
      "是否反复呕吐、黑便、便血、发热或尿量减少",
      "最近使用的药、中药和保健品"
    ],
    urgent:
      "剧烈腹痛、反复呕吐、黑便呕血、意识异常或明显脱水时，请尽快就医。"
  },
  {
    pattern: /发热|发烧|高烧/,
    name: "发热",
    missing: [
      "准确体温、发热持续天数",
      "是否伴咳嗽、胸闷、尿痛或意识变化",
      "是否已使用退热药及其剂量",
      "既往慢病、肝肾情况和正在使用的药"
    ],
    urgent:
      "高热不退、呼吸困难、意识模糊、抽搐或老人整体状态明显变差时，请及时就医。"
  }
];

const CONDITION_NAMES = [
  "高血压",
  "糖尿病",
  "心衰",
  "房颤",
  "肾病",
  "肝病",
  "哮喘",
  "慢阻肺",
  "痴呆",
  "帕金森",
  "癫痫",
  "甲状腺疾病",
  "癌症"
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[，。！？、,.!?；;：:（）()]/g, "");
}

function excerpt(value: string, maxLength = 46): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > maxLength
    ? `${clean.slice(0, maxLength)}…`
    : clean;
}

function currentMedicationText(
  context: UnavailableAnswerContext
): string {
  const names = Array.from(
    new Set(
      (context.currentMedicationNames || [])
        .map((name) => name.trim())
        .filter(Boolean)
    )
  ).slice(0, 8);
  return names.length
    ? `当前用药档案中有：${names.join("、")}。`
    : "当前用药档案里还没有已确认的在用药物。";
}

function symptomAnalysis(
  query: string,
  normalized: string,
  context: UnavailableAnswerContext
): UnavailableQuestionAnalysis | undefined {
  const guide = SYMPTOM_GUIDES.find((item) =>
    item.pattern.test(normalized)
  );
  if (!guide) return undefined;
  return {
    domain: "medical",
    heading: `关于${guide.name}的具体分析`,
    understood: `您说“${excerpt(query)}”，这是关于${guide.name}本身的问题，并没有明确指出某一种药物或剂量。`,
    conclusion: `您提到${guide.name}，但还没有说明${guide.missing.slice(0, 3).join("、")}，所以现在不能判断原因，也不能直接归因于某一种药。`,
    missing: [
      ...guide.missing,
      ...(context.currentMedicationNames?.length
        ? []
        : ["当前正在服用的全部药物"])
    ],
    boundary: `${guide.name}可能来自血压、基础疾病、脱水、药物或其他原因；${currentMedicationText(context)}缺少发生背景和伴随症状时不能猜测。`,
    nextStep: `请补充${guide.missing.slice(0, 3).join("、")}；${guide.urgent}`,
    urgent: guide.urgent
  };
}

function interactionAnalysis(
  query: string,
  normalized: string,
  context: UnavailableAnswerContext
): UnavailableQuestionAnalysis | undefined {
  if (
    !/(相互作用|同服|一起吃|联合用药|重复成分|药物冲突|用药冲突)/.test(
      normalized
    )
  ) {
    return undefined;
  }
  return {
    domain: "medical",
    heading: "联合用药缺少具体名称和剂量",
    understood: `您问的是“${excerpt(query)}”，属于联合用药、重复成分或相互作用核对。`,
    conclusion: `这是联合用药核对问题，但当前缺少准备一起使用的完整药名、规格和实际剂量，现有信息不足以判断具体冲突。`,
    missing: [
      "每一种药的完整名称或通用名",
      "每种药的规格和每次实际服用剂量",
      "是否包含中药、保健品或自行购买的药",
      "正在服用的时间和是否已经一起服用"
    ],
    boundary: `${currentMedicationText(context)}即使档案内未发现冲突，也不能据此认定新增药物安全。`,
    nextStep:
      "请逐项补充药名、规格和剂量，或直接说“核对我现在吃的药有没有重复成分或相互作用”；不要自行同时加用或停药。"
  };
}

function medicationAnalysis(
  query: string,
  normalized: string,
  context: UnavailableAnswerContext
): UnavailableQuestionAnalysis | undefined {
  if (
    !/(药|胶囊|片剂|颗粒|口服液|注射液|滴剂|软膏|喷雾剂|mg|毫升)/i.test(
      normalized
    )
  ) {
    return undefined;
  }
  const explicitMedicine =
    query.match(
      /[\u4e00-\u9fa5A-Za-z0-9·-]{2,24}(?:片|胶囊|颗粒|口服液|滴剂|注射液|软膏|喷雾剂|混悬液|散)/
    )?.[0] || "";
  const asksDose =
    /(吃多少|用量|剂量|几片|一次吃|每天吃|怎么吃|什么时候吃)/.test(
      normalized
    );
  if (explicitMedicine) {
    return {
      domain: "medical",
      heading: `关于“${explicitMedicine}”还缺少可靠资料`,
      understood: `您问的是“${excerpt(query)}”，其中可以识别出药名“${explicitMedicine}”。`,
      conclusion: `我识别到药名“${explicitMedicine}”，但当前药品资料库没有匹配到该药的明确记录，因此不能可靠读取它专属的用法、剂量、禁忌或相互作用。`,
      missing: [
        "药盒正面完整名称和通用名",
        "包装规格与每片或每袋含量",
        "医生处方或说明书上的实际服用剂量",
        "正在同时使用的其他处方药、中药和保健品"
      ],
      boundary: `${currentMedicationText(context)}没有匹配到该药的可靠资料时，不能把它猜成名称相近的其他药物。`,
      nextStep:
        "请补充完整药名和规格，或直接说“帮我识别药盒照片”；不要按名称相近的药自行估算剂量。"
    };
  }
  if (asksDose) {
    return {
      domain: "medical",
      heading: "剂量问题缺少药物和个人条件",
      understood: `您问的是“${excerpt(query)}”，重点在每次用量、服用次数或具体服法。`,
      conclusion:
        "这是剂量或服法问题，但还没有明确的药名、单次规格，以及年龄、肝肾功能等会改变判断的条件。",
      missing: [
        "药盒上的完整药名、通用名和规格",
        "处方或说明书要求的一次用量和每日次数",
        "年龄、体重、肝肾功能及吞咽情况",
        "是否同时在吃其他药、中药或保健品"
      ],
      boundary: `${currentMedicationText(context)}不同规格不能直接按“一片”换算，缺少这些条件时不能给出具体剂量。`,
      nextStep:
        "请提供药盒正面和说明书规格；如果是在问当前档案中的药，请直接说出药名并问“这个药怎么吃”。"
    };
  }
  return {
    domain: "medical",
    heading: "这处用药指向还不能唯一确认",
    understood: `您说“${excerpt(query)}”，能识别为用药问题，但“这种药／这个药”没有指向唯一药物。`,
    conclusion:
      "这句话缺少能唯一定位药物的名称或规格，无法判断您说的是当前哪一种药，也无法可靠回答它的作用、剂量或禁忌。",
    missing: [
      "具体药名或通用名",
      "药盒上的规格和剂型",
      "实际服用剂量与时间",
      "正在同时使用的其他药物"
    ],
    boundary: `${currentMedicationText(context)}同名药、不同规格和复方制剂不能混为一谈，缺少名称时不能猜测。`,
    nextStep:
      "请补出具体药名和规格，或直接说“帮我识别药盒照片”；也可以点本条下面的用药核对提示继续。"
  };
}

function conditionAnalysis(
  query: string,
  normalized: string
): UnavailableQuestionAnalysis | undefined {
  const condition = CONDITION_NAMES.find((name) =>
    normalized.includes(name)
  );
  if (!condition) return undefined;
  return {
    domain: "medical",
    heading: `关于“${condition}”还缺少具体关注点`,
    understood: `您说“${excerpt(query)}”，涉及“${condition}”这一疾病背景。`,
    conclusion: `您提到“${condition}”，但没有说明现在最想判断的是用药、症状变化、指标控制还是复诊安排，也没有提供当前用药，因此不能给出针对性结论。`,
    missing: [
      "医生确认的完整疾病名称和目前阶段",
      "当前最想判断的一项具体问题",
      "目前使用的药物、剂量和最近变化",
      "最近的血压、血糖、检查结果或症状变化"
    ],
    boundary:
      "“有这个病”本身不足以决定能不能吃某种药；必须同时看具体药名、剂量、肝肾功能和其他用药。",
    nextStep:
      "请按“疾病 + 具体问题 + 当前用药”补充，例如“高血压现在吃氨氯地平，想问漏服怎么办”。"
  };
}

function operationAnalysis(
  query: string,
  normalized: string
): UnavailableQuestionAnalysis | undefined {
  const voiceRelated =
    /(音色|声音|朗读|播报|voice|sound|목소리|음색)/.test(normalized);
  if (voiceRelated) {
    return {
      domain: "operation",
      heading: "调整朗读音色还缺少目标",
      understood: `您说“${excerpt(query)}”，是在调整应用的朗读声音。`,
      conclusion:
        "这句话没有说明要换成哪一种音色，所以还不能确定应该改成温和女声、明亮女声、清晰男声还是沉稳男声。",
      missing: [
        "目标音色：温和女声、明亮女声、清晰男声、沉稳男声或我的专属音色"
      ],
      boundary:
        "目标不明确时不会直接改动您当前的朗读音色，也不会假装已经切换成功。",
      nextStep:
        "请直接说“换成温和女声”或“换成清晰男声”，我会进入确认并在确认后切换。"
    };
  }
  if (
    !/(打开|进入|关闭|切换|调整|调大|调小|设置|新增|添加|删除|修改|导出|打印|记录|拍照|识别|提醒|播放|停止)/.test(
      normalized
    )
  ) {
    return undefined;
  }
  return {
    domain: "operation",
    heading: "这项操作还缺少明确对象或目标",
    understood: `您说“${excerpt(query)}”，能识别为应用操作请求。`,
    conclusion:
      "当前语句没有明确匹配到具体页面、按钮或设置值，因此还不能确定要执行哪一步。",
    missing: [
      "要操作页面或功能名称",
      "具体目标值，例如调大、关闭、打开或选择哪一项"
    ],
    boundary:
      "没有匹配到明确功能时不会跳到无关页面，也不会把没有执行的操作说成已经完成。",
    nextStep:
      "请补充“功能 + 目标”的说法，例如“把字体调大一点”“打开今日”或“换成温和女声”。"
  };
}

function generalAnalysis(
  query: string,
  normalized: string,
  context: UnavailableAnswerContext
): UnavailableQuestionAnalysis {
  const checkedPublic = context.sourceChecked === "public";
  const asksQuestion =
    /[？?]|什么|为什么|怎么|能不能|可以吗|是否|有没有|多少|多久|哪里|如何/.test(
      normalized
    );
  const conclusion = checkedPublic
    ? `公开资料检索暂时没有找到能可靠说明“${excerpt(query)}”的内容。`
    : asksQuestion
      ? `您问的“${excerpt(query)}”，我还需要多了解一点，才能答得准确。`
      : `我听到“${excerpt(query)}”了，不过还没弄明白您想让我帮什么。`;
  let missing: string[];
  let nextStep: string;
  if (/(为什么|原因|原理|为啥)/.test(normalized)) {
    missing = [
      "发生了什么现象",
      "出现时间",
      "您想解释原因还是处理办法"
    ];
    nextStep = "请补充现象、出现时间和想问的原因。";
  } else if (/(是什么|什么意思|区别|含义)/.test(normalized)) {
    missing = [
      "完整名称",
      "使用场景",
      "要比较的两个对象"
    ];
    nextStep = "请说出完整名称和场景；比较时请给出两个对象。";
  } else if (/(怎么|如何|怎样|怎么办)/.test(normalized)) {
    missing = [
      "要处理的对象",
      "现在的情况",
      "希望达到的结果"
    ];
    nextStep = "请说明对象、现在的情况和希望得到的结果。";
  } else {
    missing = [
      "具体想问的药名、症状或页面功能",
      "现在的情况",
      "希望我帮您判断或完成什么"
    ];
    nextStep =
      "您可以直接说是想问药、身体不舒服，还是想让我帮您做某项操作。";
  }
  return {
    domain: "general",
    heading: checkedPublic
      ? "公开资料暂时没有找到足够依据"
      : "需要补充关键信息才能回答",
    understood: asksQuestion
      ? `您问的是“${excerpt(query)}”。`
      : `您说的是“${excerpt(query)}”。`,
    conclusion,
    missing,
    boundary: checkedPublic
      ? "现有检索结果不足以支持确定答案。"
      : "信息还不够时，我不想凭猜测给您结论。",
    nextStep
  };
}

export function analyzeUnavailableQuestion(
  query: string,
  context: UnavailableAnswerContext = {}
): UnavailableQuestionAnalysis {
  const cleanQuery = query.trim() || "您刚才的问题";
  const normalized = normalize(cleanQuery);
  if (context.domainHint === "operation") {
    const operation = operationAnalysis(cleanQuery, normalized);
    if (operation) return operation;
  }
  if (context.domainHint !== "operation") {
    const symptom = symptomAnalysis(cleanQuery, normalized, context);
    if (symptom) return symptom;
    const interaction = interactionAnalysis(
      cleanQuery,
      normalized,
      context
    );
    if (interaction) return interaction;
    const medication = medicationAnalysis(
      cleanQuery,
      normalized,
      context
    );
    if (medication) return medication;
    const condition = conditionAnalysis(cleanQuery, normalized);
    if (condition) return condition;
  }
  const operation = operationAnalysis(cleanQuery, normalized);
  if (operation) return operation;
  return generalAnalysis(cleanQuery, normalized, context);
}

function formatAnalysisByMode(
  analysis: UnavailableQuestionAnalysis,
  answerMode: AnswerMode
): string {
  if (answerMode === "quick") {
    return buildQuickModeAnswer(
      analysis.conclusion,
      analysis.nextStep,
      ""
    );
  }
  const urgent =
    analysis.urgent &&
    !analysis.nextStep.includes(analysis.urgent)
      ? ` ${analysis.urgent}`
      : "";
  if (answerMode === "detailed") {
    return [
      analysis.conclusion,
      `目前还不能直接下结论，因为还缺少${analysis.missing.join("、")}。${analysis.boundary}`,
      `${analysis.nextStep}${urgent}`
    ].join("\n\n");
  }
  return [
    `${analysis.conclusion}${analysis.boundary}`,
    `${analysis.nextStep}${urgent}`
  ].join("\n\n");
}

export function buildUnavailableAnswerFromAnalysis(
  analysis: UnavailableQuestionAnalysis,
  answerMode: AnswerMode = "quick"
): string {
  return formatAnalysisByMode(analysis, answerMode);
}

export function buildUnavailableAnswer(
  query: string,
  answerMode: AnswerMode = "quick",
  context: UnavailableAnswerContext = {}
): string {
  return buildUnavailableAnswerFromAnalysis(
    analyzeUnavailableQuestion(query, context),
    answerMode
  );
}
