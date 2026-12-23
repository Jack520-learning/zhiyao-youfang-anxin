import type { AppLocale } from "./i18n";

type CapabilityKey =
  | "whole"
  | "today"
  | "medications"
  | "chat"
  | "catalog"
  | "herbs"
  | "multiDrug"
  | "visitSummary"
  | "emergencyCard"
  | "profile"
  | "healthRecords"
  | "assistantMemory"
  | "emergencyContacts"
  | "familyConnection"
  | "profileEditing"
  | "answerModes"
  | "composerSkills"
  | "family"
  | "safety"
  | "reminders"
  | "admin"
  | "evaluation"
  | "impact"
  | "voice"
  | "photo"
  | "photoSupplement"
  | "settings"
  | "navigation"
  | "familyMessage"
  | "chatMode"
  | "history"
  | "operations";

function compact(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’（）()]/g, "");
}

function latinCompact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function greeting(profileName: string, locale: AppLocale): string {
  const name = profileName.trim();
  if (locale === "en-US") return "Hello. ";
  if (locale === "ko-KR") return "안녕하세요. ";
  return name ? `${name}，` : "";
}

function asksForFeatures(
  text: string,
  normalized: string,
  english: string
): boolean {
  return (
    /(有什么功能|有哪些功能|能做什么|能干什么|会做什么|怎么|怎样|如何|有什么用|有什么用途|有什么区别|什么意思|是什么|在哪|功能)/.test(
      normalized
    ) ||
    /(function|feature|what can|what does|what is|how (?:do|can|to)|difference|where)/.test(
      text
    ) ||
    /(기능|무엇|뭐|어떻게|차이|어디|무슨)/.test(normalized) ||
    /(whatcan|whatdoes|function|howto|difference|whereis)/.test(
      english
    )
  );
}

function includesAny(value: string, needles: string[]): boolean {
  return needles.some((needle) => value.includes(needle));
}

function pageKeyFor(
  normalized: string,
  english: string
): CapabilityKey | undefined {
  const pairs: Array<[CapabilityKey, string[], string[]]> = [
    [
      "today",
      ["今日页面", "今天页面", "首页", "今日功能"],
      ["todaypage", "homepage", "todayspage", "todaytab"]
    ],
    [
      "medications",
      ["用药页面", "用药清单", "药品详情", "用药详情", "添加用药", "加药页面", "用药有什么"],
      ["medicationpage", "medicinespage", "medicationlist", "medicinelist", "addmedicine", "medicationdetail"]
    ],
    [
      "chat",
      ["问药识药页面", "问药识药功能", "问药识药这页", "问药页面", "聊天页面", "小智页面"],
      ["askmedicinepage", "medicinequestionpage", "chatpage", "xiaozhipage"]
    ],
    [
      "catalog",
      ["药品百科", "药品目录", "查药页面"],
      ["drugcatalog", "medicineencyclopedia", "drugencyclopedia"]
    ],
    [
      "herbs",
      ["中药材页面", "识中药材", "中药页面", "中药材有什么"],
      ["herbspage", "chineseherbs", "herbpage"]
    ],
    [
      "multiDrug",
      ["多药对账", "用药对账"],
      ["multidrug", "medicationreconciliation", "druginteractioncheck"]
    ],
    [
      "visitSummary",
      ["复诊摘要"],
      ["visitsummary", "appointmentsummary"]
    ],
    [
      "emergencyCard",
      ["个人用药急救卡", "急救卡"],
      ["emergencycard", "medicationemergencycard"]
    ],
    [
      "healthRecords",
      ["我的健康记录", "健康记录", "服药记录", "用药记录", "漏服记录", "不适记录", "用药变更记录"],
      ["healthrecords", "medicationrecords", "doserecords"]
    ],
    [
      "assistantMemory",
      ["小智长期记忆", "长期记忆", "小智记忆", "记忆管理"],
      ["longtermmemory", "assistantmemory", "memorymanagement"]
    ],
    [
      "emergencyContacts",
      ["紧急联系人", "求助联系人"],
      ["emergencycontacts", "helpcontacts"]
    ],
    [
      "familyConnection",
      ["家庭连接码", "连接家人", "家庭连接", "家庭码"],
      ["familycode", "familyconnection", "connectioncode"]
    ],
    [
      "profile",
      ["我的页面", "个人中心", "设置页面", "健康资料", "健康档案"],
      ["profilepage", "settingspage", "healthprofile", "myprofile"]
    ],
    [
      "safety",
      ["安全风险页面", "风险页面", "安全核对页面"],
      ["safetypage", "riskpage", "safetyreview"]
    ],
    [
      "reminders",
      ["提醒页面", "漏服原因页面", "未服药页面"],
      ["reminderpage", "misseddosepage", "doseconfirmationpage"]
    ],
    [
      "family",
      ["家属端", "家属页面"],
      ["familypage", "familyportal", "familyview"]
    ],
    [
      "admin",
      ["后台管理端", "后台页面", "管理端", "后台管理"],
      ["adminpage", "adminportal", "managementpage"]
    ],
    [
      "evaluation",
      ["质量评估", "安全评估", "知识复核"],
      ["evaluationpage", "qualityevaluation", "safetyevaluation"]
    ],
    [
      "impact",
      ["效果评估", "社会价值", "项目影响"],
      ["impactpage", "impactevaluation", "outcomeevaluation"]
    ]
  ];
  for (const [key, chinese, latin] of pairs) {
    if (
      includesAny(normalized, chinese) ||
      includesAny(english, latin)
    ) {
      return key;
    }
  }

  const koreanPairs: Array<[CapabilityKey, string[]]> = [
    ["today", ["오늘페이지", "홈페이지", "오늘기능"]],
    ["medications", ["복약페이지", "약목록", "복약목록", "약추가", "약상세"]],
    ["chat", ["문의페이지", "채팅페이지", "약문의", "샤오즈페이지"]],
    ["catalog", ["약백과", "약사전", "약백과사전"]],
    ["herbs", ["중약재", "한약재", "약초페이지"]],
    ["multiDrug", ["다약대조", "약대조", "병용확인"]],
    ["visitSummary", ["진료요약", "복진요약"]],
    ["emergencyCard", ["응급카드", "복약응급카드"]],
    ["healthRecords", ["복약기록", "건강기록", "미복용기록", "불편기록"]],
    ["assistantMemory", ["장기기억", "기억관리"]],
    ["emergencyContacts", ["긴급연락처", "도움연락처"]],
    ["familyConnection", ["가족연결", "가족코드", "연결코드"]],
    ["profile", ["내정보", "설정페이지", "건강정보", "건강기록"]],
    ["family", ["가족페이지", "가족화면"]],
    ["safety", ["안전페이지", "위험페이지"]],
    ["reminders", ["알림페이지", "미복용사유"]],
    ["admin", ["관리자페이지", "백오피스", "관리페이지"]],
    ["evaluation", ["품질평가", "안전평가"]],
    ["impact", ["효과평가", "영향평가"]]
  ];
  for (const [key, needles] of koreanPairs) {
    if (includesAny(normalized, needles)) return key;
  }
  return undefined;
}

