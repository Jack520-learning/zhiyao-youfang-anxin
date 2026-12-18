import { describe, expect, it } from "vitest";
import {
  buildQuickModeAnswer,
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

  it("enforces distinct quick, safety and detailed answer contracts", () => {
    const quick = "直接回答：不要自行加倍。请查看说明书并联系医生或药师。";
    const safety =
      "## 漏服的安全要点\n\n不要自行加倍。先查看手中的说明书，并记录上次服药时间。\n\n### 现在先做\n- 查看说明书并联系医生或药师。";
    const detailed =
      "## 漏服的详细说明\n\n这是一段足够长的详细解释，先说明为什么不能自行补服，再说明需要记录上次服药时间和距离下次服药的时间。\n\n### 判断依据\n- 药物可能影响凝血，处理方式与具体药物和剩余间隔有关。\n\n### 接下来\n- 查看说明书并联系医生或药师。";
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
      "这项目前不能直接下结论，原因是问题里还没有说明具体药名、规格和当前服用情况。\n\n现有资料只能确认需要先核对包装和医嘱，不能据此推算剂量或判断相互作用。\n\n下一步请补充完整药名、单次剂量和正在同服的其他药物；症状持续或加重时请联系医生或药师。";
    expect(isAnswerModeCompliant(safety, "safety")).toBe(true);
    expect(isAnswerModeCompliant(detailed, "detailed")).toBe(true);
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
