import type { LearnedDialect } from "../types";
import { getDialectAliases } from "./learnedDialects";
import {
  SELECTABLE_CHINESE_DIALECTS,
  type ChineseDialect
} from "./i18n";
import { isInstructionalQuestion } from "./commandIntent";
import { stripWakePhrase } from "./useWakeWord";

export type ElderPageCommand =
  | {
      type: "font-size";
      action:
        | "up"
        | "down"
        | "large"
        | "extra-large"
        | "minimum"
        | "reset";
    }
  | {
      type: "high-contrast";
      action: "on" | "off" | "toggle";
    }
  | {
      type: "auto-speech";
      enabled: boolean;
    }
  | {
      type: "tap-to-read";
      enabled: boolean;
    }
  | {
      type: "navigate";
      path: string;
      pageLabel: string;
    }
  | {
      type: "reminders";
      enabled: boolean;
    }
  | {
      type: "stop-continuous";
    }
  | {
      type: "chat-mode";
      enabled: boolean;
    }
  | {
      type: "answer-mode";
      mode: "quick" | "safety" | "detailed";
      label: string;
    }
  | {
      type: "composer-skill";
      skill: "auto" | "catalog" | "herbs";
      label: string;
    }
  | {
      type: "photo-scan";
      target: "medicine";
    }
  | {
      type: "open-sos";
    }
  | {
      type: "dialect";
      dialect: ChineseDialect;
      label: string;
      learnedDialectId?: string;
      customDialectName?: string;
    };

export interface ElderPageCommandOptions {
  learnedDialects?: LearnedDialect[];
}

const MEDICATION_WORDS =
  /(药|片|粒|胶囊|颗粒|剂量|用量|服用|吃药|服药|停药|换药|副作用|不良反应|血压|血糖)/;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "")
    .replace(
      /^(?:请|麻烦|你|帮我|给我|能不能|可不可以|能否|可以)+/g,
      ""
    );
}

function isStopConversationCommand(text: string): boolean {
  if (MEDICATION_WORDS.test(text)) return false;
  // “退出/关闭聊天模式”由聊天模式开关单独处理，不走停止连续对话。
  if (/聊天模式/.test(text)) return false;
  if (
    /(结束|退出|停止|关闭|关掉|停掉|取消).{0,4}(连续)?(语音|对话|聊天|聆听|监听|录音|陪伴)/.test(
      text
    ) ||
    /(连续语音|连续对话|连续聊天|聆听).{0,4}(结束|退出|停止|关闭|关掉|停掉)/.test(
      text
    ) ||
    /^(停止|停下|停一停|停|打住|够了|好了|行了|可以了|不用了|不需要了|不要了|别说了|不说了|不聊了|别聊了|不听了|别听了|不用陪了|不用陪我了|你走吧|先这样|就这样|先这样吧|就这样吧)$/.test(
      text
    ) ||
    /(不需要你|不用你|不要你|不用陪我|别陪我|先别听了|别再说了|停一下|停停止)/.test(
      text
    ) ||
    /^(别说话了?|不要说话了?|不要再说话了?|别讲了?|不要讲了?|别念了?|不要念了?|别播了?|不要播了?|安静一点|安静点|安静)$/.test(
      text
    ) ||
    /^(停止|暂停).{0,2}(朗读|播报|说话|语音)$/.test(text)
  ) {
    return true;
  }
  return false;
}

function reminderToggleCommand(text: string): boolean | undefined {
  const target =
    /(吃药提醒|服药提醒|用药提醒|吃药闹钟|服药闹钟|吃药提醒开关|提醒开关|用药提醒开关)/;
  if (!target.test(text)) {
    // “把提醒关了”“别提醒我了”这类省略说法
    if (
      /^(把)?(提醒|闹钟).{0,6}(关了|关掉|关闭|停掉|取消|打开|开启|恢复|开着)/.test(
        text
      ) ||
      /^(别|不要|不用|停止)提醒(我|了|啦){0,2}$/.test(text) ||
      /^(打开|开启|恢复)提醒(吧|一下)?$/.test(text)
    ) {
      return /(关|停|取消|别|不要|不用)/.test(text) ? false : true;
    }
    return undefined;
  }
  if (/(关闭|关掉|关了|关一下|停掉|停用|取消|别|不要|不用|暂时不用|不再)/.test(text)) {
    return false;
  }
  if (/(打开|开启|开一下|开起来|恢复|启用|保持)/.test(text)) {
    return true;
  }
  // “把吃药提醒关掉”等把字句已由上面的负面词覆盖
  return undefined;
}