const COPY: Record<
  CapabilityKey,
  Record<AppLocale, string>
> = {
  whole: {
    "zh-CN": `整个“智药有方·安心药伴”网页包括：
1. 今日：查看下一次用药，确认已吃、稍后提醒或未服用，查看全天安排和记录漏服原因，查看近 7 天按时服药概况、记录服药后不舒服，搜索药品、听今日用药，并查看家庭消息与家人回应。
2. 用药：拍照或手动加药，修改药名、剂量、时间和提醒，更新余量，查看拍照原图、药品详情，以及主动风险趋势和余药提醒。
3. 问药识药：文字、语音、方言、连续对话、聊天模式、拍照识药、药品查询、中药材查询、页面语音操作和长期记忆。
4. 药品与风险：查用法、副作用、禁忌、相互作用、重复成分以及中西药合用风险。
5. 健康与求助：健康资料、病例拍照识别、复诊摘要、个人急救卡、紧急联系人、紧急求助和拨号。
6. 我的：字号、高对比、点读、朗读音色、吃药提醒、长期记忆、家人共享、家庭连接码、健康资料，以及服药/漏服、不适和用药变更记录。
7. 家属端与后台：家属查看用药动态、提醒、回复、授权和多药对账，并在安全风险页查看主动风险趋势；后台管理账号、问题反馈、操作审计、安全质量与效果评估。`,
    "en-US": `The Zhiyao Youfang · Anxin Yaopan website includes:
1. Today: check the next dose, confirm taken, remind later, mark not taken, record missed-dose reasons, view the daily schedule and seven-day adherence summary, record discomfort after taking medicine, search medicines, hear the daily medication summary, and read family messages and replies.
2. Medications: add a medicine by photo or manually, edit its name, dose, time and reminder, update remaining supply, and view the original photo, details, proactive risk trends and refill alerts.
3. Ask & Identify: text, voice, dialects, continuous voice, chat mode, photo identification, medicine lookup, Chinese herb lookup, voice page control and long-term memory.
4. Drug and risk information: uses, side effects, contraindications, interactions, duplicate ingredients and herb-drug risks.
5. Health and help: Health Profile, photographed medical-record recognition, visit summary, emergency medication card, emergency contacts and emergency help.
6. Profile: text size, high contrast, tap-to-read, read-aloud voice, medication reminders, long-term memory, family sharing, connection code, Health Profile, and medication-taking, missed-dose, discomfort and medication-change records.
7. Family and admin: family members view medication activity, alerts, replies, permissions and multi-drug review, and view proactive risk trends on the Safety and Risk page; administrators manage accounts, feedback, audit logs, safety quality and impact evaluation.`,
    "ko-KR": `지야오유팡·안심약반 웹사이트에는 다음 기능이 있습니다.
1. 오늘: 다음 복약 확인, 복용 완료·나중에 알림·미복용 기록, 미복용 사유 기록, 하루 일정과 최근 7일 복약 현황, 복용 후 불편 기록, 약 검색, 오늘 복약 듣기, 가족 메시지와 답장 확인.
2. 복약: 사진 또는 직접 약 추가, 약 이름·용량·시간·알림 수정, 남은 약 업데이트, 원본 사진·약 상세·선제 위험 추세·남은 약 알림 확인.
3. 약 문의·식별: 문자, 음성, 방언, 연속 음성 대화, 대화 모드, 사진 약 인식, 약 조회, 중약재 조회, 음성 페이지 조작, 장기 기억.
4. 약과 위험: 용법, 부작용, 금기, 상호작용, 중복 성분, 한약·양약 병용 위험 확인.
5. 건강과 도움: 건강 정보, 병력·검사지 사진 인식, 진료 요약, 개인 복약 응급 카드, 긴급 연락처, 긴급 도움과 전화.
6. 내 정보: 글자 크기, 고대비, 탭 읽기, 읽어주기 음성, 복약 알림, 장기 기억, 가족 공유, 가족 연결 코드, 건강 정보, 복약·미복용·불편·약 변경 기록.
7. 가족·관리자: 가족은 복약 동향, 알림, 답장, 권한과 다약 대조를 확인하고 안전·위험 페이지에서 선제 위험 추세를 보며, 관리자는 계정, 의견, 감사 기록, 안전 품질과 효과 평가를 관리합니다.`
  },
  today: {
    "zh-CN": "今日页面用来处理当天的吃药安排：查看下一次该吃什么，点“已经吃啦”“等会儿提醒”或“没有服用”，查看全天时间表、近 7 天按时服药概况并记录服药后不舒服；详细记录在“我的”页查看。还能听今日用药，并查看家庭消息和家人回应。",
    "en-US": "The Today page handles today's medication tasks: check the next dose, confirm taken, remind later or mark not taken, view the full schedule and seven-day adherence summary, and record discomfort after taking medicine. Detailed records remain on Profile. You can also hear the daily summary and read family messages and replies.",
    "ko-KR": "오늘 페이지에서는 다음 복약을 확인하고 복용 완료, 나중에 알림, 미복용을 기록할 수 있습니다. 하루 일정과 최근 7일 복약 현황을 보고 복용 후 불편을 기록하며, 자세한 기록은 ‘내 정보’에서 확인합니다. 오늘 복약 듣기와 가족 메시지·답장 확인도 지원합니다."
  },
  medications: {
    "zh-CN": "用药页面可以拍照或手动加药，管理正在吃、已停用和待核对的药。进入药品详情后可以修改剂量和时间、开关提醒、更新余量、查看拍照原图和服药记录，并重新做安全核查。页面还会显示主动风险趋势和余药提醒。",
    "en-US": "The Medications page lets you add medicine by photo or manually and manage active, stopped and pending-review medicines. Details let you edit dose and times, switch reminders on or off, update supply, view the original photo and dose history, and run a new safety check. The page also shows proactive risk trends and refill alerts.",
    "ko-KR": "복약 페이지에서는 사진이나 직접 입력으로 약을 추가하고 복용 중, 중단, 확인 대기 약을 관리합니다. 약 상세에서 용량과 시간을 수정하고 알림을 켜거나 끄며 남은 약을 업데이트하고 원본 사진과 복약 기록을 확인하며 안전 확인을 다시 실행할 수 있습니다. 페이지에는 선제 위험 추세와 남은 약 알림도 표시됩니다."
  },
  chat: {
    "zh-CN": "问药识药页面可以打字、按住独立麦克风说话；旁边的单个按钮可在“转文字/不转文字”之间切换，当前方言在页面顶部查看和切换，也可以在对话中说“切换到四川话”或“用普通话回答”。开始语音时会显示当前方式提示，切换方式后会朗读确认。页面还能拍照识药、查询药品和中药材、回答用法、副作用和能否一起用；输入框下方有连续语音对话和聊天模式；左侧能新建、改名、移动、分组和删除对话。还能让我调设置、打开页面、拍照加药、打开求助并使用长期记忆。",
    "en-US": "The Ask & Identify page supports typing and hold-to-talk with a standalone microphone. A single nearby button switches between transcription and voice-only mode, while the current dialect is shown and changed at the top of the page. You can also say “switch to Sichuanese” or “answer in Mandarin”. A prompt shows the active voice mode while listening, and switching modes is read aloud. The page also supports medicine photos, medicine and herb lookup, dosage, side effects and interaction questions, continuous voice and chat mode below the input box, conversation creation, renaming, moving, grouping and deletion, settings and page operations, long-term memory, and emergency help.",
    "ko-KR": "약 문의·식별 페이지에서는 입력과 독립된 마이크 버튼을 길게 눌러 말할 수 있습니다. 옆의 단일 버튼으로 ‘텍스트 변환/텍스트 변환 없음’을 바꾸며, 현재 방언은 페이지 상단에서 확인하고 변경합니다. ‘쓰촨어로 바꿔’, ‘표준 중국어로 대답해’라고 말할 수도 있습니다. 음성 입력 중에는 현재 방식이 안내되고 방식을 바꾸면 읽어줍니다. 약 사진 인식, 약·중약재 조회, 용법·부작용·병용 질문, 입력란 아래의 연속 음성과 대화 모드, 대화 생성·이름 변경·이동·그룹·삭제, 설정 변경, 장기 기억과 긴급 도움도 지원합니다."
  },
  catalog: {
    "zh-CN": "药品百科页面可以按药名或通用名查询药品，了解用法用量、适用情况、副作用、禁忌、注意事项、储存要求以及和食物、酒精、其他药物的相互作用。",
    "en-US": "The Drug Catalog lets you search by brand or generic name and review dosage, uses, side effects, contraindications, precautions, storage and interactions with food, alcohol and other medicines.",
    "ko-KR": "약 백과에서는 약 이름이나 일반명으로 검색해 용법·용량, 적응증, 부작용, 금기, 주의사항, 보관 방법, 음식·술·다른 약과의 상호작용을 확인할 수 있습니다."
  },
  herbs: {
    "zh-CN": "中药材页面可以按名称查看中药材的性味、传统功用、用法和安全注意，并提示与当前西药、其他中药或保健品合用的风险。",
    "en-US": "The Chinese Herbs page lets you review nature and taste, traditional uses, preparation and safety cautions, including risks when combined with Western medicines, other herbs or supplements.",
    "ko-KR": "중약재 페이지에서는 성미, 전통 효능, 용법, 안전 주의를 확인하고 양약, 다른 한약재, 건강보조식품과 함께 사용할 때의 위험을 볼 수 있습니다."
  },
  multiDrug: {
    "zh-CN": "多药对账是家属端功能，用来集中核对处方药、非处方药、中药材和保健品。老人端不显示这个功能入口和对应对话分组；老人端仍可在问药识药中询问当前用药的相互作用，我会给出安全核查。",
    "en-US": "Multi-drug review is a family-portal feature for checking prescription medicines, OTC products, Chinese herbs and supplements together. It is not shown in the older-adult portal or its conversation groups; the older adult can still ask about interactions in Ask & Identify and receive a safety check.",
    "ko-KR": "다약 대조는 가족 화면에서 처방약, 일반약, 중약재, 건강보조식품을 함께 확인하는 기능입니다. 어르신 화면과 대화 그룹에는 표시되지 않으며, 어르신은 약 문의·식별에서 현재 복용약의 상호작용을 물어 안전 확인을 받을 수 있습니다."
  },
  visitSummary: {
    "zh-CN": "复诊摘要页面汇总健康资料、当前用药、近七天按时率、漏服原因、近期换药记录和服药后不适，可以打印或保存为 PDF 给医生看。",
    "en-US": "The Visit Summary combines Health Profile data, current medicines, seven-day adherence, missed-dose reasons, recent medication changes and post-dose discomfort. It can be printed or saved as a PDF for the doctor.",
    "ko-KR": "진료 요약은 건강 정보, 현재 복약, 최근 7일 복약률, 미복용 사유, 최근 약 변경, 복용 후 불편을 정리하며 인쇄하거나 PDF로 저장해 의사에게 보여줄 수 있습니다."
  },
  emergencyCard: {
    "zh-CN": "个人用药急救卡汇总正在使用的药物、过敏史、主要慢性病、紧急联系人和需要特别注意的药，可以打印后放进钱包或贴在家里。",
    "en-US": "The Personal Medication Emergency Card summarizes current medicines, allergies, major conditions, emergency contacts and medicines needing special attention. It can be printed for a wallet or home.",
    "ko-KR": "개인 복약 응급 카드는 현재 약, 알레르기, 주요 만성질환, 긴급 연락처, 특별히 주의할 약을 정리하며 인쇄해 지갑이나 집에 둘 수 있습니다."
  },
  profile: {
    "zh-CN": "“我的”页面可以查看当前方言并手动切换，还可以调整字号、高对比、点读、自动朗读、音色和吃药提醒；查看或修改健康资料、长期记忆、家庭连接码、共享授权和紧急联系人。健康资料中支持拍照识别病例，并集中显示服药、漏服、不适和用药变更记录。",
    "en-US": "The Profile page shows the current dialect and lets you change it manually, and controls text size, high contrast, tap-to-read, automatic speech, voice and medication reminders. It also shows Health Profile, long-term memory, family connection code, sharing permissions and emergency contacts. Health Profile supports photographed medical-record recognition, and medication-taking, missed-dose, discomfort and medication-change records are collected here.",
    "ko-KR": "내 정보 페이지에서는 글자 크기, 고대비, 탭 읽기, 자동 읽어주기, 음성, 복약 알림을 조정하고 건강 정보, 장기 기억, 가족 연결 코드, 공유 권한, 긴급 연락처를 확인·수정할 수 있습니다. 건강 정보에서 병력·검사지 사진 인식을 지원하며 복약, 미복용, 불편과 약 변경 기록도 모아서 표시합니다."
  },
  healthRecords: {
    "zh-CN": "我的健康记录在“我的”页面下方，集中显示服药、漏服、不适和用药变更记录。您可以直接说“打开我的健康记录”，我会带您过去。",
    "en-US": "My Health Records is near the bottom of the Profile page. It collects medication-taking, missed-dose, discomfort and medication-change records. Say “open My Health Records” and I will take you there.",
    "ko-KR": "내 건강 기록은 ‘내 정보’ 페이지 아래쪽에 있으며 복약, 미복용, 불편, 약 변경 기록을 모아 보여줍니다. ‘내 건강 기록 열어 줘’라고 말하면 바로 이동합니다."
  },
  assistantMemory: {
    "zh-CN": "小智长期记忆在“我的”页面中，可以查看、添加、修改或删除称呼、喜好和日常习惯。您可以直接说“打开小智长期记忆”。",
    "en-US": "Xiaozhi's Long-term Memory is on the Profile page, where you can view, add, edit or delete names, preferences and daily habits. Say “open Xiaozhi's Long-term Memory” to go there.",
    "ko-KR": "샤오즈의 장기 기억은 ‘내 정보’ 페이지에서 호칭, 선호와 생활 습관을 확인·추가·수정·삭제할 수 있습니다. ‘장기 기억 열어 줘’라고 말하면 이동합니다."
  },
  emergencyContacts: {
    "zh-CN": "紧急联系人在“我的”页面的“连接家人”区域里，点联系人姓名可直接打开电话拨号。修改联系人需由家属端完成；您也可以直接说“打开紧急联系人”。",
    "en-US": "Emergency Contacts are in Connecting Family on the Profile page. Tap a contact's name to open the phone dialer. Family members edit contacts; you can also say “open Emergency Contacts”.",
    "ko-KR": "긴급 연락처는 ‘내 정보’ 페이지의 ‘가족 연결’ 영역에 있습니다. 연락처 이름을 누르면 전화 걸기 화면이 열립니다. 수정은 가족 화면에서 하며, ‘긴급 연락처 열어 줘’라고 말해도 됩니다."
  },
  familyConnection: {
    "zh-CN": "家庭连接码在“我的”页面的“连接家人”区域里，可以查看并复制给另一个端使用。您可以直接说“打开家庭连接码”。",
    "en-US": "The family connection code is in Connecting Family on the Profile page. You can view it and copy it for another family device. Say “open my family connection code” to go there.",
    "ko-KR": "가족 연결 코드는 ‘내 정보’ 페이지의 ‘가족 연결’ 영역에서 확인하고 복사할 수 있습니다. ‘가족 연결 코드 열어 줘’라고 말하면 이동합니다."
  },
  profileEditing: {
    "zh-CN": "修改用药信息分两种情况：改某种药的剂量、服用时间、提醒或余量，请点左侧“用药”，打开对应药物后修改；改疾病、过敏史、身高体重、肝肾功能等健康资料，请点左侧“我的”，进入“我的健康资料”后点“编辑健康资料”。也可以直接说“把某某药改成……”或“打开健康资料”，我会按要求协助。",
    "en-US": "There are two places to update medication information. To change a medicine's dose, time, reminder or remaining supply, open Medications in the left menu and select that medicine. To change conditions, allergies, height, weight, kidney or liver information, open Profile and then Health Profile, and choose Edit Health Profile. You can also say “change the dose of this medicine to…” or “open Health Profile”.",
    "ko-KR": "복약 정보 수정은 두 가지로 나뉩니다. 특정 약의 용량·복용 시간·알림·남은 양은 왼쪽 ‘복약’에서 해당 약을 열어 수정하세요. 질환·알레르기·키·체중·신장·간 기능 정보는 왼쪽 ‘내 정보’에서 ‘내 건강 정보’를 열고 ‘건강 정보 편집’을 누르세요. ‘이 약의 용량을 바꿔’ 또는 ‘건강 정보 열어 줘’라고 말해도 됩니다."
  },
  answerModes: {
    "zh-CN": "回答方式在输入框右下方“智能问药”菜单的“回答方式”里。安全问药给风险边界和立即行动，快速回答给简短结论，详细解释给原因、管理和求助条件。您也可以直接说“换成快速回答”或“用详细解释回答”，我会帮您切换。",
    "en-US": "Answer styles are under Answer Style in the Smart Medicine menu at the lower right of the input box. Safety Answer gives risk limits and immediate steps, Quick Answer gives a short conclusion, and Detailed Explanation covers causes, management and when to seek help. You can also say “use Quick Answer” or “switch to Detailed Explanation” and I will switch it for you.",
    "ko-KR": "답변 방식은 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴의 ‘답변 방식’에 있습니다. 안전 상담은 위험 경계와 즉시 행동을, 빠른 답변은 짧은 결론을, 상세 설명은 원인·관리·도움을 받아야 할 조건을 알려줍니다. ‘빠른 답변으로 바꿔’라고 말해도 전환해 드립니다."
  },
  composerSkills: {
    "zh-CN": "“智能问药”“药品百科”“识中药材”在输入框右下方的“智能问药”菜单里。查中药选“识中药材”，输入药材名或别名后发送；拍药材用输入框旁边的相机。查药的用法、禁忌和相互作用可选“药品百科”。也可以直接说“用识中药材模式回答”或“切换到药品百科技能”，我会帮您切换。",
    "en-US": "Smart Medicine, Medicine Catalog and Identify Herbs are in the Smart Medicine menu at the lower right of the input box. To look up a Chinese herb, choose Identify Herbs and send its name or alias; use the camera beside the input box to identify a photo. Choose Medicine Catalog for dosage, contraindications and interactions. You can also say “answer with Identify Herbs” or “switch to the Medicine Catalog skill” and I will switch it for you.",
    "ko-KR": "‘스마트 약 문의’, ‘약 백과’, ‘중약재 식별’은 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴에 있습니다. 중약재는 ‘중약재 식별’을 골라 약재 이름이나 별칭을 입력해 보내고, 사진으로 찾으려면 입력란 옆 카메라를 사용하세요. 용법·금기·상호작용은 ‘약 백과’에서 확인하세요. ‘중약재 식별 모드로 대답해’라고 말해도 전환해 드립니다."
  },
  family: {
    "zh-CN": "家属端可以查看老人今日服药动态、漏服和高风险提醒、身体不适与求助，接收复诊摘要，填写回复和处理结果，并管理用药、共享范围、紧急联系人和家属授权。",
    "en-US": "The Family Portal shows today's medication activity, missed-dose and high-risk alerts, discomfort and help requests, and visit summaries. Family members can reply, record handling results, and manage medicines, sharing scope, emergency contacts and permissions.",
    "ko-KR": "가족 페이지에서는 오늘 복약 동향, 미복용·고위험 알림, 불편과 도움 요청, 진료 요약을 확인합니다. 가족은 답장과 처리 결과를 기록하고 복약, 공유 범위, 긴급 연락처, 가족 권한을 관리할 수 있습니다."
  },
  safety: {
    "zh-CN": "安全风险页面是家属端功能，在左侧“风险”里，集中显示主动风险趋势和需要家属核实的高风险用药、风险说明、核查依据和处置进度。老人端不显示这个入口。",
    "en-US": "Safety & Risk is a family-portal page in the left menu under Risk. It shows proactive risk trends and high-risk medication checks that need family review, including reasons, evidence and handling status. It is not shown in the older-adult portal.",
    "ko-KR": "안전·위험 페이지는 가족 화면의 왼쪽 ‘위험’ 메뉴에 있으며 선제 위험 추세와 가족이 확인해야 할 고위험 복약 점검, 사유, 근거, 처리 상태를 보여줍니다. 어르신 화면에는 이 메뉴가 없습니다."
  },
  reminders: {
    "zh-CN": "提醒页面用于确认某一次具体用药：可以选择已经服用、稍后提醒或没有服用，并记录忘记、药吃完、不适、医生要求暂停等原因。",
    "en-US": "The Reminder page confirms one specific dose: mark it taken, remind later or not taken, and record reasons such as forgetting, running out, discomfort or a clinician's instruction to pause.",
    "ko-KR": "알림 페이지에서는 특정 복약을 복용 완료, 나중에 알림, 미복용으로 확인하고 잊음, 약 소진, 불편, 의사가 중단하도록 한 경우 등의 사유를 기록합니다."
  },
  admin: {
    "zh-CN": "后台管理端可以查看网站内容与运行状态、安全提醒、管理员审计和问题反馈，管理后台账号，并进入质量评估与效果评估页面。",
    "en-US": "The Admin Portal shows site content and runtime status, safety alerts, administrator audit logs and user feedback. It manages admin accounts and provides access to quality and impact evaluation.",
    "ko-KR": "관리자 페이지에서는 사이트 내용과 운영 상태, 안전 알림, 관리자 감사 기록, 사용자 의견을 확인합니다. 관리자 계정을 관리하고 품질 평가와 효과 평가로 이동할 수 있습니다."
  },
  evaluation: {
    "zh-CN": "质量评估页面用于查看固定安全场景回归结果、模型对照实验、老人首次任务测试和知识库专业复核队列，帮助发现规则或回答中的问题。",
    "en-US": "The Quality Evaluation page shows fixed safety-scenario regression results, model comparisons, older-adult first-task tests and the professional knowledge-review queue so rule or answer problems can be found.",
    "ko-KR": "품질 평가 페이지에서는 고정 안전 시나리오 회귀 결과, 모델 비교 실험, 어르신 첫 과제 테스트, 지식 검토 대기열을 확인해 규칙이나 답변 문제를 찾습니다."
  },
  impact: {
    "zh-CN": "效果评估页面说明项目解决的真实问题、解决方式、评估指标、服务模式和适用边界，用于判断实际价值而不夸大效果。",
    "en-US": "The Impact Evaluation page explains the real problems addressed, solutions, evaluation measures, service model and limits so practical value can be reviewed without exaggeration.",
    "ko-KR": "효과 평가 페이지에서는 해결한 실제 문제, 해결 방식, 평가 지표, 서비스 모델, 적용 한계를 설명해 실제 가치를 과장 없이 검토합니다."
  },
  voice: {
    "zh-CN": "输入框下方有独立圆形麦克风，旁边的单个按钮用来在“转文字”和“不转文字”之间循环切换。“转文字”会把话变成文字放进输入框；“不转文字”会按您说的方言直接回答并朗读。开始语音时会出现当前方式提示，切换方式后也会朗读确认。当前方言放在页面顶部切换；“连续语音对话”用于长时间连续说话，停顿约 3 秒会自动发送。",
    "en-US": "Below the input box is a standalone round microphone. A separate single button toggles between “Transcribe” and “Voice only”. Transcribe puts speech into the text field; Voice only answers and reads back in the spoken dialect. A prompt appears when voice input starts, and switching modes is read aloud. The current dialect is changed at the top of the page. Continuous Voice Chat keeps listening and sends after about three seconds of silence.",
    "ko-KR": "입력란 아래에는 독립된 둥근 마이크가 있고, 옆의 단일 버튼으로 ‘텍스트 변환’과 ‘텍스트 변환 없음’을 전환합니다. ‘텍스트 변환’은 말한 내용을 입력란에 넣고, ‘텍스트 변환 없음’은 말한 방언으로 바로 답하고 읽어줍니다. 음성 입력을 시작하면 현재 방식이 표시되고 방식을 바꾸면 읽어줍니다. 현재 방언은 페이지 상단에서 바꿉니다. ‘연속 음성 대화’는 계속 듣다가 약 3초 조용하면 자동 전송합니다."
  },
  photo: {
    "zh-CN": "点输入框旁的相机就能拍照识药。想加药时直接说“拍照加药”，我会先问您是否确认，再打开拍照加药页面；看不清药盒时，可以在核对页补拍说明书。",
    "en-US": "Tap the camera beside the input box to identify a medicine photo. Say “add medication by photo” to start adding a medicine after confirmation. If the box is unclear, add a photo of the leaflet on the review page.",
    "ko-KR": "입력란 옆 카메라를 누르면 약 사진을 인식합니다. ‘사진으로 약 추가’라고 말하면 확인 후 촬영·추가 화면을 엽니다. 상자가 흐리면 확인 화면에서 설명서 사진을 추가할 수 있습니다."
  },
  photoSupplement: {
    "zh-CN": "如果这是刚拍完照片的结果，先点结果下方的“去核对并加入用药”，进入这味药的核对页；如果已经在核对页，就找到“拍说明书补充”或“看不清剂量时，拍照添加说明书”。把说明书翻到有药名、规格和“用法用量”的那一段，整段拍清楚、不要反光，也可以点“从相册添加佐证”选一张清晰照片。照片只会合并到当前药物，药名不一致时不会自动覆盖；合并后请再核对每次剂量、每日次数和服用时间，确认无误再保存。还是看不清就重新补拍，或按医生处方、批准说明书手动填写，先别猜剂量。",
    "en-US": "If you have just scanned a photo, tap “Review and Add Medicine” below the result to open this medicine's review page. If you are already on that page, choose “Add Label Photo” or “Photograph the label to confirm the dose”. Turn the label to the section showing the medicine name, strength and Directions for Use, and photograph the whole section clearly without glare. You can also choose “Add Evidence from Album”. The photo is merged only into the current medicine and will not overwrite it when the name differs. Check the dose per time, times per day and timing before saving. If it is still unclear, retake it or enter the dose from the prescription; do not guess.",
    "ko-KR": "방금 사진을 촬영한 결과라면 결과 아래의 ‘검토 후 복약에 추가’를 눌러 이 약의 확인 화면으로 들어가세요. 이미 확인 화면에 있다면 ‘설명서 사진 추가’ 또는 ‘용량이 보이지 않으면 설명서 촬영’을 찾으세요. 설명서에서 약 이름, 규격, ‘용법·용량’이 적힌 부분을 빛 반사 없이 전체가 선명하게 찍고, ‘앨범에서 보충 자료 추가’로 선명한 사진을 고를 수도 있습니다. 사진은 현재 약에만 합쳐지며 약 이름이 다르면 자동으로 덮어쓰지 않습니다. 합친 뒤 1회 용량, 하루 횟수, 복용 시간을 다시 확인하고 저장하세요. 여전히 보이지 않으면 다시 촬영하거나 처방전·승인된 설명서를 보고 직접 입력하고 용량을 추측하지 마세요."
  },
  settings: {
    "zh-CN": "字号、高对比、点读、自动朗读、音色和吃药提醒都在“我的”页面里调整；当前方言显示在问药识药页面顶部，也能在“我的”里切换。您也可以直接说“把字体调大”“开启高对比”“关闭自动朗读”或“切换到四川话”，我会按您的意思调整。",
    "en-US": "Text size, high contrast, tap-to-read, automatic speech, voice and medication reminders are all adjusted on the Profile page. The current dialect is shown at the top of the Ask & Identify page and can also be changed on Profile. You can also say “make the text larger”, “turn on high contrast”, “turn off automatic speech” or “switch to Sichuanese”.",
    "ko-KR": "글자 크기, 고대비, 탭 읽기, 자동 읽기, 음성과 복약 알림은 모두 ‘내 정보’ 페이지에서 조정합니다. 현재 방언은 약 문의·식별 페이지 상단에 표시되며 ‘내 정보’에서도 바꿀 수 있습니다. ‘글씨를 크게 해 줘’, ‘고대비 켜 줘’, ‘자동 읽기 끄기’, ‘쓰촨어로 바꿔’처럼 직접 말해도 됩니다."
  },
  navigation: {
    "zh-CN": "页面入口在左侧菜单里。老人端有“今日”“用药”“问药识药”和“我的”；家属端有“概览”“风险”“用药”和“授权”。也可以在问药识药里直接说“打开今日”“打开用药清单”“打开复诊摘要”“打开我的健康记录”“打开长期记忆”“打开紧急联系人”“打开家庭连接码”或“打开求助页面”，我会带您过去。",
    "en-US": "Page entrances are in the left menu. The older-adult portal has Today, Medications, Ask & Identify and Profile; the family portal has Overview, Risk, Medications and Permissions. In Ask & Identify you can also say “open Today”, “open my medication list”, “open the visit summary”, “open My Health Records”, “open Long-term Memory”, “open Emergency Contacts”, “open my family connection code” or “open emergency help”.",
    "ko-KR": "페이지 입구는 왼쪽 메뉴에 있습니다. 어르신 화면에는 ‘오늘’, ‘복약’, ‘약 문의·식별’, ‘내 정보’가 있고 가족 화면에는 ‘개요’, ‘위험’, ‘복약’, ‘권한’이 있습니다. 약 문의·식별에서 ‘오늘 열어 줘’, ‘내 건강 기록 열어 줘’, ‘긴급 연락처 열어 줘’처럼 직접 말해도 이동합니다."
  },
  familyMessage: {
    "zh-CN": "在问药识药里可以直接说完整的话，例如“给女儿发消息，说我下午去复诊”“让女儿给我回电话”或“请儿子帮我开药”。发送前我会先复述并请您确认，确认后才会发出；需要先在“我的”页面的紧急联系人里保存这位家人。",
    "en-US": "In Ask & Identify, say the full request, for example “send my daughter a message saying I will visit the doctor this afternoon”, “ask my daughter to call me back” or “ask my son to help collect my medicine”. I will repeat it and ask for confirmation before sending. Save that family member in Emergency Contacts on the Profile page first.",
    "ko-KR": "약 문의·식별에서 ‘딸에게 오후에 진료 간다고 메시지 보내 줘’, ‘딸이 나에게 전화하게 해 줘’, ‘아들이 약을 받아 오게 해 줘’처럼 전체 문장으로 말하세요. 보내기 전에 다시 읽고 확인을 받은 뒤에만 전송합니다. 먼저 ‘내 정보’의 긴급 연락처에 해당 가족을 저장해야 합니다."
  },
  chatMode: {
    "zh-CN": "“聊天模式”在输入框下方的操作栏，和“连续语音对话”放在一起。开启后会像陪您说话一样回答；关闭后仍然可以正常问药和查用药安全。",
    "en-US": "Chat Mode is in the action bar below the input box, together with Continuous Voice Chat. It gives warmer conversational replies. When off, medication questions and safety checks still work normally.",
    "ko-KR": "‘대화 모드’는 입력란 아래 작업 표시줄에서 ‘연속 음성 대화’와 함께 있습니다. 켜면 더 따뜻한 대화 방식으로 답하고 꺼도 약 질문과 안전 확인은 정상적으로 사용할 수 있습니다."
  },
  history: {
    "zh-CN": "左侧的对话可以单击打开、双击名称修改名称、长按拖动位置；点加号新建对话，垃圾桶删除，也可以新建、收起或删除分组。",
    "en-US": "On the left, click a conversation to open it, double-click its name to rename it, or long-press and drag it. Use plus to create a conversation, the trash button to delete it, and create, collapse or delete groups.",
    "ko-KR": "왼쪽에서 대화를 클릭해 열고 이름을 두 번 클릭해 바꾸며 길게 눌러 이동할 수 있습니다. 더하기로 새 대화를 만들고 휴지통으로 삭제하며 그룹 생성, 접기, 삭제도 할 수 있습니다."
  },
  operations: {
    "zh-CN": "您可以直接说“把字体调大”“切换到四川话”“用普通话回答”“开启高对比”“打开用药清单”“拍照加药”或“打开求助页面”。会改用药记录的操作，我会先再确认一次；没做到的事也不会说已经完成。",
    "en-US": "You can say “make the text larger”, “switch to Sichuanese”, “answer in Mandarin”, “turn on high contrast”, “open my medication list”, “add medication by photo” or “open emergency help”. I will confirm before changing medication records and will never claim an action succeeded when it did not.",
    "ko-KR": "‘글씨를 크게 해 줘’, ‘쓰촨어로 바꿔’, ‘표준 중국어로 대답해’, ‘고대비 켜 줘’, ‘복약 목록 열어 줘’, ‘사진으로 약 추가’, ‘긴급 도움 열어 줘’라고 말할 수 있습니다. 복약 기록을 바꾸는 작업은 다시 확인하며 실행하지 못한 일을 완료했다고 말하지 않습니다."
  }
};

