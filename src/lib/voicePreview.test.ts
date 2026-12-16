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
    expect(new Set(previews).size).toBe(1);
  });

  it("uses Korean previews for every built-in voice and custom voices", () => {
    configureLanguage("ko-KR", "mandarin");
    const modes = ["warm", "clear", "male", "calm", "custom"] as const;
    const previews = modes.map((mode) => formatVoicePreviewSpeech(mode));
    previews.forEach((text) => {
      expect(text).toContain("안녕하세요");
      expect(text).not.toMatch(/\p{Script=Han}/u);
    });
    expect(new Set(previews).size).toBe(1);
  });

  it("uses one unified dialect preview sentence for every voice", () => {
    const mandarinPreview = formatVoicePreviewSpeech("warm");
    expect(mandarinPreview).toContain("我会慢慢说");
    configureLanguage("zh-CN", "sichuan");
    const sichuanPreviews = [
      "warm",
      "clear",
      "male",
      "calm",
      "custom"
    ].map((mode) =>
      formatVoicePreviewSpeech(
        mode as "warm" | "clear" | "male" | "calm" | "custom"
      )
    );
    expect(new Set(sichuanPreviews).size).toBe(1);
    expect(sichuanPreviews[0]).toBe(
      "你莫慌，我慢慢说，帮你把今儿个吃药的事搞清楚。"
    );
    expect(sichuanPreviews[0]).not.toContain("男声");
    expect(sichuanPreviews[0]).not.toContain("音色");
  });

  it("uses the same recording sample wording as Mandarin in every Chinese dialect", () => {
    configureLanguage("zh-CN", "mandarin");
    const mandarinSample = formatVoiceRecordingSample();
    expect(mandarinSample).toContain("今天天气很好");
    configureLanguage("en-US", "mandarin");
    expect(formatVoiceRecordingSample()).toContain("weather is nice");
    configureLanguage("ko-KR", "mandarin");
    expect(formatVoiceRecordingSample()).toContain("날씨가 좋습니다");
    configureLanguage("zh-CN", "sichuan");
    expect(formatVoiceRecordingSample()).toBe(mandarinSample);
  });
});
