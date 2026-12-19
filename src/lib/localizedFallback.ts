import type {
  AssistantResponse,
  FamilyAlert,
  Medication,
  RiskCheck
} from "../types";
import {
  getAppLocale,
  getChineseDialect,
  getCustomDialectName,
  getDialectDefinition,
  getSpeechScenarioLabel,
  tr,
  type AppLocale,
  type ChineseDialect
} from "./i18n";
import { localizeQueryForRuleAnalysis } from "./queryLanguage";
import { localizeDrugNameFromDictionary } from "./nameDictionaries";
import { formatRefillAlertCopy } from "./refill";
import { formatDiscomfortAlertCopy } from "./discomfort";
import {
  DIALECT_DOSE_CONFIRMATIONS,
  dialectProfileForId
} from "./dialectProfiles";
import {
  buildQuickModeAnswer,
  type AnswerMode
} from "./assistantAnswer";
import type { DialogueSubjectContext } from "./dialogueSubject";

type LocalizedIntent =
  | "emergency"
  | "high-risk"
  | "medium-risk"
  | "missed-dose"
  | "interaction"
  | "side-effect"
  | "usage"
  | "storage"
  | "price"
  | "reminder"
  | "general"
  | "daily"
  | "fallback";

interface DialectProfile {
  opening: string;
  emergency: string;
  highRisk: string;
  mediumRisk: string;
  missedDose: string;
  interaction: string;
  sideEffect: string;
  usage: string;
  storage: string;
  price: string;
  reminder: string;
  fallback: string;
  close: string;
  medsPrefix: string;
  riskBoundary: string;
  action: string;
  seekHelp: string;
  headings: {
    safety: string;
    detailed: string;
    reason: string;
    management: string;
    help: string;
    emergency: string;
  };
}

const DIALECT_PROFILES: Partial<
  Record<ChineseDialect, Partial<DialectProfile>>
