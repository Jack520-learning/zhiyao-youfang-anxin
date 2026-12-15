import type {
  AlcoholUseStatus,
  ElderSex,
  KidneyFunctionStatus,
  LiverFunctionStatus
} from "../types";

export interface MedicalRecordExtraction {
  name: string;
  age?: number;
  sex: ElderSex;
  heightCm?: number;
  weightKg?: number;
  conditions: string[];
  allergies: string[];
  kidneyFunction: KidneyFunctionStatus;
  liverFunction: LiverFunctionStatus;
  swallowingDifficulty?: boolean;
  alcoholUse: AlcoholUseStatus;
  summary: string;
}

const CONDITION_TERMS = [
  "高血压",
  "糖尿病",
  "冠心病",
  "心脏病",
  "心力衰竭",
  "房颤",
  "脑梗死",
  "脑卒中",
  "慢阻肺",
  "哮喘",
  "慢性肾病",
  "肾病综合征",
  "肝硬化",
  "脂肪肝",
  "胃溃疡",
  "骨质疏松",
  "甲状腺功能减退",
  "甲状腺功能亢进",
  "痴呆",
  "帕金森",
  "痛风",
  "高脂血症",
  "贫血"
];

function toPositiveNumber(value?: string): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

function cleanList(values: string[]): string[] {
  const seen = new Set<string>();
  return values
    .map((value) => value.trim())
    .filter((value) => {
      if (
        !value ||
        /^(无|没有|否认|不详|未见|未见异常)$/.test(value) ||
        seen.has(value)
      ) {
        return false;
      }
      seen.add(value);
      return true;
    });
}

function parseAllergies(text: string): string[] {
  if (/(?:否认|无|没有)\s*(?:药物|食物)?过敏史/.test(text)) {
    const remaining = text.replace(
      /(?:否认|无|没有)\s*(?:药物|食物)?过敏史[^。\n]*/g,
      ""
    );
    if (
      !/(?:过敏史|药物过敏史)\s*[:：]?\s*[\u4e00-\u9fa5A-Za-z]/.test(
        remaining
      )
    ) {
      return [];
    }
  }
  const matches = [
    ...text.matchAll(
      /(?:过敏史|药物过敏史|食物过敏史|过敏史及药物过敏史)\s*[:：]?\s*([^\n；;。]{1,60})/g
    )
  ].map((match) => match[1]);
  const allergies: string[] = [];
  for (const value of matches) {
    if (/(无|否认|未见)/.test(value) && !/[、,，]/.test(value)) continue;
    allergies.push(
      ...value
        .replace(/(?:否认|无|有|药物|食物)?过敏(?:史)?/g, "")
        .split(/[、,，/]/)
    );
  }
  return cleanList(allergies).slice(0, 12);
}

function parseKidneyFunction(text: string): KidneyFunctionStatus {
  if (/透析|血液净化/.test(text)) return "dialysis";
  if (
    /尿毒症|慢性肾病\s*[45五]期|CKD\s*[45]|肾功能(?:重度|严重)?不全|肾衰竭/.test(
      text
    )
  ) {
    return "severe";
  }
  if (/慢性肾病\s*3期|CKD\s*3|肾功能中度/.test(text)) return "moderate";
  if (/慢性肾病\s*[12一二]期|CKD\s*[12]|肾功能轻度/.test(text)) return "mild";
  if (/肾功能正常|肌酐正常/.test(text)) return "normal";
  return "unknown";
}

function parseLiverFunction(text: string): LiverFunctionStatus {
  if (/肝功能(?:异常|不全|损害)|肝硬化|转氨酶升高/.test(text)) {
    return "impaired";
  }
  if (/肝功能正常/.test(text)) return "normal";
  return "unknown";
}

function parseAlcoholUse(text: string): AlcoholUseStatus {
  if (/不饮酒|无饮酒|已经戒酒|已戒酒/.test(text)) return "none";
  if (/长期饮酒|经常饮酒|每日饮酒|大量饮酒|酗酒/.test(text)) return "regular";
  if (/偶尔饮酒|少量饮酒/.test(text)) return "occasional";
  return "unknown";
}

export function parseMedicalRecord(text: string): MedicalRecordExtraction {
  const summary = text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 2000);
  const nameMatch = summary.match(
    /(?:患者姓名|姓名)\s*[:：]?\s*([\u4e00-\u9fa5·]{2,12})/
  );
  const ageMatch =
    summary.match(/(?:年龄|岁数)\s*[:：]?\s*(\d{1,3})\s*岁?/) ||
    summary.match(/(\d{1,3})\s*岁/);
  const sexMatch =
    summary.match(/(?:性别)\s*[:：]?\s*(男|女)/) ||
    summary.match(/([男女])\s*性/);
  const heightMatch = summary.match(
    /(?:身高)\s*[:：]?\s*(\d{2,3}(?:\.\d)?)\s*(?:cm|CM|厘米)?/
  );
  const weightMatch = summary.match(
    /(?:体重)\s*[:：]?\s*(\d{2,3}(?:\.\d)?)\s*(?:kg|KG|公斤|千克)?/
  );
  const conditions = cleanList(
    CONDITION_TERMS.filter((term) => summary.includes(term))
  );
  const age = toPositiveNumber(ageMatch?.[1]);
  const sex: ElderSex =
    sexMatch?.[1] === "男"
      ? "male"
      : sexMatch?.[1] === "女"
        ? "female"
        : "unknown";

  return {
    name: nameMatch?.[1]?.trim() || "",
    ...(age && age <= 120 ? { age } : {}),
    sex,
    ...(toPositiveNumber(heightMatch?.[1])
      ? { heightCm: toPositiveNumber(heightMatch?.[1]) }
      : {}),
    ...(toPositiveNumber(weightMatch?.[1])
      ? { weightKg: toPositiveNumber(weightMatch?.[1]) }
      : {}),
    conditions,
    allergies: parseAllergies(summary),
    kidneyFunction: parseKidneyFunction(summary),
    liverFunction: parseLiverFunction(summary),
    ...(/吞咽困难|吞咽障碍|不能吞咽|进食呛咳/.test(summary)
      ? { swallowingDifficulty: true }
      : {}),
    alcoholUse: parseAlcoholUse(summary),
    summary
  };
}

export function mergeCommaList(
  current: string,
  additions: string[]
): string {
  return cleanList([
    ...current.split(/[、,，]/),
    ...additions
  ]).join("、");
}