function isToggleOn(text: string): boolean {
  return /(打开|开启|启用|开一下|开|on|enable|켜|켜줘|활성화)/.test(
    text
  );
}

function isToggleOff(text: string): boolean {
  return /(关闭|关掉|关了|停用|不要|off|disable|꺼|꺼줘|비활성화)/.test(
    text
  );
}

function isMedicinePhotoScanCommand(text: string): boolean {
  const asksHowTo =
    /(?:怎么|怎样|如何|怎么操作|步骤|去哪|在哪里|在哪拍|where|howto|howdo|어떻게|어디)/.test(
      text
    ) &&
    /(?:拍|照片|图片|药盒|说明书|识药|photo|picture|camera|scan|사진|약상자)/.test(
      text
    );
  if (asksHowTo) return false;
  if (
    /(加药|添加.{0,12}药|新增.{0,12}药|录入.{0,12}药|登记.{0,12}药|add.{0,24}(?:medicine|medication)|약.{0,16}(?:추가|등록|입력))/.test(
      text
    )
  ) {
    return false;
  }
  if (
    /(支持.{0,6}(?:识别|扫描)|(?:识别|扫描).{0,6}支持|能识别.{0,8}吗|能不能识别.{0,8}吗|can.{0,12}identify|지원.{0,10}(?:인식|식별))/.test(
      text
    )
  ) {
    return false;
  }
  const medicationTarget =
    /(药(?:盒|品|物|片|瓶|袋|材)?|包装|说明书|中药|西药|medicine|medication|drug|pill|package|label|약|약상자|약품|포장|설명서)/;
  const photoCue =
    /(拍照|拍一张|拍张|拍个|拍一下|补拍|重拍|重新拍|照片|图片|相机|相册|扫描|药盒|包装|photo|picture|image|camera|scan|사진|그림|카메라|스캔|약상자|포장)/;
  const scanAction =
    /(识别|辨认|认一下|看看是什么|看一下是什么|扫描|识药|补拍|重拍|重新拍|拍一张|拍张|拍个|拍一下|identify|recognize|scan|사진.{0,12}(?:식별|인식|확인)|약.{0,12}(?:식별|인식)|찍어)/;
  return (
    medicationTarget.test(text) &&
    photoCue.test(text) &&
    scanAction.test(text)
  );
}

function navigationCommand(text: string): ElderPageCommand | undefined {
  const directive =
    /(打开|进入|跳到|切换到|open|goto|show|열어|들어가|보여)/.test(
      text
    ) ||
    /^去/.test(text) ||
    /^(?:带我|领我)(?:去|到)/.test(text) ||
    /^(?:我想|我要|想|要)(?:去|看|查看|查|打开|进入)/.test(
      text
    ) ||
    /^(?:查|查看|看看)/.test(text);
  if (!directive) return undefined;
  const pages: Array<{
    pattern: RegExp;
    path: string;
    pageLabel: string;
  }> = [
    {
      pattern: /(今日|今天|首页|主页|today|home|오늘|홈)/,
      path: "/today",
      pageLabel: "今日"
    },
    {
      pattern: /(复诊摘要|就诊摘要|visit summary|진료 요약)/,
      path: "/visit-summary",
      pageLabel: "复诊摘要"
    },
    {
      pattern:
        /(提醒页面|今日提醒|服药提醒页面|reminderpage)/,
      path: "/today",
      pageLabel: "今日用药提醒"
    },
    {
      pattern: /(急救卡|emergency card|응급 카드)/,
      path: "/emergency-card",
      pageLabel: "个人用药急救卡"
    },
    {
      pattern:
        /(健康记录|服药记录|用药记录|漏服记录|不适记录|用药变更记录|复诊记录|healthrecords|복약기록|건강기록)/,
      path: "/profile#health-records",
      pageLabel: "我的健康记录"
    },
    {
      pattern:
        /(长期记忆|小智记忆|记忆管理|long.?termmemory|장기기억)/,
      path: "/profile#assistant-memory",
      pageLabel: "小智长期记忆"
    },
    {
      pattern:
        /(紧急联系人|求助联系人|emergencycontacts|긴급연락처)/,
      path: "/profile#emergency-contacts",
      pageLabel: "紧急联系人"
    },
    {
      pattern:
        /(家庭连接码|连接家人|家庭连接|家庭码|familyconnection|familycode|가족연결)/,
      path: "/profile#family-connection",
      pageLabel: "连接家人"
    },
    {
      pattern: /(健康资料|健康档案|我的资料|healthprofile|건강정보)/,
      path: "/profile#health-profile",
      pageLabel: "健康资料"
    },
    {
      pattern:
        /(用药清单|全部用药|我的药|我的用药|用药页面|用药页|medications|medicine list|복약 목록|약 목록)/,
      path: "/medications",
      pageLabel: "用药清单"
    },
    {
      pattern: /(药品百科|查药|药品目录|medicine catalog|catalog|약 백과)/,
      path: "/catalog",
      pageLabel: "药品百科"
    },
    {
      pattern: /(中药材|识中药|herbs|herb|약재|중약재)/,
      path: "/herbs",
      pageLabel: "识中药材"
    },
    {
      pattern: /(个人中心|我的页面|我的|设置|授权|profile|settings|마이|설정)/,
      path: "/profile",
      pageLabel: "我的"
    },
    {
      pattern: /(问药识药|问药页面|小智问药|chat|ask medicine|약 문의)/,
      path: "/chat?group=assistant",
      pageLabel: "问药识药"
    }
  ];
  const page = pages.find((item) => item.pattern.test(text));
  return page
    ? {
        type: "navigate",
        path: page.path,
        pageLabel: page.pageLabel
      }
    : undefined;
}

