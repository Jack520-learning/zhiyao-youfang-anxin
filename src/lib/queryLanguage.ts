import { getAppLocale, type AppLocale } from "./i18n";

const ENGLISH_RULE_MAPPINGS: Array<[RegExp, string]> = [
  [
    /chest\s*(pain|tightness|pressure)|(pain|tightness)\s*in\s*(the\s*)?chest/gi,
    " 胸痛 "
  ],
  [
    /difficulty\s+breathing|cannot\s+breathe|can't\s+breathe|shortness\s+of\s+breath|hard\s+to\s+breathe|trouble\s+breathing/gi,
    " 呼吸困难 "
  ],
  [
    /unconscious|passed\s+out|fainted|not\s+responding|confused\s+and\s+cannot\s+wake/gi,
    " 意识不清 晕倒 "
  ],
  [/seizure|convulsion/gi, " 抽搐 "],
  [/severe\s+bleeding|heavy\s+bleeding|bleeding\s+heavily/gi, " 大出血 "],
  [
    /stroke|face\s+droop|slurred\s+speech|weakness\s+on\s+one\s+side/gi,
    " 胸痛 呼吸困难 意识不清 "
  ],
  [
    /missed\s+(a\s+)?dose|forgot\s+to\s+take|forgot\s+(my|the)\s+medicine|skipped\s+(a\s+)?dose/gi,
    " 漏服 忘了吃 "
  ],
  [
    /double\s+(the\s+)?dose|take\s+(an\s+)?extra\s+dose|take\s+it\s+again/gi,
    " 漏服 补服 "
  ],
  [
    /take\s+(?:it|them|this|that|[a-z-]+)\s+with\b|take\s+together|taken\s+together|drug\s+interaction|medicine\s+interaction|interact\s+with|combine\s+.*medicine|mix\s+.*medicine/gi,
    " 一起吃 同服 相互作用 "
  ],
  [/side\s*effects?|adverse\s+reaction/gi, " 副作用 不良反应 "],
  [/dizzy|dizziness|lightheaded/gi, " 头晕 "],
  [/nausea|nauseous|feel\s+sick|vomiting/gi, " 恶心 不舒服 "],
  [/uncomfortable|not\s+feeling\s+well|feel\s+ill/gi, " 不舒服 "],
  [
    /how\s+(do|should|can)\s+i\s+take|how\s+to\s+take|when\s+(do|should)\s+i\s+take/gi,
    " 怎么吃 "
  ],
  [/dosage|dose|how\s+many\s+(pills|tablets|capsules)/gi, " 剂量 用量 "],
  [/before\s+(a\s+)?meal|empty\s+stomach/gi, " 饭前 "],
  [/after\s+(a\s+)?meal/gi, " 饭后 "],
  [/with\s+(a\s+)?meal/gi, " 随餐 "],
  [/alcohol|drink(?:ing)?|beer|wine|liquor/gi, " 喝酒 饮酒 酒精 "],
  [/storage|how\s+to\s+store|refrigerat/gi, " 储存 保存 "],
  [/price|cost|how\s+much|where\s+to\s+buy/gi, " 价格 多少钱 购买 "],
  [/contraindicated|contraindication|should\s+not\s+take/gi, " 禁忌 禁用 "],
  [/remind|reminder|alert/gi, " 提醒 "],
  [/doctor|physician/gi, " 医生 "],
  [/pharmacist|chemist/gi, " 药师 "],
  [/high\s+blood\s+pressure|hypertension/gi, " 高血压 "],
  [/diabetes/gi, " 糖尿病 "],
  [/kidney\s+disease|renal\s+disease/gi, " 肾病 "],
  [/liver\s+disease|hepatic\s+disease/gi, " 肝病 "],
  [/warfarin/gi, " 华法林 "],
  [/aspirin/gi, " 阿司匹林 "],
  [/amlodipine/gi, " 氨氯地平 "],
  [/metformin/gi, " 二甲双胍 "],
  [/insulin/gi, " 胰岛素 "],
  [/ibuprofen/gi, " 布洛芬 "],
  [/acetaminophen|paracetamol/gi, " 对乙酰氨基酚 "],
  [/omeprazole/gi, " 奥美拉唑 "],
  [/atorvastatin/gi, " 阿托伐他汀 "],
  [/clopidogrel/gi, " 氯吡格雷 "],
  [/digoxin/gi, " 地高辛 "]
];

