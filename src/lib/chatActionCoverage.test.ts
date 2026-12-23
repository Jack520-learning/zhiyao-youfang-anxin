import { describe, expect, it } from "vitest";
import { parseGuidedOperation } from "./guidedOperations";
import { parseElderPageCommand } from "./pageCommands";
import { shouldUseMultiDrugReviewAutomatically } from "./skillResponses";

function resolveAction(prompt: string): string {
  const guided = parseGuidedOperation(prompt);
  if (guided) return guided.type;
  const page = parseElderPageCommand(prompt);
  if (page) return page.type;
  if (shouldUseMultiDrugReviewAutomatically(prompt)) {
    return "multi-drug";
  }
  return "answer-only";
}

describe("chat action coverage", () => {
  it("routes every action-style follow-up to a real operation", () => {
    const expected: Array<[string, string]> = [
      ["帮我识别药盒照片", "photo-scan"],
      ["拍照识药", "photo-scan"],
      ["怎样补拍说明书或药盒来补充缺失信息？", "answer-only"],
      ["怎么关闭吃药提醒？", "answer-only"],
      ["如何切换音色？", "answer-only"],
      ["怎么打开今日？", "answer-only"],
      ["帮我补拍说明书", "photo-scan"],
      ["拍一张药盒照片，帮我录入正在吃的药", "add-medication"],
      ["拍照加药", "add-medication"],
      ["输入药名加药", "add-medication"],
      ["怎么录入我现在正在吃的药？", "add-medication"],
      ["我该怎么录入当前正在吃的药？", "add-medication"],
      ["换个音色", "select-voice"],
      ["切换到清晰男声", "select-voice"],
      ["怎么核对我现在吃的药？", "multi-drug"],
      ["怎么判断药物之间有没有冲突？", "multi-drug"],
      ["查看这几种药的相互作用", "multi-drug"],
      ["核对我现在吃的药有没有重复成分或相互作用", "multi-drug"],
      ["打开今日", "navigate"],
      ["打开用药清单", "navigate"],
      ["打开复诊摘要", "navigate"],
      ["打开我的健康记录", "navigate"],
      ["打开长期记忆", "navigate"],
      ["打开紧急联系人", "navigate"],
      ["打开家庭连接码", "navigate"],
      ["把字体调大一点", "font-size"],
      ["开启高对比模式", "high-contrast"],
      ["换成快速回答", "answer-mode"],
      ["你能快速回答我吗", "answer-mode"],
      ["用详细解释回答", "answer-mode"],
      ["切换到药品百科技能", "composer-skill"],
      ["我想查中药", "composer-skill"],
      ["我想查中药怎么查", "answer-only"]
    ];

    for (const [prompt, actionType] of expected) {
      expect(resolveAction(prompt), prompt).toBe(actionType);
    }
  });

  it("keeps the same real actions working in English and Korean", () => {
    const expected: Array<[string, string]> = [
      ["Help me identify a medicine box photo", "photo-scan"],
      [
        "Take a photo of a medicine box to add my current medicines",
        "add-medication"
      ],
      [
        "How do I review the medicines I take now?",
        "multi-drug"
      ],
      [
        "How can I check whether medicines conflict?",
        "multi-drug"
      ],
      ["약 상자 사진 식별 도와주세요", "photo-scan"],
      [
        "약 상자 사진을 찍어 현재 복용약을 등록해 주세요",
        "add-medication"
      ],
      ["지금 먹는 약은 어떻게 확인하나요?", "multi-drug"]
    ];

    for (const [prompt, actionType] of expected) {
      expect(resolveAction(prompt), prompt).toBe(actionType);
    }
  });
});
