type LocalizedHealthTerm = {
  en: string;
  ko: string;
};

export const healthTermTranslations: Array<
  [string, LocalizedHealthTerm]
> = [
  ["高血压", { en: "Hypertension", ko: "고혈압" }],
  ["血压高", { en: "High blood pressure", ko: "높은 혈압" }],
  ["糖尿病", { en: "Diabetes", ko: "당뇨병" }],
  ["心脏病", { en: "Heart disease", ko: "심장질환" }],
  ["冠心病", { en: "Coronary artery disease", ko: "관상동맥질환" }],
  ["心肌梗死", { en: "Myocardial infarction", ko: "심근경색" }],
  ["心力衰竭", { en: "Heart failure", ko: "심부전" }],
  ["心律失常", { en: "Arrhythmia", ko: "부정맥" }],
  ["房颤", { en: "Atrial fibrillation", ko: "심방세동" }],
  ["心房颤动", { en: "Atrial fibrillation", ko: "심방세동" }],
  ["高血脂", { en: "Dyslipidemia", ko: "이상지질혈증" }],
  ["血脂异常", { en: "Dyslipidemia", ko: "이상지질혈증" }],
  ["脑梗", { en: "Stroke", ko: "뇌졸중" }],
  ["脑梗死", { en: "Cerebral infarction", ko: "뇌경색" }],
  ["脑卒中", { en: "Stroke", ko: "뇌졸중" }],
  ["慢性肾病", { en: "Chronic kidney disease", ko: "만성 신장질환" }],
  ["肾功能不全", { en: "Kidney dysfunction", ko: "신장 기능 부전" }],
  ["肾病", { en: "Kidney disease", ko: "신장질환" }],
  ["脂肪肝", { en: "Fatty liver disease", ko: "지방간" }],
  ["肝硬化", { en: "Cirrhosis", ko: "간경변" }],
  ["肝病", { en: "Liver disease", ko: "간질환" }],
  ["哮喘", { en: "Asthma", ko: "천식" }],
  ["慢阻肺", { en: "COPD", ko: "만성 폐쇄성 폐질환" }],
  ["慢性阻塞性肺疾病", { en: "Chronic obstructive pulmonary disease", ko: "만성 폐쇄성 폐질환" }],
  ["慢性支气管炎", { en: "Chronic bronchitis", ko: "만성 기관지염" }],
  ["胃溃疡", { en: "Peptic ulcer", ko: "소화성 궤양" }],
  ["胃炎", { en: "Gastritis", ko: "위염" }],
  ["胃食管反流", { en: "Gastroesophageal reflux disease", ko: "위식도 역류질환" }],
  ["甲亢", { en: "Hyperthyroidism", ko: "갑상선기능항진증" }],
  ["甲减", { en: "Hypothyroidism", ko: "갑상선기능저하증" }],
  ["甲状腺疾病", { en: "Thyroid disease", ko: "갑상선 질환" }],
  ["骨质疏松", { en: "Osteoporosis", ko: "골다공증" }],
  ["关节炎", { en: "Arthritis", ko: "관절염" }],
  ["痛风", { en: "Gout", ko: "통풍" }],
  ["抑郁症", { en: "Depression", ko: "우울증" }],
  ["抑郁", { en: "Depression", ko: "우울증" }],
  ["焦虑症", { en: "Anxiety disorder", ko: "불안장애" }],
  ["阿尔茨海默病", { en: "Alzheimer's disease", ko: "알츠하이머병" }],
  ["痴呆", { en: "Dementia", ko: "치매" }],
  ["帕金森病", { en: "Parkinson's disease", ko: "파킨슨병" }],
  ["帕金森", { en: "Parkinson's disease", ko: "파킨슨병" }],
  ["肿瘤", { en: "Tumor", ko: "종양" }],
  ["癌症", { en: "Cancer", ko: "암" }],
  ["白内障", { en: "Cataract", ko: "백내장" }],
  ["青光眼", { en: "Glaucoma", ko: "녹내장" }],
  ["前列腺增生", { en: "Benign prostatic hyperplasia", ko: "양성 전립선 비대증" }],
  ["贫血", { en: "Anemia", ko: "빈혈" }],
  ["便秘", { en: "Constipation", ko: "변비" }],
  ["失眠", { en: "Insomnia", ko: "불면증" }],
  ["睡眠呼吸暂停", { en: "Sleep apnea", ko: "수면무호흡증" }],
  ["药物过敏", { en: "Drug allergy", ko: "약물 알레르기" }],
  ["青霉素", { en: "Penicillin", ko: "페니실린" }],
  ["头孢", { en: "Cephalosporin", ko: "세팔로스포린" }],
  ["阿司匹林", { en: "Aspirin", ko: "아스피린" }],
  ["磺胺", { en: "Sulfonamide", ko: "설폰아마이드" }],
  ["猫毛", { en: "Cat dander", ko: "고양이 털" }],
  ["狗毛", { en: "Dog dander", ko: "개 털" }],
  ["花粉", { en: "Pollen", ko: "꽃가루" }],
  ["尘螨", { en: "Dust mites", ko: "집먼지진드기" }],
  ["螨虫", { en: "Mites", ko: "진드기" }],
  ["牛奶", { en: "Cow's milk", ko: "우유" }],
  ["乳制品", { en: "Dairy products", ko: "유제품" }],
  ["鸡蛋", { en: "Eggs", ko: "달걀" }],
  ["花生", { en: "Peanuts", ko: "땅콩" }],
  ["坚果", { en: "Tree nuts", ko: "견과류" }],
  ["海鲜", { en: "Seafood", ko: "해산물" }],
  ["贝类", { en: "Shellfish", ko: "조개류" }],
  ["鱼", { en: "Fish", ko: "생선" }],
  ["虾", { en: "Shrimp", ko: "새우" }],
  ["蟹", { en: "Crab", ko: "게" }],
  ["小麦", { en: "Wheat", ko: "밀" }],
  ["大豆", { en: "Soy", ko: "대두" }],
  ["芝麻", { en: "Sesame", ko: "참깨" }],
  ["乳胶", { en: "Latex", ko: "라텍스" }],
  ["酒精", { en: "Alcohol", ko: "알코올" }],
  ["造影剂", { en: "Contrast agents", ko: "조영제" }],
  ["碘", { en: "Iodine", ko: "요오드" }],
  ["霉菌", { en: "Mold", ko: "곰팡이" }],
  ["昆虫叮咬", { en: "Insect stings", ko: "곤충 물림" }]
];

const exactTerms = new Map(healthTermTranslations);
const reverseTerms = new Map<string, string>();

function normalizeHealthTerm(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .replace(/[.。]+$/u, "")
    .replace(/\s+/g, " ");
}

for (const [source, localized] of healthTermTranslations) {
  reverseTerms.set(normalizeHealthTerm(localized.en), source);
  reverseTerms.set(normalizeHealthTerm(localized.ko), source);
}

export function localizeHealthTermFromDictionary(
  value: string,
  locale: "zh-CN" | "en-US" | "ko-KR"
): string | null {
  const source = value.trim();
  if (!source || locale === "zh-CN") return null;
  const entry = exactTerms.get(source);
  if (!entry) return null;
  return locale === "en-US" ? entry.en : entry.ko;
}

export function canonicalizeHealthTerm(value: string): string {
  const source = value.trim();
  if (!source) return "";
  if (/\p{Script=Han}/u.test(source)) return source;
  return reverseTerms.get(normalizeHealthTerm(source)) || source;
}
