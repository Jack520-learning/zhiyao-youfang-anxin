import { describe, expect, it } from "vitest";
import {
  canonicalizeHealthTerm,
  healthTermTranslations,
  localizeHealthTermFromDictionary
} from "./healthTerms";
import { configureLanguage, tr } from "./i18n";

describe("health condition and allergy terms", () => {
  it("uses standard English and Korean terms", () => {
    expect(localizeHealthTermFromDictionary("高血压", "en-US")).toBe(
      "Hypertension"
    );
    expect(localizeHealthTermFromDictionary("高血压", "ko-KR")).toBe(
      "고혈압"
    );
    expect(localizeHealthTermFromDictionary("心脏病", "en-US")).toBe(
      "Heart disease"
    );
    expect(localizeHealthTermFromDictionary("猫毛", "ko-KR")).toBe(
      "고양이 털"
    );
    expect(localizeHealthTermFromDictionary("牛奶", "en-US")).toBe(
      "Cow's milk"
    );
  });

  it("converts English and Korean back to the canonical stored value", () => {
    expect(canonicalizeHealthTerm("Hypertension")).toBe("高血压");
    expect(canonicalizeHealthTerm("고혈압")).toBe("高血压");
    expect(canonicalizeHealthTerm("Cat dander")).toBe("猫毛");
    expect(canonicalizeHealthTerm("우유")).toBe("牛奶");
    expect(canonicalizeHealthTerm("高血压")).toBe("高血压");
  });

  it("never leaves Chinese characters in translated health terms", () => {
    for (const [source, localized] of healthTermTranslations) {
      expect(localized.en, source).not.toMatch(/\p{Script=Han}/u);
      expect(localized.ko, source).not.toMatch(/\p{Script=Han}/u);
    }
  });

  it("uses the health terminology in the global translation layer", () => {
    configureLanguage("en-US", "mandarin");
    expect(tr("高血压")).toBe("Hypertension");
    expect(tr("猫毛")).toBe("Cat dander");
    configureLanguage("ko-KR", "mandarin");
    expect(tr("心脏病")).toBe("심장질환");
    expect(tr("牛奶")).toBe("우유");
    configureLanguage("zh-CN", "mandarin");
    expect(tr("高血压")).toBe("高血压");
  });
});