> = {
  northeastern: {
    opening: "咱把话说清楚：",
    emergency: "可别耽搁，赶紧喊身边的人帮忙，打 120，尽快去医院。",
    highRisk: "这药得先问医生或药师，别自己加量、减量、停药，也别自己搭配着吃。",
    mediumRisk: "吃药前先跟医生或药师核对一下，别自己拿主意改剂量。",
    missedDose: "漏吃了别自己补双倍，按处方问医生或药师该咋整。",
    interaction: "这几种药别自己合着吃，先让医生或药师给核对明白。",
    sideEffect: "吃完不得劲，先别自己停药或改量，赶紧问医生或药师；要是胸痛、喘不上气，马上打 120。",
    usage: "按处方或说明书吃，药名、剂量和时间整不明白就先问医生或药师。",
    storage: "按说明书保存，包装和说明别扔，拿不准就问药师。",
    price: "具体价钱咱这儿查不准，按药房价格或购买记录来。",
    reminder: "到“用药”里选这个药，把提醒打开，再核对次数和时间，最后去“今日”看一眼。",
    fallback: "用药安全最要紧，别自己加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最要紧。"
  },
  sichuan: {
    opening: "莫慌哈，先把事情说清楚：",
    emergency: "莫耽搁，赶紧喊身边的人帮忙，打 120，尽快去医院。",
    highRisk: "这个药要先问医生或药师，莫自己加量、减量、停药，也莫自己搭配到吃。",
    mediumRisk: "吃药前先跟医生或药师核对一下，莫自己改剂量。",
    missedDose: "漏吃了莫自己补双倍，按处方问医生或药师该咋个处理。",
    interaction: "这几种药莫自己混到吃，先让医生或药师核对清楚。",
    sideEffect: "吃了不得劲，先莫自己停药或改量，赶紧问医生或药师；要是胸痛、喘不上气，马上打 120。",
    usage: "按处方或说明书吃，药名、剂量和时间整不明白就先问医生或药师。",
    storage: "按说明书保存，包装和说明留好，拿不准就问药师。",
    price: "具体价钱这儿查不准，按药房价格或购买记录来。",
    reminder: "到“用药”里选这个药，把提醒打开，再核对次数和时间，最后去“今日”看一下。",
    fallback: "用药安全最要紧，莫自己加量、减量或停药，有疑问先问医生或药师。",
    close: "稳当点最要紧。"
  },
  cantonese: {
    opening: "先同您讲清楚：",
    emergency: "唔好等，即刻叫身边嘅人帮手，打 120，尽快去医院。",
    highRisk: "呢只药要先问医生或药师，唔好自己加量、减量、停药，亦唔好自己配住食。",
    mediumRisk: "食药前先同医生或药师核对，唔好自己改剂量。",
    missedDose: "漏咗食唔好自己补双倍，照处方问医生或药师点处理。",
    interaction: "呢几种药唔好自己一齐食，先叫医生或药师核对清楚。",
    sideEffect: "食完唔舒服，唔好自己停药或改量，快啲问医生或药师；如果有胸痛、唞唔到气，即刻打 120。",
    usage: "照处方或说明书食，药名、剂量同时间唔清楚就先问医生或药师。",
    storage: "照说明书保存，包装同说明留好，唔肯定就问药师。",
    price: "呢度查唔到准确价钱，以药房价格或购买记录为准。",
    reminder: "入“用药”拣呢只药，开返提醒，核对次数同时间，再去“今日”睇一次。",
    fallback: "用药安全最紧要，唔好自己加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最紧要。"
  },
  shanghainese: {
    opening: "先跟侬讲清爽：",
    emergency: "覅耽搁，马上叫身边人帮忙，打 120，尽快去医院。",
    highRisk: "搿只药要先问医生或药师，覅自家加量、减量、停药，也覅自家配了吃。",
    mediumRisk: "吃药前先跟医生或药师核对，覅自家改剂量。",
    missedDose: "漏吃覅自家补双倍，照处方问医生或药师哪能处理。",
    interaction: "搿几种药覅自家一道吃，先让医生或药师核对清爽。",
    sideEffect: "吃药后勿适意，先覅自家停药或改量，快点问医生或药师；要是胸痛、气透不过，马上打 120。",
    usage: "照处方或说明书吃，药名、剂量和时间勿清爽就先问医生或药师。",
    storage: "照说明书保存，包装和说明留好，勿清爽就问药师。",
    price: "搿搭查勿到准确价钱，照药房价格或购买记录来。",
    reminder: "到“用药”里选搿只药，打开提醒，核对次数和时间，再到“今日”看一记。",
    fallback: "用药安全最要紧，覅自家加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最要紧。"
  },
  minnan: {
    opening: "先共汝讲清楚：",
    emergency: "毋通等，紧叫身边的人斗相共，拍 120，紧去医院。",
    highRisk: "这款药爱先问医生抑是药师，毋通家己加量、减量、停药，也毋通家己配做伙食。",
    mediumRisk: "食药前先共医生抑是药师核对，毋通家己改剂量。",
    missedDose: "袂记食毋通家己补双倍，照处方问医生抑是药师欲按怎处理。",
    interaction: "这几款药毋通家己做伙食，先予医生抑是药师核对清楚。",
    sideEffect: "食了无爽快，先毋通家己停药抑是改量，紧问医生抑是药师；若是胸痛、喘无气，马上拍 120。",
    usage: "照处方抑是说明书食，药名、剂量佮时间无清楚就先问医生抑是药师。",
    storage: "照说明书保存，包装佮说明留好，无确定就问药师。",
    price: "遮查无准确价钱，照药房价格抑是购买记录来。",
    reminder: "入“用药”拣这款药，开提醒，核对次数佮时间，再去“今日”看一遍。",
    fallback: "用药安全上要紧，毋通家己加量、减量抑是停药，有疑问先问医生抑是药师。",
    close: "安全上要紧。"
  },
  hakka: {
    opening: "先同你讲清楚：",
    emergency: "唔好等，黏时喊身边个人帮忙，打 120，黏紧去医院。",
    highRisk: "这只药爱先问医生或药师，唔好自家加量、减量、停药，也唔好自家配等食。",
    mediumRisk: "食药前先同医生或药师核对，唔好自家改剂量。",
    missedDose: "漏食唔好自家补双倍，照处方问医生或药师仰般处理。",
    interaction: "这几种药唔好自家共下食，先请医生或药师核对清楚。",
    sideEffect: "食了唔舒服，先唔好自家停药或改量，黏紧问医生或药师；若有胸痛、透气唔顺，黏时打 120。",
    usage: "照处方或说明书食，药名、剂量同时间唔清楚就先问医生或药师。",
    storage: "照说明书保存，包装同说明留好，唔确定就问药师。",
    price: "这边查唔到准确价钱，照药房价格或购买记录来。",
    reminder: "入“用药”择这只药，打开提醒，核对次数同时间，再去“今日”看一遍。",
    fallback: "用药安全最紧要，唔好自家加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最紧要。"
  },
  henanese: {
    opening: "咱把话说明白：",
    emergency: "可不中耽搁，赶紧喊身边人帮忙，打 120，尽快去医院。",
    highRisk: "这药得先问医生或药师，甭自己加量、减量、停药，也甭自己配着吃。",
    mediumRisk: "吃药前先跟医生或药师核对，甭自己改剂量。",
    missedDose: "漏吃了甭自己补双倍，按处方问医生或药师咋处理。",
    interaction: "这几种药甭自己合着吃，先让医生或药师核对清楚。",
    sideEffect: "吃完不得劲，甭自己停药或改量，赶紧问医生或药师；要是胸痛、喘不上气，马上打 120。",
    usage: "按处方或说明书吃，药名、剂量和时间弄不明白就先问医生或药师。",
    storage: "按说明书保存，包装和说明留好，拿不准就问药师。",
    price: "具体价钱这儿查不准，按药房价格或购买记录来。",
    reminder: "到“用药”里选这个药，把提醒打开，核对次数和时间，再去“今日”看看。",
    fallback: "用药安全最要紧，甭自己加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最要紧。"
  },
  shandong: {
    opening: "咱先把话说透：",
    emergency: "可别耽搁，赶紧喊身边人帮忙，打 120，尽快去医院。",
    highRisk: "这药得先问医生或药师，别自己加量、减量、停药，也别自己搭着吃。",
    mediumRisk: "吃药前先跟医生或药师核对，别自己改剂量。",
    missedDose: "漏吃了别自己补双倍，按处方问医生或药师咋办。",
    interaction: "这几种药别自己掺着吃，先让医生或药师核对清楚。",
    sideEffect: "吃完不得劲，别自己停药或改量，赶紧问医生或药师；要是胸痛、喘不上气，马上打 120。",
    usage: "按处方或说明书吃，药名、剂量和时间弄不明白就先问医生或药师。",
    storage: "按说明书保存，包装和说明留好，拿不准就问药师。",
    price: "具体价钱这儿查不准，按药房价格或购买记录来。",
    reminder: "到“用药”里选这个药，把提醒打开，核对次数和时间，再去“今日”看看。",
    fallback: "用药安全最要紧，别自己加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最要紧。"
  },
  tianjin: {
    opening: "咱把话说明白：",
    emergency: "可别耽误，赶紧喊身边人帮忙，打 120，尽快去医院。",
    highRisk: "这药您可别自己拿主意，先问医生或药师，别加量、减量、停药，也别自己配着吃。",
    mediumRisk: "吃药前先跟医生或药师核对，您可别自己改剂量。",
    missedDose: "漏吃了别自己补双倍，按处方问医生或药师怎么处理。",
    interaction: "这几种药别自己合着吃，先让医生或药师给核对清楚。",
    sideEffect: "吃完不得劲，别自己停药或改量，赶紧问医生或药师；要是胸痛、喘不上气，马上打 120。",
    usage: "按处方或说明书吃，药名、剂量和时间弄不明白就先问医生或药师。",
    storage: "按说明书保存，包装和说明留好，拿不准就问药师。",
    price: "具体价钱这儿查不准，按药房价格或购买记录来。",
    reminder: "到“用药”里选这个药，把提醒打开，核对次数和时间，再去“今日”看看。",
    fallback: "用药安全最要紧，您可别自己加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最要紧。"
  },
  shaanxi: {
    opening: "咱把话说明白：",
    emergency: "嫑耽搁，赶紧喊身边人帮忙，打 120，尽快去医院。",
    highRisk: "这药得先问医生或药师，嫑自己加量、减量、停药，也嫑自己配着吃。",
    mediumRisk: "吃药前先跟医生或药师核对，嫑自己改剂量。",
    missedDose: "漏吃了嫑自己补双倍，按处方问医生或药师咋处理。",
    interaction: "这几种药嫑自己合着吃，先让医生或药师核对清楚。",
    sideEffect: "吃完不得劲，嫑自己停药或改量，赶紧问医生或药师；要是胸痛、喘不上气，马上打 120。",
    usage: "按处方或说明书吃，药名、剂量和时间弄不明白就先问医生或药师。",
    storage: "按说明书保存，包装和说明留好，拿不准就问药师。",
    price: "具体价钱这儿查不准，按药房价格或购买记录来。",
    reminder: "到“用药”里选这个药，把提醒打开，核对次数和时间，再去“今日”看看。",
    fallback: "用药安全最要紧，嫑自己加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最要紧。"
  },
  hunan: {
    opening: "先跟您讲清楚：",
    emergency: "莫耽搁，赶紧喊身边人帮忙，打 120，尽快去医院。",
    highRisk: "这药得先问医生或药师，莫自己加量、减量、停药，也莫自己搭着吃。",
    mediumRisk: "吃药前先跟医生或药师核对，莫自己改剂量。",
    missedDose: "漏吃了莫自己补双倍，按处方问医生或药师怎么处理。",
    interaction: "这几种药莫自己合着吃，先让医生或药师核对清楚。",
    sideEffect: "吃完不舒服，莫自己停药或改量，赶紧问医生或药师；要是胸痛、喘不上气，马上打 120。",
    usage: "按处方或说明书吃，药名、剂量和时间不清楚就先问医生或药师。",
    storage: "按说明书保存，包装和说明留好，拿不准就问药师。",
    price: "具体价钱这儿查不准，按药房价格或购买记录来。",
    reminder: "到“用药”里选这个药，把提醒打开，核对次数和时间，再去“今日”看看。",
    fallback: "用药安全最要紧，莫自己加量、减量或停药，有疑问先问医生或药师。",
    close: "安全最要紧。"
  }
};