function answerModeCommand(
  text: string
): ElderPageCommand | undefined {
  const choosing =
    /^(?:(?:切换|换|改成|改用|用|使用|调成|设为|选择|打开|开启)(?:到|成|为)?|(?:我)?(?:需要|想|要)(?:使用|用|切换到?)?|(?:我)?(?:能|可以|请|麻烦|帮我)?(?:直接)?)(?:快速回答|简洁回答|简明回答|简短回答|安全问药|安全回答|详细解释|详细回答)/.test(
      text
    ) ||
    /^(?:把|将)?(?:回答方式|回答模式)(?:切换|换|改|调|设|用)(?:成|为|到)?(?:快速回答|简洁回答|简明回答|简短回答|安全问药|安全回答|详细解释|详细回答)/.test(
      text
    ) ||
    /^(?:快速回答|简洁回答|简明回答|简短回答|安全问药|详细解释)(?:我|一下|吗|么|吧)*$/.test(
      text
    ) ||
    /^(?:回答|说).{0,4}(?:简短|简洁|简单|快一点|快些|详细)/.test(
      text
    ) ||
    /^(?:再|重新|稍微)?(?:快速|简短|简洁|简明|详细)(?:回答|解释|说明)?(?:一点|点|些|一下)*(?:说|讲)?(?:吧|吗|么)?$/.test(
      text
    ) ||
    /^(?:再|重新|稍微)?安全(?:问药|回答)(?:一点|点|些|一下)*(?:吧|吗|么)?$/.test(
      text
    );
  if (!choosing) return undefined;
  if (
    /(快速回答|简洁回答|简明回答|简短回答|简单回答|快速模式|简短一点|简短点|简短|简洁|快一点回答|回答快一点|快些回答|回答快些)/.test(
      text
    )
  ) {
    return {
      type: "answer-mode",
      mode: "quick",
      label: "快速回答"
    };
  }
  if (
    /(详细解释|详细回答|详细说明|详细讲讲|深入解释|详细模式|详细一点|详细点|讲详细)/.test(
      text
    )
  ) {
    return {
      type: "answer-mode",
      mode: "detailed",
      label: "详细解释"
    };
  }
  if (
    /(安全问药|安全回答|风险回答|安全模式)/.test(text)
  ) {
    return {
      type: "answer-mode",
      mode: "safety",
      label: "安全问药"
    };
  }
  return undefined;
}

