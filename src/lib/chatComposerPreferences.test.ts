// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import {
  CHAT_COMPOSER_PREFERENCES_PREFIX,
  loadChatComposerPreferences,
  saveChatComposerPreferences
} from "./chatComposerPreferences";

describe("chat composer preferences", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("persists answer mode and skill per account", () => {
    saveChatComposerPreferences("account-a", {
      answerMode: "detailed",
      composerSkill: "herbs"
    });
    saveChatComposerPreferences("account-b", {
      answerMode: "quick"
    });

    expect(
      loadChatComposerPreferences("account-a")
    ).toEqual({
      answerMode: "detailed",
      composerSkill: "herbs"
    });
    expect(
      loadChatComposerPreferences("account-b")
    ).toEqual({
      answerMode: "quick",
      composerSkill: undefined
    });
  });

  it("restores the automatic skill when the user clears a previous skill", () => {
    saveChatComposerPreferences("account-a", {
      answerMode: "safety",
      composerSkill: "catalog"
    });
    saveChatComposerPreferences("account-a", {
      answerMode: "safety"
    });
    expect(
      loadChatComposerPreferences("account-a")
    ).toEqual({
      answerMode: "safety",
      composerSkill: undefined
    });
  });

  it("falls back to safe defaults for corrupted or unsupported values", () => {
    window.localStorage.setItem(
      `${CHAT_COMPOSER_PREFERENCES_PREFIX}${encodeURIComponent("account-a")}`,
      '{"answerMode":"unknown","composerSkill":"multi-drug"}'
    );
    expect(
      loadChatComposerPreferences("account-a")
    ).toEqual({
      answerMode: "safety",
      composerSkill: undefined
    });

    window.localStorage.setItem(
      `${CHAT_COMPOSER_PREFERENCES_PREFIX}${encodeURIComponent("account-b")}`,
      "{broken"
    );
    expect(
      loadChatComposerPreferences("account-b")
    ).toEqual({
      answerMode: "safety",
      composerSkill: undefined
    });
  });
});