const DIALECT_PROFILE_ALIASES: Partial<Record<ChineseDialect, ChineseDialect>> = {
  beijing: "northeastern",
  hebei: "northeastern",
  shanxi: "shaanxi",
  gansu: "shaanxi",
  chongqing: "sichuan",
  yunnan: "sichuan",
  guizhou: "sichuan",
  hubei: "sichuan",
  jiangxi: "hunan",
  anhui: "henanese",
  jiangsu: "tianjin",
  zhejiang: "shanghainese",
  chaoshan: "minnan",
  fuzhou: "minnan",
  putian: "minnan",
  hainan: "minnan",
  guangxi: "cantonese",
  taiwan: "minnan"
};

const DIALECT_REMINDER_PREFIXES: Partial<Record<ChineseDialect, string>> = {
  northeastern: "到吃药点儿了，",
  beijing: "到吃药点儿了，",
  hebei: "到点儿咧，",
  henanese: "到点儿咧，",
  shandong: "到点儿了，",
  tianjin: "到吃药点儿了您了，",
  shanxi: "到吃药点儿咧，",
  shaanxi: "到吃药点儿咧，",
  gansu: "到吃药点儿咧，",
  sichuan: "该吃药了哈，",
  chongqing: "该吃药了哈，",
  yunnan: "该吃药咯，",
  guizhou: "该吃药咯，",
  hubei: "到吃药时候了，",
  hunan: "该吃药哒，",
  jiangxi: "该吃药哩，",
  anhui: "到吃药时候了，",
  jiangsu: "到吃药时候了，",
  zhejiang: "好吃药嘞，",
  shanghainese: "好吃药唻，",
  cantonese: "够钟食药啦，",
  chaoshan: "爱食药了，",
  minnan: "爱食药啊，",
  fuzhou: "着食药了，",
  putian: "爱食药咯，",
  hakka: "好食药咧，",
  hainan: "爱食药咯，",
  guangxi: "到食药时候了，",
  taiwan: "该吃药啊，"
};

function dialectProfileFor(
  dialect: ChineseDialect,
  customDialectName: string
): DialectProfile {
  return dialectProfileForId(dialect, customDialectName);
}

function detectIntent(
  query: string,
  riskCheck: RiskCheck,
  options: { generalKnowledge?: boolean; dailyConversation?: boolean }
): LocalizedIntent {
  const normalized = localizeQueryForRuleAnalysis(query);
  if (riskCheck.level === "emergency") return "emergency";
  if (riskCheck.level === "high") return "high-risk";
  if (riskCheck.level === "medium") return "medium-risk";
  if (options.dailyConversation) return "daily";
  if (options.generalKnowledge) return "general";
  if (
    /胸痛|呼吸困难|喘不上|意识不清|昏迷|抽搐|大出血|chest\s*pain|can't\s*breathe|unconscious|seizure|severe\s*bleeding|흉통|호흡\s*곤란|의식이\s*없|경련|심한\s*출혈/i.test(
      `${normalized} ${query}`
    )
  ) {
    return "emergency";
  }
  if (/漏服|忘了吃|忘记吃|补服|补吃|missed\s*dose|forgot\s*to\s*take|약을\s*잊|빠뜨/i.test(`${normalized} ${query}`)) {
    return "missed-dose";
  }
  if (/一起吃|同服|联用|相互作用|能不能配|take\s*together|interaction|함께\s*먹|병용|상호\s*작용/i.test(`${normalized} ${query}`)) {
    return "interaction";
  }
  if (/副作用|不良反应|不舒服|头晕|恶心|side\s*effect|dizzy|nausea|부작용|어지럽|메스꺼/i.test(`${normalized} ${query}`)) {
    return "side-effect";
  }
  if (/怎么吃|怎么用|剂量|用量|饭前|饭后|how\s*to\s*take|dosage|before\s*meal|after\s*meal|어떻게\s*먹|용량|식전|식후/i.test(`${normalized} ${query}`)) {
    return "usage";
  }
  if (/储存|保存|冷藏|storage|store|refrigerat|보관|냉장/i.test(`${normalized} ${query}`)) {
    return "storage";
  }
  if (/多少钱|价格|购买|price|cost|how\s*much|가격|얼마/i.test(`${normalized} ${query}`)) {
    return "price";
  }
  if (/提醒|remind|reminder|알림/i.test(`${normalized} ${query}`)) {
    return "reminder";
  }
  return "fallback";
}

function medicationNames(
  medications: Medication[],
  locale: AppLocale = getAppLocale()
): string {
  return medications
    .filter((medication) => medication.status === "active")
    .map(
      (medication) =>
        localizeDrugNameFromDictionary(
          medication.name,
          locale
        ) || medication.name
    )
    .filter(Boolean)
    .slice(0, 8)
    .join(" / ");
}

function englishBody(
  intent: LocalizedIntent,
  medications: Medication[]
): string {
  const names = medicationNames(medications, "en-US");
  const listLine = names ? `\n\nMedicines currently on file: ${names}.` : "";
  switch (intent) {
    case "emergency":
      return "**This may be an emergency. Call 120 (or your local emergency number) now and ask someone nearby for help. Do not wait for the chat to finish.**";
    case "high-risk":
      return `**Priority safety check:** Based on your saved medication profile, this medicine or combination needs review before you take another dose. Do not add, double, stop, or change a dose on your own. Contact a doctor or pharmacist now. If you have chest pain, difficulty breathing, fainting, confusion, seizure, or heavy bleeding, call 120 immediately.${listLine}`;
    case "medium-risk":
      return `Please verify this with a doctor or pharmacist before taking or changing the medicine. Do not double a dose, stop a prescribed medicine, or combine medicines on your own.${listLine}`;
    case "missed-dose":
      return `Do not take a double dose to make up for a missed dose. Follow the prescription or package instructions and confirm with a doctor or pharmacist. If you develop chest pain, difficulty breathing, fainting, confusion, seizure, or heavy bleeding, call 120 immediately.${listLine}`;
    case "interaction":
      return `Do not combine these medicines until a doctor or pharmacist confirms it is safe. Bring the full medication list, including supplements and herbal products, for review.${listLine}`;
    case "side-effect":
      return `If you feel dizzy, nauseated, or unwell after taking a medicine, do not drive or do anything risky. Do not stop or change the dose on your own. Contact a doctor or pharmacist; if chest pain, difficulty breathing, fainting, confusion, seizure, or heavy bleeding occurs, call 120 immediately.${listLine}`;
    case "usage":
      return `Take the medicine exactly as shown on your prescription or package label. Do not change the dose from memory alone. If the label is unclear or your medication record does not match it, ask a doctor or pharmacist before taking it.${listLine}`;
    case "storage":
      return `Keep the medicine in its original package and follow the storage directions on the label. If the label does not say, ask a pharmacist before moving it to another container or refrigerator.${listLine}`;
    case "price":
      return `I cannot verify a real-time pharmacy price here. Use the pharmacy receipt or confirmed purchase record as the reliable source.${listLine}`;
    case "reminder":
      return `Open Medications, select the medicine, turn on the reminder, and confirm the daily frequency and exact times. Then check Today for the next scheduled dose.${listLine}`;
    case "general":
      return "The online conversational model is not available right now, so I cannot give a reliable general-knowledge answer. I can still help with medication safety using your saved profile.";
    case "daily":
      return "I am here with you. The conversational model is temporarily unavailable, but you can still use voice or text for medication safety checks.";
    default:
      return `Keep your current prescription unchanged and do not add, double, stop, or change a dose on your own. If anything feels wrong, contact a doctor or pharmacist; in an emergency, call 120.${listLine}`;
  }
}

