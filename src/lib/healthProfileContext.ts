import type {
  AlcoholUseStatus,
  AssistantResponse,
  ElderProfile,
  ElderSex,
  KidneyFunctionStatus,
  LiverFunctionStatus
} from "../types";

export const SEX_LABELS: Record<ElderSex, string> = {
  unknown: "未填写",
  male: "男",
  female: "女"
};

export const KIDNEY_LABELS: Record<KidneyFunctionStatus, string> = {
  unknown: "未填写",
  normal: "正常",
  mild: "轻度异常",
  moderate: "中度异常",
  severe: "重度异常",
  dialysis: "透析中"
};

export const LIVER_LABELS: Record<LiverFunctionStatus, string> = {
  unknown: "未填写",
  normal: "正常",
  impaired: "存在异常"
};

export const ALCOHOL_LABELS: Record<AlcoholUseStatus, string> = {
  unknown: "未填写",
  none: "不饮酒",
  occasional: "偶尔饮酒",
  regular: "经常饮酒"
};

export interface HealthProfileEntry {
  label: string;
  value: string;
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && String(value).trim() !== "";
}

/**
 * 返回老人已经填写的全部健康资料。未填写的字段不进入结果，
 * 避免把“未填写”误当成“正常”。
 */
export function healthProfileEntries(
  profile: Partial<ElderProfile> | undefined | null
): HealthProfileEntry[] {
  if (!profile) return [];
  const entries: HealthProfileEntry[] = [];
  if (profile.sex && profile.sex !== "unknown") {
    entries.push({ label: "性别", value: SEX_LABELS[profile.sex] });
  }
  if (typeof profile.age === "number" && profile.age > 0) {
    entries.push({ label: "年龄", value: `${profile.age}岁` });
  }
  if (profile.heightCm && profile.heightCm > 0) {
    entries.push({ label: "身高", value: `${profile.heightCm}cm` });
  }
  if (profile.weightKg && profile.weightKg > 0) {
    entries.push({ label: "体重", value: `${profile.weightKg}kg` });
  }
  if (profile.kidneyFunction && profile.kidneyFunction !== "unknown") {
    entries.push({
      label: "肾功能",
      value: KIDNEY_LABELS[profile.kidneyFunction]
    });
  }
  if (profile.liverFunction && profile.liverFunction !== "unknown") {
    entries.push({
      label: "肝功能",
      value: LIVER_LABELS[profile.liverFunction]
    });
  }
  if (typeof profile.swallowingDifficulty === "boolean") {
    entries.push({
      label: "吞咽情况",
      value: profile.swallowingDifficulty ? "有吞咽困难" : "无吞咽困难"
    });
  }
  if (profile.alcoholUse && profile.alcoholUse !== "unknown") {
    entries.push({
      label: "饮酒情况",
      value: ALCOHOL_LABELS[profile.alcoholUse]
    });
  }
  if (profile.conditions?.length) {
    entries.push({
      label: "慢病/基础疾病",
      value: profile.conditions.join("、")
    });
  }
  if (profile.allergies?.length) {
    entries.push({
      label: "过敏史",
      value: profile.allergies.join("、")
    });
  }
  if (hasValue(profile.medicalRecordSummary)) {
    entries.push({
      label: "病历摘要",
      value: String(profile.medicalRecordSummary).trim().slice(0, 300)
    });
  }
  return entries;
}

export function healthProfileSummaryText(
  profile: Partial<ElderProfile> | undefined | null
): string {
  return healthProfileEntries(profile)
    .map((entry) => `${entry.label}：${entry.value}`)
    .join("；");
}

function normalizedProfileTerms(values: string[] | undefined): string[] {
  return Array.from(
    new Set(
      (values || [])
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )
  ).sort((left, right) => left.localeCompare(right, "zh-CN"));
}

/**
 * 只包含会影响用药判断的健康字段；称呼、时区和朗读设置变化不会触发
 * 对话或风险数据刷新。
 */
export function healthProfileSignature(
  profile: Partial<ElderProfile> | undefined | null
): string {
  if (!profile) return "";
  return JSON.stringify({
    age: Number(profile.age) || 0,
    conditions: normalizedProfileTerms(profile.conditions),
    allergies: normalizedProfileTerms(profile.allergies),
    sex: profile.sex || "unknown",
    heightCm: Number(profile.heightCm) || 0,
    weightKg: Number(profile.weightKg) || 0,
    kidneyFunction: profile.kidneyFunction || "unknown",
    liverFunction: profile.liverFunction || "unknown",
    swallowingDifficulty:
      typeof profile.swallowingDifficulty === "boolean"
        ? profile.swallowingDifficulty
        : null,
    alcoholUse: profile.alcoholUse || "unknown",
    medicalRecordSummary: String(
      profile.medicalRecordSummary || ""
    )
      .trim()
      .slice(0, 2000)
  });
}

