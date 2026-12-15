import { describe, expect, it } from "vitest";
import { mergeCommaList, parseMedicalRecord } from "./medicalRecord";

describe("medical record extraction", () => {
  it("extracts medication-safety details without inventing missing values", () => {
    const result = parseMedicalRecord(`
患者姓名：李阿姨
性别：女  年龄：76岁  身高：158cm  体重：62kg
诊断：高血压、2型糖尿病、慢性肾病3期
过敏史：青霉素、磺胺
肝功能正常，有吞咽困难，长期饮酒。
`);

    expect(result.name).toBe("李阿姨");
    expect(result.age).toBe(76);
    expect(result.sex).toBe("female");
    expect(result.heightCm).toBe(158);
    expect(result.weightKg).toBe(62);
    expect(result.conditions).toEqual(["高血压", "糖尿病", "慢性肾病"]);
    expect(result.allergies).toEqual(["青霉素", "磺胺"]);
    expect(result.kidneyFunction).toBe("moderate");
    expect(result.liverFunction).toBe("normal");
    expect(result.swallowingDifficulty).toBe(true);
    expect(result.alcoholUse).toBe("regular");
  });

  it("does not turn denied allergies or abstinence into risk factors", () => {
    const result = parseMedicalRecord(
      "性别：男，否认药物过敏史，不饮酒，肾功能正常。"
    );

    expect(result.sex).toBe("male");
    expect(result.allergies).toEqual([]);
    expect(result.kidneyFunction).toBe("normal");
    expect(result.alcoholUse).toBe("none");
    expect(result.swallowingDifficulty).toBeUndefined();
  });

  it("merges recognized conditions without duplicating existing entries", () => {
    expect(
      mergeCommaList("高血压、冠心病", ["高血压", "糖尿病"])
    ).toBe("高血压、冠心病、糖尿病");
  });
});