function koreanBody(
  intent: LocalizedIntent,
  medications: Medication[]
): string {
  const names = medicationNames(medications, "ko-KR");
  const listLine = names ? `\n\n현재 등록된 약: ${names}.` : "";
  switch (intent) {
    case "emergency":
      return "**응급 상황일 수 있습니다. 지금 바로 120(또는 현지 응급 번호)에 전화하고 주변 사람에게 도움을 요청하세요. 답변을 기다리지 마세요.**";
    case "high-risk":
      return `**우선 안전 확인:** 저장된 복약 정보 기준으로 이 약이나 병용 조합은 추가 복용 전에 전문가 확인이 필요합니다. 임의로 용량을 늘리거나 두 배로 먹거나 중단하거나 바꾸지 마세요. 지금 의사나 약사에게 연락하세요. 흉통, 호흡 곤란, 실신, 의식 혼란, 경련, 심한 출혈이 있으면 즉시 120에 전화하세요.${listLine}`;
    case "medium-risk":
      return `약을 먹거나 변경하기 전에 의사나 약사에게 확인하세요. 임의로 두 배 복용, 처방약 중단, 여러 약 병용은 하지 마세요.${listLine}`;
    case "missed-dose":
      return `잊은 약을 보충하려고 두 배로 먹지 마세요. 처방전이나 포장 설명을 따르고 의사나 약사에게 확인하세요. 흉통, 호흡 곤란, 실신, 의식 혼란, 경련, 심한 출혈이 생기면 즉시 120에 전화하세요.${listLine}`;
    case "interaction":
      return `의사나 약사가 안전하다고 확인하기 전까지 이 약들을 함께 복용하지 마세요. 보충제와 한약재를 포함한 전체 복약 목록을 확인받으세요.${listLine}`;
    case "side-effect":
      return `약을 먹은 뒤 어지럽거나 메스껍거나 불편하면 운전이나 위험한 일을 하지 마세요. 임의로 복용을 중단하거나 용량을 바꾸지 말고 의사나 약사에게 연락하세요. 흉통, 호흡 곤란, 실신, 의식 혼란, 경련, 심한 출혈이 있으면 즉시 120에 전화하세요.${listLine}`;
    case "usage":
      return `처방전이나 약 포장에 적힌 대로 복용하세요. 기억만으로 용량을 바꾸지 마세요. 표기가 불분명하거나 저장된 복약 정보와 다르면 복용 전에 의사나 약사에게 확인하세요.${listLine}`;
    case "storage":
      return `약은 원래 포장에 보관하고 라벨의 보관 방법을 따르세요. 표시가 없으면 다른 용기나 냉장고로 옮기기 전에 약사에게 확인하세요.${listLine}`;
    case "price":
      return `여기서는 실시간 약국 가격을 확인할 수 없습니다. 약국 영수증이나 확인된 구매 기록을 기준으로 확인하세요.${listLine}`;
    case "reminder":
      return `“복약”에서 해당 약을 선택하고 알림을 켠 뒤 하루 횟수와 정확한 시간을 확인하세요. 그다음 “오늘”에서 다음 복약 시간을 확인하세요.${listLine}`;
    case "general":
      return "지금은 온라인 대화 모델을 사용할 수 없어 일반 상식 질문에 안정적으로 답변하기 어렵습니다. 저장된 복약 정보를 바탕으로 복약 안전 안내는 계속 제공할 수 있습니다.";
    case "daily":
      return "곁에 있습니다. 지금은 대화 모델을 잠시 사용할 수 없지만 음성이나 문자로 복약 안전 확인은 계속 이용할 수 있습니다.";
    default:
      return `현재 처방을 임의로 바꾸지 말고 용량 추가, 두 배 복용, 중단, 변경을 하지 마세요. 몸이 불편하면 의사나 약사에게 연락하고 응급 상황이면 120에 전화하세요.${listLine}`;
  }
}