type HealthProfileCautionKey =
  | "kidney"
  | "liver"
  | "swallowing"
  | "alcohol";

interface HealthProfileCautionItem {
  key: HealthProfileCautionKey;
  text: string;
  priority: number;
}

function healthProfileCautionItems(
  profile: Partial<ElderProfile> | undefined | null
): HealthProfileCautionItem[] {
  if (!profile) return [];
  const cautions: HealthProfileCautionItem[] = [];
  const kidney = profile.kidneyFunction;
  if (
    kidney === "mild" ||
    kidney === "moderate" ||
    kidney === "severe" ||
    kidney === "dialysis"
  ) {
    cautions.push({
      key: "kidney",
      priority:
        kidney === "severe" || kidney === "dialysis"
          ? 7
          : kidney === "moderate"
            ? 5
            : 4,
      text: `您肾功能${KIDNEY_LABELS[kidney]}，有些药需要按肾功能减量或避开，具体先让医生或药师核对，别自己加量、减量或停药。`
    });
  }
  if (profile.liverFunction === "impaired") {
    cautions.push({
      key: "liver",
      priority: 5,
      text: "您肝功能不太好，有些药在体内代谢会慢一些，用药前让医生或药师核对，先别自行加量。"
    });
  }
  if (profile.swallowingDifficulty === true) {
    cautions.push({
      key: "swallowing",
      priority: 3,
      text: "您吞咽药片有困难，缓释片、控释片和肠溶片先别自己掰开、压碎或嚼碎，用药前可以请医生或药师换成更容易吞服的剂型。"
    });
  }
  if (profile.alcoholUse === "occasional" || profile.alcoholUse === "regular") {
    cautions.push({
      key: "alcohol",
      priority: 2,
      text:
        profile.alcoholUse === "regular"
          ? "您平时经常喝酒，服药期间最好先戒酒，尤其是头孢、甲硝唑、安眠药、降糖药和抗凝药，具体先问医生或药师。"
          : "您平时偶尔会喝酒，服药期间尽量先别喝，尤其是头孢、甲硝唑、安眠药、降糖药和抗凝药，具体先问医生或药师。"
    });
  }
  return cautions;
}

/** 只有真正影响用药判断的已填写字段才会生成提醒，不会替用户下诊断。 */
export function healthProfileCautions(
  profile: Partial<ElderProfile> | undefined | null
): string[] {
  return healthProfileCautionItems(profile).map((item) => item.text);
}

const HEALTH_CAUTION_HINTS: Record<
  HealthProfileCautionKey,
  RegExp
> = {
  kidney:
    /肾|尿量|透析|布洛芬|二甲双胍|造影|非甾体|止痛药|庆大霉素|万古霉素|利尿剂/,
  liver: /肝|对乙酰氨基酚|他汀|抗真菌|抗结核|代谢/,
  swallowing:
    /吞|片|胶囊|颗粒|缓释|控释|肠溶|口崩|剂型|掰开|压碎|嚼碎|药片|药丸/,
  alcohol:
    /酒|头孢|甲硝唑|替硝唑|安眠|镇静|唑仑|西泮|降糖|胰岛素|抗凝|华法林|阿司匹林|氯吡格雷/
};

const HEALTH_CAUTION_COVERAGE: Record<
  HealthProfileCautionKey,
  RegExp
> = {
  kidney:
    /(?:肾功能|肾不好|肾功).{0,70}(?:减量|避开|核对|医生|药师|注意|问清楚)/,
  liver:
    /(?:肝功能|肝不好|肝脏).{0,70}(?:减量|代谢|核对|医生|药师|注意|问清楚)/,
  swallowing:
    /(?:吞咽|吞药|咽药).{0,80}(?:先别|别掰|不要掰|压碎|嚼碎|剂型|医生|药师|换药)/,
  alcohol:
    /(?:喝酒|饮酒|酒精).{0,80}(?:先别|尽量|避免|不要|戒酒|医生|药师|暂停)/
};

