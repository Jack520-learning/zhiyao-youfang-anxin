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

/** 只有真正影响用药判断的已填写字段才会生成提醒，不会替用户下诊断。 */
export function healthProfileCautions(
  profile: Partial<ElderProfile> | undefined | null
): string[] {
  if (!profile) return [];
  const cautions: string[] = [];
  const kidney = profile.kidneyFunction;
  if (
    kidney === "mild" ||
    kidney === "moderate" ||
    kidney === "severe" ||
    kidney === "dialysis"
  ) {
    cautions.push(
      `您的健康资料记录肾功能${KIDNEY_LABELS[kidney]}：部分药物需要按肾功能调整剂量或避免使用，具体是否适用请让医生或药师核对，不要自行改量。`
    );
  }
  if (profile.liverFunction === "impaired") {
    cautions.push(
      "您的健康资料记录肝功能存在异常：部分药物代谢会受影响，用药前请让医生或药师核对。"
    );
  }
  if (profile.swallowingDifficulty === true) {
    cautions.push(
      "您的健康资料记录有吞咽困难：请不要自行把药片掰开、碾碎或嚼碎（缓释片、控释片、肠溶片尤其不能破坏），请让医生或药师确认能否换用更合适的剂型。"
    );
  }
  if (profile.alcoholUse === "occasional" || profile.alcoholUse === "regular") {
    cautions.push(
      `您的健康资料记录${ALCOHOL_LABELS[profile.alcoholUse]}：服药期间尽量不饮酒，尤其是头孢类、甲硝唑、镇静催眠药、降糖药和抗凝药，具体请与医生或药师确认。`
    );
  }
  return cautions;
}

export function isHealthProfileQuery(query: string): boolean {
  const text = query
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
  if (!text) return false;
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
      ? `您填写的健康资料有：${entries
          .map((entry) => `${entry.label}${entry.value}`)
          .join("、")}。`
      : "您还没有填写健康资料。",
    missing.length
      ? `还没有填写：${missing.join("、")}。到“我的 → 健康资料”里补充后，我回答用药问题会更准确。`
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
 * 让“问药识药”能体现全部档案内容。没有额外健康字段时原样返回，不改变既有结果。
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
  const cautions = healthProfileCautions(profile);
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
  const lines = [
    `这次也参考了您健康资料里填写的${summary}。`,
    ...cautions
  ];
  const block = lines.join("\n");
  const message =
    options.answerMode === "quick" ||
    response.message.includes(block)
      ? response.message
      : `${response.message.trimEnd()}\n\n${block}`;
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