function firstLocalizedSentences(text: string, count: number): string {
  return text
    .replace(/\*\*/g, "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, count)
    .join(" ");
}

function englishActionForIntent(intent: LocalizedIntent): string {
  switch (intent) {
    case "emergency":
      return "Call 120 or your local emergency number now and ask someone nearby for help; do not wait for the chat to finish.";
    case "high-risk":
      return "Contact a doctor or pharmacist now; do not add, double, stop, or change a dose on your own.";
    case "medium-risk":
      return "Verify this medicine with a doctor or pharmacist before taking or changing it.";
    case "missed-dose":
      return "Follow the prescription or package instructions and confirm with a doctor or pharmacist; do not take a double dose.";
    case "interaction":
      return "Do not combine these medicines until a doctor or pharmacist confirms it is safe.";
    case "side-effect":
      return "Avoid driving or risky activity, contact a doctor or pharmacist, and do not stop or change the dose on your own.";
    case "usage":
      return "Follow the prescription or package label; if anything is unclear, confirm with a doctor or pharmacist before taking it.";
    case "storage":
      return "Keep the medicine in its original package and follow the label; ask a pharmacist if anything is unclear.";
    case "price":
      return "Check the pharmacy receipt or confirmed purchase record for the reliable price.";
    case "reminder":
      return "Open Medications, turn on the reminder, confirm the times, and then check Today.";
    case "general":
      return "Provide more specific context so the question can be answered accurately.";
    case "daily":
      return "Use voice or text to continue medication safety checks whenever needed.";
    default:
      return "Keep your prescription unchanged and confirm any uncertainty with a doctor or pharmacist.";
  }
}

function koreanActionForIntent(intent: LocalizedIntent): string {
  switch (intent) {
    case "emergency":
      return "지금 바로 120 또는 현지 응급 번호로 전화하고 주변 사람에게 도움을 요청하세요. 답변을 기다리지 마세요.";
    case "high-risk":
      return "지금 의사나 약사에게 연락하고 임의로 용량 추가, 두 배 복용, 중단, 변경을 하지 마세요.";
    case "medium-risk":
      return "복용하거나 변경하기 전에 의사나 약사에게 확인하세요.";
    case "missed-dose":
      return "처방전이나 포장 설명을 따르고 의사나 약사에게 확인하세요. 두 배로 먹지 마세요.";
    case "interaction":
      return "의사나 약사가 안전하다고 확인하기 전까지 함께 복용하지 마세요.";
    case "side-effect":
      return "운전이나 위험한 일을 피하고 의사나 약사에게 연락하세요. 임의로 중단하거나 용량을 바꾸지 마세요.";
    case "usage":
      return "처방전이나 포장 설명대로 복용하고, 불분명하면 복용 전에 의사나 약사에게 확인하세요.";
    case "storage":
      return "원래 포장에 보관하고 라벨을 따르세요. 불분명하면 약사에게 확인하세요.";
    case "price":
      return "약국 영수증이나 확인된 구매 기록에서 정확한 가격을 확인하세요.";
    case "reminder":
      return "“복약”에서 알림을 켜고 시간을 확인한 뒤 “오늘”에서 다음 복약 시간을 확인하세요.";
    case "general":
      return "정확히 답하려면 질문의 배경이나 조건을 더 구체적으로 알려주세요.";
    case "daily":
      return "필요할 때 음성이나 문자로 복약 안전 확인을 계속 이용하세요.";
    default:
      return "처방을 임의로 바꾸지 말고 불확실한 내용은 의사나 약사에게 확인하세요.";
  }
}

function englishBodyForMode(
  intent: LocalizedIntent,
  medications: Medication[],
  answerMode: AnswerMode
): string {
  const core = englishBody(intent, medications).replace(/\*\*/g, "").trim();
  const action = englishActionForIntent(intent);
  if (answerMode === "quick") {
    return buildQuickModeAnswer(core, action, "");
  }
  const summary = firstLocalizedSentences(core, 2);
  const riskBoundary =
    intent === "emergency" || intent === "high-risk"
      ? "This needs priority attention. Do not make medication changes on your own."
      : "This information cannot replace the prescription, package label, or advice from a doctor or pharmacist.";
  if (answerMode === "detailed") {
    return [
      "## Detailed Explanation",
      summary,
      "### Why This Matters",
      `- ${riskBoundary}`,
      "### What to Manage",
      `- ${core}`,
      "### When to Seek Help",
      `- ${action}`,
      "### Emergency Signs",
      "- If chest pain, difficulty breathing, fainting, confusion, seizure, or heavy bleeding occurs, call 120 immediately."
    ].join("\n\n");
  }
  return [
    "## Safety-Focused Answer",
    summary,
    "### Risk Boundary",
    `- ${riskBoundary}`,
    "### What to Do Now",
    `- ${action}`
  ].join("\n\n");
}

function koreanBodyForMode(
  intent: LocalizedIntent,
  medications: Medication[],
  answerMode: AnswerMode
): string {
  const core = koreanBody(intent, medications).replace(/\*\*/g, "").trim();
  const action = koreanActionForIntent(intent);
  if (answerMode === "quick") {
    return buildQuickModeAnswer(core, action, "");
  }
  const summary = firstLocalizedSentences(core, 2);
  const riskBoundary =
    intent === "emergency" || intent === "high-risk"
      ? "우선 안전 확인이 필요한 상황입니다. 임의로 복용량을 바꾸거나 중단하지 마세요."
      : "이 답변은 처방전, 포장 설명, 의사나 약사의 확인을 대신할 수 없습니다.";
  if (answerMode === "detailed") {
    return [
      "## 자세한 설명",
      summary,
      "### 판단 근거",
      `- ${riskBoundary}`,
      "### 관리 방법",
      `- ${core}`,
      "### 도움을 받아야 할 때",
      `- ${action}`,
      "### 즉시 응급 도움이 필요한 증상",
      "- 흉통, 호흡 곤란, 실신, 의식 혼란, 경련, 심한 출혈이 생기면 즉시 120에 전화하세요."
    ].join("\n\n");
  }
  return [
    "## 안전 중심 답변",
    summary,
    "### 위험 경계",
    `- ${riskBoundary}`,
    "### 지금 할 일",
    `- ${action}`
  ].join("\n\n");
}

const ENGLISH_RELATION_LABELS: Record<string, string> = {
  老伴: "your spouse",
  爱人: "your spouse",
  丈夫: "your husband",
  妻子: "your wife",
  女儿: "your daughter",
  儿子: "your son",
  孙子: "your grandson",
  孙女: "your granddaughter",
  外孙: "your grandson",
  外孙女: "your granddaughter",
  爸爸: "your father",
  妈妈: "your mother",
  父亲: "your father",
  母亲: "your mother",
  家人: "your family member",
  亲戚: "your relative",
  朋友: "your friend",
  护工: "the caregiver",
  照护者: "the caregiver",
  保姆: "the caregiver",
  wife: "your wife",
  husband: "your husband",
  daughter: "your daughter",
  son: "your son",
  mother: "your mother",
  father: "your father",
  grandchild: "your grandchild",
  "family member": "your family member",
  partner: "your partner"
};

const KOREAN_RELATION_LABELS: Record<string, string> = {
  老伴: "배우자",
  爱人: "배우자",
  丈夫: "남편",
  妻子: "아내",
  女儿: "딸",
  儿子: "아들",
  孙子: "손자",
  孙女: "손녀",
  外孙: "외손자",
  外孙女: "외손녀",
  爸爸: "아버지",
  妈妈: "어머니",
  父亲: "아버지",
  母亲: "어머니",
  家人: "가족",
  亲戚: "친척",
  朋友: "친구",
  护工: "간병인",
  照护者: "돌보는 분",
  保姆: "간병인",
  아내: "아내",
  남편: "남편",
  딸: "딸",
  아들: "아들",
  어머니: "어머니",
  아버지: "아버지",
  손주: "손주",
  가족: "가족"
};

function thirdPartyCore(
  query: string,
  subject: DialogueSubjectContext,
  locale: "en-US" | "ko-KR"
): string {
  const english = locale === "en-US";
  const who = english
    ? ENGLISH_RELATION_LABELS[subject.label || ""] ||
      "the other person"
    : KOREAN_RELATION_LABELS[subject.label || ""] ||
      "다른 사람";
  const privateRecord =
    /(吃药了吗|服药了吗|吃没吃药|吃过药了吗|吃了吗|吃没吃|吃了没|按时吃|漏服记录|服药记录|余量|剩多少|还剩|提醒设置|当前吃的什么药|当前用药|健康资料|过敏史)|has.*taken|did.*take|missed(?:a)?(?:dose|record)|remaining(?:supply|doses)|currentmedications|healthprofile|allerg(?:y|ies)|먹었는지|먹었어|복용했는지|복약기록|미복용기록|남은약|남은수량|현재복용약|건강정보|알레르기/i.test(
      query
    );
  if (privateRecord) {
    return english
      ? `I can only read the older adult's own records. I cannot check whether ${who} took a dose, missed a dose, has medicine left, has reminders set, or has any saved health details. Please ask ${who} to check in their own account.`
      : `저는 어르신 본인의 기록만 확인할 수 있습니다. ${who}께서 약을 먹었는지, 빠뜨렸는지, 남은 약이나 알림 설정, 저장된 건강 정보가 있는지는 확인할 수 없습니다. ${who} 본인 계정에서 확인해 주세요.`;
  }
  const alcohol =
    /酒|酒精|饮酒|alcohol|drink|drinking|술/.test(query);
  if (alcohol) {
    return english
      ? `This question concerns ${who}, so I have not applied your personal medication list or health profile to them. Taking medicine does not make drinking automatically safe. Check ${who}'s exact medicine, dose, and package label with them or a doctor or pharmacist. Seek emergency help for fainting, confusion, breathing trouble, chest pain, or severe vomiting.`
      : `이 질문은 ${who}에 관한 내용이므로 어르신 본인의 복약 목록이나 건강 정보를 적용하지 않았습니다. 약을 복용한다고 해서 음주가 안전한 것은 아닙니다. ${who}께서 실제로 복용하는 약의 이름, 용량과 설명서를 본인이나 의사·약사에게 확인하세요. 실신, 의식 혼란, 호흡 곤란, 흉통, 심한 구토가 있으면 즉시 응급 도움을 요청하세요.`;
  }
  return english
    ? `This question concerns ${who}, so I have not applied your personal health profile or medication list to them. Confirm their actual medicine and medical history with ${who} or a doctor or pharmacist.`
    : `이 질문은 ${who}에 관한 내용이므로 어르신 본인의 건강 정보나 복약 목록을 적용하지 않았습니다. ${who}의 실제 복용 약과 병력을 본인이나 의사·약사에게 확인하세요.`;
}

function thirdPartyBodyForMode(
  query: string,
  subject: DialogueSubjectContext,
  locale: "en-US" | "ko-KR",
  answerMode: AnswerMode
): string {
  const core = thirdPartyCore(query, subject, locale);
  if (answerMode === "quick") return core;
  const english = locale === "en-US";
  const action = english
    ? "Do not apply the older adult's private medication record to another person; confirm their own medicine and instructions."
    : "어르신 본인의 개인 복약 기록을 다른 사람에게 적용하지 말고, 그 사람의 실제 약과 복용법을 확인하세요.";
  const riskBoundary = english
    ? "Private records are separated by person, and this information cannot replace a prescription or professional advice."
    : "개인 기록은 사람별로 분리되어 있으며, 이 답변은 처방전이나 전문가의 안내를 대신할 수 없습니다.";
  if (answerMode === "detailed") {
    return [
      english ? "## Detailed Explanation" : "## 자세한 설명",
      core,
      english ? "### Why This Matters" : "### 판단 근거",
      `- ${riskBoundary}`,
      english ? "### What to Manage" : "### 관리 방법",
      `- ${action}`,
      english ? "### Emergency Signs" : "### 즉시 응급 도움이 필요한 증상",
      english
        ? "- If chest pain, difficulty breathing, fainting, confusion, seizure, or heavy bleeding occurs, call 120 immediately."
        : "- 흉통, 호흡 곤란, 실신, 의식 혼란, 경련, 심한 출혈이 생기면 즉시 120에 전화하세요."
    ].join("\n\n");
  }
  return [
    english ? "## Safety-Focused Answer" : "## 안전 중심 답변",
    core,
    english ? "### Risk Boundary" : "### 위험 경계",
    `- ${riskBoundary}`,
    english ? "### What to Do Now" : "### 지금 할 일",
    `- ${action}`
  ].join("\n\n");
}

function dialectBody(
  intent: LocalizedIntent,
  profile: DialectProfile,
  medications: Medication[]
): string {
  const names = medicationNames(medications, "zh-CN");
  const listLine = names ? `${profile.medsPrefix}${names}。` : "";
  switch (intent) {
    case "emergency":
      return `${profile.opening}${profile.emergency}`;
    case "high-risk":
      return `${profile.opening}${profile.highRisk}${listLine ? `\n${listLine}` : ""}`;
    case "medium-risk":
      return `${profile.opening}${profile.mediumRisk}${listLine ? `\n${listLine}` : ""}`;
    case "missed-dose":
      return `${profile.opening}${profile.missedDose}${listLine ? `\n${listLine}` : ""}`;
    case "interaction":
      return `${profile.opening}${profile.interaction}${listLine ? `\n${listLine}` : ""}`;
    case "side-effect":
      return `${profile.opening}${profile.sideEffect}${listLine ? `\n${listLine}` : ""}`;
    case "usage":
      return `${profile.opening}${profile.usage}${listLine ? `\n${listLine}` : ""}`;
    case "storage":
      return `${profile.opening}${profile.storage}${listLine ? `\n${listLine}` : ""}`;
    case "price":
      return `${profile.opening}${profile.price}${listLine ? `\n${listLine}` : ""}`;
    case "reminder":
      return `${profile.opening}${profile.reminder}${listLine ? `\n${listLine}` : ""}`;
    case "general":
      return `${profile.opening}线上的智能回答这会儿没连上，这个一般常识问题我不好乱答。用药上的安全事儿还能继续问我。`;
    case "daily":
      return `${profile.opening}我在这儿听着呢，您慢慢说，今天过得咋样、心里有啥事儿，都能跟我念叨念叨。`;
    default:
      return `${profile.opening}${profile.fallback}${listLine ? `\n${listLine}` : ""}${profile.close}`;
  }
}

function dialectBodyForMode(
  intent: LocalizedIntent,
  profile: DialectProfile,
  medications: Medication[],
  answerMode: AnswerMode
): string {
  const body = dialectBody(intent, profile, medications);
  if (answerMode === "quick") {
    return body;
  }
  if (answerMode === "detailed") {
    return [
      `## ${profile.headings.detailed}`,
      body,
      `### ${profile.headings.reason}`,
      `- ${profile.riskBoundary}`,
      `### ${profile.headings.management}`,
      `- ${profile.action}`,
      `### ${profile.headings.help}`,
      `- ${profile.seekHelp}`,
      `### ${profile.headings.emergency}`,
      `- ${profile.emergency}`
    ].join("\n\n");
  }
  return [
    `## ${profile.headings.safety}`,
    body,
    `### ${profile.headings.management}`,
    `- ${profile.riskBoundary}`,
    `- ${profile.action}`,
    `- ${profile.seekHelp}`
  ].join("\n\n");
}

function localizedRiskCheck(
  riskCheck: RiskCheck,
  message: string,
  locale: "en-US" | "ko-KR" | "dialect"
): RiskCheck {
  const firstSentence =
    message.replace(/\*\*/g, "").split(/[。.!?\n]/)[0]?.trim() ||
    message.slice(0, 160);
  if (locale === "en-US") {
    const titles: Record<RiskCheck["level"], string> = {
      emergency: "Emergency: Get Help Now",
      high: "High-Risk Medication Safety Check",
      medium: "Medication Safety Verification Needed",
      low: "Medication Safety Check Completed",
      unknown: "Insufficient Information"
    };
    const nextSteps: Record<RiskCheck["level"], string> = {
      emergency: "Call 120 or your local emergency number now and ask someone nearby for help.",
      high: "Do not add, double, stop, or change a dose on your own. Contact a doctor or pharmacist now.",
      medium: "Verify with a doctor or pharmacist before taking or changing the medicine.",
      low: "Follow the confirmed prescription or package instructions.",
      unknown: "Confirm the medicine name, dose, and instructions before taking it."
    };
    return {
      ...riskCheck,
      title: titles[riskCheck.level],
      summary: firstSentence,
      nextStep: nextSteps[riskCheck.level],
      reasons: ["Generated from the local medication safety rules."]
    };
  }
  if (locale === "ko-KR") {
    const titles: Record<RiskCheck["level"], string> = {
      emergency: "응급 상황: 지금 도움을 요청하세요",
      high: "고위험 복약 안전 확인",
      medium: "복약 안전 확인 필요",
      low: "복약 안전 확인 완료",
      unknown: "정보 부족"
    };
    const nextSteps: Record<RiskCheck["level"], string> = {
      emergency: "지금 120 또는 현지 응급 번호로 전화하고 주변 사람에게 도움을 요청하세요.",
      high: "임의로 용량 추가, 두 배 복용, 중단, 변경을 하지 말고 지금 의사나 약사에게 연락하세요.",
      medium: "복용하거나 변경하기 전에 의사나 약사에게 확인하세요.",
      low: "확인된 처방이나 포장 설명을 따르세요.",
      unknown: "복용 전에 약 이름, 용량, 복용법을 확인하세요."
    };
    return {
      ...riskCheck,
      title: titles[riskCheck.level],
      summary: firstSentence,
      nextStep: nextSteps[riskCheck.level],
      reasons: ["로컬 복약 안전 규칙에 따라 생성되었습니다."]
    };
  }
  const titles: Record<RiskCheck["level"], string> = {
    emergency: "紧急情况，马上求助",
    high: "高风险，先问医生或药师",
    medium: "需要核实",
    low: "已经核对",
    unknown: "资料不足"
  };
  return {
    ...riskCheck,
    title: titles[riskCheck.level],
    summary: firstSentence,
    nextStep: message.replace(/\*\*/g, "").split("\n").slice(0, 2).join(" ").slice(0, 180),
    reasons: ["根据本地用药安全规则生成本地保底回答。"]
  };
}

export interface LocalizationScenarioOverride {
  locale?: AppLocale;
  dialect?: ChineseDialect;
  customDialectName?: string;
}

function resolveLocalizationScenario(
  override?: LocalizationScenarioOverride
): {
  locale: AppLocale;
  dialect: ChineseDialect;
  customDialectName: string;
} {
  const locale = override?.locale ?? getAppLocale();
  const dialect =
    locale === "zh-CN"
      ? override?.dialect ?? getChineseDialect()
      : "mandarin";
  return {
    locale,
    dialect,
    customDialectName:
      locale === "zh-CN"
        ? override?.customDialectName ?? getCustomDialectName()
        : ""
  };
}

export function localizeFallbackResponse(
  response: AssistantResponse,
  options: {
    query: string;
    medications: Medication[];
    generalKnowledge?: boolean;
    dailyConversation?: boolean;
    answerMode?: AnswerMode;
    subject?: DialogueSubjectContext;
  },
  scenarioOverride?: LocalizationScenarioOverride
): AssistantResponse {
  const { locale, dialect, customDialectName } =
    resolveLocalizationScenario(scenarioOverride);
  if (locale === "zh-CN" && dialect === "mandarin") return response;
  const answerMode = options.answerMode || "safety";
  const intent = detectIntent(options.query, response.riskCheck, options);
  if (locale === "en-US") {
    const message =
      options.subject?.kind === "other" &&
      response.riskCheck.level !== "emergency"
        ? thirdPartyBodyForMode(
            options.query,
            options.subject,
            "en-US",
            answerMode
          )
        : englishBodyForMode(
            intent,
            options.medications,
            answerMode
          );
    return {
      ...response,
      message,
      riskCheck: localizedRiskCheck(response.riskCheck, message, "en-US")
    };
  }
  if (locale === "ko-KR") {
    const message =
      options.subject?.kind === "other" &&
      response.riskCheck.level !== "emergency"
        ? thirdPartyBodyForMode(
            options.query,
            options.subject,
            "ko-KR",
            answerMode
          )
        : koreanBodyForMode(
            intent,
            options.medications,
            answerMode
          );
    return {
      ...response,
      message,
      riskCheck: localizedRiskCheck(response.riskCheck, message, "ko-KR")
    };
  }
  const profile = dialectProfileFor(dialect, customDialectName);
  const message = dialectBodyForMode(
    intent,
    profile,
    options.medications,
    answerMode
  );
  return {
    ...response,
    message,
    riskCheck: localizedRiskCheck(response.riskCheck, message, "dialect")
  };
}

export function localizeRiskCheckForScenario(
  riskCheck: RiskCheck,
  medications: Medication[] = [],
  scenarioOverride?: LocalizationScenarioOverride
): RiskCheck {
  const { locale, dialect, customDialectName } =
    resolveLocalizationScenario(scenarioOverride);
  if (locale === "zh-CN" && dialect === "mandarin") return riskCheck;
  const options = { query: "", medications };
  const intent = detectIntent("", riskCheck, {});
  if (locale === "en-US") {
    return localizedRiskCheck(
      riskCheck,
      englishBody(intent, options.medications),
      "en-US"
    );
  }
  if (locale === "ko-KR") {
    return localizedRiskCheck(
      riskCheck,
      koreanBody(intent, options.medications),
      "ko-KR"
    );
  }
  return localizedRiskCheck(
    riskCheck,
    dialectBody(
      intent,
      dialectProfileFor(dialect, customDialectName),
      options.medications
    ),
    "dialect"
  );
}

export function localizeFamilyAlertForScenario(
  alert: FamilyAlert
): { title: string; message: string } {
  if (alert.type === "refill") {
    return formatRefillAlertCopy(alert);
  }
  if (alert.type === "discomfort") {
    return formatDiscomfortAlertCopy(alert);
  }
  const locale = getAppLocale();
  const dialect = getChineseDialect();
  if (locale === "zh-CN" && dialect === "mandarin") {
    return { title: alert.title, message: alert.message };
  }
  if (locale === "en-US") {
    if (alert.type === "sos") {
      return {
        title: "Emergency Help Requested",
        message:
          "Check the older adult's current condition and contact emergency contacts immediately."
      };
    }
    if (alert.type === "contact") {
      return {
        title: "The older adult asked for a call back",
        message:
          "Open the family message center and call the older adult as soon as possible."
      };
    }
    if (alert.type === "request") {
      return {
        title: "The older adult asked the family for help",
        message:
          "Open the family message center to review the request and record how it was handled."
      };
    }
    const title =
      alert.title.includes("不舒服")
        ? "The older adult reported feeling unwell"
        : alert.title;
    const message = alert.title.includes("不舒服")
      ? "Open the family summary to check their current condition and medication information."
      : alert.message
          .replace(/^老人说[：:]\s*/, "The older adult said: ")
          .replace(/^老人主动求助[：:]\s*/, "The older adult requested help: ");
    return { title, message };
  }
  if (locale === "ko-KR") {
    if (alert.type === "sos") {
      return {
        title: "긴급 도움 요청",
        message:
          "어르신의 현재 상태를 확인하고 즉시 긴급 연락처로 연락하세요."
      };
    }
    if (alert.type === "contact") {
      return {
        title: "어르신이 전화 회신을 요청했습니다",
        message:
          "가족 메시지 화면을 열고 최대한 빨리 어르신에게 전화하세요."
      };
    }
    if (alert.type === "request") {
      return {
        title: "어르신이 가족에게 도움을 요청했습니다",
        message:
          "가족 메시지 화면에서 요청 내용을 확인하고 처리 결과를 기록하세요."
      };
    }
    const title =
      alert.title.includes("不舒服")
        ? "어르신이 몸이 불편하다고 알렸습니다"
        : alert.title;
    const message = alert.title.includes("不舒服")
      ? "가족 요약을 열어 현재 상태와 복약 정보를 확인하세요."
      : alert.message
          .replace(/^老人说[：:]\s*/, "어르신의 말: ")
          .replace(/^老人主动求助[：:]\s*/, "어르신이 도움을 요청했습니다: ");
    return { title, message };
  }
  if (
    dialect !== "mandarin" &&
    (alert.type === "sos" || alert.title.includes("不舒服"))
  ) {
    return {
      title:
        alert.type === "sos"
          ? "紧急求助"
          : `老人说身体不舒服（${getSpeechScenarioLabel()}）`,
      message:
        alert.type === "sos"
          ? "请马上查看老人状态并联系紧急联系人。"
          : "请查看老人现在的身体状态和用药情况。"
    };
  }
  return { title: alert.title, message: alert.message };
}

export function localizedScenarioSummary(): string {
  return `${getSpeechScenarioLabel()} · ${getAppLocale()}`;
}

export function formatReminderSpeech(
  medicationName: string,
  dosage: string,
  relationText: string
): string {
  const locale = getAppLocale();
  const dialect = getChineseDialect();
  const customDialectName = getCustomDialectName();
  const localizedName =
    localizeDrugNameFromDictionary(medicationName, locale) ||
    medicationName;
  if (locale === "en-US") {
    return `It's time to take your medicine. ${relationText}, ${localizedName}, ${dosage}.`;
  }
  if (locale === "ko-KR") {
    return `약 먹을 시간입니다. ${relationText}, ${localizedName}, ${dosage}.`;
  }
  if (dialect !== "mandarin") {
    const prefix =
      DIALECT_REMINDER_PREFIXES[dialect] ||
      `按${customDialectName || getSpeechScenarioLabel()}提醒您，该吃药了，`;
    return `${prefix}${relationText}，${localizedName}，${dosage}。`;
  }
  return `到吃药时间啦。${relationText}，${localizedName}，${dosage}。`;
}

export function formatDoseConfirmationSpeech(
  medicationName: string,
  action: "taken" | "undo"
): string {
  const locale = getAppLocale();
  const dialect = getChineseDialect();
  const localizedName =
    localizeDrugNameFromDictionary(medicationName, locale) ||
    medicationName;
  if (locale === "en-US") {
    return action === "taken"
      ? `Okay. I recorded that you took ${localizedName}.`
      : `I cancelled the record for ${localizedName} and restored it to unconfirmed.`;
  }
  if (locale === "ko-KR") {
    return action === "taken"
      ? `좋아요. ${localizedName} 복용을 기록했습니다.`
      : `${localizedName}의 이번 기록을 취소하고 미확인 상태로 되돌렸습니다.`;
  }
  if (dialect !== "mandarin") {
    const profile = dialectProfileFor(
      dialect,
      getCustomDialectName()
    );
    const confirmation =
      dialect !== "custom"
        ? DIALECT_DOSE_CONFIRMATIONS[dialect]
        : {
            taken: "已经吃过了，给您记上了。",
            undo:
              "这次记录取消了，恢复成还没确认。"
          };
    return `${profile.opening}${localizedName}${confirmation[action]}`;
  }
  return action === "taken"
    ? `好的，已经记录您吃过${localizedName}。`
    : `已取消${localizedName}这次记录，恢复为尚未确认。`;
}

export function formatDialectVoicePreview(): string {
  const dialect = getChineseDialect();
  const profile = dialectProfileFor(
    dialect,
    getCustomDialectName()
  );
  return `${profile.opening}${profile.usage}${profile.close}`;
}

export function formatVoicePreviewSpeech(
  mode: "warm" | "clear" | "male" | "calm" | "custom"
): string {
  const locale = getAppLocale();
  if (locale === "en-US") {
    if (mode === "custom") {
      return "Hello. This is your personal health assistant. I will read your medication information clearly and gently in a voice familiar to you.";
    }
    if (mode === "warm") {
      return "Hello. I will read your medication information in a warm and clear voice.";
    }
    if (mode === "clear") {
      return "Hello. I will read this to you in a bright and clear voice.";
    }
    if (mode === "male") {
      return "Hello. I will read this to you in a clear male voice.";
    }
    return "Hello. I will read this to you slowly in a calm male voice.";
  }
  if (locale === "ko-KR") {
    if (mode === "custom") {
      return "안녕하세요. 전용 건강 도우미입니다. 익숙한 목소리로 복약 정보를 또렷하고 부드럽게 읽어드리겠습니다.";
    }
    if (mode === "warm") {
      return "안녕하세요. 부드럽고 또렷한 목소리로 복약 정보를 읽어드리겠습니다.";
    }
    if (mode === "clear") {
      return "안녕하세요. 밝고 선명한 목소리로 읽어드리겠습니다.";
    }
    if (mode === "male") {
      return "안녕하세요. 선명한 남성 목소리로 읽어드리겠습니다.";
    }
    return "안녕하세요. 차분한 남성 목소리로 천천히 읽어드리겠습니다.";
  }
  if (mode === "custom") {
    return "您好，这是您的专属健康助手。我会用您熟悉的声音，清楚、温和地为您朗读用药信息。";
  }
  if (mode === "warm") {
    return "您好，我会用温和清楚的声音陪您核对用药。";
  }
  if (mode === "clear") {
    return "您好，现在使用清晰明亮的音色为您朗读。";
  }
  if (mode === "male") {
    return "您好，现在使用清晰男声为您朗读。";
  }
  return "您好，现在使用沉稳男声慢慢为您朗读。";
}

const VOICE_RECORDING_SAMPLE =
  "今天天气很好，我正在使用智药有方核对今天的用药。请按照医生和说明书的安排服药。";

export function formatVoiceRecordingSample(): string {
  return tr(VOICE_RECORDING_SAMPLE);
}
