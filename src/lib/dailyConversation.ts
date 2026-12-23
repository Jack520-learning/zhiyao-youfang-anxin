import type { AssistantResponse, ElderProfile } from "../types";
import { findBestMedicine } from "../catalog/retrieval";
import { nowIso } from "./time";

type AnswerMode = "quick" | "safety" | "detailed";

function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, "");
}

function compactCasualText(value: string): string {
  return normalize(value).replace(
    /[，。！？、,.!?；;：:（）()…~～\-]/g,
    ""
  );
}

export function isLaughterQuery(query: string): boolean {
  const compact = compactCasualText(query);
  return /(?:哈{2,}|呵{2,}|嘿{2,}|嘻{2,}|笑死|真好笑|太好笑|(?:ha){2,}h?|(?:he){2,}h?|(?:hi){2,}|h{3,}|233+|lol|lmao)/i.test(
    compact
  );
}

export function isCasualInterjectionQuery(query: string): boolean {
  const compact = compactCasualText(query);
  return /^(?:(?:唉|哎|哎呀|哎呀妈呀|哎哟|哎哟喂|唉哟|呃|额|唔|啊|哦|噢|嗯哼)(?:吧|呀|啊|呢|嘛|了)*)+$/.test(
    compact
  );
}

export function isUncertainCasualQuery(query: string): boolean {
  const compact = compactCasualText(query);
  return /^(?:我|俺|咱)?(?:也)?(?:随便|不知道|不清楚|没什么|算了)(?:吧|呀|啊|呢|嘛|了|就好|都行)*$/.test(
    compact
  );
}

export function isPresenceCheckQuery(query: string): boolean {
  const compact = compactCasualText(query);
  return /^(?:你|您)?(?:现在|正在)?(?:在)?(?:干什么|干嘛|干啥|做什么|忙什么)(?:呢|呀|啊|吗)?$/.test(
    compact
  );
}

/**
 * 没有药物、疾病或危险信号时，笑声、叹气、迟疑和招呼式短句都属于
 * 日常交流，应自然回应，不能落入“无法准确回答”的用药资料模板。
 */
export function isCasualNonMedicalQuery(query: string): boolean {
  if (
    hasMedicationTopicIntent(query) ||
    /(头晕|头昏|眩晕|头疼|头痛|胸痛|胸口痛|胸闷|心慌|心悸|喘不上气|呼吸困难|气短|咳嗽|恶心|呕吐|腹痛|胃痛|肚子疼|腹泻|发热|发烧|高烧|冷汗|晕倒|意识不清|出血|呕血|黑便|抽搐|手脚无力|麻木|过敏|不舒服|难受|血压|血糖|医生|药师|医院)/.test(
      normalize(query)
    )
  ) {
    return false;
  }
  return (
    isLaughterQuery(query) ||
    isCasualInterjectionQuery(query) ||
    isUncertainCasualQuery(query) ||
    isPresenceCheckQuery(query)
  );
}

export function hasMedicationTopicIntent(query: string): boolean {
  const normalized = normalize(query);
  return (
    (findBestMedicine(query)?.score || 0) >= 0.55 ||
    /头孢|青霉素|阿莫西林|霉素|西林|沙星|硝唑|华法林|阿司匹林|氯吡格雷|胰岛素|二甲双胍|降压药|降糖药|安眠药|止痛药|退烧药|感冒药|抗生素|消炎药|中成药|中药|保健品|处方|服药|吃药|用药|剂量|用量|喝酒|饮酒|酒精|聚餐.*酒|饭局.*酒|分散片|缓释片|控释片|肠溶片|泡腾片|咀嚼片|含片|滴丸|口服液|糖浆|混悬液|喷雾剂|乳膏|软膏|贴剂|注射剂|针剂|胶囊|颗粒|片剂|每次.*吃多少|一次吃多少|吃几片|吃几粒|一天吃几次|每天吃几次|每日吃几次|每日.*次|每天.*次|怎么吃|怎么服用|怎么用药|什么时候吃|饭前吃还是饭后吃|(?:分散片|缓释片|控释片|肠溶片|泡腾片|咀嚼片|含片|薄膜衣片|糖衣片|胶囊|颗粒|口服液|糖浆|混悬液|软膏|乳膏|贴剂|喷雾剂|栓剂|滴丸|丸剂).{0,8}(?:吃多少|吃几片|吃几粒|吃几次|怎么吃|怎么用|什么时候吃|饭前|饭后|用量|剂量)/.test(
      normalized
    )
  );
}