function composerSkillCommand(
  text: string
): ElderPageCommand | undefined {
  const choosing =
    /(切换|切回|换成|换回|改成|改用|用|使用|设为|选择|回到)/.test(
      text
    );
  const directSkillIntent =
    /^(?:我)?(?:需要|想|要|想要)(?:使用|用|切换(?:到|为)?)?(?:药品百科|识中药材|智能问药)(?:技能|模式|回答)?$/.test(
      text
    );
  const directHerbLookup =
    /^(?:我)?(?:想|要|需要)?(?:查|查询|检索|找|看看)(?:一下)?(?:中药|中药材|药材)(?:资料)?$/.test(
      text
    ) && !/(?:怎么|如何|在哪|哪里)/.test(text);
  if (
    !choosing &&
    !directHerbLookup &&
    !directSkillIntent
  ) {
    return undefined;
  }
  if (
    /(智能问药|默认技能|通用回答)/.test(text) ||
    /(?:退出|关闭).{0,4}(?:药品百科|识中药材)/.test(text)
  ) {
    return {
      type: "composer-skill",
      skill: "auto",
      label: "智能问药"
    };
  }
  if (
    /(?:药品百科|查药).{0,6}(技能|模式|回答)|(?:技能|模式|回答).{0,6}(?:药品百科|查药)/.test(
      text
    ) ||
    (directSkillIntent && text.includes("药品百科"))
  ) {
    return {
      type: "composer-skill",
      skill: "catalog",
      label: "药品百科"
    };
  }
  if (
    directHerbLookup ||
    (directSkillIntent && text.includes("识中药材")) ||
    /(?:识中药材|中药材).{0,6}(技能|模式|回答)|(?:技能|模式|回答).{0,6}(?:识中药材|中药材)/.test(
      text
    )
  ) {
    return {
      type: "composer-skill",
      skill: "herbs",
      label: "识中药材"
    };
  }
  return undefined;
}

function dialectCommand(
  text: string,
  options?: ElderPageCommandOptions
): ElderPageCommand | undefined {
  const infoQuestion =
    /(是什么|什么意思|怎么说|怎么讲|有哪些|有什么区别|能听懂|听懂吗|会不会说|能说吗|为什么要|为什么用)/.test(
      text
    );
  if (infoQuestion) return undefined;
  const politeRequest =
    /(?:能不能|可不可以|能否|能|可以).{0,4}(?:切换|换|改|调|设|用|说|讲)/.test(
      text
    );
  const switching =
    /^(切换到?|换成|改成|改用|换用|设置成|设为|调成|调整成|用|说|讲|以后|从现在|开始)/.test(
      text
    ) ||
    /^(关闭|取消|不用|不要用|去掉)/.test(text) ||
    /^(?:please)?(?:switch|change|use|speak|set)(?:to|dialect)?/.test(
      text
    ) ||
    /(바꿔|변경|사용|말해|전환)/.test(text) ||
    /(切换|换成|改成|改用|换用|设为|调成)(?:为|成|到|一下)?/.test(
      text
    ) ||
    /(把|将)?方言.{0,6}(切换|换|改|调|设)/.test(
      text
    ) ||
    politeRequest;
  if (!switching) return undefined;

  if (
    /(关闭|取消|不用|不要用|去掉).{0,4}方言/.test(
      text
    )
  ) {
    return {
      type: "dialect",
      dialect: "mandarin",
      label: "普通话"
    };
  }

  const preferStandardDialect =
    /(标准|系统|默认|普通版)/.test(text);
  const learned = !preferStandardDialect
    ? [...(options?.learnedDialects || [])]
        .flatMap((entry) => {
          const fullName = normalize(entry.name);
          const shortName = normalize(
            entry.name.replace(/[（(][^）)]*[）)]/g, "")
          );
          return Array.from(
            new Set([fullName, shortName])
          ).map((key) => ({
            entry,
            key,
            fullNameMatch:
              key === fullName && text.includes(key)
          }));
        })
        .filter(
          (item) =>
            item.key.length >= 2 &&
            text.includes(item.key)
        )
        .sort(
          (left, right) =>
            Number(right.fullNameMatch) -
              Number(left.fullNameMatch) ||
            right.key.length - left.key.length
        )[0]
    : undefined;
  if (learned) {
    return {
      type: "dialect",
      dialect: learned.entry.baseDialect,
      label: learned.entry.name,
      learnedDialectId: learned.entry.id,
      ...(learned.entry.baseDialect === "custom"
        ? { customDialectName: learned.entry.name }
        : {})
    };
  }

  const candidates = SELECTABLE_CHINESE_DIALECTS.flatMap((dialect) => {
    const terms = [
      dialect.labelZh,
      dialect.labelEn,
      dialect.labelKo,
      ...dialect.keywords,
      ...getDialectAliases(dialect.id)
    ]
      .map(normalize)
      .filter((term) => term.length >= 2);
    return terms.map((term) => ({
      dialect,
      term
    }));
  })
    .sort(
      (left, right) =>
        right.term.length - left.term.length
    )
    .find((item) => text.includes(item.term));
  if (candidates) {
    return {
      type: "dialect",
      dialect: candidates.dialect.id,
      label: candidates.dialect.labelZh
    };
  }
  const customMatch = text.match(
    /^(?:切换到?|换成|改成|改用|换用|设置成|设为|用|说|讲)(?:到|成)?([\u4e00-\u9fa5a-z]{1,16}(?:话|方言))$/
  );
  const customName = customMatch?.[1]?.trim() || "";
  if (
    !customName ||
    /其他|哪种|什么|某种/.test(customName)
  ) {
    return undefined;
  }
  return {
    type: "dialect",
    dialect: "custom",
    label: customName,
    customDialectName: customName
  };
}

