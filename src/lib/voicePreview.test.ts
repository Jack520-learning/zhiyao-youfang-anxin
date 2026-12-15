import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { configureLanguage } from "./i18n";
import {
  formatVoicePreviewSpeech,
  formatVoiceRecordingSample
} from "./localizedFallback";

describe("voice preview speech by language scenario", () => {
  beforeEach(() => {
    configureLanguage("zh-CN", "mandarin");
  });

  afterEach(() => {
    configureLanguage("zh-CN", "mandarin");
  });

  it("uses English previews for every built-in voice and custom voices", () => {
    configureLanguage("en-US", "mandarin");
    const modes = ["warm", "clear", "male", "calm", "custom"] as const;
    const previews = modes.map((mode) => formatVoicePreviewSpeech(mode));
    previews.forEach((text) => {
      expect(text).toContain("Hello");
      expect(text).not.toMatch(/\p{Script=Han}/u);
    });
    expect(formatVoicePreviewSpeech("custom")).toContain(
      "personal health assistant"
    );
  });

  it("uses Korean previews for every built-in voice and custom voices", () => {
    configureLanguage("ko-KR", "mandarin");
    const modes = ["warm", "clear", "male", "calm", "custom"] as const;
    const previews = modes.map((mode) => formatVoicePreviewSpeech(mode));
    previews.forEach((text) => {
      expect(text).toContain("안녕하세요");
      expect(text).not.toMatch(/\p{Script=Han}/u);
    });
    expect(formatVoicePreviewSpeech("custom")).toContain(
      "전용 건강 도우미"
    );
  });

  it("keeps Chinese previews and dialect previews in Chinese scenarios", () => {
    expect(formatVoicePreviewSpeech("custom")).toContain(
      "专属健康助手"
    );
    configureLanguage("zh-CN", "sichuan");
    expect(formatVoicePreviewSpeech("custom")).toContain("莫慌");
    expect(formatVoicePreviewSpeech("warm")).toBe(
      formatVoicePreviewSpeech("custom")
    );
  });

  it("uses the selected language or dialect for the custom-voice recording sample", () => {
    configureLanguage("en-US", "mandarin");
    expect(formatVoiceRecordingSample()).toContain("weather is nice");
    configureLanguage("ko-KR", "mandarin");
    expect(formatVoiceRecordingSample()).toContain("날씨가 좋습니다");
    configureLanguage("zh-CN", "mandarin");
    expect(formatVoiceRecordingSample()).toContain("今天天气很好");
    configureLanguage("zh-CN", "sichuan");
    expect(formatVoiceRecordingSample()).toContain("莫慌");
  });
});
