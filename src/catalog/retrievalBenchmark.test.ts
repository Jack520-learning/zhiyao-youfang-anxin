import { describe, expect, it } from "vitest";
import {
  DEFAULT_RETRIEVAL_BENCHMARK_CASES,
  runMedicineRetrievalBenchmark
} from "./retrievalBenchmark";

describe("structured medicine retrieval benchmark", () => {
  it("keeps the documented 30-case benchmark above the regression floor", () => {
    const report =
      runMedicineRetrievalBenchmark();
    expect(report.total).toBe(
      DEFAULT_RETRIEVAL_BENCHMARK_CASES.length
    );
    expect(report.total).toBe(30);
    expect(report.top1Rate).toBeGreaterThanOrEqual(0.9);
    expect(report.top3Rate).toBeGreaterThanOrEqual(0.96);
  });
});
