import { describe, expect, it } from "vitest";
import { buildDailyMedicationSpeech } from "./dailyMedicationSpeech";

const items = [
  {
    timeLabel: "8点",
    medicationName: "氨氯地平",
    dosage: "1片",
    relationLabel: "吃饭后",
    status: "pending" as const
  },
  {
    timeLabel: "20点",
    medicationName: "阿托伐他汀",
    dosage: "1片",
    relationLabel: "准备睡觉前",
    status: "taken" as const
  }
];

describe("daily medication speech", () => {
  it("includes the next dose and the full Chinese schedule", () => {
    const speech = buildDailyMedicationSpeech({
      locale: "zh-CN",
      items
    });
    expect(speech).toContain("下一次用药是8点");
    expect(speech).toContain("氨氯地平");
    expect(speech).toContain("1片");
    expect(speech).toContain("吃饭后");
    expect(speech).toContain("20点");
    expect(speech).toContain("已经确认");
  });

  it("builds complete English and Korean schedules", () => {
    expect(
      buildDailyMedicationSpeech({
        locale: "en-US",
        items: [
          {
            timeLabel: "8:00 AM",
            medicationName: "Amlodipine",
            dosage: "1 tablet",
            relationLabel: "after meals",
            status: "pending"
          }
        ]
      })
    ).toBe(
      "Your next dose is at 8:00 AM: after meals, take Amlodipine, 1 tablet. Today's full medication schedule is: 8:00 AM, after meals, take Amlodipine, 1 tablet, not yet confirmed."
    );
    const korean = buildDailyMedicationSpeech({
      locale: "ko-KR",
      items: [
        {
          timeLabel: "오전 8:00",
          medicationName: "암로디핀",
          dosage: "1정",
          relationLabel: "식후",
          status: "taken"
        }
      ]
    });
    expect(korean).toContain("오늘 전체 복약 일정");
    expect(korean).toContain("확인 완료");
  });

  it("gives a clear response when there are no scheduled doses", () => {
    expect(
      buildDailyMedicationSpeech({ locale: "zh-CN", items: [] })
    ).toContain("没有需要按时服用");
  });
});