const KOREAN_RULE_MAPPINGS: Array<[RegExp, string]> = [
  [/흉통|가슴\s*(통증|이\s*아파|답답)/gi, " 胸痛 "],
  [/호흡\s*곤란|숨이\s*차|숨쉬기\s*힘|숨을\s*못/gi, " 呼吸困难 "],
  [/의식이\s*없|쓰러졌|기절|깨어나지\s*않/gi, " 意识不清 晕倒 "],
  [/경련|발작/gi, " 抽搐 "],
  [/심한\s*출혈|출혈이\s*심/gi, " 大出血 "],
  [/뇌졸중|입\s*한쪽\s*처짐|말이\s*어눌/gi, " 胸痛 呼吸困难 意识不清 "],
  [/약을\s*잊|복용을\s*잊|복용을\s*빠뜨|약\s*먹는\s*걸\s*잊/gi, " 漏服 忘了吃 "],
  [/두\s*배로|추가\s*복용|한\s*번\s*더\s*먹/gi, " 漏服 补服 "],
  [/함께\s*먹|같이\s*먹|병용|상호\s*작용|섞어/gi, " 一起吃 同服 相互作用 "],
  [/부작용|이상\s*반응/gi, " 副作用 不良反应 "],
  [/어지럽|현기증/gi, " 头晕 "],
  [/메스꺼|구역질|토할|속이\s*안\s*좋/gi, " 恶心 不舒服 "],
  [/어떻게\s*먹|복용\s*방법|복용법/gi, " 怎么吃 "],
  [/용량|복용량|몇\s*(알|정)|얼마나\s*먹/gi, " 剂量 用量 "],
  [/식전|공복/gi, " 饭前 "],
  [/식후/gi, " 饭后 "],
  [/식사와\s*함께/gi, " 随餐 "],
  [/술|음주|알코올|맥주|와인/gi, " 喝酒 饮酒 酒精 "],
  [/보관|냉장|저장/gi, " 储存 保存 "],
  [/가격|얼마|어디서\s*사|구입/gi, " 价格 多少钱 购买 "],
  [/금기|먹으면\s*안|복용하면\s*안/gi, " 禁忌 禁用 "],
  [/알림|리마인더|알려/gi, " 提醒 "],
  [/의사|병원/gi, " 医生 "],
  [/약사|약국/gi, " 药师 "],
  [/고혈압/gi, " 高血压 "],
  [/당뇨/gi, " 糖尿病 "],
  [/신장\s*질환|콩팥\s*질환/gi, " 肾病 "],
  [/간\s*질환/gi, " 肝病 "],
  [/와파린/gi, " 华法林 "],
  [/아스피린/gi, " 阿司匹林 "],
  [/암로디핀/gi, " 氨氯地平 "],
  [/메트포르민/gi, " 二甲双胍 "],
  [/인슐린/gi, " 胰岛素 "],
  [/이부프로펜/gi, " 布洛芬 "],
  [/아세트아미노펜/gi, " 对乙酰氨基酚 "],
  [/오메프라졸/gi, " 奥美拉唑 "],
  [/아토르바스타틴/gi, " 阿托伐他汀 "],
  [/클로피도그렐/gi, " 氯吡格雷 "],
  [/디곡신/gi, " 地高辛 "]
];

export function localizeQueryForRuleAnalysis(
  query: string,
  locale: AppLocale = getAppLocale()
): string {
  const original = String(query || "");
  if (locale === "zh-CN" || !original.trim()) return original;
  const mappings =
    locale === "en-US" ? ENGLISH_RULE_MAPPINGS : KOREAN_RULE_MAPPINGS;
  let normalized = original;
  for (const [pattern, replacement] of mappings) {
    normalized = normalized.replace(pattern, replacement);
  }
  return normalized === original ? original : `${normalized} ${original}`;
}