/**
 * 功能说明和页面操作采用本地确定回答。页面名称、全站功能和控件说明
 * 均按当前回答语言输出，避免中、英、韩场景混用。
 */
export function buildAssistantHelpReply(
  query: string,
  profileName = "",
  locale: AppLocale = "zh-CN"
): string | undefined {
  const text = query.toLowerCase().trim();
  const normalized = compact(query);
  const english = latinCompact(text);
  if (!normalized || normalized.length > 100) return undefined;
  const asksPhotoSupplement =
    (/(?:补拍|补照片|补充照片|补充佐证|拍说明书|说明书.*确认剂量|确认剂量.*说明书|说明书.*补充)/.test(
      normalized
    ) &&
      /(?:怎么|怎样|如何|步骤|在哪|哪里|拍哪|拍什么|注意什么)/.test(
        normalized
      )) ||
    (/(?:label|leaflet|package|dose)/.test(english) &&
      /(?:photo|photograph|picture|image|scan)/.test(english) &&
      /(?:how|where)/.test(english)) ||
    (/(?:설명서|포장|용량)/.test(normalized) &&
      /(?:사진|촬영|찍)/.test(normalized) &&
      /(?:어떻게|어디|다시)/.test(normalized));
  const asksSettingsHowTo =
    (/(?:字体|字号|文字大小|高对比|高反差|点读|自动朗读|语音朗读|音色|吃药提醒|用药提醒|服药提醒|方言|口音|普通话|四川话|粤语)/.test(
      normalized
    ) &&
      /(?:怎么|怎样|如何|步骤|在哪|哪里|怎么操作|怎么设置|怎么调|怎么换|怎么切换)/.test(
        normalized
      )) ||
    (/(?:fontsize|textsize|highcontrast|taptoread|automaticspeech|voice|reminder|dialect|accent|mandarin|sichuan|cantonese)/.test(
      english
    ) &&
      /(?:how|where)/.test(english)) ||
    (/(?:글씨|글자|고대비|탭읽기|자동읽기|음성|알림|방언|말투|표준중국어)/.test(
      normalized
    ) &&
      /(?:어떻게|어디|방법)/.test(normalized));
  const asksNavigationHowTo =
    (/(?:页面|今日|首页|用药|药品百科|中药材|健康资料|复诊摘要|急救卡|求助|问药识药|聊天页面|安全风险|提醒页面)/.test(
      normalized
    ) &&
      (/(?:在哪|哪里|去哪儿)/.test(normalized) ||
        (/(?:打开|进入|跳到|去)/.test(normalized) &&
          /(?:怎么|怎样|如何|步骤)/.test(normalized)))) ||
    (/(?:page|today|medications|medicinecatalog|herbs|healthprofile|visitsummary|emergencycard|help|chatpage|safety|reminders)/.test(
      english
    ) &&
      (/(?:where|how)/.test(english) ||
        (/(?:open|enter|goto)/.test(english) &&
          /(?:how|where)/.test(english)))) ||
    (/(?:페이지|오늘|복약|약백과|중약재|건강정보|진료요약|응급카드|도움|약문의|안전|알림)/.test(
      normalized
    ) &&
      /(?:어떻게|어디)/.test(normalized));
  const asksFamilyMessageHowTo =
    (/(?:怎么|怎样|如何|步骤|怎么操作)/.test(normalized) &&
      /(?:发消息|留个言|留留言|给我回电话|回个电话|帮我买药|帮我开药|帮我取药|给我拿药)/.test(
        normalized
      )) ||
    (/(?:how|where)/.test(english) &&
      /(?:send.*message|callmeback|collect.*medicine|refill.*medicine)/.test(
        english
      )) ||
    (/(?:어떻게|어디)/.test(normalized) &&
      /(?:메시지|문자|전화|약.*받|약.*사)/.test(normalized));
  const asksAnswerModes =
    (/(?:快速回答|安全问药|详细解释|回答方式)/.test(
      normalized
    ) &&
      /(?:是什么|什么意思|有什么区别|在哪|哪里|怎么用|怎么切换|怎么换)/.test(
        normalized
      )) ||
    (/(?:怎么|怎样|如何|在哪|哪里).{0,10}(?:快速回答|安全问药|详细解释|回答方式)/.test(
      normalized
    )) ||
    (/(?:quickanswer|safetyanswer|detailedexplanation|answermode)/.test(
      english
    ) &&
      /(?:what|where|how|difference)/.test(english));
  const asksComposerSkills =
    (/(?:技能选择器|技能菜单|智能问药|药品百科技能|识中药材技能|药品百科模式|识中药材模式)/.test(
      normalized
    ) &&
      /(?:是什么|什么意思|有什么区别|能做什么|有什么用|在哪|哪里|怎么用|怎么切换|怎么换)/.test(
        normalized
      )) ||
    (/(?:怎么|怎样|如何|在哪|哪里).{0,10}(?:技能选择器|技能菜单|智能问药)/.test(
      normalized
    )) ||
    (/(?:查|查询|检索|找|看看).{0,6}(?:中药|中药材|药材|药品|西药)/.test(
      normalized
    ) &&
      /(?:怎么|怎样|如何|在哪|哪里|怎么用|怎么查)/.test(
        normalized
      )) ||
    (/(?:药品百科|查药|查药品).{0,10}(?:怎么用|怎么查|在哪|哪里|技能|菜单)/.test(
      normalized
    ) ||
      /(?:怎么用|怎么查|在哪|哪里).{0,10}(?:药品百科|查药|查药品)/.test(
        normalized
      )) ||
    (/(?:skills?selector|composerskill|smartmedicine|catalogskill|herbskill)/.test(
      english
    ) &&
      /(?:what|where|how|difference)/.test(english));
  const asksMultiDrugFamilyOnly =
    /(?:多药对账|用药对账|multidrugreview|medicationreconciliation)/.test(
      normalized
    ) ||
    /(?:multidrug|medicationreconciliation)/.test(english);
  const asksSafetyFamilyOnly =
    /(?:安全风险页面|风险页面|风险页|安全与风险)/.test(
      normalized
    ) ||
    /(?:safetyandrisk|riskpage|safetypage)/.test(english);
  const asksProfileEditing =
    (/(?:怎么|怎样|如何|在哪|哪里).{0,12}(?:修改|编辑|更改|更新|改).{0,16}(?:用药信息|用药资料|药物信息|药物资料|药品信息|药品资料|服药信息|药物剂量|用药剂量|服药时间|服药提醒|剩余药量|余量|健康资料|健康档案|档案)/.test(
      normalized
    ) ||
      /(?:修改|编辑|更改|更新).{0,12}(?:用药信息|用药资料|药物信息|药物资料|药品信息|药品资料|服药信息|药物剂量|用药剂量|服药时间|服药提醒|剩余药量|余量|健康资料|健康档案|档案).{0,8}(?:怎么|如何|在哪|哪里)/.test(
        normalized
      ) ||
      /(?:how|where).{0,12}(?:edit|change|update).{0,16}(?:medicine|medication|drug|healthprofile|profile)/.test(
        english
      ) ||
      /(?:어떻게|어디).{0,8}(?:수정|편집|변경).{0,12}(?:복약|약|건강)/.test(
        normalized
      ));
  if (
    !asksPhotoSupplement &&
    !asksSettingsHowTo &&
    !asksNavigationHowTo &&
    !asksFamilyMessageHowTo &&
    !asksAnswerModes &&
    !asksComposerSkills &&
    !asksMultiDrugFamilyOnly &&
    !asksSafetyFamilyOnly &&
    !asksProfileEditing &&
    !asksForFeatures(text, normalized, english)
  ) {
    return undefined;
  }

  let key: CapabilityKey | undefined = asksPhotoSupplement
    ? "photoSupplement"
    : asksAnswerModes
      ? "answerModes"
      : asksComposerSkills
        ? "composerSkills"
        : asksMultiDrugFamilyOnly
          ? "multiDrug"
          : asksSafetyFamilyOnly
            ? "safety"
            : asksProfileEditing
              ? "profileEditing"
              : asksSettingsHowTo
                ? "settings"
                : asksNavigationHowTo
                  ? "navigation"
                  : asksFamilyMessageHowTo
                    ? "familyMessage"
                    : undefined;
  if (
    /(整个网站|整个网页|全站|这个页面|当前页面|本页面|这网页|网站功能|网页功能)/.test(
      normalized
    ) ||
    /(现在)?你.*(能干什么|能做什么|会做什么|能帮我做什么|能帮我干什么|会哪些功能|有什么功能|哪些功能)/.test(
      normalized
    ) ||
    /(所有|全部)功能.*(说|讲|介绍|是哪些)/.test(normalized) ||
    /wholewebsite|entirewebsite|thissite|thissite|thispage|allfunctions|whatcanyoudo|whatcanyouhelpme|listallfeatures/.test(
      english
    ) ||
    /전체웹|전체사이트|이페이지|무엇을할수|모든기능|전체기능/.test(
      normalized
    )
  ) {
    key = "whole";
  }

  key ||= pageKeyFor(normalized, english);

  if (!key) {
    if (
      /(语音输入|按住说话|转文字|不转文字|连续语音).*(怎么|如何|区别|不同|什么|在哪|怎么开|怎么关)/.test(
        normalized
      ) ||
      /(怎么|如何|怎样|在哪|哪里).*(语音输入|按住说话|转文字|不转文字|连续语音)/.test(
        normalized
      ) ||
      /(transcri|voiceonly|continuousvoice|voiceinput).*(how|what|differ|where|start|stop)/.test(
        text
      ) ||
      /(음성입력|받아쓰기|음성만|연속음성).*(어떻게|무엇|차이|어디|켜|끄)/.test(
        normalized
      )
    ) {
      key = "voice";
    } else if (
      /(拍照识药|拍照|相机|拍药盒).*(怎么|如何|能做什么|做什么|有什么用|在哪)/.test(
        normalized
      ) ||
      /(怎么|如何|怎样|在哪|哪里).*(拍照|相机|拍药盒)/.test(
        normalized
      ) ||
      /(camera|medicinephoto|identify.*photo).*(how|what|where)/.test(
        text
      ) ||
      /(사진|카메라|약인식).*(어떻게|무엇|어디)/.test(
        normalized
      )
    ) {
      key = "photo";
    } else if (
      /(聊天模式).*(什么|什么意思|有什么用|在哪|怎么用|区别)/.test(
        normalized
      ) ||
      /(怎么|如何|怎样|在哪|哪里).*(聊天模式)/.test(
        normalized
      ) ||
      /(chatmode).*(what|where|how)/.test(text) ||
      /(how|where).*(chatmode)/.test(
        english
      ) ||
      /(대화모드).*(무엇|어디|어떻게)/.test(normalized)
    ) {
      key = "chatMode";
    } else if (
      /(左侧|左边|历史|对话记录|分组).*(怎么|如何|什么|能做什么|怎么用)/.test(
        normalized
      ) ||
      /(history|conversation|sidebar|group).*(how|what|where)/.test(
        text
      ) ||
      /(대화기록|왼쪽|그룹).*(어떻게|무엇|어디)/.test(
        normalized
      )
    ) {
      key = "history";
    } else if (
      /(怎么操作页面|能帮我操作什么|可以操作什么|有哪些操作)/.test(
        normalized
      ) ||
      /(whatcanyouoperate|controlthepage|voicepagecontrol)/.test(
        english
      ) ||
      /(페이지를.*조작|무엇을.*조작|음성.*조작)/.test(
        normalized
      )
    ) {
      key = "operations";
    }
  }

  return key
    ? `${greeting(profileName, locale)}${COPY[key][locale]}`
    : undefined;
}
