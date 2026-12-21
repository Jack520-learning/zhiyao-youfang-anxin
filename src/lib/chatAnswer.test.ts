import { describe, expect, it } from "vitest";
import {
  cleanAnswerForChat,
  isLegacyInterruptedAnswerOnly,
  normalizeLegacyInterruptedAnswer
} from "./chatAnswer";

describe("chat answer cleanup", () => {
  it("removes generic headings and risk labels while keeping useful content", () => {
    const cleaned = cleanAnswerForChat(
      "## 结论\n\n我是智药有方。\n\n## 回答边界\n\n可以继续提问。\n\n**风险等级：低**"
    );
    expect(cleaned).toBe("我是智药有方。\n\n可以继续提问。");
  });

  it("keeps the off-topic notice for non-daily questions", () => {
    const content =
      "> 温馨提示：这个问题与健康用药无关，以下仅作一般常识参考。\n\n天空呈蓝色。";
    expect(cleanAnswerForChat(content)).toBe(content);
  });

  it("removes a leading bold title while preserving the answer body", () => {
    expect(
      cleanAnswerForChat(
        "## 这次漏服怎么处理的安全要点\n\n结论：不要自行加倍。\n\n### 现在先做\n- 联系医生或药师。"
      )
    ).toBe("结论：不要自行加倍。\n\n### 现在先做\n- 联系医生或药师。");
  });

  it("removes mechanical lead-ins such as saying to get straight to the point", () => {
    expect(
      cleanAnswerForChat(
        "直接说重点：李阿姨，这盒药按说明书服用。"
      )
    ).toBe("李阿姨，这盒药按说明书服用。");
    expect(
      cleanAnswerForChat(
        "我直接说重点：不要自行加倍。\n\n简短说明：先联系医生或药师。"
      )
    ).toBe("不要自行加倍。\n\n先联系医生或药师。");
    expect(
      cleanAnswerForChat(
        "## 结论\n\n直说重点，先核对药名和剂量。"
      )
    ).toBe("先核对药名和剂量。");
    expect(
      cleanAnswerForChat(
        "从目前情况看：李阿姨，我是智药有方·安心药伴。"
      )
    ).toBe("李阿姨，我是智药有方·安心药伴。");
  });

  it("removes self-referential addressing and overly familiar persona wording", () => {
    const cleaned = cleanAnswerForChat(
      "李阿姨，我是智药有方·安心药伴，您家的用药小帮手～\n\n不喊您“您”，就叫您李阿姨，像老邻居一样亲。\n\n记药、提醒、聊药都行，我陪着您慢慢来～\n\n今儿想先说说哪样药呀？"
    );
    expect(cleaned).toContain("您的家庭用药助手");
    expect(cleaned).toContain("今儿想先说说哪样药呀？");
    expect(cleaned).not.toMatch(
      /不喊您|像老邻居|我陪着您慢慢来|用药小帮手/
    );
  });

  it("allows gentle comforting wording only in chat mode", () => {
    const companionTone =
      "李阿姨，我陪着您慢慢来～您今天先歇一歇。";
    expect(
      cleanAnswerForChat(companionTone, {
        allowCompanionTone: true
      })
    ).toBe(companionTone);
    expect(cleanAnswerForChat(companionTone)).not.toContain(
      "我陪着您慢慢来"
    );
    expect(
      cleanAnswerForChat(
        "不喊您“您”，就叫您李阿姨，像老邻居一样亲。",
        { allowCompanionTone: true }
      )
    ).toBe("");
  });

  it("removes an exact repeated answer paragraph without changing the first one", () => {
    const caution =
      "您吞咽药片有困难，缓释片、控释片和肠溶片先别自己掰开、压碎或嚼碎。";
    expect(
      cleanAnswerForChat(
        `先核对药名和剂量。\n\n${caution}\n\n${caution}`
      )
    ).toBe(`先核对药名和剂量。\n\n${caution}`);
  });

  it("replaces persisted English interruption markers with the interface language", () => {
    expect(
      normalizeLegacyInterruptedAnswer(
        "先核对药名和剂量。\n\n_(Generation stopped)_"
      )
    ).toBe(
      "先核对药名和剂量。\n\n回答已停止，可点击“重新生成”继续。"
    );
    expect(
      cleanAnswerForChat(
        "\n\n_(Generation stopped)_",
        {
          interruptedNotice:
            "Response stopped. Tap Regenerate to continue."
        }
      )
    ).toBe("Response stopped. Tap Regenerate to continue.");
    expect(
      isLegacyInterruptedAnswerOnly(
        "\n\n_(Generation stopped)_"
      )
    ).toBe(true);
    expect(
      isLegacyInterruptedAnswerOnly(
        "先核对药名。\n\n_(Generation stopped)_"
      )
    ).toBe(false);
  });
});
