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

  it("keeps the preview wording identical to Mandarin when a dialect is selected", () => {
    const mandarinPreview = formatVoicePreviewSpeech("custom");
    expect(mandarinPreview).toContain("专属健康助手");
    configureLanguage("zh-CN", "sichuan");
    expect(formatVoicePreviewSpeech("custom")).toBe(mandarinPreview);
    expect(formatVoicePreviewSpeech("warm")).toBe(
      "您好，我会用温和清楚的声音陪您核对用药。"
    );
    expect(formatVoicePreviewSpeech("clear")).toBe(
      "您好，现在使用清晰明亮的音色为您朗读。"
    );
    expect(formatVoicePreviewSpeech("male")).toBe(
      "您好，现在使用清晰男声为您朗读。"
    );
    expect(formatVoicePreviewSpeech("calm")).toBe(
      "您好，现在使用沉稳男声慢慢为您朗读。"
    );
  });

  it("uses the same recording sample wording as Mandarin in every Chinese dialect", () => {
    configureLanguage("zh-CN", "mandarin");
    const mandarinSample = formatVoiceRecordingSample();
    expect(mandarinSample).toContain("小智用药助手");
    configureLanguage("en-US", "mandarin");
    expect(formatVoiceRecordingSample()).toContain("Xiaozhi Medication Assistant");
    configureLanguage("ko-KR", "mandarin");
    expect(formatVoiceRecordingSample()).toContain("샤오즈 복약 도우미");
    configureLanguage("zh-CN", "sichuan");
    expect(formatVoiceRecordingSample()).toBe(mandarinSample);
  });
});
