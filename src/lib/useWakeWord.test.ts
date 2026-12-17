import { describe, expect, it } from "vitest";
import {
  containsWakePhrase,
  extractWakeCommand,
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

  it("keeps the command spoken after the wake phrase", () => {
    expect(extractWakeCommand("小智小智，字体调大一点")).toBe(
      "字体调大一点"
    );
    expect(extractWakeCommand("小志小志打开用药清单")).toBe(
      "打开用药清单"
    );
    expect(extractWakeCommand("小智小智")).toBe("");
  });
});
