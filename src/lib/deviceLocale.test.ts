import { describe, expect, it } from "vitest";
import {
  detectDeviceLocale,
  deviceLanguageLabel,
  normalizeDeviceLocaleTag
} from "./deviceLocale";

describe("device locale detection", () => {
  it("follows supported browser and phone language preferences", () => {
    expect(detectDeviceLocale(["zh-CN"])).toBe("zh-CN");
    expect(detectDeviceLocale(["en-GB", "zh-CN"])).toBe("en-US");
    expect(detectDeviceLocale(["ko-KR"])).toBe("ko-KR");
    expect(detectDeviceLocale(["fr-FR", "ko-KR"])).toBe("ko-KR");
  });

  it("falls back to Chinese when no supported language is available", () => {
    expect(detectDeviceLocale(["fr-FR", "de-DE"])).toBe("zh-CN");
    expect(detectDeviceLocale([])).toBe("zh-CN");
  });

  it("normalizes region variants and labels", () => {
    expect(normalizeDeviceLocaleTag("zh_Hans_CN")).toBe("zh-CN");
    expect(normalizeDeviceLocaleTag("en_US")).toBe("en-US");
    expect(normalizeDeviceLocaleTag("ko-KP")).toBe("ko-KR");
    expect(deviceLanguageLabel("en-US")).toBe("English");
    expect(deviceLanguageLabel("ko-KR")).toBe("한국어");
    expect(deviceLanguageLabel("zh-CN")).toBe("中文");
  });
});
