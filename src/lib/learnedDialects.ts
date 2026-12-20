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
    terms: [
      "粤语",
      "粵語",
      "广东话",
      "廣東話",
      "广东",
      "廣東",
      "广州",
      "广府",
      "佛山",
      "东莞",
      "珠海",
      "江门",
      "肇庆",
      "粤方言",
      "cantonese"
    ]
  },
  {
    id: "shanghainese",
    terms: ["上海话", "上海話", "沪语", "滬語", "上海", "shanghainese"]
  },
  {
    id: "taiwan",
    terms: [
      "台湾话",
      "台灣話",
      "台湾闽南语",
      "台语",
      "台灣",
      "台湾",
      "臺語",
      "taiwanese"
    ]
  },
  {
    id: "chaoshan",
    terms: [
      "潮汕话",
      "潮州话",
      "潮汕",
      "潮州",
      "汕头",
      "揭阳",
      "潮阳",
      "饶平",
      "teochew",
      "chaoshan"
    ]
  },
  {
    id: "minnan",
    terms: [
      "闽南语",
      "閩南語",
      "闽南话",
      "厦门话",
      "泉州话",
      "漳州话",
      "闽南",
      "閩南",
      "厦门",
      "泉州",
      "漳州",
      "hokkien",
      "minnan"
    ]
  },
  {
    id: "fuzhou",
    terms: ["福州话", "闽东话", "福州", "闽东", "闽侯", "fuzhou"]
  },
  {
    id: "putian",
    terms: ["莆仙话", "莆田话", "莆仙", "莆田", "仙游", "putian", "puxian"]
  },
  {
    id: "hakka",
    terms: ["客家话", "客家", "梅州", "河源", "惠州", "hakka"]
  },
  {
    id: "hainan",
    terms: ["海南话", "琼语", "海南", "海口", "hainanese"]
  },
  {
    id: "guangxi",
    terms: [
      "广西平话",
      "广西话",
      "桂南平话",
      "桂北平话",
      "南宁话",
      "广西",
      "南宁",
      "宾阳",
      "横州",
      "平话",
      "pinghua"
    ]
  },
  {
    id: "chongqing",
    terms: ["重庆话", "重庆", "重慶", "渝语", "巴渝", "chongqing"]
  },
  {
    id: "sichuan",
    terms: [
      "四川话",
      "成都话",
      "蜀语",
      "四川",
      "成都",
      "川话",
      "西南官话",
      "sichuanese"
    ]
  },
  {
    id: "yunnan",
    terms: ["云南话", "滇语", "云南", "雲南", "昆明", "yunnan"]
  },
  {
    id: "guizhou",
    terms: ["贵州话", "黔语", "贵州", "貴州", "贵阳", "guizhou"]
  },
  {
    id: "hubei",
    terms: ["湖北话", "鄂语", "湖北", "武汉", "荆楚", "hubei"]
  },
  {
    id: "henanese",
    terms: [
      "河南话",
      "豫语",
      "河南",
      "中原官话",
      "郑州",
      "洛阳",
      "henan"
    ]
  },
  {
    id: "shandong",
    terms: [
      "山东话",
      "山东",
      "山東",
      "济南",
      "青岛",
      "烟台",
      "shandong"
    ]
  },
  {
    id: "hebei",
    terms: [
      "河北话",
      "冀南话",
      "冀中话",
      "河北",
      "石家庄",
      "唐山",
      "沧州",
      "邯郸",
      "保定",
      "邢台",
      "衡水",
      "hebei"
    ]
  },
  {
    id: "beijing",
    terms: ["北京话", "京腔", "京片子", "北京", "beijing"]
  },
  {
    id: "tianjin",
    terms: ["天津话", "津门话", "天津", "tianjin"]
  },
  {
    id: "shanxi",
    terms: ["山西话", "山西", "晋语", "晉語", "太原", "大同", "jin chinese"]
  },
  {
    id: "shaanxi",
    terms: [
      "陕西话",
      "陕西",
      "陝西",
      "关中话",
      "关中",
      "西安",
      "陕北",
      "shaanxi"
    ]
  },
  {
    id: "gansu",
    terms: [
      "甘肃话",
      "宁夏话",
      "甘肃",
      "甘肅",
      "宁夏",
      "寧夏",
      "兰州",
      "银川",
      "兰银官话",
      "gansu"
    ]
  },
  {
    id: "northeastern",
    terms: [
      "东北话",
      "东北",
      "東北",
      "辽宁",
      "吉林",
      "黑龙江",
      "沈阳",
      "大连",
      "哈尔滨",
      "northeastern"
    ]
  },
  {
    id: "zhejiang",
    terms: [
      "浙江话",
      "浙江",
      "杭州",
      "温州",
      "宁波",
      "绍兴",
      "金华",
      "吴语",
      "吳語",
      "zhejiang"
    ]
  },
  {
    id: "hunan",
    terms: ["湖南话", "湖南", "长沙", "湘语", "湘語", "hunanese", "xiang"]
  },
  {
    id: "jiangxi",
    terms: ["江西话", "江西", "南昌", "赣语", "贛語", "jiangxi", "gan"]
  },
  {
    id: "anhui",
    terms: ["安徽话", "安徽", "合肥", "皖北", "皖南", "阜阳", "亳州", "徽语", "anhui"]
  },
  {
    id: "jiangsu",
    terms: [
      "江苏话",
      "江苏",
      "江蘇",
      "南京",
      "苏州",
      "无锡",
      "常州",
      "南通",
      "江淮官话",
      "jiangsu"
    ]
  },
  {
    id: "mandarin",
    terms: ["普通话", "普通話", "标准中文", "mandarin"]
  }
];

const NON_CHINESE_LABELS =
  /^(english|korean|영어|한국어|英语|韩语|韓語)$/i;
const UNCERTAIN_DIALECT_LABELS =
  /^(无法判断|無法判斷|不确定|不確定|无法识别|無法識別|unknown|uncertain|unclear)$/i;

const BROAD_DIALECT_TERMS = new Set([
  "西南官话",
  "中原官话",
  "兰银官话",
  "江淮官话"
]);

export function getDialectAliases(
  id: ChineseDialect
): string[] {
  return [
    ...(DETECTION_RULES.find((rule) => rule.id === id)?.terms ||
      [])
  ];
}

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
  if (
    !clean ||
    NON_CHINESE_LABELS.test(clean) ||
    UNCERTAIN_DIALECT_LABELS.test(clean)
  ) {
    return null;
  }
  const lower = clean.toLowerCase();
  const directMatches = DETECTION_RULES.flatMap((candidate) =>
    candidate.terms
      .filter((term) => !BROAD_DIALECT_TERMS.has(term))
      .map((term) => ({
        id: candidate.id,
        termLength: term.length,
        index: lower.indexOf(term.toLowerCase())
      }))
      .filter((match) => match.index >= 0)
  ).sort(
    (left, right) =>
      right.termLength - left.termLength || left.index - right.index
  );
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

export function removeLearnedDialect(
  learnedDialects: LearnedDialect[],
  id: string
): LearnedDialect[] {
  return learnedDialects.filter((entry) => entry.id !== id);
}
