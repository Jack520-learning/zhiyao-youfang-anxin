import { describe, expect, it } from "vitest";
import { normalizeHandwritingText } from "./handwriting";

describe("handwriting text normalization", () => {
  it("prefers the clearest unique handwritten line", () => {
    expect(
      normalizeHandwritingText("今天怎么吃\n今天怎么吃药\n今天怎么吃药\n")
    ).toBe("今天怎么吃药");
  });

  it("removes whitespace and empty noise", () => {
    expect(normalizeHandwritingText("  阿 司 匹 林 \n—\n")).toBe("阿司匹林");
  });

  it("keeps a valid single handwritten character", () => {
    expect(normalizeHandwritingText("合")).toBe("合");
    expect(normalizeHandwritingText("「合」\n—")).toBe("合");
    expect(normalizeHandwritingText("阿")).toBe("阿");
  });

  it("preserves English and Korean word spacing", () => {
    expect(normalizeHandwritingText("How  should I take aspirin?")).toBe(
      "How should I take aspirin?"
    );
    expect(normalizeHandwritingText("아스피린은  어떻게  먹나요?")).toBe(
      "아스피린은 어떻게 먹나요?"
    );
  });
});
