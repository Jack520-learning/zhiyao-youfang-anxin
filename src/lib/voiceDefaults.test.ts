import { describe, expect, it } from "vitest";
import {
  CUSTOM_VOICE_NAME_MAX_LENGTH,
  DEFAULT_VOICE_MODE,
  isLocalSpeechSettingNewer,
  mergeSharedSpeechPreferencesFromCloud,
  nextCustomVoiceName,
  normalizeCustomVoiceName,
  normalizeVoiceMode,
  sanitizeVoicePreferences,
  sharedSpeechPreferences,
  updateTouchesSharedSpeech
} from "./voiceDefaults";
import { createInitialState } from "../data/seed";

describe("voice preference behavior", () => {
  it("uses warm female as the first-time default", () => {
    expect(DEFAULT_VOICE_MODE).toBe("warm");
    expect(normalizeVoiceMode(undefined)).toBe("warm");
  });

  it("keeps the explicitly selected voice until another selection is made", () => {
    expect(normalizeVoiceMode("male")).toBe("male");
    expect(normalizeVoiceMode("clear")).toBe("clear");
    expect(normalizeVoiceMode("custom", "qwen-audio-custom")).toBe("custom");
  });

  it("falls back to warm female when custom voice data is missing", () => {
    expect(normalizeVoiceMode("custom")).toBe("warm");
    expect(normalizeVoiceMode("invalid")).toBe("warm");
  });

  it("removes stale unknown custom voices and returns to warm female", () => {
    const preferences = createInitialState().preferences;
    const cleaned = sanitizeVoicePreferences({
      ...preferences,
      voiceMode: "custom",
      customVoiceId: "unknown-voice",
      customVoiceName: "未知音色",
      customVoices: [
        {
          id: "unknown-voice",
          name: "未知音色",
          createdAt: "2026-01-01T00:00:00.000Z"
        }
      ]
    });
    expect(cleaned.voiceMode).toBe("warm");
    expect(cleaned.customVoiceId).toBeUndefined();
    expect(cleaned.customVoices).toEqual([]);
  });

  it("keeps a newer local automatic speech setting instead of an old cloud value", () => {
    expect(
      isLocalSpeechSettingNewer(
        "2026-11-17T10:00:00.000Z",
        "2026-11-17T10:05:00.000Z"
      )
    ).toBe(true);
    expect(
      isLocalSpeechSettingNewer(
        "2026-11-17T10:10:00.000Z",
        "2026-11-17T10:05:00.000Z"
      )
    ).toBe(false);
    expect(
      isLocalSpeechSettingNewer(undefined, "2026-11-17T10:05:00.000Z")
    ).toBe(true);
  });

  it("keeps custom voice names while sanitizing multiple voices", () => {
    const preferences = createInitialState().preferences;
    const cleaned = sanitizeVoicePreferences({
      ...preferences,
      customVoices: [
        {
          id: "qwen-audio-first",
          name: "  外婆的声音  ",
          createdAt: "2026-12-14T10:00:00.000Z"
        },
        {
          id: "qwen-audio-second",
          name: "",
          createdAt: "2026-12-14T10:01:00.000Z"
        }
      ]
    });

    expect(cleaned.customVoices.map((voice) => voice.name)).toEqual([
      "外婆的声音",
      "我的专属音色 2"
    ]);
  });

  it("generates unique default names for additional custom voices", () => {
    expect(
      nextCustomVoiceName([
        { name: "外婆的声音" },
        { name: "我的专属音色 3" }
      ])
    ).toBe("我的专属音色 4");
    expect(
      normalizeCustomVoiceName(
        "这是一个很长很长的专属音色名称用于测试长度限制",
        0
      )
    ).toHaveLength(23);
    expect(
      normalizeCustomVoiceName(
        "一二三四五六七八九十一二三四五六七八九十一二三四五六",
        0
      )
    ).toHaveLength(CUSTOM_VOICE_NAME_MAX_LENGTH);
  });

  it("preserves locale and dialect preferences while sanitizing voice data", () => {
    const preferences = createInitialState().preferences;
    const cleaned = sanitizeVoicePreferences({
      ...preferences,
      locale: "ko-KR",
      chineseDialect: "cantonese",
      customDialectName: "  潮汕话  "
    });
    expect(cleaned.locale).toBe("ko-KR");
    expect(cleaned.chineseDialect).toBe("cantonese");
    expect(cleaned.customDialectName).toBe("潮汕话");

    const invalid = sanitizeVoicePreferences({
      ...preferences,
      locale: "invalid" as never,
      chineseDialect: "unknown" as never
    });
    expect(invalid.locale).toBe("zh-CN");
    expect(invalid.chineseDialect).toBe("mandarin");
  });

  it("migrates legacy manual custom names to real supported dialects", () => {
    const preferences = createInitialState().preferences;
    const wenzhou = sanitizeVoicePreferences({
      ...preferences,
      chineseDialect: "custom",
      customDialectName: "温州话"
    });
    expect(wenzhou.chineseDialect).toBe("zhejiang");
    expect(wenzhou.customDialectName).toBeUndefined();

    const unknown = sanitizeVoicePreferences({
      ...preferences,
      chineseDialect: "custom",
      customDialectName: "h"
    });
    expect(unknown.chineseDialect).toBe("mandarin");
    expect(unknown.customDialectName).toBeUndefined();

    const learned = sanitizeVoicePreferences({
      ...preferences,
      chineseDialect: "custom",
      customDialectName: "某某地方话",
      learnedDialects: [
        {
          id: "learned:custom-1",
          name: "某某地方话（我的语音）",
          baseDialect: "custom",
          createdAt: "2026-12-20T10:00:00.000Z"
        }
      ],
      activeLearnedDialectId: "learned:custom-1"
    });
    expect(learned.chineseDialect).toBe("custom");
    expect(learned.activeLearnedDialectId).toBe(
      "learned:custom-1"
    );
    expect(learned.customDialectName).toBe(
      "某某地方话（我的语音）"
    );
  });

  it("keeps learned dialect names and uses the selected learned dialect's speech base", () => {
    const preferences = createInitialState().preferences;
    const cleaned = sanitizeVoicePreferences({
      ...preferences,
      learnedDialects: [
        {
          id: "learned:sc1",
          name: "  我的川话  ",
          baseDialect: "sichuan",
          createdAt: "2026-12-15T00:00:00.000Z"
        },
        {
          id: "invalid",
          name: "无效条目",
          baseDialect: "sichuan",
          createdAt: "2026-12-15T00:00:00.000Z"
        }
      ],
      activeLearnedDialectId: "learned:sc1"
    });
    expect(cleaned.learnedDialects).toEqual([
      {
        id: "learned:sc1",
        name: "我的川话",
        baseDialect: "sichuan",
        createdAt: "2026-12-15T00:00:00.000Z"
      }
    ]);
    expect(cleaned.activeLearnedDialectId).toBe("learned:sc1");
    expect(cleaned.chineseDialect).toBe("sichuan");
  });

  it("treats dialect, reminders and speech settings as shared preferences", () => {
    expect(
      updateTouchesSharedSpeech({
        chineseDialect: "cantonese",
        customDialectName: "广州话"
      })
    ).toBe(true);
    expect(
      updateTouchesSharedSpeech({ remindersEnabled: false })
    ).toBe(true);
    expect(
      updateTouchesSharedSpeech({
        highContrast: true
      })
    ).toBe(true);
    expect(
      updateTouchesSharedSpeech({ fontScale: "extra-large" })
    ).toBe(true);
    expect(
      updateTouchesSharedSpeech({ locale: "en-US" })
    ).toBe(false);

    const preferences = createInitialState().preferences;
    expect(
      sharedSpeechPreferences({
        ...preferences,
        chineseDialect: "sichuan",
        remindersEnabled: false,
      fontScale: "extra-large",
      highContrast: true,
        activeLearnedDialectId: undefined,
        customDialectName: undefined
      })
    ).toMatchObject({
      chineseDialect: "sichuan",
      remindersEnabled: false,
      fontScale: "extra-large",
      highContrast: true,
      activeLearnedDialectId: "",
      customDialectName: ""
    });
  });

  it("applies newer cloud visual and voice settings while keeping locale and notifications local", () => {
    const local = {
      ...createInitialState().preferences,
      locale: "ko-KR" as const,
      fontScale: "extra-large" as const,
      highContrast: true,
      notificationsEnabled: true,
      remindersEnabled: false,
      chineseDialect: "sichuan" as const,
      customDialectName: "成都话",
      speechUpdatedAt: "2026-12-18T08:00:00.000Z"
    };
    const remote = {
      ...local,
      locale: "en-US" as const,
      fontScale: "standard" as const,
      highContrast: false,
      notificationsEnabled: false,
      remindersEnabled: true,
      voiceMode: "male" as const,
      chineseDialect: "cantonese" as const,
      customDialectName: "广州话",
      speechUpdatedAt: "2026-12-18T08:05:00.000Z"
    };
    const merged = mergeSharedSpeechPreferencesFromCloud(
      local,
      remote
    );
    expect(merged.chineseDialect).toBe("cantonese");
    expect(merged.customDialectName).toBe("广州话");
    expect(merged.voiceMode).toBe("male");
    expect(merged.remindersEnabled).toBe(true);
    expect(merged.locale).toBe("ko-KR");
    expect(merged.fontScale).toBe("standard");
    expect(merged.highContrast).toBe(false);
    expect(merged.notificationsEnabled).toBe(true);
  });

  it("syncs custom voice names and selection between linked devices", () => {
    const base = createInitialState().preferences;
    const local = {
      ...base,
      speechUpdatedAt: "2026-12-18T08:00:00.000Z",
      customVoices: []
    };
    const remoteVoices = [
      {
        id: "qwen-audio-family",
        name: "女儿声音",
        createdAt: "2026-12-18T08:05:00.000Z"
      },
      {
        id: "qwen-audio-elder",
        name: "老人声音",
        createdAt: "2026-12-18T08:06:00.000Z"
      }
    ];
    const remote = {
      ...local,
      speechUpdatedAt: "2026-12-18T08:07:00.000Z",
      voiceMode: "custom" as const,
      customVoiceId: "qwen-audio-elder",
      customVoiceName: "老人声音",
      customVoices: remoteVoices
    };
    const merged = mergeSharedSpeechPreferencesFromCloud(
      local,
      remote
    );
    expect(merged.customVoices).toEqual(remoteVoices);
    expect(merged.customVoiceId).toBe(
      "qwen-audio-elder"
    );
    expect(merged.customVoiceName).toBe("老人声音");
    expect(sharedSpeechPreferences(merged).customVoices).toEqual(
      remoteVoices
    );
  });

  it("syncs long-term memories independently with the newest memory timestamp", () => {
    const base = createInitialState().preferences;
    const local = {
      ...base,
      assistantMemoryUpdatedAt:
        "2026-12-19T08:00:00.000Z",
      assistantMemories: [
        {
          id: "memory-local",
          kind: "preference" as const,
          content: "我喜欢早上散步",
          language: "zh-CN" as const,
          createdAt: "2026-12-19T08:00:00.000Z",
          updatedAt: "2026-12-19T08:00:00.000Z"
        }
      ]
    };
    const remote = {
      ...local,
      assistantMemoryUpdatedAt:
        "2026-12-19T08:05:00.000Z",
      assistantMemories: [
        {
          id: "memory-remote",
          kind: "preference" as const,
          content: "I like morning walks",
          language: "en-US" as const,
          createdAt: "2026-12-19T08:05:00.000Z",
          updatedAt: "2026-12-19T08:05:00.000Z"
        }
      ]
    };
    const merged = mergeSharedSpeechPreferencesFromCloud(
      local,
      remote
    );
    expect(merged.assistantMemories?.[0]?.id).toBe(
      "memory-remote"
    );
    expect(
      merged.assistantMemories?.map((item) => item.id)
    ).toEqual(
      expect.arrayContaining([
        "memory-local",
        "memory-remote"
      ])
    );
    expect(merged.assistantMemoryUpdatedAt).toBe(
      "2026-12-19T08:05:00.000Z"
    );
  });
});
