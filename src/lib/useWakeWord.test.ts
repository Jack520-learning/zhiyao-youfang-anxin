import { describe, expect, it } from "vitest";
import {
  containsWakePhrase,
  isWakeWordEnabledByDefault,
  normalizeWakeText
} from "./useWakeWord";

describe("voice wake phrase detection", () => {
  it("normalizes punctuation and whitespace", () => {
    expect(normalizeWakeText("小智，小智！")).toBe("小智小智");
  });

  it("detects the Chinese wake phrase within a longer transcript", () => {
    expect(containsWakePhrase("您好小智小智我想问药")).toBe(true);
    expect(containsWakePhrase("小智，小智")).toBe(true);
  });

  it("supports common speech-recognition homophones and Latin spelling", () => {
    expect(containsWakePhrase("小志小志")).toBe(true);
    expect(containsWakePhrase("xiao zhi xiao zhi")).toBe(true);
    expect(containsWakePhrase("今天按时吃药")).toBe(false);
  });

  it("enables automatic wake by default unless explicitly paused", () => {
    expect(isWakeWordEnabledByDefault(null)).toBe(true);
    expect(isWakeWordEnabledByDefault("1")).toBe(true);
    expect(isWakeWordEnabledByDefault("0")).toBe(false);
  });
});