export function isEmotionalDiscomfortQuery(query: string): boolean {
  const normalized = normalize(query);
  const physicalEmergency =
    /胸痛|胸口痛|喘不上气|呼吸困难|胸闷出汗|冷汗|晕倒|快晕倒|意识不清/.test(
      normalized
    );
  return (
    !physicalEmergency &&
    /(心里|心情|情绪).*(不舒服|难受|堵|烦|闷|压抑|低落)|想哭|委屈|孤独|烦躁/.test(
      normalized
    )
  );
}

export function isDailyConversationQuery(query: string): boolean {
  const normalized = normalize(query);
  if (hasMedicationTopicIntent(query)) return false;
  return (
    isCasualNonMedicalQuery(query) ||
    /^(嗯|嗯嗯|哦|哦哦|好|好的|好吧|行|可以|知道了|明白了|收到)[。,.!！?？]*$/.test(
      normalized
    ) ||
    isEmotionalDiscomfortQuery(query) ||
    isAssistantIdentityQuery(query) ||
    hasCompanionChatIntent(query) ||
    /你好|您好|嗨|在吗|你是谁|你叫什么|你是什么|你是做什么|你能做什么|早上好|上午好|中午好|下午好|晚上好|谢谢|感谢|再见|晚安|心情|开心|难过|不高兴|烦|累|无聊|笑话|故事|唱歌|天气|下雨|今天.*太阳|太阳.*(大|晒|出来)|新闻|吃饭了吗|吃了吗|散步|电视|音乐|孩子|孙子|孙女|老伴|家人|睡得好|昨晚|今天过得|今天怎么样|你喜欢|你喜欢什么/.test(
      normalized
    )
  );
}

export function hasCompanionChatIntent(query: string): boolean {
  const normalized = normalize(query);
  if (hasMedicationTopicIntent(query)) return false;
  const physicalEmergency =
    /胸痛|胸口痛|喘不上气|呼吸困难|胸闷出汗|冷汗|晕倒|快晕倒|意识不清/.test(
      normalized
    );
  if (physicalEmergency) return false;
  const wantsToTalk =
    /(想聊|陪我|聊聊天|聊会儿|聊会天|聊一会儿|聊一会|说说话|听我说|唠嗑|唠一唠|(?:想|要|希望|愿意).{0,6}(?:和(?:你|您)聊|跟(?:你|您)聊|说说话|唠))/.test(
      normalized
    ) ||
    /(?:怎么|怎样|如何|能不能|可不可以|可以).{0,6}(?:聊天|聊会天|聊会儿|聊一会|聊一会儿|说说话|唠嗑)/.test(
      normalized
    );
  return wantsToTalk || /(无聊|孤单|孤独|寂寞|想哭|难过|委屈|心情|情绪|心里|烦|担心|焦虑|害怕|不安|压力|睡不着|失眠|昨晚|以前|年轻|当年|孩子|孙子|孙女|老伴|家人|退休|闷得慌)/.test(
    normalized
  );
}

export function canUseCompanionChat(query: string): boolean {
  const normalized = normalize(query);
  if (hasMedicationTopicIntent(query)) return false;
  if (/药|片|粒|剂|剂量|用量|少吃|多吃|停药|换药/.test(normalized)) {
    return false;
  }
  return !/(胸痛|胸口痛|胸闷|喘不上气|呼吸困难|冷汗|晕倒|意识不清|出血|呕血|黑便|高烧|抽搐|不能说话|手脚无力|突然头疼|剧烈头疼|药物|剂量|用量|副作用|不良反应)/.test(
    normalized
  );
}

export function isAssistantIdentityQuery(query: string): boolean {
  return /你是谁|你叫什么|你是什么|你是做什么|你能做什么|你能干什么|你会做什么|你能帮我做什么|你能帮我干什么|介绍一下你自己|你有什么功能|你会哪些功能/.test(
    normalize(query)
  );
}