export function parseElderPageCommand(
  input: string,
  options?: ElderPageCommandOptions
): ElderPageCommand | undefined {
  const text = normalize(stripWakePhrase(input));
  if (!text) return undefined;
  if (
    isInstructionalQuestion(text)
  ) {
    return undefined;
  }

  const dialect = dialectCommand(text, options);
  if (dialect) return dialect;

  if (
    /(求助页面|紧急求助|急救求助|sos|emergencyhelp)/.test(text) &&
    /(打开|进入|跳到|切换到|启动|显示|open|goto|show|열어|열기)/.test(
      text
    )
  ) {
    return { type: "open-sos" };
  }
  if (
    /^(我要求助|求助|紧急求助|救命|sos|helpsos)$/.test(text)
  ) {
    return { type: "open-sos" };
  }

  if (isStopConversationCommand(text)) {
    return { type: "stop-continuous" };
  }

  if (
    /(聊天模式|陪我聊|聊聊天|说说话|陪我说话|聊天吧|关闭聊天|退出聊天|chatmode|chatwithme|대화모드|이야기해)/.test(
      text
    )
  ) {
    if (/(是什么|什么意思|有什么区别|有什么作用|怎么用)/.test(text)) {
      return undefined;
    }
    return {
      type: "chat-mode",
      enabled: !/(关闭|退出|不要|停止|停下|不用|停|不聊|close|exit|stop|종료|꺼)/.test(
        text
      )
    };
  }

  const reminders = reminderToggleCommand(text);
  if (reminders !== undefined) {
    return { type: "reminders", enabled: reminders };
  }

  if (/(点读)/.test(text)) {
    if (isToggleOff(text)) {
      return { type: "tap-to-read", enabled: false };
    }
    if (isToggleOn(text)) {
      return { type: "tap-to-read", enabled: true };
    }
  }

  if (
    /(高对比|高反差|highcontrast|고대비)/.test(text)
  ) {
    if (isToggleOff(text)) {
      return { type: "high-contrast", action: "off" };
    }
    if (isToggleOn(text)) {
      return { type: "high-contrast", action: "on" };
    }
    return { type: "high-contrast", action: "toggle" };
  }

  if (
    /(语音朗读|自动朗读|朗读声音|自动播报|readaloud|auto(?:matic)?speech|음성읽기|자동읽기)/.test(
      text
    )
  ) {
    if (isToggleOff(text)) {
      return { type: "auto-speech", enabled: false };
    }
    if (isToggleOn(text)) {
      return { type: "auto-speech", enabled: true };
    }
  }

  const fontTarget =
    /(字体|字号|文字|字大|字太小|字调大|字(?:再|调|放|缩|变).{0,3}[大小点]|font|textsize|글씨|글자)/.test(
      text
    ) ||
    /^(?:再|继续)?(?:调)?(?:大|小)(?:一点|点|一些|些)$/.test(
      text
    );
  if (fontTarget) {
    if (/(恢复默认|恢复正常|默认字号|resetfont|defaultfont|기본으로|초기화)/.test(text)) {
      return { type: "font-size", action: "reset" };
    }
    if (/(最小|调到最小|minimum|smallest|가장작게|최소)/.test(text)) {
      return { type: "font-size", action: "minimum" };
    }
    if (/(特大|最大|extra.?large|가장크게)/.test(text)) {
      return { type: "font-size", action: "extra-large" };
    }
    if (/(大一点|大点|调大|放大|再大|变大|大些|bigger|larger|increase|크게|키워)/.test(text)) {
      return { type: "font-size", action: "up" };
    }
    if (/(小一点|小点|调小|缩小|再小|小些|变小|smaller|decrease|작게|줄여)/.test(text)) {
      return { type: "font-size", action: "down" };
    }
    if (isToggleOn(text)) {
      return { type: "font-size", action: "up" };
    }
  }

  if (isMedicinePhotoScanCommand(text)) {
    return { type: "photo-scan", target: "medicine" };
  }

  const answerMode = answerModeCommand(text);
  if (answerMode) return answerMode;

  const composerSkill = composerSkillCommand(text);
  if (composerSkill) return composerSkill;

  return navigationCommand(text);
}
