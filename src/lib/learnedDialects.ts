import type { LearnedDialect } from "../types";
import {
  getDialectDefinition,
  type ChineseDialect
} from "./i18n";
import { createId } from "./ids";
import { nowIso } from "./time";

interface DialectDetectionRule {
  id: ChineseDialect;
  terms: string[];
}

const DETECTION_RULES: DialectDetectionRule[] = [
  {
    id: "cantonese",
    terms: ["粤语", "粵語", "广东", "廣東", "广州", "广府", "cantonese"]
  },
  {
    id: "shanghainese",
    terms: ["上海", "shanghainese"]
  },
  {
    id: "taiwan",
    terms: ["台湾", "台灣", "臺語", "taiwanese"]
  },
  {
    id: "chaoshan",
    terms: ["潮汕", "潮州", "汕头", "teochew", "chaoshan"]
  },
  {
    id: "minnan",
    terms: ["闽南", "閩南", "厦门", "泉州", "hokkien", "minnan"]
  },
  {
    id: "fuzhou",
    terms: ["福州", "闽东", "fuzhou"]
  },
  {
    id: "putian",
    terms: ["莆仙", "莆田", "putian", "puxian"]
  },
  {
    id: "hakka",
    terms: ["客家", "hakka"]
  },
  {
    id: "hainan",
    terms: ["海南", "hainanese"]
  },
  {
    id: "guangxi",
    terms: ["广西", "南宁", "平话", "pinghua"]
  },
  {
    id: "chongqing",
    terms: ["重庆", "重慶", "chongqing"]
  },
  {
    id: "sichuan",
    terms: ["四川", "成都", "川话", "西南官话", "sichuanese"]
  },
  {
    id: "yunnan",
    terms: ["云南", "雲南", "昆明", "yunnan"]
  },
  {
    id: "guizhou",
    terms: ["贵州", "貴州", "贵阳", "guizhou"]
  },
  {
    id: "hubei",
    terms: ["湖北", "武汉", "hubei"]
  },
  {
    id: "henanese",
    terms: ["河南", "中原官话", "郑州", "henan"]
  },
  {
    id: "shandong",
    terms: ["山东", "山東", "济南", "青岛", "shandong"]
  },
  {
    id: "hebei",
    terms: ["河北", "石家庄", "唐山", "hebei"]
  },
  {
    id: "beijing",
    terms: ["北京", "京腔", "beijing"]
  },
  {
    id: "tianjin",
    terms: ["天津", "tianjin"]
  },
  {
    id: "shanxi",
    terms: ["山西", "晋语", "晉語", "太原", "jin chinese"]
  },
  {
    id: "shaanxi",
    terms: ["陕西", "陝西", "关中", "西安", "shaanxi"]
  },
  {
    id: "gansu",
    terms: ["甘肃", "甘肅", "宁夏", "寧夏", "兰州", "兰银官话", "gansu"]
  },
  {
    id: "northeastern",
    terms: ["东北", "東北", "辽宁", "吉林", "黑龙江", "northeastern"]
  },
  {
    id: "zhejiang",
    terms: ["浙江", "杭州", "温州", "宁波", "吴语", "吳語", "zhejiang"]
  },
  {
    id: "hunan",
    terms: ["湖南", "长沙", "湘语", "湘語", "hunanese", "xiang"]
  },
  {
    id: "jiangxi",
    terms: ["江西", "南昌", "赣语", "贛語", "jiangxi", "gan"]
  },
  {
    id: "anhui",
    terms: ["安徽", "合肥", "皖北", "徽语", "anhui"]
  },
  {
    id: "jiangsu",
    terms: ["江苏", "江蘇", "南京", "苏州", "江淮官话", "jiangsu"]
  },
  {
    id: "mandarin",
    terms: ["普通话", "普通話", "标准中文", "mandarin"]
  }
];

const NON_CHINESE_LABELS =
  /^(english|korean|영어|한국어|英语|韩语|韓語)$/i;

const BROAD_DIALECT_TERMS = new Set([
  "西南官话",
  "中原官话",
  "兰银官话",
  "江淮官话"
]);

export interface NormalizedDialectDetection {
  baseDialect: ChineseDialect;
  label: string;
}

export function normalizeDetectedDialect(
  detected: string | undefined
): NormalizedDialectDetection | null {
  const clean = String(detected || "")
    .replace(/[“”"'。，,；;：:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || NON_CHINESE_LABELS.test(clean)) return null;
  const lower = clean.toLowerCase();
  const directMatches = DETECTION_RULES.flatMap((candidate) =>
    candidate.terms
      .filter((term) => !BROAD_DIALECT_TERMS.has(term))
      .map((term) => ({
        id: candidate.id,
        index: lower.indexOf(term.toLowerCase())
      }))
      .filter((match) => match.index >= 0)
  ).sort((left, right) => left.index - right.index);
  const broadMatch = DETECTION_RULES.flatMap((candidate) =>
    candidate.terms
      .filter((term) => BROAD_DIALECT_TERMS.has(term))
      .map((term) => ({
        id: candidate.id,
        index: lower.indexOf(term.toLowerCase())
      }))
      .filter((match) => match.index >= 0)
  ).sort((left, right) => left.index - right.index)[0];
  const rule = directMatches[0] || broadMatch;
  if (rule) {
    return {
      baseDialect: rule.id,
      label: getDialectDefinition(rule.id).labelZh
    };
  }
  if (/中文|汉语|漢語|chinese/i.test(clean)) {
    return {
      baseDialect: "mandarin",
      label: getDialectDefinition("mandarin").labelZh
    };
  }
  return {
    baseDialect: "custom",
    label: clean.slice(0, 20)
  };
}

export function findOrCreateLearnedDialect(
  detected: string | undefined,
  learnedDialects: LearnedDialect[] = []
): {
  entry: LearnedDialect | null;
  baseDialect: ChineseDialect;
  label: string;
} | null {
  const normalized = normalizeDetectedDialect(detected);
  if (!normalized || normalized.baseDialect === "mandarin") {
    return normalized
      ? {
          entry: null,
          baseDialect: "mandarin",
          label: normalized.label
        }
      : null;
  }
  const existing = learnedDialects.find((entry) =>
    normalized.baseDialect === "custom"
      ? entry.baseDialect === "custom" &&
        entry.name.toLowerCase() === normalized.label.toLowerCase()
      : entry.baseDialect === normalized.baseDialect
  );
  if (existing) {
    return {
      entry: existing,
      baseDialect: normalized.baseDialect,
      label: normalized.label
    };
  }
  const entry: LearnedDialect = {
    id: `learned:${createId("dialect")}`,
    name: `${normalized.label}（我的语音）`.slice(0, 24),
    baseDialect: normalized.baseDialect,
    createdAt: nowIso()
  };
  return {
    entry,
    baseDialect: normalized.baseDialect,
    label: normalized.label
  };
}

export function renameLearnedDialect(
  learnedDialects: LearnedDialect[],
  id: string,
  name: string
): LearnedDialect[] {
  const clean = String(name || "").replace(/\s+/g, " ").trim().slice(0, 24);
  if (!clean) return learnedDialects;
  return learnedDialects.map((entry) =>
    entry.id === id ? { ...entry, name: clean } : entry
  );
}
