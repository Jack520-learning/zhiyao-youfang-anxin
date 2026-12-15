import { describe, expect, it } from "vitest";
import {
  detectTextLanguage,
  normalizeInputLanguage,
  resolveInputLanguage,
  resolveVisualInputLanguage
} from "./inputLanguage";

describe("conversation input language detection", () => {
  it("detects Chinese, English and Korean input", () => {
    expect(detectTextLanguage("阿司匹林怎么吃？")).toBe("zh-CN");
    expect(detectTextLanguage("How should I take aspirin?")).toBe(
      "en-US"
    );
    expect(detectTextLanguage("아스피린은 어떻게 먹나요?")).toBe(
      "ko-KR"
    );
  });

  it("uses the dominant language for mixed drug names and questions", () => {
    expect(detectTextLanguage("Can I take 阿司匹林 with food?")).toBe(
      "en-US"
    );
    expect(detectTextLanguage("我吃 aspirin 有什么副作用")).toBe(
      "zh-CN"
    );
    expect(detectTextLanguage("아스피린 aspirin 복용법")).toBe(
      "ko-KR"
    );
  });

  it("falls back without guessing when there is no language signal", () => {
    expect(detectTextLanguage("12345 mg")).toBeNull();
    expect(resolveInputLanguage("12345", "en-US")).toBe("en-US");
    expect(normalizeInputLanguage("ko-KP")).toBe("ko-KR");
  });

  it("uses the language detected from a photographed medication label", () => {
    expect(
      resolveVisualInputLanguage(
        {
          detectedLanguage: "en-US",
          texts: ["ASPIRIN 100 mg"]
        },
        "zh-CN"
      )
    ).toBe("en-US");
    expect(
      resolveVisualInputLanguage(
        {
          texts: ["아스피린정 100mg"]
        },
        "zh-CN"
      )
    ).toBe("ko-KR");
    expect(
      resolveVisualInputLanguage(
        {
          texts: ["阿司匹林肠溶片 100mg"]
        },
        "en-US"
      )
    ).toBe("zh-CN");
  });
});