function selectRelevantHealthCautionItems(
  profile: Partial<ElderProfile> | undefined | null,
  query: string,
  answerMode: "quick" | "safety" | "detailed"
): HealthProfileCautionItem[] {
  if (answerMode === "quick") return [];
  const normalizedQuery = query.replace(/\s+/g, "");
  const asksWholeCurrentMedicationUsage =
    /(?:这些药|这几种药|当前药|我的药)/.test(normalizedQuery) &&
    /(?:怎么吃|怎么用|怎么安排|吃几次|什么时候吃)/.test(
      normalizedQuery
    );
  return healthProfileCautionItems(profile)
    .filter(
      (item) =>
        asksWholeCurrentMedicationUsage ||
        HEALTH_CAUTION_HINTS[item.key].test(normalizedQuery)
    )
    .map((item, index) => ({
      ...item,
      index,
      score:
        item.priority +
        (HEALTH_CAUTION_HINTS[item.key].test(normalizedQuery)
          ? 6
          : 0)
    }))
    .sort(
      (left, right) =>
        right.score - left.score || left.index - right.index
    )
    .slice(0, answerMode === "detailed" ? 3 : 2)
    .map((item) => ({
      key: item.key,
      text: item.text,
      priority: item.priority
    }));
}

function cautionAlreadyCovered(
  message: string,
  item: HealthProfileCautionItem
): boolean {
  const compactMessage = message.replace(/\s+/g, "");
  const compactText = item.text.replace(/\s+/g, "");
  return (
    compactMessage.includes(compactText) ||
    HEALTH_CAUTION_COVERAGE[item.key].test(message)
  );
}

function removeExactDuplicateBlocks(
  message: string,
  cautionTexts: string[]
): string {
  let next = message;
  for (const caution of cautionTexts) {
    const first = next.indexOf(caution);
    if (first < 0) continue;
    const afterFirst = first + caution.length;
    next =
      next.slice(0, afterFirst) +
      next
        .slice(afterFirst)
        .split(caution)
        .join("");
  }
  return next.replace(/\n{3,}/g, "\n\n").trim();
}

export function isHealthProfileQuery(query: string): boolean {
  const text = query
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
  if (!text) return false;
  if (
    /(?:怎么|怎样|如何|在哪|哪里).{0,12}(?:修改|编辑|更改|更新|改).{0,16}(?:用药信息|用药资料|药物信息|药物资料|药品信息|药品资料|服药信息|药物剂量|用药剂量|服药时间|服药提醒|剩余药量|余量|健康资料|健康档案|档案)/.test(
      text
    ) ||
    /(?:修改|编辑|更改|更新).{0,12}(?:用药信息|用药资料|药物信息|药物资料|药品信息|药品资料|服药信息|药物剂量|用药剂量|服药时间|服药提醒|剩余药量|余量|健康资料|健康档案|档案).{0,8}(?:怎么|如何|在哪|哪里)/.test(
      text
    )
  ) {
    return false;
  }
  // 问具体药物能不能吃/怎么吃时，不拦截成“念档案”。
  if (
    /(能吃吗|能不能吃|可以吃吗|怎么吃|吃多少|吃几次|副作用|禁忌|同服|一起吃|相互作用|漏服|补服|停药|换药|剂量|用量)/.test(
      text
    ) ||
    /(能|可以|能不能|可不可以|适合|该不该).{0,10}(吃|用|服)/.test(text)
  ) {
    return false;
  }
  return (
    /(我的|我填的|我写的|我登记的|我自己的|我上传的)?(健康资料|健康档案|健康信息|身体资料|档案)/.test(
      text
    ) ||
    /我(有|是)?(什么|哪些|啥)(病|慢病|基础病|过敏)/.test(text) ||
    /我对(什么|啥|哪些)(东西)?过敏/.test(text) ||
    /(我|我的)(性别|年龄|身高|体重|肾功能|肝功能|吞咽|饮酒)/.test(text) ||
    /我(的)?(身体|健康)(情况|状况)(怎么样|如何|是什么)/.test(text)
  );
}