export function isContextualDailyReply(
  query: string,
  previousAssistantText = ""
): boolean {
  const normalized = normalize(query);
  if (
    !previousAssistantText ||
    !/[？?]|吗|呢|怎么样|顺心|还好吗/.test(previousAssistantText) ||
    !/^(还行|还好|还可以|可以|挺好|很好|不错|一般|不太好|不好|有一点|有一点儿|有点)[。！!]?$/.test(
      normalized
    )
  ) {
    return false;
  }
  return !/不舒服|头晕|胸闷|胸痛|呼吸困难|恶心|心慌|疼/.test(normalized);
}

export function resolveAdaptiveAnswerMode(
  query: string,
  requestedMode: AnswerMode
): AnswerMode {
  if (isDailyConversationQuery(query)) return "quick";
  return requestedMode;
}

export function buildAssistantIntroduction(profileName = ""): string {
  const salutation = profileName.trim() ? `${profileName.trim()}，` : "";
  return `${salutation}我是小智，智药有方·安心药伴的用药助手。`;
}

export function buildAssistantIdentityReply(
  query: string,
  profileName = ""
): string {
  if (
    /能做什么|能干什么|会做什么|能帮我做什么|能帮我干什么|有什么功能|会哪些功能/.test(
      normalize(query)
    )
  ) {
    const salutation = profileName.trim() ? `${profileName.trim()}，` : "";
    return `${salutation}我是小智，可以帮您拍照识药、拍照加药、核对联合用药、回答用药安全问题和安排服药提醒。`;
  }
  return buildAssistantIntroduction(profileName);
}

