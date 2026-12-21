import { describe, expect, it } from "vitest";
import { normalizeSpokenCredential } from "./credentialDictation";

describe("normalizeSpokenCredential", () => {
  it("turns individually spoken letters and Chinese digits into an account", () => {
    expect(
      normalizeSpokenCredential("A B C 一 二 三", {
        kind: "account"
      })
    ).toBe("abc123");
    expect(
      normalizeSpokenCredential("账号是诶比西幺二三", {
        kind: "account"
      })
    ).toBe("abc123");
    expect(
      normalizeSpokenCredential("Alpha Bravo Charlie One Two Three", {
        kind: "account"
      })
    ).toBe("abc123");
  });

  it("keeps Chinese account names intact while converting numbers", () => {
    expect(
      normalizeSpokenCredential("王阿姨", { kind: "account" })
    ).toBe("王阿姨");
    expect(
      normalizeSpokenCredential("账号 是 王阿姨一二三", {
        kind: "account"
      })
    ).toBe("王阿姨123");
  });

  it("preserves explicit password case and joins spoken characters", () => {
    expect(
      normalizeSpokenCredential("大写A小写b大写C一二三", {
        kind: "password"
      })
    ).toBe("AbC123");
    expect(
      normalizeSpokenCredential("小写诶 比 西", {
        kind: "password"
      })
    ).toBe("abc");
    expect(
      normalizeSpokenCredential("密码是 capital A lowercase b c one two three", {
        kind: "password"
      })
    ).toBe("Abc123");
    expect(
      normalizeSpokenCredential("密码 大写字母A 小写字母b 西 一二三", {
        kind: "password"
      })
    ).toBe("Abc123");
    expect(
      normalizeSpokenCredential("upper case A lower case b c", {
        kind: "password"
      })
    ).toBe("Abc");
    expect(
      normalizeSpokenCredential("secret123", {
        kind: "password"
      })
    ).toBe("secret123");
    expect(
      normalizeSpokenCredential("alpha123", {
        kind: "password"
      })
    ).toBe("alpha123");
    expect(
      normalizeSpokenCredential("capital1", {
        kind: "password"
      })
    ).toBe("capital1");
  });

  it("supports underscore and common Chinese letter readings", () => {
    expect(
      normalizeSpokenCredential("abc 下划线 123", {
        kind: "password"
      })
    ).toBe("abc_123");
    expect(
      normalizeSpokenCredential("大写艾克斯小写歪贼", {
        kind: "password"
      })
    ).toBe("Xyz");
  });

  it("does not rewrite ordinary Chinese password phrases", () => {
    expect(
      normalizeSpokenCredential("一生一世", {
        kind: "password"
      })
    ).toBe("一生一世");
    expect(
      normalizeSpokenCredential("王阿姨一二三", {
        kind: "password"
      })
    ).toBe("王阿姨123");
  });

  it("normalizes family connection codes to uppercase letters and digits", () => {
    expect(
      normalizeSpokenCredential("家庭连接码是 A B 1 2 3 4", {
        kind: "familyCode"
      })
    ).toBe("AB1234");
    expect(
      normalizeSpokenCredential("诶比一二三四", {
        kind: "familyCode"
      })
    ).toBe("AB1234");
  });

  it("leaves unsupported account punctuation in place for validation", () => {
    expect(
      normalizeSpokenCredential("A B C-1 2 3", {
        kind: "account"
      })
    ).toBe("abc-123");
  });
});