export function buildHealthProfileAnswer(
  profile: Partial<ElderProfile> | undefined | null
): AssistantResponse {
  const entries = healthProfileEntries(profile);
  const cautions = healthProfileCautions(profile);
  const missing: string[] = [];
  if (!profile?.sex || profile.sex === "unknown") missing.push("性别");
  if (!profile?.age) missing.push("年龄");
  if (!profile?.heightCm) missing.push("身高");
  if (!profile?.weightKg) missing.push("体重");
  if (!profile?.kidneyFunction || profile.kidneyFunction === "unknown") {
    missing.push("肾功能");
  }
  if (!profile?.liverFunction || profile.liverFunction === "unknown") {
    missing.push("肝功能");
  }
  if (typeof profile?.swallowingDifficulty !== "boolean") {
    missing.push("吞咽情况");
  }
  if (!profile?.alcoholUse || profile.alcoholUse === "unknown") {
    missing.push("饮酒情况");
  }
  if (!profile?.conditions?.length) missing.push("慢病/基础疾病");
  if (!profile?.allergies?.length) missing.push("过敏史");
  const message = [
    entries.length
      ? `您现在填的是：${entries
          .map((entry) => `${entry.label}${entry.value}`)
          .join("、")}。`
      : "您还没有填写健康资料。",
    missing.length
      ? `还缺${missing.join("、")}。可以在“我的 → 健康资料”里补充，我回答用药问题会更准确。`
      : "",
    ...cautions
  ]
    .filter(Boolean)
    .join("\n");
  return {
    message,
    riskCheck: {
      id: `profile-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      level: "low",
      title: "您的健康资料",
      summary: message,
      nextStep: missing.length
        ? "可以在“我的 → 健康资料”里补充未填写项。"
        : "健康资料已填写完整，用药问题可以继续问我。",
      reasons: [
        `已读取${entries.length}项健康资料`,
        ...cautions
      ],
      sourceIds: ["src-user-profile"],
      involvedMedicationIds: [],
      medicationSnapshot: [],
      createdAt: new Date().toISOString(),
      trackInRiskSummary: false
    },
    stages: [
      { id: "profile-read", label: "读取健康资料", status: "done" },
      { id: "profile-answer", label: "整理已填写内容", status: "done" }
    ],
    mode: "rules",
    groundingOnly: true
  };
}

const MEDICATION_HINT =
  /药|片|粒|胶囊|颗粒|剂|服|吃|喝|剂量|用量|副作用|不良反应|禁忌|同服|联用|相互作用|漏服|补服|停药|换药|提醒|血压|血糖|肝|肾|过敏|头晕|疼|痛|不舒服|难受|恶心|心慌|胸闷|失眠|睡眠|饮酒|酒|保健|中药|草本/;

/**
 * 本地规则回答只按题目给出结论，这里把老人已填写的健康资料补充进回答，
 * 只自然带入和当前问题相关的重点异常项，不整段复述档案。没有相关项时原样返回。
 */
export function applyHealthProfileContext(
  response: AssistantResponse,
  profile: Partial<ElderProfile> | undefined | null,
  options: {
    query: string;
    dailyConversation?: boolean;
    generalKnowledge?: boolean;
    answerMode?: "quick" | "safety" | "detailed";
  }
): AssistantResponse {
  if (options.dailyConversation || options.generalKnowledge) return response;
  const entries = healthProfileEntries(profile);
  const hasExtraHealthFields = Boolean(
    profile &&
      (profile.sex ||
        profile.heightCm ||
        profile.weightKg ||
        (profile.kidneyFunction && profile.kidneyFunction !== "unknown") ||
        (profile.liverFunction && profile.liverFunction !== "unknown") ||
        typeof profile.swallowingDifficulty === "boolean" ||
        (profile.alcoholUse && profile.alcoholUse !== "unknown") ||
        profile.medicalRecordSummary)
  );
  if (!entries.length || !hasExtraHealthFields) return response;
  if (!MEDICATION_HINT.test(options.query)) return response;
  if (response.riskCheck.level === "emergency") return response;

  const summary = entries
    .filter((entry) => entry.label !== "病历摘要")
    .map((entry) => `${entry.label}${entry.value}`)
    .join("，");
  const relevantItems = selectRelevantHealthCautionItems(
    profile,
    options.query,
    options.answerMode || "safety"
  );
  const missingCautions = relevantItems.filter(
    (item) => !cautionAlreadyCovered(response.message, item)
  );
  const message = removeExactDuplicateBlocks(
    [
      response.message.trimEnd(),
      ...missingCautions.map((item) => item.text)
    ]
      .filter(Boolean)
      .join("\n\n"),
    relevantItems.map((item) => item.text)
  );
  return {
    ...response,
    message,
    riskCheck: {
      ...response.riskCheck,
      reasons: Array.from(
        new Set([
          ...(response.riskCheck.reasons || []),
          `健康资料：${summary}`
        ])
      )
    }
  };
}