function normalAssistantReplyFor(
  query: string,
  profileName: string,
  locale: "zh-CN" | "en-US" | "ko-KR"
): string {
  const normalized = normalize(query);
  const identityQuery =
    isAssistantIdentityQuery(query) ||
    /whoareyou|whatcanyoudo|introduceyourself/.test(normalized);
  if (identityQuery) {
    if (locale === "en-US") {
      return "I am Xiaozhi, the medication assistant for Zhiyao Youfang · Anxin Yaopan. I can help identify medicines from photos, add medicines, check medication interactions, answer medication safety questions, and manage reminders.";
    }
    if (locale === "ko-KR") {
      return "저는 샤오즈, 지야오유팡 안심약반의 복약 도우미입니다. 사진으로 약을 확인하고 약 추가와 병용 확인, 안전한 복약 질문 응답, 복약 알림 관리를 도울 수 있습니다.";
    }
    return buildAssistantIdentityReply(query, profileName);
  }
  if (
    /^(嗯|嗯嗯|哦|哦哦|好|好的|好吧|行|可以|知道了|明白了|收到)[。,.!！?？]*$/.test(
      normalized
    )
  ) {
    if (locale === "en-US") {
      return "Mm-hmm, I am here. Tell me what you would like to ask or what you need help with.";
    }
    if (locale === "ko-KR") {
      return "네, 듣고 있어요. 계속 묻고 싶은 약 문제나 도움이 필요한 일을 말씀해 주세요.";
    }
    return "嗯，我在。您想继续问药，还是需要我帮您做什么，直接说就行。";
  }
  if (isLaughterQuery(query)) {
    if (locale === "en-US") {
      return "I am glad you are in a good mood. Feel free to ask me about your medicines or reminders anytime.";
    }
    if (locale === "ko-KR") {
      return "기분이 좋아 보여서 저도 기쁩니다. 약이나 복약 알림에 대해 궁금한 점이 있으면 언제든 물어보세요.";
    }
    return "看您笑得这么开心，我也跟着高兴。有用药或服药提醒问题，随时可以问我。";
  }
  if (isPresenceCheckQuery(query)) {
    if (locale === "en-US") {
      return "I am here to help with medicines and reminders. You can ask how to take a medicine or tell me what you need help with.";
    }
    if (locale === "ko-KR") {
      return "약과 복약 알림을 돕고 있어요. 약 복용법을 묻거나 도움이 필요한 일을 말씀해 주세요.";
    }
    return "我在帮您核对用药和服药提醒。您有事可以直接说，比如问药怎么吃，或者让我帮您做什么。";
  }
  if (isUncertainCasualQuery(query)) {
    if (locale === "en-US") {
      return "That is all right. Take your time. You can tell me what is on your mind whenever you are ready.";
    }
    if (locale === "ko-KR") {
      return "괜찮아요. 천천히 생각해 보세요. 준비가 되면 하고 싶은 말씀을 해 주세요.";
    }
    return "没关系，不用急着决定。您可以慢慢想，也可以把现在的情况告诉我。";
  }
  if (isCasualInterjectionQuery(query)) {
    if (locale === "en-US") {
      return "I am here. Take your time. Tell me what you need help with whenever you are ready.";
    }
    if (locale === "ko-KR") {
      return "여기 있어요. 천천히 말씀하세요. 도움이 필요한 일이 있으면 말해 주세요.";
    }
    return "我在，您慢慢说，不着急。有什么需要我帮忙的，直接说就行。";
  }
  if (isEmotionalDiscomfortQuery(query)) {
    if (locale === "en-US") {
      return "It sounds like you are feeling very uncomfortable. If the distress becomes unbearable or you have thoughts of harming yourself, contact family immediately or call local emergency services. If you would like to talk slowly, turn on Chat Mode using the button below the text box, next to Continuous Voice Chat.";
    }
    if (locale === "ko-KR") {
      return "지금 마음이 많이 힘드신 것 같습니다. 견디기 어렵거나 자신을 해치고 싶은 생각이 든다면 바로 가족에게 연락하거나 긴급 서비스에 도움을 요청하세요. 천천히 이야기하고 싶다면 입력란 아래, ‘연속 음성 대화’ 옆의 ‘대화 모드’ 버튼을 눌러 주세요.";
    }
    return `${profileName.trim() ? `${profileName.trim()}，` : ""}听起来您现在心里很不好受。如果这种痛苦已经难以承受，或出现伤害自己的念头，请马上联系家人或拨打 120。当前未开启聊天模式；如果想慢慢聊聊，请点击输入框下方、“连续语音对话”旁边的“聊天模式”按钮。`;
  }
  if (hasCompanionChatIntent(query)) {
    if (locale === "en-US") {
      return "It sounds like you would like to talk or are feeling worried. Chat Mode is currently off, so I am answering as the standard medication assistant. To talk gently, turn on Chat Mode using the button below the text box, next to Continuous Voice Chat.";
    }
    if (locale === "ko-KR") {
      return "이야기를 나누고 싶거나 걱정이 있으신 것 같습니다. 현재 대화 모드가 꺼져 있어 일반 복약 도우미로 답변하고 있습니다. 편하게 이야기하려면 입력란 아래, ‘연속 음성 대화’ 옆의 ‘대화 모드’ 버튼을 눌러 주세요.";
    }
    return `${profileName.trim() ? `${profileName.trim()}，` : ""}听起来您是想找人聊聊，或者心里有些担心。当前未开启聊天模式，我先按普通用药助手的方式回答。想慢慢聊时，请点击输入框下方、“连续语音对话”旁边的“聊天模式”按钮。`;
  }
  if (/你好|您好|嗨|早上好|上午好|中午好|下午好|晚上好|^(hi|hello)|^(안녕)/.test(normalized)) {
    if (locale === "en-US") {
      return "Hello. I am Zhiyao Youfang · Anxin Yaopan, your family medication assistant. You can ask me about medicines, medicine identification, or medication reminders.";
    }
    if (locale === "ko-KR") {
      return "안녕하세요. 지야오유팡 안심약반입니다. 약, 약 확인, 복약 알림에 대해 편하게 물어보세요.";
    }
    return `${profileName.trim() ? `${profileName.trim()}，` : ""}您好，我是智药有方·安心药伴。您可以直接问用药、识药、服药提醒等问题。`;
  }
  if (/谢谢|感谢|thank|고마워|감사/.test(normalized)) {
    if (locale === "en-US") {
      return "You are welcome. Feel free to ask if you have any medication questions.";
    }
    if (locale === "ko-KR") {
      return "천만에요. 복약이나 약에 관해 궁금한 점이 있으면 계속 물어보세요.";
    }
    return "不客气。有用药或服药提醒方面的问题，可以继续问我。";
  }
  if (/再见|晚安|goodbye|goodnight|bye|잘\s*자|안녕히/.test(normalized)) {
    if (locale === "en-US") {
      return "Goodbye. Come back whenever you need help.";
    }
    if (locale === "ko-KR") {
      return "안녕히 계세요. 필요할 때 다시 찾아 주세요.";
    }
    return "再见，有需要随时回来。";
  }
  if (locale === "en-US") {
    return "Chat Mode is currently off, so I am answering as the standard medication assistant. You can ask about medicines, medicine identification, or medication reminders. Turn on Chat Mode if you want to chat.";
  }
  if (locale === "ko-KR") {
    return "현재 대화 모드가 꺼져 있어 일반 복약 도우미로 답변하고 있습니다. 약, 약 확인, 복약 알림에 관해 질문할 수 있으며, 편하게 이야기하려면 대화 모드를 켜 주세요.";
  }
    return "当前未开启聊天模式，我会按普通用药助手模式回答。您可以直接问用药、识药和服药提醒问题；如需日常聊天，请点击输入框下方、“连续语音对话”旁边的“聊天模式”按钮。";
}

