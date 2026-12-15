import { describe, expect, it } from "vitest";
import {
  findOrCreateLearnedDialect,
  normalizeDetectedDialect,
  renameLearnedDialect
} from "./learnedDialects";

describe("learned voice-input dialects", () => {
  it("maps detected labels to built-in dialect bases", () => {
    expect(normalizeDetectedDialect("西南官话（四川话）")).toEqual({
      baseDialect: "sichuan",
      label: "四川话"
    });
    expect(normalizeDetectedDialect("粤语")).toEqual({
      baseDialect: "cantonese",
      label: "粤语"
    });
    expect(normalizeDetectedDialect("普通话")?.baseDialect).toBe(
      "mandarin"
    );
    expect(
      normalizeDetectedDialect("西南官话（湖南/湖北口音）")?.baseDialect
    ).toBe("hunan");
    expect(normalizeDetectedDialect("English")).toBeNull();
  });

  it("keeps unknown Chinese dialect labels as custom dialects", () => {
    expect(normalizeDetectedDialect("某某地方话")).toEqual({
      baseDialect: "custom",
      label: "某某地方话"
    });
  });

  it("reuses an existing learned dialect instead of creating duplicates", () => {
    const first = findOrCreateLearnedDialect("四川话", []);
    expect(first?.entry).not.toBeNull();
    const second = findOrCreateLearnedDialect(
      "成都话",
      first?.entry ? [first.entry] : []
    );
    expect(second?.entry?.id).toBe(first?.entry?.id);
    expect(second?.entry?.baseDialect).toBe("sichuan");
  });

  it("allows renaming a learned dialect", () => {
    const created = findOrCreateLearnedDialect("上海话", [])!;
    const renamed = renameLearnedDialect(
      [created.entry!],
      created.entry!.id,
      "我的上海话"
    );
    expect(renamed[0].name).toBe("我的上海话");
    expect(renamed[0].baseDialect).toBe("shanghainese");
  });
});
