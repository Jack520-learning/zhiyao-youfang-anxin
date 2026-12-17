export type ElderPageCommand =
  | {
      type: "font-size";
      action: "up" | "down" | "large" | "extra-large" | "reset";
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
      type: "stop-continuous";
    }
  | {
      type: "chat-mode";
      enabled: boolean;
    };

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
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

function navigationCommand(text: string): ElderPageCommand | undefined {
  const directive =
    /(打开|进入|跳到|切换到|open|goto|show|열어|들어가|보여)/.test(
      text
    ) || /^去/.test(text);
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
      pattern: /(急救卡|emergency card|응급 카드)/,
      path: "/emergency-card",
      pageLabel: "个人用药急救卡"
    },
    {
      pattern: /(健康资料|健康档案|我的资料|health profile|건강 정보)/,
      path: "/profile#health-profile",
      pageLabel: "健康资料"
    },
    {
      pattern: /(用药清单|全部用药|我的药|用药|medications|medicine list|복약 목록|약 목록)/,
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
      pattern: /(多药对账|用药对账|medication reconciliation|복약 대조)/,
      path: "/multi-drug",
      pageLabel: "多药对账"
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

export function parseElderPageCommand(
  input: string
): ElderPageCommand | undefined {
  const text = normalize(input);
  if (!text) return undefined;
  if (
    /(为什么|怎么会|是什么意思|怎么回事|如何看待|why|whatdoes|왜)/.test(
      text
    )
  ) {
    return undefined;
  }

  if (
    /(结束连续对话|退出连续对话|停止连续对话|关闭连续语音|stopcontinuous|endcontinuous|연속대화종료)/.test(
      text
    )
  ) {
    return { type: "stop-continuous" };
  }

  if (
    /(聊天模式|陪我聊|聊聊天|说说话|陪我说话|聊天吧|关闭聊天|退出聊天|chatmode|chatwithme|대화모드|이야기해)/.test(
      text
    )
  ) {
    return {
      type: "chat-mode",
      enabled: !/(关闭|退出|不要|停止|close|exit|stop|종료|꺼)/.test(
        text
      )
    };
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
    /(字体|字号|文字|字大|字太小|字调大|font|textsize|글씨|글자)/.test(
      text
    );
  if (fontTarget) {
    if (/(恢复默认|恢复正常|默认字号|resetfont|defaultfont|기본으로|초기화)/.test(text)) {
      return { type: "font-size", action: "reset" };
    }
    if (/(特大|最大|extra.?large|가장크게)/.test(text)) {
      return { type: "font-size", action: "extra-large" };
    }
    if (/(大一点|调大|放大|再大|变大|大些|bigger|larger|increase|크게|키워)/.test(text)) {
      return { type: "font-size", action: "up" };
    }
    if (/(小一点|调小|缩小|小些|变小|smaller|decrease|작게|줄여)/.test(text)) {
      return { type: "font-size", action: "down" };
    }
    if (isToggleOn(text)) {
      return { type: "font-size", action: "up" };
    }
  }

  return navigationCommand(text);
}
