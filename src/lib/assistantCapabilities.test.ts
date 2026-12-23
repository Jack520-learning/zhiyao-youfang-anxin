import { describe, expect, it } from "vitest";
import { buildAssistantHelpReply } from "./assistantCapabilities";

describe("assistant capability replies", () => {
  it("lists the functions of the whole website instead of a short summary", () => {
    const reply = buildAssistantHelpReply(
      "现在你能干什么？所有的功能都给我说出来。",
      "李阿姨"
    );
    expect(reply).toContain("整个“智药有方·安心药伴”网页包括");
    expect(reply).toContain("1. 今日");
    expect(reply).toContain("2. 用药");
    expect(reply).toContain("3. 问药识药");
    expect(reply).toContain("5. 健康与求助");
    expect(reply).toContain("7. 家属端与后台");
    expect(reply).toContain("长期记忆");
  });

  it("treats “this page” as the whole website as requested", () => {
    const reply = buildAssistantHelpReply(
      "这个页面有什么功能？",
      "李阿姨"
    );
    expect(reply).toContain("整个“智药有方·安心药伴”网页包括");
    expect(reply).toContain("今日");
    expect(reply).toContain("家属端与后台");
  });

  it("answers an explicitly named page with that page's complete functions", () => {
    const today = buildAssistantHelpReply(
      "今日页面有什么功能？",
      "李阿姨"
    );
    expect(today).toContain("当天的吃药安排");
    expect(today).toContain("近 7 天按时服药概况");
    expect(today).toContain("听今日用药");

    const chat = buildAssistantHelpReply(
      "问药识药页面有什么功能？",
      "李阿姨"
    );
    expect(chat).toContain("转文字/不转文字");
    expect(chat).toContain("连续语音对话");
    expect(chat).toContain("左侧能新建、改名、移动、分组和删除对话");
    expect(chat).toContain("长期记忆");
    expect(chat).not.toContain("多药对账");
  });

  it("matches natural page names without requiring the word 页面", () => {
    expect(
      buildAssistantHelpReply("首页有什么功能？", "李阿姨")
    ).toContain("当天的吃药安排");
    expect(
      buildAssistantHelpReply("药品百科有什么功能？", "李阿姨")
    ).toContain("药品百科页面");
    expect(
      buildAssistantHelpReply("用药有什么功能？", "李阿姨")
    ).toContain("拍照或手动加药");
    expect(
      buildAssistantHelpReply("安全风险页面有什么功能？", "李阿姨")
    ).toContain("高风险用药");
    expect(
      buildAssistantHelpReply("提醒页面有什么功能？", "李阿姨")
    ).toContain("某一次具体用药");
    expect(
      buildAssistantHelpReply("质量评估页面有什么功能？", "李阿姨")
    ).toContain("安全场景回归结果");
    expect(
      buildAssistantHelpReply("效果评估有什么功能？", "李阿姨")
    ).toContain("实际价值");
  });

  it("provides short task-specific explanations for page controls", () => {
    expect(
      buildAssistantHelpReply("转文字和不转文字有什么区别？")
    ).toContain("停顿约 3 秒");
    expect(
      buildAssistantHelpReply("聊天模式是什么？")
    ).toContain("输入框下方");
    expect(
      buildAssistantHelpReply("左边对话记录怎么用？")
    ).toContain("双击名称");
  });

  it("answers whole-site and named-page questions in English and Korean", () => {
    const englishWhole = buildAssistantHelpReply(
      "What can this page do?",
      "Li",
      "en-US"
    );
    expect(englishWhole).toContain("The Zhiyao Youfang");
    expect(englishWhole).toContain("1. Today");
    expect(englishWhole).not.toMatch(/[\u4e00-\u9fff]/);

    const englishToday = buildAssistantHelpReply(
      "What can I do on the Today page?",
      "Li",
      "en-US"
    );
    expect(englishToday).toContain("today's medication tasks");

    const koreanWhole = buildAssistantHelpReply(
      "이 페이지 기능은 뭐야?",
      "김",
      "ko-KR"
    );
    expect(koreanWhole).toContain("오늘");
    expect(koreanWhole).toContain("가족·관리자");
    expect(koreanWhole).not.toMatch(/[\u4e00-\u9fff]/);

    const koreanToday = buildAssistantHelpReply(
      "오늘 페이지 기능 알려줘",
      "김",
      "ko-KR"
    );
    expect(koreanToday).toContain("오늘 페이지");
  });

  it("explains that multi-drug review belongs to the family portal", () => {
    const reply = buildAssistantHelpReply(
      "多药对账在哪里？",
      "李阿姨"
    );
    expect(reply).toContain("家属端功能");
    expect(reply).toContain("老人端不显示");
    expect(reply).not.toContain("老人端可以打开");
  });

  it("explains how to supplement a label photo instead of claiming to open the camera", () => {
    const reply = buildAssistantHelpReply(
      "怎样补拍说明书确认剂量？",
      "李阿姨"
    );
    expect(reply).toContain("去核对并加入用药");
    expect(reply).toContain("拍说明书补充");
    expect(reply).toContain("用法用量");
    expect(reply).toContain("先别猜剂量");
    expect(reply).not.toContain("正在打开拍照识药");

    expect(
      buildAssistantHelpReply("怎么拍照识药？", "李阿姨")
    ).toContain("点输入框旁的相机");
  });

  it("explains settings, chat mode, voice input and page entry without executing them", () => {
    expect(
      buildAssistantHelpReply("怎么关闭吃药提醒？", "李阿姨")
    ).toContain("“我的”页面");
    expect(
      buildAssistantHelpReply("如何切换音色？", "李阿姨")
    ).toContain("音色");
    expect(
      buildAssistantHelpReply("怎么进入聊天模式？", "李阿姨")
    ).toContain("输入框下方");
    expect(
      buildAssistantHelpReply("怎么开启连续语音？", "李阿姨")
    ).toContain("输入框下方");
    expect(
      buildAssistantHelpReply("怎么打开今日？", "李阿姨")
    ).toContain("左侧菜单");
    expect(
      buildAssistantHelpReply(
        "How do I change the font size?",
        "Li",
        "en-US"
      )
    ).toContain("Profile page");
    expect(
      buildAssistantHelpReply(
        "오늘 페이지는 어디에 있어?",
        "김",
        "ko-KR"
      )
    ).toContain("왼쪽 메뉴");
    expect(
      buildAssistantHelpReply("怎么给女儿发消息？", "李阿姨")
    ).toContain("先复述并请您确认");
  });

  it("gives exact locations for profile sections, answer modes and skill selection", () => {
    expect(
      buildAssistantHelpReply("我的健康记录在哪里？", "李阿姨")
    ).toContain("“我的”页面下方");
    expect(
      buildAssistantHelpReply("长期记忆在哪里？", "李阿姨")
    ).toContain("“我的”页面");
    expect(
      buildAssistantHelpReply("紧急联系人在哪里？", "李阿姨")
    ).toContain("连接家人");
    expect(
      buildAssistantHelpReply("家庭连接码在哪里？", "李阿姨")
    ).toContain("连接家人");
    expect(
      buildAssistantHelpReply("快速回答是什么？", "李阿姨")
    ).toContain("输入框右下方");
    expect(
      buildAssistantHelpReply("药品百科技能在哪里？", "李阿姨")
    ).toContain("输入框右下方");
  });

  it("explains how to look up Chinese medicine from the conversation skill selector", () => {
    const reply = buildAssistantHelpReply(
      "我想查中药怎么查",
      "李阿姨"
    );
    expect(reply).toContain("输入框右下方");
    expect(reply).toContain("识中药材");
    expect(reply).toContain("药材名或别名");
    expect(reply).toContain("相机");
    expect(reply).toContain("用识中药材模式回答");
    expect(reply).not.toContain("与健康用药无关");
  });

  it("answers how to edit medication and health-profile information instead of reading the profile", () => {
    const reply = buildAssistantHelpReply(
      "怎么修改档案里的用药信息？",
      "李阿姨"
    );
    expect(reply).toContain("左侧“用药”");
    expect(reply).toContain("编辑健康资料");
    expect(reply).toContain("余量");
    expect(reply).not.toContain("您现在填的是");
  });

  it("explains multi-drug review as family-only even for a direct open request", () => {
    const reply = buildAssistantHelpReply(
      "打开多药对账",
      "李阿姨"
    );
    expect(reply).toContain("家属端功能");
    expect(reply).toContain("老人端不显示");
    const riskReply = buildAssistantHelpReply(
      "打开风险页面",
      "李阿姨"
    );
    expect(riskReply).toContain("家属端功能");
    expect(riskReply).toContain("老人端不显示");
  });
});
