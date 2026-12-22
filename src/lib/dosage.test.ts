import { describe, expect, it } from "vitest";
import {
  applyFrequencySelection,
  isAsNeededFrequency,
  normalizeDosageNumerals,
  splitDosageText,
  validateDosageText,
  validateTimes
} from "./dosage";

describe("dosage validation", () => {
  it("accepts a normal dose with unit", () => {
    expect(validateDosageText("5mg，每次 1 片").valid).toBe(true);
  });

  it("accepts microgram doses in common input formats", () => {
    expect(validateDosageText("18μg").valid).toBe(true);
    expect(validateDosageText("18 µg").valid).toBe(true);
    expect(validateDosageText("18mcg").valid).toBe(true);
    expect(validateDosageText("18ug").valid).toBe(true);
    expect(validateDosageText("18微克").valid).toBe(true);
    expect(validateDosageText("999999999μg").valid).toBe(false);
  });

  it("rejects unreasonable single doses", () => {
    expect(validateDosageText("99999mg").valid).toBe(false);
    expect(validateDosageText("0mg").valid).toBe(false);
  });

  it("accepts ordinary Chinese dose numerals and still requires a unit", () => {
    expect(validateDosageText("一次一片").valid).toBe(true);
    expect(validateDosageText("每次半片").valid).toBe(true);
    expect(validateDosageText("每次一片").valid).toBe(true);
    expect(validateDosageText("每次服用").valid).toBe(false);
  });

  it("normalizes Chinese dose numerals without changing unrelated text", () => {
    expect(normalizeDosageNumerals("每次半片，每日一次")).toBe(
      "每次0.5片，每日一次"
    );
    expect(normalizeDosageNumerals("每次两粒或十二粒")).toBe(
      "每次2粒或12粒"
    );
    expect(normalizeDosageNumerals("每次半微克")).toBe(
      "每次0.5微克"
    );
  });

  it("rejects duplicate daily time slots", () => {
    expect(validateTimes(["08:00", "08:00"]).valid).toBe(false);
    expect(validateTimes(["08:00", "18:30"]).valid).toBe(true);
  });

  it("updates frequency and time slots together without reverting the selection", () => {
    const selected = applyFrequencySelection(["08:00"], "每日 3 次");
    expect(selected.frequency).toBe("每日 3 次");
    expect(selected.times).toEqual(["08:00", "", ""]);
  });

  it("uses no fixed time when the medicine is taken as needed", () => {
    expect(isAsNeededFrequency("按需服用")).toBe(true);
    const selected = applyFrequencySelection(["08:00"], "按需服用");
    expect(selected.frequency).toBe("按需服用");
    expect(selected.times).toEqual([]);
  });

  it("separates a single dose from tablet strength and package quantity", () => {
    expect(splitDosageText("0.5mg/片；100片/盒")).toEqual({
      dosage: "",
      strength: "0.5mg/片",
      packageSpec: "100片/盒"
    });
    expect(splitDosageText("0.5mg/片，每次 1 片")).toEqual({
      dosage: "每次 1 片",
      strength: "0.5mg/片",
      packageSpec: ""
    });
    expect(validateDosageText("0.5mg/片；100片/盒").message).toContain(
      "每次实际服用剂量"
    );
    expect(splitDosageText("18μg/片")).toEqual({
      dosage: "",
      strength: "18μg/片",
      packageSpec: ""
    });
  });
});
