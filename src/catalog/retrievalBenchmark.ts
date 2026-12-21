import {
  findBestMedicine,
  matchMedicines
} from "./retrieval";

export interface RetrievalBenchmarkCase {
  query: string;
  expectedSlug: string;
}

export interface RetrievalBenchmarkResult {
  query: string;
  expectedSlug: string;
  topSlug: string;
  topScore: number;
  top1: boolean;
  top3: boolean;
}

export const DEFAULT_RETRIEVAL_BENCHMARK_CASES: RetrievalBenchmarkCase[] =
  [
    {
      query: "对乙酰氨基酚片",
      expectedSlug: "acetaminophen"
    },
    { query: "扑热息痛", expectedSlug: "acetaminophen" },
    { query: "泰诺林", expectedSlug: "acetaminophen" },
    { query: "芬必得", expectedSlug: "ibuprofen" },
    {
      query: "布洛芬缓释胶囊",
      expectedSlug: "ibuprofen"
    },
    {
      query: "布洛芬颗粒",
      expectedSlug: "ibuprofen-granules"
    },
    { query: "拜阿司匹灵", expectedSlug: "aspirin" },
    { query: "华法林", expectedSlug: "warfarin" },
    { query: "络活喜", expectedSlug: "amlodipine" },
    {
      query: "苯磺酸氨氯地平片",
      expectedSlug: "amlodipine"
    },
    { query: "代文", expectedSlug: "valsartan" },
    { query: "二甲双胍", expectedSlug: "metformin" },
    {
      query: "盐酸二甲双胍缓释片",
      expectedSlug: "metformin-sr"
    },
    { query: "立普妥", expectedSlug: "atorvastatin" },
    { query: "奥美拉唑", expectedSlug: "omeprazole" },
    { query: "波立维", expectedSlug: "clopidogrel" },
    { query: "开瑞坦", expectedSlug: "loratadine" },
    {
      query: "氯雷他定片",
      expectedSlug: "loratadine"
    },
    { query: "仙特明", expectedSlug: "cetirizine" },
    {
      query: "蒙脱石散",
      expectedSlug: "montmorillonite"
    },
    { query: "思密达", expectedSlug: "montmorillonite" },
    {
      query: "硝酸甘油片",
      expectedSlug: "nitroglycerin"
    },
    {
      query: "阿莫西林胶囊",
      expectedSlug: "amoxicillin"
    },
    {
      query: "阿莫西林颗粒",
      expectedSlug: "amoxicillin-granules"
    },
    {
      query: "硝苯地平控释片",
      expectedSlug: "nifedipine-cr"
    },
    { query: "拜新同", expectedSlug: "nifedipine-cr" },
    {
      query: "氯沙坦钾片",
      expectedSlug: "losartan"
    },
    {
      query: "琥珀酸美托洛尔缓释片",
      expectedSlug: "metoprolol-sr"
    },
    {
      query: "格列齐特缓释片",
      expectedSlug: "gliclazide-mr"
    },
    {
      query: "头孢克肟片",
      expectedSlug: "cefixime-tablets"
    }
  ];

export function runMedicineRetrievalBenchmark(
  cases: RetrievalBenchmarkCase[] =
    DEFAULT_RETRIEVAL_BENCHMARK_CASES
): {
  total: number;
  top1: number;
  top3: number;
  top1Rate: number;
  top3Rate: number;
  results: RetrievalBenchmarkResult[];
} {
  const results = cases.map((testCase) => {
    const ranked = matchMedicines(testCase.query, 3);
    const best = findBestMedicine(testCase.query);
    const topSlug = best?.medicine.slug || "";
    return {
      query: testCase.query,
      expectedSlug: testCase.expectedSlug,
      topSlug,
      topScore: best?.score || 0,
      top1: topSlug === testCase.expectedSlug,
      top3: ranked.some(
        (item) =>
          item.medicine.slug === testCase.expectedSlug
      )
    };
  });
  const total = results.length;
  const top1 = results.filter((item) => item.top1).length;
  const top3 = results.filter((item) => item.top3).length;
  return {
    total,
    top1,
    top3,
    top1Rate: total ? top1 / total : 0,
    top3Rate: total ? top3 / total : 0,
    results
  };
}
