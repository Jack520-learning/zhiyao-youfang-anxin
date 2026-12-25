import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../types";
import { buildFollowUpQuestions } from "./followUpQuestions";

function userMessage(id: string, content: string): ChatMessage {
  return {
    id,
    role: "user",
    content,
    createdAt: "2026-11-17T00:00:00.000Z"
  };
}

describe("contextual follow-up questions", () => {
  it("builds capability follow-ups without treating them as unrelated knowledge", () => {
    const questions = buildFollowUpQuestions({
      query: "你能干什么",
      answer: "我是智药有方·安心药伴，您的家庭用药管家和用药助手。"
    });
    expect(questions).toContain("帮我识别药盒照片");
    expect(questions).toContain("怎么核对我现在吃的药？");
  });

  it("uses the recognized medicine name in photo follow-ups", () => {
    const questions = buildFollowUpQuestions({
      query: "我拍了一张药盒照片",
      answer: "已完成硝酸甘油片的图像分析",
      medicineName: "硝酸甘油片",
      hasCurrentMedications: true
    });
    expect(questions[0]).toBe("硝酸甘油片每天怎么吃？");
    expect(questions).toContain("硝酸甘油片和我现在吃的药有冲突吗？");
  });

  it("uses the current symptom instead of generic recommendations", () => {
    const questions = buildFollowUpQuestions({
      query: "我心脏不舒服",
      answer: "先排查胸痛、气短和晕厥等危险信号。"
    });
    expect(questions[0]).toContain("120");
    expect(questions.some((question) => question.includes("心脏不适"))).toBe(
      true
    );
  });

  it("removes questions already asked in the conversation history", () => {
    const questions = buildFollowUpQuestions({
      query: "帮我识别药盒照片",
      answer: "已识别",
      medicineName: "阿司匹林肠溶片",
      history: [userMessage("1", "阿司匹林肠溶片每天怎么吃？")]
    });
    expect(questions).not.toContain("阿司匹林肠溶片每天怎么吃？");
    expect(questions.length).toBeGreaterThan(0);
  });

  it("uses herb-specific follow-ups after a Chinese herb photo", () => {
    const questions = buildFollowUpQuestions({
      query: "我拍了一张中药材照片",
      answer: "已识别为枸杞子",
      medicineName: "枸杞子"
    });
    expect(questions[0]).toContain("传统功用");
    expect(questions.some((question) => question.includes("西药"))).toBe(true);
    expect(questions).not.toContain("枸杞子每天怎么吃？");
  });

  it("uses daily-life follow-ups in chat mode instead of medication prompts", () => {
    const questions = buildFollowUpQuestions({
      query: "进入聊天模式",
      answer: "好的，我们慢慢聊。我在听，您想说什么都可以。",
      followUpContext: "daily",
      hasCurrentMedications: true,
      currentMedicationNames: ["苯磺酸氨氯地平片"]
    });
    expect(questions).toContain("我最近睡眠不太好怎么办？");
    expect(questions).not.toContain(
      "核对我现在吃的药有没有重复成分或相互作用"
    );
  });

  it("adds one to three elder-askable prompts for standard assistant replies", () => {
    const questions = buildFollowUpQuestions({
      query: "你是谁",
      answer:
        "我是智药有方·安心药伴，您的家庭用药助手。",
      hasCurrentMedications: true,
      currentMedicationNames: ["氨氯地平片"],
      followUpContext: "standard"
    });
    expect(questions.length).toBeGreaterThanOrEqual(1);
    expect(questions.length).toBeLessThanOrEqual(3);
    expect(questions).toContain("怎么核对我现在吃的药？");
  });

  it("keeps prompts for useful answers even when an earlier suggestion was asked", () => {
    const questions = buildFollowUpQuestions({
      query: "今天心情不错",
      answer: "当前未开启聊天模式。",
      history: [
        userMessage("asked-1", "怎么开启聊天模式？"),
        userMessage("asked-2", "你能帮我做什么？"),
        userMessage("asked-3", "今天这些药怎么安排？")
      ],
      followUpContext: "standard"
    });
    expect(questions.length).toBeGreaterThanOrEqual(1);
    expect(questions.length).toBeLessThanOrEqual(3);
  });

  it("omits prompts only for explicitly unnecessary contexts", () => {
    expect(
      buildFollowUpQuestions({
        query: "阿司匹林怎么吃",
        answer: "回答已停止生成。",
        followUpContext: "none"
      })
    ).toEqual([]);
    expect(
      buildFollowUpQuestions({
        query: "打开今日",
        answer: "正在打开今日页面。",
        followUpContext: "page-command"
      })
    ).toEqual([]);
  });

  it("updates chat follow-ups from what the older adult just shared", () => {
    const questions = buildFollowUpQuestions({
      query: "今天去公园看到花都开了",
      answer: "哪一件让您最高兴，或者最想让别人听听？",
      followUpContext: "daily"
    });
    expect(questions[0]).toBe("开心的事怎么和家人分享？");
  });

  it("does not attach medication prompts to laughter or casual filler", () => {
    expect(
      buildFollowUpQuestions({
        query: "哈哈哈哈哈",
        answer: "看您笑得这么开心，我也跟着高兴。",
        followUpContext: "standard"
      })
    ).toEqual([]);
    expect(
      buildFollowUpQuestions({
        query: "哎呀",
        answer: "我在，您慢慢说。",
        followUpContext: "daily"
      })
    ).toEqual([]);
  });

  it("uses the actual medicine and page action in normal-mode context", () => {
    const medicalQuestions = buildFollowUpQuestions({
      query: "氨氯地平漏服了怎么办",
      answer: "请先核对医嘱，不要自行加倍。",
      currentMedicationNames: ["苯磺酸氨氯地平片"],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(medicalQuestions[0]).toContain("苯磺酸氨氯地平片");
    expect(medicalQuestions[0]).toContain("漏服");

    const commandQuestions = buildFollowUpQuestions({
      query: "字体调大一点",
      answer: "好的，已把字体调到大字。",
      followUpContext: "page-command"
    });
    expect(commandQuestions).toContain("再调大一点");
    expect(commandQuestions).toContain("恢复默认字体");
  });

  it("turns answer-mode and skill explanations into real executable follow-ups", () => {
    const modeQuestions = buildFollowUpQuestions({
      query: "你能快速回答我吗",
      answer:
        "好的，已切换为快速回答。它在输入框右下方“智能问药”菜单的“回答方式”里。",
      followUpContext: "page-command"
    });
    expect(modeQuestions).toEqual([
      "用安全问药回答",
      "用详细解释回答"
    ]);

    const skillQuestions = buildFollowUpQuestions({
      query: "我想查中药怎么查",
      answer:
        "“智能问药”“药品百科”“识中药材”在输入框右下方的“智能问药”菜单里。查中药选“识中药材”。",
      followUpContext: "page-command"
    });
    expect(skillQuestions).toEqual([
      "切换到药品百科技能",
      "用识中药材模式回答",
      "切换为智能问药模式"
    ]);
  });

  it("offers confirmation actions while a high-risk action is pending", () => {
    const questions = buildFollowUpQuestions({
      query: "停用氨氯地平",
      answer: "您别着急，我先陪您核对。确认无误后请说“确认”。",
      followUpContext: "confirmation"
    });
    expect(questions).toEqual(["确认", "取消"]);
  });

  it("guides add-medication choices and confirmations", () => {
    expect(
      buildFollowUpQuestions({
        query: "我要加药",
        answer:
          "好的，可以加药。您是想拍照加药，还是输入药名手动加药？",
        history: [
          userMessage("old-photo", "拍照加药"),
          userMessage("old-confirm", "确认"),
          userMessage("old-cancel", "取消")
        ],
        followUpContext: "guided-operation"
      })
    ).toEqual(["拍照加药", "输入药名加药", "先不加了"]);
    expect(
      buildFollowUpQuestions({
        query: "拍照加药",
        answer:
          "您选择的是拍照加药。确认后我会打开拍照页面，可以吗？",
        followUpContext: "guided-operation"
      })
    ).toEqual(["确认", "取消"]);
  });

  it("offers context-relevant suggestions while waiting for a family message", () => {
    expect(
      buildFollowUpQuestions({
        query: "帮我给我女儿发个信息",
        answer:
          "好的，要给女儿发消息。请直接说出消息内容，我会先复述并请您确认。",
        followUpContext: "guided-operation"
      })
    ).toEqual([
      "我下午去复诊",
      "请尽快给我回个电话",
      "取消"
    ]);
  });

  it("keeps current confirmation controls even when they appeared earlier", () => {
    expect(
      buildFollowUpQuestions({
        query: "哈哈哈",
        answer:
          "您要给女儿发消息：“哈哈哈”。确认后才会发送，可以吗？",
        history: [
          userMessage("previous-confirm", "确认")
        ],
        followUpContext: "guided-operation"
      })
    ).toEqual(["确认", "取消"]);
  });

  it("keeps localized confirmation controls for translated guided prompts", () => {
    expect(
      buildFollowUpQuestions({
        query: "send my daughter a message",
        answer:
          "You want to send your daughter: “hello”. It will be sent only after confirmation. Okay?",
        locale: "en-US",
        followUpContext: "guided-operation"
      })
    ).toEqual(["Confirm", "Cancel"]);
  });

  it("returns message-content choices after a rejected family message draft", () => {
    expect(
      buildFollowUpQuestions({
        query: "不是",
        answer:
          "好的，这条内容不发送。请重新告诉我您真正要发给女儿的内容。",
        followUpContext: "guided-operation"
      })
    ).toEqual([
      "我下午去复诊",
      "请尽快给我回个电话",
      "取消"
    ]);
  });

  it("offers direct entry buttons when explaining how to edit medication information", () => {
    expect(
      buildFollowUpQuestions({
        query: "怎么修改档案里的用药信息？",
        answer:
          "修改某种药的剂量、服用时间请打开“用药”清单；修改疾病和过敏史请打开“我的健康资料”。",
        followUpContext: "page-command"
      })
    ).toEqual(["打开用药清单", "打开健康资料"]);
  });

  it("offers the other real voice choices after a generic voice-change request", () => {
    expect(
      buildFollowUpQuestions({
        query: "换个音色",
        answer:
          "您想换成哪一种音色？可以说温和女声、明亮女声、清晰男声、沉稳男声，或者我的专属音色。",
        followUpContext: "guided-operation",
        currentVoiceMode: "warm"
      })
    ).toEqual(["明亮女声", "清晰男声", "沉稳男声"]);
  });

  it("does not suggest clashing with other medicines when only one medicine is in use", () => {
    const questions = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片怎么吃",
      answer: "苯磺酸氨氯地平片请按医嘱服用。",
      currentMedicationNames: ["苯磺酸氨氯地平片"],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(questions.length).toBeGreaterThanOrEqual(1);
    expect(questions.length).toBeLessThanOrEqual(3);
    expect(
      questions.some(
        (question) =>
          question.includes("其他药") ||
          question.includes("有冲突")
      )
    ).toBe(false);
    expect(questions).toContain(
      "苯磺酸氨氯地平片漏服了怎么办？"
    );
  });

  it("offers the real other-medicine interaction prompt only when another medicine exists", () => {
    const questions = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片怎么吃",
      answer: "苯磺酸氨氯地平片请按医嘱服用。",
      currentMedicationNames: [
        "苯磺酸氨氯地平片",
        "阿托伐他汀钙片"
      ],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(questions).toContain(
      "苯磺酸氨氯地平片和我现在吃的其他药有冲突吗？"
    );
  });

  it("does not repeat the same interaction question right after it was asked", () => {
    const questions = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片和我现在吃的药有冲突吗？",
      answer:
        "苯磺酸氨氯地平片和其他药是否冲突，需要由医生或药师结合具体药名核对。",
      currentMedicationNames: [
        "苯磺酸氨氯地平片",
        "阿托伐他汀钙片"
      ],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(
      questions.some((question) => question.includes("冲突"))
    ).toBe(false);
    expect(questions.length).toBeGreaterThanOrEqual(1);
  });

  it("uses voice transcripts when hiding already asked follow-up questions", () => {
    const questions = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片怎么吃",
      answer: "苯磺酸氨氯地平片请按医嘱服用。",
      currentMedicationNames: [
        "苯磺酸氨氯地平片",
        "阿托伐他汀钙片"
      ],
      hasCurrentMedications: true,
      followUpContext: "medicine",
      history: [
        {
          id: "voice-question",
          role: "user",
          content: "语音输入（不转文字）",
          voiceOnly: true,
          voiceTranscript:
            "苯磺酸氨氯地平片漏服了怎么办？",
          createdAt: "2026-12-21T20:00:00.000Z"
        }
      ]
    });
    expect(questions).not.toContain(
      "苯磺酸氨氯地平片漏服了怎么办？"
    );
  });

  it("changes follow-up questions with the medicine topic instead of reusing one fixed set", () => {
    const currentMedicationNames = [
      "苯磺酸氨氯地平片",
      "阿托伐他汀钙片"
    ];
    const sideEffects = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片有什么副作用？",
      answer:
        "苯磺酸氨氯地平片常见不良反应有踝部水肿、面部潮红和头痛。",
      currentMedicationNames,
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(sideEffects.length).toBeGreaterThanOrEqual(1);
    expect(sideEffects.length).toBeLessThanOrEqual(3);
    expect(sideEffects).not.toContain(
      "苯磺酸氨氯地平片有哪些常见不良反应？"
    );
    expect(sideEffects).toContain(
      "苯磺酸氨氯地平片出现这些不良反应时该怎么处理？"
    );
    expect(sideEffects).toContain(
      "苯磺酸氨氯地平片哪些不良反应需要马上联系医生？"
    );

    const dosageWithoutTiming = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片怎么吃？",
      answer:
        "苯磺酸氨氯地平片请按医嘱每天服用，每次1片。",
      currentMedicationNames,
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(dosageWithoutTiming).toContain(
      "苯磺酸氨氯地平片饭前还是饭后吃？"
    );
    expect(dosageWithoutTiming).not.toContain(
      "苯磺酸氨氯地平片每次应该吃多少？"
    );

    const dosageWithTiming = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片怎么吃？",
      answer:
        "苯磺酸氨氯地平片每天1次，每次1片，早饭后服用。",
      currentMedicationNames: ["苯磺酸氨氯地平片"],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(dosageWithTiming).not.toContain(
      "苯磺酸氨氯地平片饭前还是饭后吃？"
    );
    expect(dosageWithTiming).not.toContain(
      "苯磺酸氨氯地平片每次应该吃多少？"
    );
    expect(dosageWithTiming).toContain(
      "苯磺酸氨氯地平片漏服了怎么办？"
    );

    const interaction = buildFollowUpQuestions({
      query:
        "苯磺酸氨氯地平片和我现在吃的其他药有冲突吗？",
      answer:
        "是否冲突需要由医生或药师结合具体药名核对。",
      currentMedicationNames,
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(
      interaction.some((question) =>
        question.includes("冲突")
      )
    ).toBe(false);
    expect(interaction).toContain(
      "苯磺酸氨氯地平片漏服了怎么办？"
    );
    expect(
      new Set([
        sideEffects.join("|"),
        dosageWithoutTiming.join("|"),
        interaction.join("|")
      ]).size
    ).toBe(3);
  });

  it("derives follow-ups from the exact dose, warnings and side effects in the answer", () => {
    const doseQuestions = buildFollowUpQuestions({
      query: "益心酮分散片每次应该吃多少？",
      answer:
        "益心酮分散片每次应服用2片，每日2次。这个剂量是依据您档案中确认的药品信息给出的。如果您手头的药盒说明书标注不同，或医生有特别调整，请以最新医嘱或实际药盒说明为准。",
      currentMedicationNames: [
        "益心酮分散片",
        "阿托伐他汀钙片"
      ],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(doseQuestions).toEqual([
      "益心酮分散片每天2次分别在什么时间吃？",
      "如果药盒说明书和档案剂量不一样，以哪个为准？",
      "益心酮分散片可以掰开或嚼碎吗？"
    ]);

    const sideEffectQuestions = buildFollowUpQuestions({
      query: "苯磺酸氨氯地平片有什么副作用？",
      answer:
        "苯磺酸氨氯地平片常见不良反应有踝部水肿、面部潮红和头痛。",
      currentMedicationNames: [
        "苯磺酸氨氯地平片",
        "阿托伐他汀钙片"
      ],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(sideEffectQuestions[0]).toBe(
      "苯磺酸氨氯地平片出现面部潮红时该怎么办？"
    );

    const interactionQuestions = buildFollowUpQuestions({
      query:
        "苯磺酸氨氯地平片和阿托伐他汀钙片能一起吃吗？",
      answer:
        "苯磺酸氨氯地平片与阿托伐他汀钙片通常可以合用，但需要留意肌肉酸痛等不良反应，并遵医嘱。",
      currentMedicationNames: [
        "苯磺酸氨氯地平片",
        "阿托伐他汀钙片"
      ],
      hasCurrentMedications: true,
      followUpContext: "medicine"
    });
    expect(interactionQuestions[0]).toBe(
      "苯磺酸氨氯地平片和阿托伐他汀钙片一起吃要注意什么？"
    );
    expect(
      new Set([
        doseQuestions.join("|"),
        sideEffectQuestions.join("|"),
        interactionQuestions.join("|")
      ]).size
    ).toBe(3);
  });
});
