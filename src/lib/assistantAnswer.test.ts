import { describe, expect, it } from "vitest";
import {
  buildDetailedModeAnswer,
  buildQuickModeAnswer,
  buildSafetyModeAnswer,
  isAnswerModeCompliant,
  isQuestionFocusedAnswer,
  isResponseRelevantToQuestion
} from "./assistantAnswer";

describe("assistant answer validation", () => {
  it("does not add mechanical lead-in phrases to quick answers", () => {
    const quick = buildQuickModeAnswer(
      "不要自行加倍。",
      "请查看说明书并联系医生或药师。"
    );
    expect(quick).toBe(
      "不要自行加倍。请查看说明书并联系医生或药师。"
    );
    expect(quick).not.toMatch(
      /直接说重点|直说重点|直接回答|简短说明/
    );
  });

  it("rejects the legacy all-purpose risk template", () => {
    expect(
      isQuestionFocusedAnswer(
        "## ⚠️风险核对\n风险等级：低\n\n## 结论\n没有药物。\n\n## 下一步\n请补充。",
        "## 具体服药方法\n\n当前没有药物。"
      )
    ).toBe(false);
  });

  it("accepts a question-focused local answer", () => {
    expect(
      isQuestionFocusedAnswer(
        "## 具体服药方法\n\n用药档案里还没有已确认的药物。\n\n## 接下来\n请先添加正在服用的药。",
        "## 具体服药方法\n\n用药档案里还没有已确认的药物。"
      )
    ).toBe(true);
  });

  it("rejects an unsupported age claim", () => {
    expect(
      isQuestionFocusedAnswer(
        "考虑到百岁高龄，不能自行调整剂量。",
        "当前没有记录正在服用的药物。"
      )
    ).toBe(false);
  });

  it("distinguishes quick, safety and detailed answers by natural length and depth", () => {
    const quick =
      "漏服后先不要自行加倍补服。请查看说明书并联系开药医生或药师确认。";
    const safety =
      "漏服后先不要自行加倍，也不要把漏掉的那次并到下一次一起吃。先查看手中的说明书，记下原定服药时间和现在间隔多久；拿不准时请联系开药医生或药师，出现明显出血、头晕或胸闷时及时就医。";
    const detailed =
      "这次漏服怎么处理，要先看具体药物、原定服药时间和现在间隔多久，不能只看“少吃了一次”就自行补服。因为不同药物的作用时间不一样，有的药加倍补服会增加出血、低血压或其他不良反应风险，所以先不要自行补双倍，也不要擅自停药或改时间。\n\n您可以先找出当时的药盒和说明书，把漏服时间记下来，再联系开药医生或药师确认。如果出现明显出血、胸闷、呼吸困难、晕厥或意识异常，请立即拨打 120。";
    expect(isAnswerModeCompliant(quick, "quick")).toBe(true);
    expect(isAnswerModeCompliant(safety, "safety")).toBe(true);
    expect(isAnswerModeCompliant(detailed, "detailed")).toBe(true);
    expect(isAnswerModeCompliant(detailed, "quick")).toBe(false);
    expect(isAnswerModeCompliant(quick, "detailed")).toBe(false);
  });

  it("accepts natural prose without forcing fixed template headings", () => {
    const safety =
      "目前不能直接判断这次不适是否与药物有关，因为还缺少发生时间、持续多久和最近一次服药情况。请先补充这些信息；如果出现胸痛、呼吸困难或明显出血，请立即拨打 120。";
    const detailed =
      "这项目前不能直接下结论，因为问题里还没有说明具体药名、规格和当前服用情况。现有资料只能确认需要先核对包装和医嘱，不能据此推算剂量或判断相互作用。您可以先补充完整药名、单次剂量和正在同服的其他药物，再按包装和医嘱核对。症状持续、明显加重或出现严重不适时，请联系医生或药师。";
    expect(isAnswerModeCompliant(safety, "safety")).toBe(true);
    expect(isAnswerModeCompliant(detailed, "detailed")).toBe(true);
  });

  it("builds natural answers without exposing internal report labels", () => {
    const safety = buildSafetyModeAnswer({
      conclusion: "今天这些药需要按当前用药档案核对。",
      riskBoundary:
        "逐项读取当前全部在用药物。当前资料没有覆盖所有合用风险。",
      nextStep: "请按处方使用，拿不准时联系医生或药师。"
    });
    const detailed = buildDetailedModeAnswer({
      conclusion: "今天这些药需要按当前用药档案核对。",
      reasons: [
        "识别到身体不适主诉，但缺少具体部位和伴随症状。",
        "这些用法是按您当前用药档案里的药名、剂量、次数和时间核对的。"
      ],
      management: "请按处方使用，不要自行增减剂量。",
      seekHelp:
        "如果症状持续或加重，请联系医生或药师；出现紧急情况时拨打 120。"
    });
    for (const answer of [safety, detailed]) {
      expect(answer).not.toMatch(/^#{1,6}\s/m);
      expect(answer).not.toMatch(
        /(?:结论|判断依据|风险边界|现在先做|个人风险提醒)[：:]/
      );
      expect(answer).not.toContain("识别到身体不适主诉");
      expect(answer).not.toContain("逐项读取");
    }
    expect(detailed.length).toBeGreaterThan(safety.length);
    expect(detailed.split(/\n\s*\n/).length).toBeGreaterThan(1);
  });

  it("rejects answers that only look different but miss the selected mode purpose", () => {
    expect(
      isAnswerModeCompliant(
        "## 快速回答\n\n不要自行加量。",
        "quick"
      )
    ).toBe(false);
    expect(
      isAnswerModeCompliant(
        "## 结论\n\n不要自行加量。\n\n## 说明\n\n资料有限。",
        "safety"
      )
    ).toBe(false);
    expect(
      isAnswerModeCompliant(
        "## 详细说明\n\n先看原因。\n\n### 判断依据\n- 资料有限。\n\n### 下一步\n- 先观察。",
        "detailed"
      )
    ).toBe(false);
  });

  it("rejects an emotional question answered as a medication side effect", () => {
    expect(
      isResponseRelevantToQuestion(
        "我心里不舒服怎么办",
        "仅凭头晕不能判断是哪种药造成的，请核对药物剂量。"
      )
    ).toBe(false);
    expect(
      isResponseRelevantToQuestion(
        "我心里不舒服怎么办",
        "听起来您心里有些难受，我愿意陪您慢慢说。"
      )
    ).toBe(true);
  });
});
