import { afterEach, describe, expect, it } from "vitest";
import type { AssistantResponse } from "../types";
import { isAnswerModeCompliant } from "./assistantAnswer";
import { DIALECT_PROFILES } from "./dialectProfiles";
import { CHINESE_DIALECTS, configureLanguage } from "./i18n";
import { localizeFallbackResponse } from "./localizedFallback";

const emergencyResponse: AssistantResponse = {
  message: "紧急情况请立即拨打 120。",
  riskCheck: {
    id: "dialect-emergency",
    level: "emergency",
    title: "紧急情况",
    summary: "出现胸痛、呼吸困难，需要立即求助。",
    nextStep: "立即拨打 120。",
    reasons: ["出现紧急危险信号"],
    sourceIds: ["src-emergency"],
    involvedMedicationIds: [],
    medicationSnapshot: [],
    createdAt: "2026-12-15T08:00:00.000Z"
  },
  stages: [],
  mode: "rules"
};

afterEach(() => {
  configureLanguage("zh-CN", "mandarin", "");
});

describe("authentic regional dialect profiles", () => {
  it("has a dedicated profile for every selectable regional dialect", () => {
    const regionalIds = CHINESE_DIALECTS.map((dialect) => dialect.id).filter(
      (id) => id !== "mandarin" && id !== "custom"
    );
    expect(regionalIds).toHaveLength(29);
    for (const id of regionalIds) {
      expect(DIALECT_PROFILES[id as keyof typeof DIALECT_PROFILES]).toBeTruthy();
    }
  });

  it("does not replace distinct dialects with a neighbouring dialect", () => {
    const distinctPairs: Array<
      [
        keyof typeof DIALECT_PROFILES,
        keyof typeof DIALECT_PROFILES
      ]
    > = [
      ["beijing", "northeastern"],
      ["hebei", "henanese"],
      ["fuzhou", "minnan"],
      ["putian", "minnan"],
      ["hainan", "minnan"],
      ["guangxi", "cantonese"],
      ["taiwan", "minnan"],
      ["jiangxi", "hunan"],
      ["zhejiang", "shanghainese"]
    ];
    for (const [left, right] of distinctPairs) {
      expect(DIALECT_PROFILES[left].opening).not.toBe(
        DIALECT_PROFILES[right].opening
      );
      expect(DIALECT_PROFILES[left].usage).not.toBe(
        DIALECT_PROFILES[right].usage
      );
      expect(
        [
          DIALECT_PROFILES[left].opening,
          DIALECT_PROFILES[left].emergency,
          DIALECT_PROFILES[left].usage
        ].join("|")
      ).not.toBe(
        [
          DIALECT_PROFILES[right].opening,
          DIALECT_PROFILES[right].emergency,
          DIALECT_PROFILES[right].usage
        ].join("|")
      );
    }
  });

  it("implements all three answer modes in every dialect without generic Mandarin filler", () => {
    for (const dialect of CHINESE_DIALECTS) {
      if (dialect.id === "mandarin" || dialect.id === "custom") continue;
      configureLanguage("zh-CN", dialect.id, "");
      for (const answerMode of ["quick", "safety", "detailed"] as const) {
        const localized = localizeFallbackResponse(
          emergencyResponse,
          {
            query: "胸痛，喘不上气",
            medications: [],
            answerMode
          },
          {
            locale: "zh-CN",
            dialect: dialect.id,
            customDialectName: ""
          }
        );
        expect(
          isAnswerModeCompliant(localized.message, answerMode),
          `${dialect.id} ${answerMode}: ${localized.message}`
        ).toBe(true);
        expect(localized.message).not.toContain("按您选的");
        expect(localized.message).toContain("120");
      }
    }
  });
});