/**
 * 未开启聊天模式时的普通助手回答。不会套用陪伴聊天话术，也不会生成
 * 日常聊天的延续追问。
 */
export function buildStandardAssistantResponse(
  query: string,
  profile: ElderProfile,
  locale: "zh-CN" | "en-US" | "ko-KR" = "zh-CN"
): AssistantResponse {
  const message = normalAssistantReplyFor(
    query,
    profile.name,
    locale
  );
  const identity = isAssistantIdentityQuery(query);
  return {
    message,
    riskCheck: {
      id: `standard-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      level: "low",
      title:
        locale === "en-US"
          ? "Standard Assistant Answer"
          : locale === "ko-KR"
            ? "일반 도우미 응답"
            : identity
              ? "小智身份介绍"
              : "普通助手回答",
      summary: message,
      nextStep: "",
      reasons: ["未开启聊天模式，按普通用药助手方式回答"],
      sourceIds: ["src-chat"],
      involvedMedicationIds: [],
      medicationSnapshot: [],
      createdAt: nowIso(),
      trackInRiskSummary: false
    },
    stages: [
      { id: "standard-intent", label: "识别为普通助手问题", status: "done" },
      { id: "standard-reply", label: "组织正常回答", status: "done" }
    ],
    mode: "rules",
    groundingOnly: true,
    conversationOnly: true
  };
}

function dailyReply(
  query: string,
  profile: ElderProfile,
  previousAssistantText = ""
): string {
  const normalized = normalize(query);
  const previous = normalize(previousAssistantText);
  const name = profile.name.trim();
  const greeting = name ? `${name}，` : "";

  if (isEmotionalDiscomfortQuery(query)) {
    return "听起来您现在心里有些难受，我愿意陪您慢慢说。是某件事让您烦心，还是一种说不清的压抑？如果这种痛苦已经难以承受，或出现伤害自己的念头，请马上联系家人并拨打 120。";
  }
  if (isAssistantIdentityQuery(query)) {
    if (
      /能做什么|能干什么|会做什么|能帮我做什么|能帮我干什么|有什么功能|会哪些功能/.test(
        normalized
      )
    ) {
      return `${greeting}我是小智。拍照识药、核对联合用药和服药提醒都可以问我，平时想聊聊、说说心里话也可以。您想先从哪件事说起？`;
    }
    return `${greeting}我是小智，智药有方·安心药伴的用药助手，会陪着您一起核对用药、记好提醒，也可以听您慢慢说。`;
  }
  if (
    /^(嗯|嗯嗯|哦|哦哦|好|好的|好吧|行|可以|知道了|明白了|收到)[。,.!！?？]*$/.test(
      normalized
    )
  ) {
    return `${greeting}嗯，我在听。您想到什么慢慢说就行。`;
  }
  if (isLaughterQuery(query)) {
    return "听见您笑，我也跟着高兴。遇到什么开心事啦？";
  }
  if (isPresenceCheckQuery(query)) {
    return "我在陪您聊一会儿呀。您想说什么都可以，我听着。";
  }
  if (isUncertainCasualQuery(query)) {
    return "没关系，慢慢想。您愿意的话，可以先说说现在在想什么。";
  }
  if (isCasualInterjectionQuery(query)) {
    return "我在呢，慢慢说。是不是有什么烦心事？说出来会轻松一点。";
  }
  if (/你好|您好|嗨|早上好|上午好|中午好|下午好|晚上好/.test(normalized)) {
    return `${greeting}您好，我在呢。今天想随便聊聊，还是想让我帮您看看用药问题？`;
  }
  if (/谢谢|感谢/.test(normalized)) {
    return "不客气，能帮到您就好。还有想聊的或想核对的，都可以继续说。";
  }
  if (isContextualDailyReply(query, previousAssistantText)) {
    const negative = /不太好|不好|有一点|有点/.test(normalized);
    if (previous.includes("吃饭") || previous.includes("胃口") || previous.includes("睡觉")) {
      return negative
        ? "听您说还是有些不太顺心。主要是胃口、睡眠，还是身体哪里觉得不舒服？可以只说最明显的一项。"
        : "那就好。吃饭和睡觉方面，最近有没有哪一样想让您特别留意？";
    }
    return negative
      ? "听您说不太理想，我愿意继续听。现在最让您不舒服或担心的是哪一件事？"
      : "那就好。您想接着聊家里人、今天发生的事，还是最近的身体感受？";
  }
  if (/再见|晚安/.test(normalized)) {
    return normalized.includes("晚安")
      ? "晚安，早点休息。需要我时再叫我。"
      : "好，回头见。有事随时来找我。";
  }
  if (/难过|不高兴|心情不太好|心情不好|心情很差|心情低落|烦|委屈|孤单|无聊/.test(normalized)) {
    return "听起来您今天心里不太舒服，我愿意陪您说一会儿。发生什么事了？如果不方便说，也可以只聊聊现在最想让哪件事轻松一点。";
  }
  if (/开心|高兴|不错|很好/.test(normalized)) {
    return "听到您今天心情不错，我也很高兴。是什么事情让您觉得开心？";
  }
  if (/累|困|没精神/.test(normalized)) {
    return "您今天辛苦了。先坐下来歇一会儿，喝点温水，再和我说说是身体累，还是心里也有些累？";
  }
  if (/睡不着|失眠|睡得不好|睡不安稳/.test(normalized)) {
    return "睡不好确实会让人心里发闷。您愿意说说是一直睡不着，还是半夜容易醒吗？如果连续好几天都影响白天精神，也记得让家人陪您问问医生。";
  }
  if (/以前|年轻|当年|过去|小时候/.test(normalized)) {
    return "听您说起以前的事，我很愿意听。那时候让您印象最深的是哪一段？可以慢慢讲。";
  }
  if (/今天.*(去了|看到|做了|遇到|买了|做了饭|散步|公园)/.test(normalized)) {
    return "听起来您今天经历了不少事。哪一件让您最高兴，或者最想让别人听听？";
  }
  if (/天气|下雨|今天.*太阳|太阳.*(大|晒|出来)/.test(normalized)) {
    return "我目前看不到实时天气，不能替您猜外面的情况。您可以看看手机天气，再告诉我温度和是否下雨，我可以陪您安排今天。";
  }
  if (/笑话/.test(normalized)) {
    return "给您讲个轻松的：小药盒问水杯，“你为什么总是陪着我？”水杯说，“因为你要是不按说明来，我可就真着急了。”您笑一笑，今天也别忘了按医嘱吃药。";
  }
  if (/故事|唱歌/.test(normalized)) {
    return normalized.includes("唱")
      ? "我不太会唱歌，不过可以陪您听听喜欢的音乐。您平时爱听戏曲、老歌，还是广播？"
      : "我可以陪您讲一小段生活故事，也可以听您讲过去的事。您更想听轻松的，还是想说说自己年轻时的经历？";
  }
  if (/新闻|今天怎么样/.test(normalized)) {
    return "我这边看不到实时新闻，也不能替您猜今天外面发生了什么。您可以把刚看到或听到的事告诉我，我们一起聊聊。";
  }
  if (/吃饭了吗|吃了吗/.test(normalized)) {
    return "我不用吃饭，但我很关心您吃过没有。今天胃口怎么样？";
  }
  if (
    /陪我|聊聊天|聊会儿|聊会天|聊一会儿|聊一会|说说话|唠嗑/.test(
      normalized
    )
  ) {
    return "当然可以。我们可以聊今天过得怎么样、家里的事、以前开心的事，或者您最近在担心什么。您想从哪件事说起？";
  }
  if (/电影|戏曲|听戏|戏曲|电视剧|综艺/.test(normalized)) {
    return "听戏、看电影这些事最解闷了。您最近有在听哪一出，或者有哪部戏一直想看还没看？";
  }
  if (/孩子|孙子|孙女|老伴|家人|儿女|儿子|女儿/.test(normalized)) {
    return "家里人确实很容易牵动心情。您愿意说说最近和他们相处得怎么样吗？";
  }
  if (/散步|电视|音乐|喜欢/.test(normalized)) {
    return "听起来这是您平时比较喜欢的事。您最近还会经常散步、看看电视或听听音乐吗？";
  }
  if (/吃不下|没胃口|胃口|挑食/.test(normalized)) {
    return "胃口不好的时候别勉强。您是想吃点清淡顺口的，还是担心和手头的药有关系？如果连着几天都吃不下，记得让家人陪您问问医生。";
  }
  if (/身体|精神|睡|累|乏力|没劲/.test(normalized)) {
    return "您说的这些我都记着呢。是最近才觉得这样，还是已经有一阵子了？要是越来越没精神，最好让家里人陪您去医院看看。";
  }
  const fallbacks = [
    "我在认真听。您可以再多说一点，比如今天发生了什么、您现在心里是什么感觉，或者最想让我帮您想哪件事。",
    "嗯，您接着讲，我不着急。是这件事让您心里一直惦记着，还是想找个人念叨念叨？",
    "我听着呢。您想先说说事情的经过，还是先说说您现在最在意哪一点？",
    "原来是这样。您能把心里话说出来，我挺高兴的。还有什么想让我陪您一起想的吗？"
  ];
  const hash = Array.from(normalized).reduce(
    (total, char) => (total * 31 + char.charCodeAt(0)) % 9973,
    7
  );
  return fallbacks[hash % fallbacks.length];
}

/** 日常聊天的模型回答只需要自然、简短、不越界，不套用安全问答的模板格式。 */
export function isDailyChatAnswerAcceptable(candidate: string): boolean {
  const text = candidate.trim();
  if (text.length < 2 || text.length > 600) return false;
  const headingCount = (text.match(/^#{1,4}\s+/gm) || []).length;
  const tableCount = (text.match(/\|.*\|/g) || []).length;
  if (headingCount > 0 || tableCount > 0) return false;
  if (/^(好的|收到|作为(一个)?(AI|人工智能|语言模型)|我是(一个)?(AI|人工智能|语言模型))/i.test(text)) {
    return false;
  }
  if (
    /(?:您|你|老人|阿姨|叔叔|今天|药)?[^。！？\n]{0,10}(?:按时吃了|已经吃了药|已经服药|吃过药了|没有漏服|没漏吃|忘了吃药|漏服了|还没吃药|今天没吃药)/.test(
      text
    )
  ) {
    return false;
  }
  return true;
}

export function buildDailyConversationResponse(
  query: string,
  profile: ElderProfile,
  previousAssistantText = ""
): AssistantResponse {
  const identity = isAssistantIdentityQuery(query);
  const message = dailyReply(query, profile, previousAssistantText);
  return {
    message,
    riskCheck: {
      id: `daily-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      level: "low",
      title: identity ? "小智身份介绍" : "日常聊天",
      summary: message,
      nextStep: "继续自然聊天即可。",
      reasons: ["识别为日常交流，不进行疾病或药物推断"],
      sourceIds: ["src-chat"],
      involvedMedicationIds: [],
      medicationSnapshot: [],
      createdAt: nowIso(),
      trackInRiskSummary: false
    },
    stages: [
      { id: "daily-intent", label: "理解日常话题", status: "done" },
      { id: "daily-reply", label: "组织简短自然的回复", status: "done" }
    ],
    mode: "rules",
    conversationOnly: true,
    groundingOnly: identity
  };
}
