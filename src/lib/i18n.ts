import { domainTranslations } from "./i18nDomain";
import { healthTermTranslations } from "./healthTerms";
import {
  localizeDrugNameFromDictionary,
  localizeMedicationValueFromDictionary,
  localizePersonNameFromDictionary,
  translateNameNodeSync
} from "./nameDictionaries";

export type AppLocale = "zh-CN" | "en-US" | "ko-KR";
export type ChineseDialect =
  | "mandarin"
  | "northeastern"
  | "beijing"
  | "hebei"
  | "henanese"
  | "shandong"
  | "tianjin"
  | "shanxi"
  | "sichuan"
  | "chongqing"
  | "yunnan"
  | "guizhou"
  | "hubei"
  | "shaanxi"
  | "gansu"
  | "anhui"
  | "jiangsu"
  | "zhejiang"
  | "cantonese"
  | "chaoshan"
  | "shanghainese"
  | "minnan"
  | "fuzhou"
  | "putian"
  | "hakka"
  | "hainan"
  | "guangxi"
  | "taiwan"
  | "hunan"
  | "jiangxi"
  | "custom";

export interface DialectDefinition {
  id: ChineseDialect;
  labelZh: string;
  labelEn: string;
  labelKo: string;
  bcp47: string;
  keywords: string[];
  serverHint: string;
}

export const CHINESE_DIALECTS: DialectDefinition[] = [
  {
    id: "mandarin",
    labelZh: "普通话",
    labelEn: "Mandarin",
    labelKo: "표준 중국어",
    bcp47: "zh-CN",
    keywords: ["普通话", "Mandarin", "國語", "国语"],
    serverHint: "Mandarin Chinese"
  },
  {
    id: "northeastern",
    labelZh: "东北话",
    labelEn: "Northeastern Mandarin",
    labelKo: "동북 방언",
    bcp47: "zh-CN",
    keywords: ["东北", "東北", "Northeast"],
    serverHint: "Northeastern Mandarin"
  },
  {
    id: "beijing",
    labelZh: "北京话",
    labelEn: "Beijing Mandarin",
    labelKo: "베이징 방언",
    bcp47: "zh-CN",
    keywords: ["北京", "Beijing", "Peking"],
    serverHint: "Beijing Mandarin"
  },
  {
    id: "hebei",
    labelZh: "河北话",
    labelEn: "Hebei dialect",
    labelKo: "허베이 방언",
    bcp47: "zh-CN",
    keywords: ["河北", "Hebei"],
    serverHint: "Hebei dialect"
  },
  {
    id: "henanese",
    labelZh: "河南话",
    labelEn: "Henanese",
    labelKo: "허난 방언",
    bcp47: "zh-CN",
    keywords: ["河南", "Henan"],
    serverHint: "Henan dialect"
  },
  {
    id: "shandong",
    labelZh: "山东话",
    labelEn: "Shandong dialect",
    labelKo: "산둥 방언",
    bcp47: "zh-CN",
    keywords: ["山东", "山東", "Shandong"],
    serverHint: "Shandong dialect"
  },
  {
    id: "tianjin",
    labelZh: "天津话",
    labelEn: "Tianjin dialect",
    labelKo: "톈진 방언",
    bcp47: "zh-CN",
    keywords: ["天津", "Tianjin"],
    serverHint: "Tianjin dialect"
  },
  {
    id: "shanxi",
    labelZh: "山西话（晋语）",
    labelEn: "Shanxi (Jin)",
    labelKo: "산시성 방언(진어)",
    bcp47: "cjy-CN",
    keywords: ["山西", "晋语", "晉語", "Jin", "Shanxi"],
    serverHint: "Shanxi Jin Chinese"
  },
  {
    id: "sichuan",
    labelZh: "四川话",
    labelEn: "Sichuanese",
    labelKo: "쓰촨어",
    bcp47: "zh-CN",
    keywords: ["四川", "Sichuan", "川话"],
    serverHint: "Sichuanese"
  },
  {
    id: "chongqing",
    labelZh: "重庆话",
    labelEn: "Chongqing dialect",
    labelKo: "충칭 방언",
    bcp47: "zh-CN",
    keywords: ["重庆", "重慶", "Chongqing"],
    serverHint: "Chongqing Southwestern Mandarin"
  },
  {
    id: "yunnan",
    labelZh: "云南话",
    labelEn: "Yunnan dialect",
    labelKo: "윈난 방언",
    bcp47: "zh-CN",
    keywords: ["云南", "雲南", "Yunnan"],
    serverHint: "Yunnan Southwestern Mandarin"
  },
  {
    id: "guizhou",
    labelZh: "贵州话",
    labelEn: "Guizhou dialect",
    labelKo: "구이저우 방언",
    bcp47: "zh-CN",
    keywords: ["贵州", "貴州", "Guizhou"],
    serverHint: "Guizhou Southwestern Mandarin"
  },
  {
    id: "hubei",
    labelZh: "湖北话",
    labelEn: "Hubei dialect",
    labelKo: "후베이 방언",
    bcp47: "zh-CN",
    keywords: ["湖北", "武汉", "武漢", "Hubei", "Wuhan"],
    serverHint: "Hubei Southwestern Mandarin"
  },
  {
    id: "shaanxi",
    labelZh: "陕西话",
    labelEn: "Shaanxi dialect",
    labelKo: "산시 방언",
    bcp47: "zh-CN",
    keywords: ["陕西", "陝西", "Shaanxi"],
    serverHint: "Shaanxi dialect"
  },
  {
    id: "gansu",
    labelZh: "甘肃/宁夏话",
    labelEn: "Gansu / Ningxia dialect",
    labelKo: "간쑤·닝샤 방언",
    bcp47: "zh-CN",
    keywords: ["甘肃", "甘肅", "宁夏", "寧夏", "Gansu", "Ningxia", "Lanyin"],
    serverHint: "Lanyin Mandarin (Gansu and Ningxia)"
  },
  {
    id: "anhui",
    labelZh: "安徽话",
    labelEn: "Anhui dialect",
    labelKo: "안후이 방언",
    bcp47: "zh-CN",
    keywords: ["安徽", "合肥", "Hefei", "Anhui", "Huizhou"],
    serverHint: "Anhui dialect"
  },
  {
    id: "jiangsu",
    labelZh: "江苏话",
    labelEn: "Jiangsu dialect",
    labelKo: "장쑤 방언",
    bcp47: "zh-CN",
    keywords: ["江苏", "江蘇", "南京", "苏州", "蘇州", "Jiangsu", "Nanjing", "Suzhou"],
    serverHint: "Jiangsu dialect"
  },
  {
    id: "zhejiang",
    labelZh: "浙江话",
    labelEn: "Zhejiang dialect",
    labelKo: "저장 방언",
    bcp47: "wuu-CN",
    keywords: ["浙江", "杭州", "温州", "溫州", "Zhejiang", "Hangzhou", "Wenzhou"],
    serverHint: "Zhejiang Wu Chinese"
  },
  {
    id: "cantonese",
    labelZh: "粤语",
    labelEn: "Cantonese",
    labelKo: "광둥어",
    bcp47: "zh-HK",
    keywords: ["粤语", "粵語", "Cantonese", "香港", "Hong Kong", "粤", "粵"],
    serverHint: "Cantonese"
  },
  {
    id: "chaoshan",
    labelZh: "潮汕话",
    labelEn: "Teochew (Chaoshan)",
    labelKo: "차오산어",
    bcp47: "nan-CN",
    keywords: ["潮汕", "潮州", "汕头", "汕頭", "Teochew", "Chaoshan", "Swatow"],
    serverHint: "Teochew / Chaoshan Minnan"
  },
  {
    id: "shanghainese",
    labelZh: "上海话（吴语）",
    labelEn: "Shanghainese (Wu)",
    labelKo: "상하이어(우어)",
    bcp47: "wuu-CN",
    keywords: ["上海", "吴语", "吳語", "Shanghai", "Wu"],
    serverHint: "Shanghainese / Wu Chinese"
  },
  {
    id: "minnan",
    labelZh: "闽南语",
    labelEn: "Minnan / Hokkien",
    labelKo: "민난어",
    bcp47: "nan-TW",
    keywords: ["闽南", "閩南", "Hokkien", "Minnan", "台湾话", "臺灣話"],
    serverHint: "Minnan / Hokkien"
  },
  {
    id: "fuzhou",
    labelZh: "福州话（闽东）",
    labelEn: "Fuzhou (Min Dong)",
    labelKo: "푸저우어(민둥어)",
    bcp47: "cdo-CN",
    keywords: ["福州", "闽东", "閩東", "Fuzhou", "Mindong", "Min Dong"],
    serverHint: "Fuzhou Min Dong"
  },
  {
    id: "putian",
    labelZh: "莆仙话",
    labelEn: "Puxian (Putian)",
    labelKo: "푸시안어",
    bcp47: "cpx-CN",
    keywords: ["莆田", "莆仙", "Putian", "Puxian", "Hinghua"],
    serverHint: "Puxian / Putian Min"
  },
  {
    id: "hakka",
    labelZh: "客家话",
    labelEn: "Hakka",
    labelKo: "객가어",
    bcp47: "hak-CN",
    keywords: ["客家", "Hakka"],
    serverHint: "Hakka"
  },
  {
    id: "hainan",
    labelZh: "海南话",
    labelEn: "Hainanese",
    labelKo: "하이난어",
    bcp47: "nan-CN",
    keywords: ["海南", "海口", "Haikou", "Hainan", "Hainanese"],
    serverHint: "Hainanese Min"
  },
  {
    id: "guangxi",
    labelZh: "广西平话",
    labelEn: "Guangxi Pinghua",
    labelKo: "광시 핑화",
    bcp47: "zh-CN",
    keywords: ["广西", "廣西", "南宁", "南寧", "Guangxi", "Pinghua", "Nanning"],
    serverHint: "Guangxi Pinghua"
  },
  {
    id: "taiwan",
    labelZh: "台湾话",
    labelEn: "Taiwanese",
    labelKo: "대만어",
    bcp47: "zh-TW",
    keywords: ["台湾", "臺灣", "Taiwan", "Taiwanese", "臺語"],
    serverHint: "Taiwanese Mandarin / Hokkien"
  },
  {
    id: "hunan",
    labelZh: "湖南话（湘语）",
    labelEn: "Hunanese (Xiang)",
    labelKo: "후난어(상어)",
    bcp47: "zh-CN",
    keywords: ["湖南", "湘语", "湘語", "Hunan", "Xiang"],
    serverHint: "Hunanese / Xiang Chinese"
  },
  {
    id: "jiangxi",
    labelZh: "江西话（赣语）",
    labelEn: "Jiangxi (Gan)",
    labelKo: "장시어(간어)",
    bcp47: "zh-CN",
    keywords: ["江西", "赣语", "贛語", "Gan", "Jiangxi"],
    serverHint: "Jiangxi / Gan Chinese"
  },
  {
    id: "custom",
    labelZh: "其他方言",
    labelEn: "Other dialect",
    labelKo: "기타 방언",
    bcp47: "zh-CN",
    keywords: [],
    serverHint: "Chinese regional dialect"
  }
];

export const SELECTABLE_CHINESE_DIALECTS =
  CHINESE_DIALECTS.filter(
    (dialect) => dialect.id !== "custom"
  );

type TranslationEntry = {
  en: string;
  ko: string;
};

const translations: Record<string, TranslationEntry> = {
  "智药有方": { en: "Zhiyao Youfang", ko: "지야오유팡" },
  "问药识药": { en: "Ask & Identify", ko: "약 문의·식별" },
  "今日": { en: "Today", ko: "오늘" },
  "用药": { en: "Medications", ko: "복약" },
  "我的": { en: "Profile", ko: "내 정보" },
  "概览": { en: "Overview", ko: "개요" },
  "风险": { en: "Risks", ko: "위험" },
  "授权": { en: "Access", ko: "권한" },
  "后台概览": { en: "Admin Overview", ko: "관리자 개요" },
  "质量评估": { en: "Quality Review", ko: "품질 평가" },
  "效果评估": { en: "Impact", ko: "효과 평가" },
  "语言与语音": { en: "Language & Voice", ko: "언어 및 음성" },
  "界面语言": { en: "Interface Language", ko: "화면 언어" },
  "老人语音场景": { en: "Elder Voice Scenario", ko: "어르신 음성 모드" },
  "普通话": { en: "Mandarin", ko: "표준 중국어" },
  "东北话": { en: "Northeastern Mandarin", ko: "동북 방언" },
  "河南话": { en: "Henanese", ko: "허난 방언" },
  "山东话": { en: "Shandong dialect", ko: "산둥 방언" },
  "天津话": { en: "Tianjin dialect", ko: "톈진 방언" },
  "粤语": { en: "Cantonese", ko: "광둥어" },
  "四川话": { en: "Sichuanese", ko: "쓰촨어" },
  "陕西话": { en: "Shaanxi dialect", ko: "산시 방언" },
  "上海话（吴语）": { en: "Shanghainese (Wu)", ko: "상하이어(우어)" },
  "闽南语": { en: "Minnan / Hokkien", ko: "민난어" },
  "客家话": { en: "Hakka", ko: "객가어" },
  "湖南话（湘语）": { en: "Hunanese (Xiang)", ko: "후난어(상어)" },
  "江西话（赣语）": { en: "Jiangxi (Gan)", ko: "장시어(간어)" },
  "其他方言": { en: "Other dialect", ko: "기타 방언" },
  "填写具体方言名称": { en: "Enter dialect name", ko: "방언 이름 입력" },
  "例如：温州话、潮汕话": { en: "e.g. Wenzhounese, Teochew", ko: "예: 원저우어, 차오산어" },
  "切换后，界面、语音识别、AI 回答和朗读会使用同一语言场景。": {
    en: "Interface, speech recognition, AI answers, and read-aloud will use the same language scenario.",
    ko: "화면, 음성 인식, AI 답변, 읽어주기가 같은 언어 설정을 사용합니다."
  },
  "等待同步": { en: "Waiting to sync", ko: "동기화 대기" },
  "正在同步": { en: "Syncing", ko: "동기화 중" },
  "已同步": { en: "Synced", ko: "동기화됨" },
  "尚未同步": { en: "Not synced", ko: "동기화되지 않음" },
  "同步异常": { en: "Sync error", ko: "동기화 오류" },
  "老人端": { en: "Elder", ko: "어르신 모드" },
  "家属端": { en: "Family", ko: "가족 모드" },
  "后台管理端": { en: "Admin", ko: "관리자 모드" },
  "点击切换": { en: "Switch", ko: "전환" },
  "切换登录账号": { en: "Switch account", ko: "계정 전환" },
  "打开问药识药": { en: "Open Ask & Identify", ko: "약 문의·식별 열기" },
  "打开紧急求助": { en: "Open emergency help", ko: "긴급 도움 열기" },
  "返回今日": { en: "Back to Today", ko: "오늘로 돌아가기" },
  "今日用药": { en: "Today's Medication", ko: "오늘의 복약" },
  "今天的用药都确认好了": {
    en: "Today's medications are all confirmed",
    ko: "오늘의 복약을 모두 확인했습니다"
  },
  "林阿姨，现在先看这一件事": {
    en: "Start with this one task today",
    ko: "오늘 먼저 확인할 한 가지"
  },
  "先处理今天的用药任务；有疑问再打开旁边的小助手。": {
    en: "Handle today's medication tasks first. Open the assistant when you have questions.",
    ko: "오늘의 복약을 먼저 확인하고, 궁금한 점은 도우미에게 물어보세요."
  },
  "拍照加药": { en: "Add by Photo", ko: "사진으로 약 추가" },
  "拍药盒": { en: "Scan Medicine", ko: "약 상자 촬영" },
  "语音问药": { en: "Voice Medication Help", ko: "음성 약 문의" },
  "进入后按住麦克风说话": {
    en: "Hold the microphone to speak",
    ko: "눌러서 말씀하세요"
  },
  "先识别，再让您核对": {
    en: "Recognize first, then verify",
    ko: "먼저 인식한 뒤 확인합니다"
  },
  "我不舒服": { en: "I Feel Unwell", ko: "몸이 불편해요" },
  "先看有没有紧急危险信号": {
    en: "Check for urgent warning signs first",
    ko: "긴급 위험 신호를 먼저 확인합니다"
  },
  "已经吃啦": { en: "Taken", ko: "복용했습니다" },
  "等会儿提醒": { en: "Remind Later", ko: "나중에 알림" },
  "没有服用": { en: "Not Taken", ko: "복용하지 않음" },
  "下一次": { en: "Next", ko: "다음 복약" },
  "听今天用药": {
    en: "Listen to Today's Medicines",
    ko: "오늘 복약 듣기"
  },
  "会读出时间、药名、剂量和饭前饭后提醒": {
    en: "Reads the time, medicine name, dose, and before- or after-meal instructions",
    ko: "시간, 약 이름, 복용량, 식전·식후 안내를 읽어드립니다"
  },
  "停止朗读": { en: "Stop Reading", ko: "읽기 중지" },
  "再说一遍": { en: "Play Again", ko: "다시 듣기" },
  "正在准备朗读…": {
    en: "Preparing audio…",
    ko: "읽을 내용을 준비하는 중…"
  },
  "朗读暂时没有成功，请稍后再试。": {
    en: "Audio could not start. Please try again later.",
    ko: "읽기를 시작하지 못했습니다. 잠시 후 다시 시도하세요."
  },
  "头晕": { en: "Dizziness", ko: "어지러움" },
  "胸闷": { en: "Chest tightness", ko: "가슴 답답함" },
  "胃不舒服": { en: "Stomach discomfort", ko: "위 불편" },
  "出血": { en: "Bleeding", ko: "출혈" },
  "其他": { en: "Other", ko: "기타" },
  "服药后不舒服": {
    en: "Discomfort After Medication",
    ko: "복약 후 불편"
  },
  "记录服药后不舒服": {
    en: "Record Discomfort After Medication",
    ko: "복약 후 불편 기록"
  },
  "点选现在的感觉，也可以补充说明。": {
    en: "Select how you feel now; you can also add details.",
    ko: "현재 느끼는 증상을 선택하고 설명을 덧붙일 수 있습니다."
  },
  "选择不舒服的感觉": {
    en: "Select discomfort symptoms",
    ko: "불편한 증상 선택"
  },
  "胸闷或出血时不要等待回复；明显不适应立即联系急救。": {
    en: "Do not wait for a reply with chest tightness or bleeding; contact emergency services if clearly unwell.",
    ko: "가슴 답답함이나 출혈이 있으면 답장을 기다리지 말고, 심하게 불편하면 즉시 응급 도움을 요청하세요."
  },
  "补充说明（可选）": {
    en: "Additional Details (Optional)",
    ko: "추가 설명(선택)"
  },
  "例如：吃完药半小时后有点头晕": {
    en: "For example: I felt a little dizzy half an hour after taking the medicine",
    ko: "예: 약을 먹고 30분 후에 조금 어지러웠어요"
  },
  "按住说话，补充哪里不舒服": {
    en: "Hold to speak and describe the discomfort",
    ko: "눌러서 불편한 부분을 말하세요"
  },
  "正在识别…": {
    en: "Recognizing…",
    ko: "인식 중…"
  },
  "正在听：{text}": {
    en: "Listening: {text}",
    ko: "듣는 중: {text}"
  },
  "正在发送…": {
    en: "Sending…",
    ko: "전송 중…"
  },
  "发送给家属并记入复诊摘要": {
    en: "Send to Family and Add to Visit Summary",
    ko: "가족에게 보내고 진료 요약에 기록"
  },
  "已记录并发送给家属": {
    en: "Recorded and Sent to Family",
    ko: "기록하고 가족에게 전송했습니다"
  },
  "已记录，网络恢复后会同步给家属": {
    en: "Recorded; will sync to family when the network returns",
    ko: "기록됨, 연결되면 가족에게 동기화됩니다"
  },
  "已保存到本地复诊摘要，未开启家属共享": {
    en: "Saved to the local visit summary; family sharing is off",
    ko: "가족 공유가 꺼져 있어 기기 진료 요약에 저장했습니다"
  },
  "当时在用：{names}": {
    en: "Medicines in use: {names}",
    ko: "당시 복용 중: {names}"
  },
  "补充说明：{note}": {
    en: "Additional note: {note}",
    ko: "추가 설명: {note}"
  },
  "当前药物、疾病、过敏和服药后不适记录": {
    en: "Current medicines, conditions, allergies, and post-medication discomfort records",
    ko: "현재 약, 질환, 알레르기, 복약 후 불편 기록"
  },
  "近期服药后不适": {
    en: "Recent Discomfort After Medication",
    ko: "최근 복약 후 불편"
  },
  "当时用药：{names}": {
    en: "Medicines taken at the time: {names}",
    ko: "당시 복용 약: {names}"
  },
  "补充：{note}": {
    en: "Note: {note}",
    ko: "추가: {note}"
  },
  "暂无服药后不适记录。": {
    en: "No post-medication discomfort records yet.",
    ko: "아직 복약 후 불편 기록이 없습니다."
  },
  "今天的用药安排": { en: "Today's Schedule", ko: "오늘의 복약 일정" },
  "全部用药": { en: "All Medications", ko: "전체 복약" },
  "确认已服": { en: "Confirm Taken", ko: "복용 확인" },
  "近 7 天按时服药": { en: "7-Day On-Time Rate", ko: "최근 7일 정시 복약" },
  "按时率": { en: "On-time rate", ko: "정시 복약률" },
  "该吃": { en: "Scheduled", ko: "예정" },
  "吃了": { en: "Taken", ko: "복용" },
  "按时": { en: "On time", ko: "정시" },
  "明确漏服": { en: "Missed", ko: "누락" },
  "尚未确认": { en: "Unconfirmed", ko: "미확인" },
  "漏服记录": { en: "Missed Dose Records", ko: "누락 복약 기록" },
  "药快吃完了": { en: "Medicine Running Low", ko: "약이 곧 떨어집니다" },
  "当前药物": { en: "current medicine", ko: "현재 약" },
  "请帮老人给{name}开药，药快吃完了。": {
    en: "Please help refill {name}; the medicine is running low.",
    ko: "약이 떨어져 가니 {name} 처방을 도와주세요."
  },
  "请给{name}开药：只剩 {count} 次，按当前计划今天或明天可能吃完。": {
    en: "Please refill {name}: only {count} doses remain, which may run out today or tomorrow.",
    ko: "{name} 처방이 필요합니다. {count}회만 남아 오늘이나 내일 떨어질 수 있습니다."
  },
  "请给{name}开药：只剩 {count} 次，按当前计划约够 {days} 天。": {
    en: "Please refill {name}: only {count} doses remain, about {days} days on the current schedule.",
    ko: "{name} 처방이 필요합니다. {count}회 남아 현재 일정으로 약 {days}일분입니다."
  },
  "请帮老人给{name}开药，只剩 {count} 次。": {
    en: "Please help refill {name}; only {count} doses remain.",
    ko: "{name} 처방을 도와주세요. {count}회 남았습니다."
  },
  "请家人开药": { en: "Ask Family to Refill", ko: "가족에게 처방 요청" },
  "正在通知家人…": {
    en: "Notifying family…",
    ko: "가족에게 알리는 중…"
  },
  "已提醒家人": {
    en: "Family Notified",
    ko: "가족에게 알림 완료"
  },
  "已保存，等待同步": {
    en: "Saved; Waiting to Sync",
    ko: "저장됨, 동기화 대기"
  },
  "准备开药": { en: "Prepare Refill", ko: "처방 준비" },
  "尽快开药": { en: "Refill Soon", ko: "빠른 처방 필요" },
  "本周用药小结": { en: "Weekly Medication Summary", ko: "이번 주 복약 요약" },
  "家属摘要": { en: "Family Summary", ko: "가족 요약" },
  "今日已确认服药": { en: "Confirmed Today", ko: "오늘 복용 확인" },
  "需要家人处理": { en: "Needs Family Attention", ko: "가족 확인 필요" },
  "今日服药动态": { en: "Today's Dose Updates", ko: "오늘의 복약 현황" },
  "老人主动求助、请家人开药或记录身体不适时，这里会显示最新信息。": {
    en: "The latest information appears here when the older adult requests help, asks for a refill, or records discomfort.",
    ko: "어르신이 도움·처방을 요청하거나 몸이 불편하다고 기록하면 최신 정보가 여기에 표시됩니다."
  },
  "已联系开药或处理": {
    en: "Refill Contacted or Handled",
    ko: "처방 연락 또는 처리 완료"
  },
  "当前没有待处理的不适、求助或开药提醒。": {
    en: "There are no pending discomfort, help, or refill requests.",
    ko: "처리 대기 중인 불편, 도움, 처방 요청이 없습니다."
  },
  "最先需要处理": { en: "Priority Items", ko: "우선 확인 항목" },
  "复诊摘要": { en: "Visit Summary", ko: "진료 요약" },
  "紧急联系": { en: "Emergency Contacts", ko: "긴급 연락처" },
  "查看授权范围": { en: "View Access Scope", ko: "권한 범위 보기" },
  "我的健康资料": { en: "My Health Profile", ko: "내 건강 정보" },
  "编辑健康资料": { en: "Edit Health Profile", ko: "건강 정보 편집" },
  "保存资料": { en: "Save Profile", ko: "정보 저장" },
  "取消": { en: "Cancel", ko: "취소" },
  "文字大小": { en: "Text Size", ko: "글자 크기" },
  "标准": { en: "Standard", ko: "표준" },
  "大字": { en: "Large", ko: "크게" },
  "特大": { en: "Extra Large", ko: "더 크게" },
  "高对比颜色": { en: "High Contrast", ko: "고대비 색상" },
  "语音朗读": { en: "Read Aloud", ko: "음성 읽기" },
  "创建我的专属音色": { en: "Create My Custom Voice", ko: "내 전용 음성 만들기" },
  "开始录制声音": { en: "Start Recording", ko: "녹음 시작" },
  "结束录音": { en: "Stop Recording", ko: "녹음 종료" },
  "已创建的专属音色": { en: "My Custom Voices", ko: "내 전용 음성" },
  "更新剩余药量": { en: "Update Remaining Supply", ko: "남은 약 수량 업데이트" },
  "说错了，我来改": { en: "Edit Medicine Info", ko: "약 정보 수정" },
  "删除这个药": { en: "Delete Medicine", ko: "약 삭제" },
  "拍照识药": { en: "Scan Medicine", ko: "약 촬영" },
  "有什么用药问题，直接问我": {
    en: "Ask any medication question",
    ko: "복약에 대해 무엇이든 물어보세요"
  },
  "为你推荐": { en: "Suggested", ko: "추천 질문" },
  "今天这些药要怎么吃？": {
    en: "How should I take today's medicines?",
    ko: "오늘 약은 어떻게 먹어야 하나요?"
  },
  "华法林和阿司匹林能一起吃吗？": {
    en: "Can warfarin and aspirin be taken together?",
    ko: "와파린과 아스피린을 함께 먹어도 되나요?"
  },
  "我忘了吃药，现在能补吗？": {
    en: "I missed a dose. Can I take it now?",
    ko: "약을 잊었는데 지금 먹어도 되나요?"
  },
  "我头晕，是不是药的问题？": {
    en: "I feel dizzy. Could it be my medicine?",
    ko: "어지러운데 약 때문일까요?"
  },
  "有什么用药问题，直接问我…": {
    en: "Ask any medication question…",
    ko: "복약 관련 질문을 입력하세요…"
  },
  "开始新对话": { en: "Start a new conversation", ko: "새 대화 시작" },
  "按住说话，松开结束": { en: "Hold to speak, release to finish", ko: "눌러서 말하고 놓으면 종료" },
  "发送": { en: "Send", ko: "전송" },
  "正在听": { en: "Listening", ko: "듣는 중" },
  "正在识别语音": { en: "Recognizing speech", ko: "음성 인식 중" },
  "没有听清，请再说一次或改用文字。": {
    en: "I did not catch that. Please try again or type instead.",
    ko: "잘 듣지 못했습니다. 다시 말하거나 입력해 주세요."
  },
  "无法使用麦克风，请检查浏览器权限。": {
    en: "Cannot use the microphone. Check browser permission.",
    ko: "마이크를 사용할 수 없습니다. 브라우저 권한을 확인하세요."
  },
  "只识别当前语言场景，不自动翻译。": {
    en: "Use the selected language scenario for input and read-aloud.",
    ko: "선택한 언어 설정을 음성 인식과 읽어주기에 함께 적용합니다."
  },
  "正在打开您的安全用药档案": { en: "Opening your medication profile", ko: "복약 정보를 불러오는 중" },
  "识药问药 · 家庭用药助手": { en: "Medicine Help · Family Medication Assistant", ko: "약 문의·식별 · 가족 복약 도우미" },
  "已核对 {count} 种当前药物": { en: "{count} active medicines reviewed", ko: "현재 복용 약 {count}종 확인됨" },
  "对话记录": { en: "Conversation History", ko: "대화 기록" },
  "{count} 个对话": { en: "{count} conversations", ko: "대화 {count}개" },
  "新建对话": { en: "New Conversation", ko: "새 대화" },
  "登录": { en: "Log In", ko: "로그인" },
  "注册": { en: "Register", ko: "회원가입" },
  "选择身份": { en: "Choose Role", ko: "역할 선택" },
  "我是老人": { en: "I am an elder", ko: "어르신입니다" },
  "管理自己的用药档案": { en: "Manage my medication profile", ko: "내 복약 정보를 관리합니다" },
  "我是家属": { en: "I am a family member", ko: "가족입니다" },
  "凭家庭码查看摘要": { en: "View the summary with a family code", ko: "가족 코드로 요약을 확인합니다" },
  "后台管理员": { en: "Administrator", ko: "관리자" },
  "管理账号、效果与质量评估": { en: "Manage accounts, impact, and quality", ko: "계정, 효과, 품질 평가를 관리합니다" },
  "称呼": { en: "Name", ko: "호칭" },
  "账号": { en: "Account", ko: "계정" },
  "密码": { en: "Password", ko: "비밀번호" },
  "确认密码": { en: "Confirm Password", ko: "비밀번호 확인" },
  "正在处理…": { en: "Processing…", ko: "처리 중…" },
  "进入我的档案": { en: "Open My Profile", ko: "내 정보 열기" },
  "创建账号并进入": { en: "Create Account and Continue", ko: "계정 생성 후 시작" },
  "登录或注册": { en: "Log in or register", ko: "로그인 또는 회원가입" },
  "智药有方 · 安心药伴": { en: "Zhiyao Youfang · Safe Medication Companion", ko: "지야오유팡 · 안심 복약 도우미" },
  "安全核对与高风险求助边界": { en: "Safety checks and high-risk help boundaries", ko: "안전 확인 및 고위험 도움 경계" },
  "只有授权家属能看到摘要": { en: "Only authorized family members can view summaries", ko: "권한이 있는 가족만 요약을 볼 수 있습니다" },
  "帮老人看懂药、按时服药，遇到用药风险及时提醒家人。登录后继续使用上次保存的用药档案。": {
    en: "Helping older adults understand and take medicines on time, while alerting family to medication risks. Log in to continue with your saved profile.",
    ko: "어르신이 약을 이해하고 제때 복용하도록 돕고, 위험이 있으면 가족에게 알립니다. 로그인하면 저장된 복약 정보를 이어서 사용할 수 있습니다."
  },
  "共 {count} 个用药窗口": { en: "{count} scheduled doses", ko: "예정된 복약 {count}회" },
  "实时同步": { en: "Live Sync", ko: "실시간 동기화" },
  "未操作不等于明确漏服": { en: "No action does not mean a missed dose", ko: "미입력은 누락을 뜻하지 않습니다" },
  "今天还好吗？": { en: "How is everything today?", ko: "오늘은 어떠신가요?" },
  "这里只显示老人授权的摘要和需要介入的异常，不展示完整对话与逐条隐私日志。": {
    en: "Only summaries and issues authorized by the elder are shown. Full conversations and private logs are not displayed.",
    ko: "어르신이 허용한 요약과 확인이 필요한 이상만 표시하며, 전체 대화나 세부 기록은 표시하지 않습니다."
  },
  "按当前用药计划估算，请提前联系医生或药师安排开药。": {
    en: "Estimated from the current schedule. Contact a doctor or pharmacist early for a refill.",
    ko: "현재 복약 일정으로 추정한 값입니다. 미리 의사나 약사에게 처방을 문의하세요."
  },
  "按时指在计划时间前后 30 分钟内确认服用；未点击不会被直接算作漏服。": {
    en: "On-time means confirmed within 30 minutes before or after the scheduled time. No tap is not counted as missed.",
    ko: "정시 복용은 예정 시간 전후 30분 이내에 확인한 경우입니다. 입력하지 않은 것은 누락으로 계산하지 않습니다."
  },
  "近 7 天没有明确记录为“没有服用”的漏服记录。": {
    en: "No dose was explicitly marked as not taken in the past 7 days.",
    ko: "최근 7일 동안 '복용하지 않음'으로 명시된 기록이 없습니다."
  },
  "次": { en: "doses", ko: "회" },
  "查看用药清单": { en: "View Medication List", ko: "복약 목록 보기" },
  "核对当前在吃什么": { en: "Review current medicines", ko: "현재 복용약 확인" },
  "先识别紧急危险信号": { en: "Check urgent warning signs first", ko: "긴급 위험 신호 먼저 확인" },
  "语音、文字或拍照问药": { en: "Ask by voice, text, or photo", ko: "음성, 문자, 사진으로 문의" },
  "当前没有待确认的药物。": { en: "There are no doses awaiting confirmation right now.", ko: "현재 확인 대기 중인 복약이 없습니다." },
  "现在先看这一件事": { en: "Focus on this one task first", ko: "지금 먼저 확인할 한 가지" },
  "今日 {count} 次已确认": { en: "{count} doses confirmed today", ko: "오늘 {count}회 복용 확인" },
  "今天": { en: "Today", ko: "오늘" },
  "昨天": { en: "Yesterday", ko: "어제" },
  "（默认）": { en: " (Default)", ko: " (기본값)" },
  "温和女声": { en: "Warm Female", ko: "부드러운 여성 음성" },
  "明亮女声": { en: "Bright Female", ko: "밝은 여성 음성" },
  "清晰男声": { en: "Clear Male", ko: "선명한 남성 음성" },
  "沉稳男声": { en: "Calm Male", ko: "차분한 남성 음성" },
  "我的专属音色": { en: "My Custom Voice", ko: "내 전용 음성" },
  "当前专属音色已失效，已切换到温和女声。可在“我的”中重新录制专属音色。": {
    en: "The custom voice is no longer available. Switched to Warm Female. You can record a new custom voice in Profile.",
    ko: "전용 음성이 더 이상 유효하지 않아 부드러운 여성 음성으로 전환했습니다. 내 정보에서 다시 녹음할 수 있습니다."
  },
  "当前专属音色不可用，已切换到温和女声。可在“我的”中重新录制专属音色。": {
    en: "The custom voice is unavailable. Switched to Warm Female. You can record another custom voice in Profile.",
    ko: "전용 음성을 사용할 수 없어 부드러운 여성 음성으로 전환했습니다. 내 정보에서 다시 녹음할 수 있습니다."
  },
  "专属音色删除失败": { en: "Failed to delete custom voice", ko: "전용 음성 삭제 실패" },
  "没有录到声音，请再按住说一次。": { en: "No voice was recorded. Hold and speak again.", ko: "녹음된 소리가 없습니다. 다시 눌러 말씀하세요." },
  "音频暂时无法播放，请重新录制。": {
    en: "This audio cannot be played. Please record it again.",
    ko: "이 오디오를 재생할 수 없습니다. 다시 녹음해 주세요."
  },
  "播放语音": { en: "Play voice message", ko: "음성 재생" },
  "暂停语音": { en: "Pause voice message", ko: "음성 일시정지" },
  "语音进度": { en: "Voice message progress", ko: "음성 재생 위치" },
  "这些方言来自您的语音输入，可以修改名称、设为当前方言或删除。": {
    en: "These dialects come from your voice input. You can rename, use, or delete them.",
    ko: "음성 입력에서 학습한 방언입니다. 이름을 바꾸거나 선택하거나 삭제할 수 있습니다."
  },
  "确定删除学习方言“{name}”吗？": {
    en: "Delete the learned dialect “{name}”?",
    ko: "학습한 방언 “{name}”을(를) 삭제할까요?"
  },
  "删除学习方言：{name}": {
    en: "Delete learned dialect: {name}",
    ko: "학습한 방언 삭제: {name}"
  },
  "展开“{group}”分组": {
    en: "Expand “{group}” group",
    ko: "“{group}” 그룹 펼치기"
  },
  "收起“{group}”分组": {
    en: "Collapse “{group}” group",
    ko: "“{group}” 그룹 접기"
  },
  "展开分组": { en: "Expand group", ko: "그룹 펼치기" },
  "收起分组": { en: "Collapse group", ko: "그룹 접기" },
  "语音识别服务没有返回文字": { en: "Speech recognition returned no text", ko: "음성 인식 결과가 없습니다" },
  "语音识别失败，请检查网络后重试。": { en: "Speech recognition failed. Check the network and try again.", ko: "음성 인식에 실패했습니다. 네트워크를 확인 후 다시 시도하세요." },
  "当前浏览器不支持语音输入，可以改用文字输入。": { en: "This browser does not support voice input. Please type instead.", ko: "이 브라우저는 음성 입력을 지원하지 않습니다. 문자로 입력하세요." },
  "语音服务短暂中断，正在继续聆听；松开按钮结束。": { en: "Speech service was briefly interrupted; continue speaking and release to finish.", ko: "음성 서비스가 잠시 중단되었습니다. 계속 말하고 버튼을 놓으면 종료됩니다." },
  "麦克风权限未开启，可以改用文字输入。": { en: "Microphone permission is off. You can type instead.", ko: "마이크 권한이 꺼져 있습니다. 문자로 입력할 수 있습니다." },
  "语音功能正在使用中，请稍后再试。": { en: "Voice input is already in use. Please try again shortly.", ko: "음성 기능을 사용 중입니다. 잠시 후 다시 시도하세요." },
  "本地账号": { en: "Local account", ko: "로컬 계정" },
  "搜药名，或直接说不舒服": { en: "Search a medicine or describe how you feel", ko: "약 이름 검색 또는 증상 입력" },
  "手写": { en: "Write", ko: "손글씨" },
  "按住说": { en: "Hold to Talk", ko: "눌러서 말하기" },
  "搜索": { en: "Search", ko: "검색" },
  "手写输入": { en: "Handwriting Input", ko: "손글씨 입력" },
  "在这里写药名或问题": { en: "Write a medicine name or question here", ko: "약 이름이나 질문을 여기에 쓰세요" },
  "请用手指、触控笔或鼠标书写；识别后会填入搜索框，再点击搜索确认。": {
    en: "Write with your finger, stylus, or mouse. The result fills the search box for you to confirm.",
    ko: "손가락, 스타일러스 또는 마우스로 쓰세요. 인식 결과가 검색창에 입력되면 확인하세요."
  },
  "识别手写并填入": { en: "Recognize and Fill", ko: "인식하여 입력" },
  "正在识别手写": { en: "Recognizing handwriting", ko: "손글씨 인식 중" },
  "清除重写": { en: "Clear and Rewrite", ko: "지우고 다시 쓰기" },
  "撤销一笔": { en: "Undo Stroke", ko: "한 획 실행 취소" },
  "没有辨认出文字，请写大一些、慢一些后重试。": {
    en: "No text was recognized. Write larger and more slowly, then try again.",
    ko: "글자를 인식하지 못했습니다. 더 크고 천천히 쓴 뒤 다시 시도하세요."
  },
  "手写识别暂未完成，请检查网络或重新书写。": {
    en: "Handwriting recognition did not finish. Check the network or write again.",
    ko: "손글씨 인식을 완료하지 못했습니다. 네트워크를 확인하거나 다시 쓰세요."
  },
  "请先在画板上写药名或问题。": { en: "Write a medicine name or question on the canvas first.", ko: "먼저 화면에 약 이름이나 질문을 쓰세요." },
  "正在打开摄像头": { en: "Opening camera", ko: "카메라 여는 중" },
  "从相册选择": { en: "Choose from Album", ko: "앨범에서 선택" },
  "使用这张照片": { en: "Use This Photo", ko: "이 사진 사용" },
  "重新拍": { en: "Retake", ko: "다시 촬영" },
  "拍摄并识别": { en: "Take Photo and Recognize", ko: "촬영 및 인식" },
  "这里只有常用设置": { en: "Only everyday settings", ko: "자주 쓰는 설정만 있습니다" },
  "常用在外，其余收起；看不清或听不见可用大字和语音。": {
    en: "Everyday settings are shown first. Use large text or voice if reading or hearing is difficult.",
    ko: "자주 쓰는 설정을 먼저 표시합니다. 보기나 듣기가 어려우면 큰 글씨와 음성을 사용하세요."
  },
  "常用设置都在这里；账号和专属音色等设置由家人在家属端协助完成。": {
    en: "Everyday settings are here. A family member can manage accounts, custom voices, and medication reconciliation in the family view.",
    ko: "자주 쓰는 설정은 여기에 있습니다. 계정, 전용 음성, 다약 대조는 가족이 가족 모드에서 설정할 수 있습니다."
  },
  "选择后整个老人端页面会一起放大": { en: "Changes text size across the elder interface", ko: "어르신 화면 전체 글자를 함께 조절합니다" },
  "让文字更黑、边界更清楚": { en: "Make text darker and boundaries clearer", ko: "글자를 더 진하게 하고 경계를 선명하게 합니다" },
  "让回答和提醒读给您听": { en: "Read answers and reminders aloud", ko: "답변과 알림을 소리로 읽어드립니다" },
  "请在安静环境朗读下面这段话，建议录制 10 到 20 秒。": {
    en: "Read the passage below in a quiet place for 10 to 20 seconds.",
    ko: "조용한 곳에서 아래 문장을 10~20초 동안 읽어 주세요."
  },
  "小智用药助手，请提醒我按时服药，并帮我核对今天的用药安排。": {
    en: "Xiaozhi Medication Assistant, please remind me to take my medicine on time and help me review today's medication schedule.",
    ko: "샤오즈 복약 도우미, 제때 약 먹는 것을 알려 주고 오늘의 복약 일정을 확인하도록 도와주세요."
  },
  "吃药提醒通知": { en: "Medication Reminders", ko: "복약 알림" },
  "系统通知": { en: "System Notifications", ko: "시스템 알림" },
  "隐私和数据": { en: "Privacy & Data", ko: "개인정보 및 데이터" },
  "连接家人": { en: "Connect Family", ko: "가족 연결" },
  "退出当前账号": { en: "Log Out", ko: "로그아웃" },
  "注销老人账号": { en: "Delete Elder Account", ko: "어르신 계정 삭제" },
  "返回问药识药": { en: "Back to Ask & Identify", ko: "약 문의·식별로 돌아가기" },
  "返回用药清单": { en: "Back to Medication List", ko: "복약 목록으로 돌아가기" },
  "当前用药": { en: "Current Medications", ko: "현재 복약" },
  "先核对，再安心使用": { en: "Review first, then use safely", ko: "먼저 확인하고 안전하게 복용하세요" },
  "输入药名加药": { en: "Add by Name", ko: "약 이름으로 추가" },
  "个人急救卡": { en: "Emergency Card", ko: "응급 카드" },
  "查看": { en: "View", ko: "보기" },
  "删除": { en: "Delete", ko: "삭제" },
  "这盒药怎么吃": { en: "How to Take This Medicine", ko: "이 약의 복용 방법" },
  "检查当前用药风险": { en: "Check Medication Risks", ko: "현재 복약 위험 확인" },
  "服药记录时间": { en: "Dose Record Times", ko: "복약 기록 시간" },
  "保存纠正": { en: "Save Changes", ko: "수정 저장" },
  "把药品或中药材拍给我看": { en: "Show me the medicine or herb by photo", ko: "약이나 한약재를 사진으로 보여주세요" },
  "还没有添加自己的药品": { en: "No medicines added yet", ko: "아직 추가한 약이 없습니다" },
  "当前用药风险": { en: "Current Medication Risks", ko: "현재 복약 위험" },
  "今日没有待确认的用药任务": { en: "No medication tasks awaiting confirmation today", ko: "오늘 확인할 복약 일정이 없습니다" },
  "展开其余 {count} 条记录": {
    en: "Show {count} more records",
    ko: "기록 {count}개 더 보기"
  },
  "收起记录": { en: "Show Fewer Records", ko: "기록 접기" },
  "最近 3 条安全核查会显示在这里，更早的记录可以展开查看。": {
    en: "The three most recent safety checks appear here. Expand to view older checks.",
    ko: "최근 안전 확인 3건이 여기에 표시됩니다. 펼치면 이전 기록을 볼 수 있습니다."
  },
  "“资料不足”表示缺少足够可靠的药名、剂量、成分或规则资料，暂时不能给出确定的风险等级；它不等于“没有风险”。": {
    en: "“Insufficient Information” means there is not enough reliable information about the medicine name, dose, ingredient, or safety rule to assign a definite risk level. It does not mean there is no risk.",
    ko: "‘정보 부족’은 약 이름, 용량, 성분 또는 안전 규칙에 관한 신뢰할 만한 정보가 부족해 위험 등급을 확정할 수 없다는 뜻입니다. 위험이 없다는 뜻은 아닙니다."
  },
  "最近一次": { en: "Most recent", ko: "가장 최근" },
  "查看完整记录": { en: "View Full Records", ko: "전체 기록 보기" },
  "去确认今天用药": {
    en: "Confirm Today's Medicine",
    ko: "오늘 복약 확인하기"
  },
  "已记录的不适情况会显示在这里。": {
    en: "Recorded discomfort entries appear here.",
    ko: "기록한 불편 증상이 여기에 표시됩니다."
  },
  "还没有记录过服药后不舒服。": {
    en: "No discomfort after taking medicine has been recorded yet.",
    ko: "복용 후 불편 증상 기록이 아직 없습니다."
  },
  "最近的不适记录": { en: "Recent Discomfort Records", ko: "최근 불편 기록" },
  "我的健康记录": { en: "My Health Records", ko: "나의 건강 기록" },
  "常用设置与健康记录": {
    en: "Common Settings and Health Records",
    ko: "자주 쓰는 설정과 건강 기록"
  },
  "常用设置和各类健康记录都在这里；账号和专属音色等设置由家人在家属端协助完成。": {
    en: "Common settings and health records are collected here. Family members can help with account and custom voice settings in the Family Portal.",
    ko: "자주 쓰는 설정과 건강 기록을 이곳에서 확인할 수 있습니다. 계정과 전용 음성 설정은 가족 화면에서 도움을 받을 수 있습니다."
  },
  "常用设置和各类健康记录都在这里；专属音色可以自己选择或录制。": {
    en: "Common settings and health records are collected here. You can select or record a custom voice yourself.",
    ko: "자주 쓰는 설정과 건강 기록을 이곳에서 확인할 수 있습니다. 전용 음성은 직접 선택하거나 녹음할 수 있습니다."
  },
  "这里集中显示服药、漏服、不适和用药变更记录。": {
    en: "Medication-taking, missed-dose, discomfort and medication-change records are collected here.",
    ko: "복약, 미복용, 불편 증상과 약 변경 기록을 이곳에 모아 표시합니다."
  },
  "这里只显示近 7 天明确记录为“没有服用”的漏服记录。": {
    en: "This shows only missed-dose entries explicitly recorded as not taken in the past seven days.",
    ko: "최근 7일 동안 ‘복용하지 않음’으로 명확히 기록된 미복용 항목만 표시합니다."
  },
  "请先选择进入哪一端": {
    en: "Choose where you want to sign in",
    ko: "로그인할 역할을 먼저 선택하세요"
  },
  "选择身份后，只会显示该身份对应的登录或注册表单。": {
    en: "After choosing a role, only the matching sign-in or registration form is shown.",
    ko: "역할을 선택하면 해당 역할의 로그인 또는 회원가입 양식만 표시됩니다."
  },
  "家庭账号身份": {
    en: "Family Account Role",
    ko: "가족 계정 역할"
  },
  "后台管理独立入口": {
    en: "Separate Administrator Entry",
    ko: "관리자 전용 입구"
  },
  "后台管理员不参与家庭账号切换，需要单独登录。": {
    en: "Administrator accounts are separate from family account switching and sign in independently.",
    ko: "관리자 계정은 가족 계정 전환에 포함되지 않으며 별도로 로그인합니다."
  },
  "后台管理员登录": {
    en: "Administrator Sign In",
    ko: "관리자 로그인"
  },
  "退出后台": {
    en: "Sign Out of Administration",
    ko: "관리자 로그아웃"
  },
  "切换账号只会在当前家庭已绑定的老人和家属账号之间进行。": {
    en: "Account switching only includes linked older-adult and family accounts in the current family.",
    ko: "계정 전환은 현재 가족에 연결된 어르신과 가족 계정 사이에서만 이루어집니다."
  },
  "当前身份": {
    en: "Current Role",
    ko: "현재 역할"
  },
  "更换身份": {
    en: "Change Role",
    ko: "역할 변경"
  },
  "仅展示当前家庭中已绑定的老人和家属账号，可在这里直接切换；账号资料、密码和删除操作不在这里提供。": {
    en: "Only existing linked older-adult and family accounts in the current family are shown for switching. Account editing, passwords and deletion are not available here.",
    ko: "현재 가족에 연결된 기존 어르신과 가족 계정만 표시해 전환할 수 있습니다. 계정 정보 편집, 비밀번호 확인, 삭제는 여기서 제공하지 않습니다."
  },
  "当前家庭连接码": {
    en: "Current Family Code",
    ko: "현재 가족 연결 코드"
  },
  "未绑定": {
    en: "Not Linked",
    ko: "연결되지 않음"
  },
  "当前账号": {
    en: "Current Account",
    ko: "현재 계정"
  },
  "当前家庭暂无{role}账号": {
    en: "No {role} account in the current family",
    ko: "현재 가족에 {role} 계정이 없습니다"
  },
  "账号切换失败，请稍后重试。": {
    en: "Account switching failed. Try again later.",
    ko: "계정 전환에 실패했습니다. 나중에 다시 시도하세요."
  },
  "请先选择登录身份": {
    en: "Choose a sign-in role first",
    ko: "로그인 역할을 먼저 선택하세요"
  },
  "账号、密码或登录身份不匹配": {
    en: "The account, password or selected role does not match",
    ko: "계정, 비밀번호 또는 선택한 역할이 일치하지 않습니다"
  },
  "后台管理员需要使用账号和密码单独登录，不能通过小智自动匹配。": {
    en: "Administrators must sign in separately with their account and password; automatic matching is unavailable.",
    ko: "관리자는 계정과 비밀번호로 별도 로그인해야 하며 자동 매칭은 사용할 수 없습니다."
  },
  "后台管理员账号需要单独登录，不能通过切换账号进入。": {
    en: "Administrator accounts must sign in separately and cannot be opened through account switching.",
    ko: "관리자 계정은 별도로 로그인해야 하며 계정 전환으로 열 수 없습니다."
  },
  "只能切换到当前家庭中已绑定的账号。": {
    en: "You can only switch to accounts linked to the current family.",
    ko: "현재 가족에 연결된 계정으로만 전환할 수 있습니다."
  },
  "只能删除当前登录账号，不能删除其他家庭账号。": {
    en: "You can only delete the currently signed-in account, not other family accounts.",
    ko: "현재 로그인한 계정만 삭제할 수 있으며 다른 가족 계정은 삭제할 수 없습니다."
  },
  "只能验证当前登录账号的密码": {
    en: "Only the currently signed-in account password can be verified",
    ko: "현재 로그인한 계정의 비밀번호만 확인할 수 있습니다"
  },
  "只能修改当前登录账号的信息": {
    en: "Only the currently signed-in account can be edited",
    ko: "현재 로그인한 계정 정보만 수정할 수 있습니다"
  },
  "只能注销当前登录账号": {
    en: "Only the currently signed-in account can be deleted",
    ko: "현재 로그인한 계정만 삭제할 수 있습니다"
  },
  "账号删除没有完成，请检查连接后重试。": {
    en: "Account deletion was not completed. Check the connection and try again.",
    ko: "계정 삭제가 완료되지 않았습니다. 연결을 확인한 후 다시 시도하세요."
  },
  "我在。请先选择老人、家属或后台管理员身份；家庭账号确认姓名或称呼后会从后台实时匹配，后台管理员需要单独输入账号和密码。密码默认隐藏，回答会自动朗读。": {
    en: "I am here. First choose the older adult, family member or administrator role. Family accounts are matched after confirming the name, while administrators must enter their account and password separately. Passwords stay hidden and answers are read aloud.",
    ko: "여기 있어요. 먼저 어르신, 가족 또는 관리자 역할을 선택하세요. 가족 계정은 이름 확인 후 백엔드에서 실시간 매칭하며, 관리자는 계정과 비밀번호를 별도로 입력해야 합니다. 비밀번호는 숨겨지고 답변은 자동으로 읽힙니다."
  },
  "后台管理员需要单独输入管理员账号和密码登录，不能按姓名自动填入或登录。": {
    en: "Administrators must enter their administrator account and password separately; automatic name matching or sign-in is unavailable.",
    ko: "관리자는 관리자 계정과 비밀번호를 별도로 입력해야 하며 이름으로 자동 입력하거나 로그인할 수 없습니다."
  },
  "已进入后台管理员登录。后台账号需要单独输入账号和密码，小智不会按姓名自动匹配或填入。": {
    en: "Administrator sign-in selected. Enter the administrator account and password separately; Xiaozhi will not automatically match or fill them by name.",
    ko: "관리자 로그인으로 전환했습니다. 관리자 계정과 비밀번호를 별도로 입력하세요. 샤오지는 이름으로 자동 매칭하거나 입력하지 않습니다."
  },
  "已选择家属身份。您有账号吗？有账号请说“有账号”，没有账号请说“没有账号”。": {
    en: "Family member role selected. Do you have an account? Say “Have an account” or “No account”.",
    ko: "가족 역할을 선택했습니다. 계정이 있습니까? ‘계정 있음’ 또는 ‘계정 없음’이라고 말하세요."
  },
  "已选择老人身份。您有账号吗？有账号请说“有账号”，没有账号请说“没有账号”。": {
    en: "Older adult role selected. Do you have an account? Say “Have an account” or “No account”.",
    ko: "어르신 역할을 선택했습니다. 계정이 있습니까? ‘계정 있음’ 또는 ‘계정 없음’이라고 말하세요."
  },
  "登录前请先选择身份：老人、家属，还是后台管理员？后台管理员需要单独密码登录。": {
    en: "Choose the sign-in role first: older adult, family member or administrator? Administrators must sign in separately with a password.",
    ko: "로그인 전에 어르신, 가족 또는 관리자 역할을 선택하세요. 관리자는 별도 비밀번호로 로그인해야 합니다."
  },
  "注册前请先选择身份：老人、家属，还是后台管理员？": {
    en: "Choose the registration role first: older adult, family member or administrator?",
    ko: "회원가입 전에 어르신, 가족 또는 관리자 역할을 선택하세요."
  },
  "重置密码前请先选择身份。后台管理员需要单独进入后台登录入口，不能使用家庭账号入口。": {
    en: "Choose a role before resetting the password. Administrators must use the separate administrator sign-in entry, not the family account entry.",
    ko: "비밀번호를 재설정하기 전에 역할을 선택하세요. 관리자는 가족 계정 입구가 아닌 별도 관리자 로그인 입구를 사용해야 합니다."
  },
  "登录前请先选择身份：老人、家属，还是后台管理员？": {
    en: "Choose the sign-in role first: older adult, family member or administrator?",
    ko: "로그인 전에 어르신, 가족 또는 관리자 역할을 선택하세요."
  },
  "请回答“老人”“家属”或“后台管理员”来选择登录身份。": {
    en: "Say “older adult”, “family member” or “administrator” to choose the sign-in role.",
    ko: "‘어르신’, ‘가족’ 또는 ‘관리자’라고 말해 로그인 역할을 선택하세요."
  },
  "请先选择登录身份，再匹配账号。": {
    en: "Choose the sign-in role before matching an account.",
    ko: "계정을 매칭하기 전에 로그인 역할을 선택하세요."
  },
  "仅展示当前家庭中已绑定的老人和家属账号；切换账号始终可用，编辑信息、查看密码和删除账号只对当前登录账号开放。": {
    en: "Only linked older-adult and family accounts in the current family are shown. Switching is always available, while editing, viewing the password and deleting are available only for the currently signed-in account.",
    ko: "현재 가족에 연결된 어르신과 가족 계정만 표시합니다. 계정 전환은 항상 가능하며 정보 편집, 비밀번호 보기, 삭제는 현재 로그인한 계정에서만 사용할 수 있습니다."
  },
  "仅当前登录账号可编辑账号信息": {
    en: "Only the currently signed-in account can edit account information",
    ko: "현재 로그인한 계정만 계정 정보를 편집할 수 있습니다"
  },
  "仅当前登录账号可删除账号": {
    en: "Only the currently signed-in account can be deleted",
    ko: "현재 로그인한 계정만 삭제할 수 있습니다"
  },
  "只能编辑当前登录账号的信息。": {
    en: "You can only edit the currently signed-in account.",
    ko: "현재 로그인한 계정의 정보만 편집할 수 있습니다."
  },
  "只能删除当前登录账号": {
    en: "Only the currently signed-in account can be deleted",
    ko: "현재 로그인한 계정만 삭제할 수 있습니다"
  },
  "编辑当前登录账号": {
    en: "Edit Current Account",
    ko: "현재 로그인 계정 편집"
  },
  "删除当前登录账号：{name}": {
    en: "Delete Current Account: {name}",
    ko: "현재 로그인 계정 삭제: {name}"
  },
  "请输入当前账号密码": {
    en: "Enter the current account password",
    ko: "현재 계정 비밀번호를 입력하세요"
  },
  "账号会话已失效，请重新登录后再修改": {
    en: "The account session has expired. Sign in again before editing.",
    ko: "계정 세션이 만료되었습니다. 다시 로그인한 후 수정하세요."
  },
  "不能直接切换到其他账号，请先退出当前账号再登录": {
    en: "You cannot switch to another account here. Sign out of the current account and sign in again.",
    ko: "여기서 다른 계정으로 전환할 수 없습니다. 현재 계정에서 로그아웃한 후 다시 로그인하세요."
  },
  "账号已停用": { en: "Account disabled", ko: "계정 비활성화" },
  "账号已恢复": { en: "Account restored", ko: "계정 복원" },
  "账号已删除": { en: "Account deleted", ko: "계정 삭제" },
  "内容复核更新": { en: "Content review updated", ko: "내용 검토 갱신" },
  "反馈处理更新": { en: "Feedback status updated", ko: "의견 처리 상태 갱신" },
  "后台管理操作": { en: "Administrative action", ko: "관리자 작업" },
  "用户问题反馈": { en: "User feedback", ko: "사용자 의견" },
  "中药材复核": { en: "Herbal medicine review", ko: "한약재 검토" },
  "药品复核": { en: "Medication review", ko: "의약품 검토" },
  "处理状态已更新": { en: "Status updated", ko: "처리 상태 갱신" },
  "复核状态已更新": { en: "Review status updated", ko: "검토 상태 갱신" },
  "状态已更新": { en: "Status updated", ko: "상태 갱신" },
  "再次更新处理结果": { en: "Update result again", ko: "처리 결과 다시 업데이트" },
  "再次运行对照": { en: "Run comparison again", ko: "비교 다시 실행" },
  "再次测试": { en: "Test again", ko: "다시 테스트" },
  "全站运行数据": { en: "Site-wide operational data", ko: "전체 사이트 운영 데이터" },
  "已验证": { en: "Verified", ko: "검증 완료" },
  "毫秒": { en: "ms", ko: "밀리초" },
  "页面中的次数来自全部老人、家属与家庭的全站汇总数据，不构成医疗有效率或真实世界疗效结论。": {
    en: "The counts on this page aggregate all older adults, family accounts and families across the site; they do not constitute medical effectiveness or real-world clinical outcome claims.",
    ko: "이 페이지의 수치는 사이트 전체의 모든 어르신, 가족 계정과 가족 데이터를 합산한 것이며 의료 효과나 실제 임상 결과를 의미하지 않습니다."
  },
  "填写处理说明": {
    en: "Enter handling notes",
    ko: "처리 설명 입력"
  },
  "保存中…": {
    en: "Saving…",
    ko: "저장 중…"
  },
  "识药查药 · 服药提醒 · 风险核对 · 家庭协同": {
    en: "Medicine ID & Search · Dose Reminders · Risk Checks · Family Care",
    ko: "약 식별·검색 · 복약 알림 · 위험 확인 · 가족 협력"
  },
  "拍照识药与用药风险核对": {
    en: "Photo medicine identification and risk checks",
    ko: "사진 약 식별 및 복약 위험 확인"
  },
  "家庭同步与协同照护": {
    en: "Family sync and coordinated care",
    ko: "가족 동기화 및 협력 돌봄"
  },
  "说“小智小智”唤醒，自动匹配账号": {
    en: "Say “Xiaozhi Xiaozhi” to wake it and match the account",
    ko: "‘샤오즈 샤오즈’라고 말해 깨우면 계정을 자동으로 찾습니다"
  },
  "请使用登录表单": {
    en: "Use the sign-in form",
    ko: "로그인 양식을 사용하세요"
  },
  "选择登录身份": {
    en: "Choose Sign-In Role",
    ko: "로그인 역할 선택"
  },
  "查药、用药与服药记录": {
    en: "Medicine lookup, use and dose records",
    ko: "약 검색, 복용 및 복약 기록"
  },
  "家庭协同与风险提醒": {
    en: "Family care and risk alerts",
    ko: "가족 협력 및 위험 알림"
  },
  "账号治理与运行分析": {
    en: "Account governance and operations analysis",
    ko: "계정 관리 및 운영 분석"
  },
  "手机、平板和电脑均可登录；请妥善保管家庭连接码。": {
    en: "Sign in on phone, tablet or computer; keep the family code safe.",
    ko: "휴대폰, 태블릿, 컴퓨터에서 로그인할 수 있습니다. 가족 연결 코드를 안전하게 보관하세요."
  },
  "服药提醒与漏服记录": {
    en: "Dose reminders and missed-dose records",
    ko: "복약 알림 및 미복용 기록"
  },
  "语音唤醒暂不可用": {
    en: "Voice wake is unavailable",
    ko: "음성 깨우기를 사용할 수 없습니다"
  },
  "关闭小智语音唤醒": {
    en: "Turn off Xiaozhi voice wake",
    ko: "샤오즈 음성 깨우기 끄기"
  },
  "开启小智语音唤醒": {
    en: "Turn on Xiaozhi voice wake",
    ko: "샤오즈 음성 깨우기 켜기"
  },
  "已开启，点击关闭语音唤醒": {
    en: "On. Select to turn off voice wake.",
    ko: "켜짐. 선택하면 음성 깨우기를 끕니다."
  },
  "已关闭，点击开启语音唤醒": {
    en: "Off. Select to turn on voice wake.",
    ko: "꺼짐. 선택하면 음성 깨우기를 켭니다."
  },
  "语音唤醒小智已开启。说“小智小智”即可唤醒，不需要时可以点击关闭。": {
    en: "Voice wake for Xiaozhi is on. Say “Xiaozhi Xiaozhi” to wake it, or select it to turn off.",
    ko: "샤오즈 음성 깨우기가 켜졌습니다. ‘샤오즈 샤오즈’라고 말해 깨우거나 선택해 끄세요."
  },
  "语音唤醒小智已关闭。": {
    en: "Voice wake for Xiaozhi is off.",
    ko: "샤오즈 음성 깨우기가 꺼졌습니다."
  },
  "语音唤醒小智已开启，说“小智小智”即可唤醒。": {
    en: "Voice wake for Xiaozhi is on. Say “Xiaozhi Xiaozhi” to wake it.",
    ko: "샤오즈 음성 깨우기가 켜졌습니다. ‘샤오즈 샤오즈’라고 말해 깨우세요."
  },
  "您好，我是小智用药助手。语音唤醒已开启，说“小智小智”即可唤醒，点语音唤醒按钮可关闭。": {
    en: "Hello, I am Xiaozhi Medication Assistant. Voice wake is on; say “Xiaozhi Xiaozhi” to wake me, or tap the voice-wake button to turn it off.",
    ko: "안녕하세요, 샤오즈 복약 도우미입니다. 음성 깨우기가 켜져 있습니다. ‘샤오즈 샤오즈’라고 말해 깨우거나 음성 깨우기 버튼을 눌러 끌 수 있습니다."
  },
  "您好，我是小智用药助手。您可以点击麦克风，直接和我说话。": {
    en: "Hello, I am Xiaozhi Medication Assistant. Tap the microphone to talk to me.",
    ko: "안녕하세요, 저는 샤오즈 복약 도우미입니다. 마이크를 눌러 바로 말씀하세요."
  },
  "小智用药助手已开启。您可以使用语音输入和我交流。": {
    en: "Xiaozhi Medication Assistant is on. You can talk to me using voice input.",
    ko: "샤오즈 복약 도우미가 켜졌습니다. 음성 입력으로 저와 대화할 수 있습니다."
  },
  "好的，稍后再提醒您。": {
    en: "Okay, I will remind you again later.",
    ko: "좋아요. 나중에 다시 알려드리겠습니다."
  },
  "好的，{minutes}分钟后再提醒您。": {
    en: "Okay, I will remind you again in {minutes} minutes.",
    ko: "좋아요. {minutes}분 후에 다시 알려드리겠습니다."
  },
  "好的，会按原定时间提醒您。": {
    en: "Okay, I will remind you at the originally scheduled time.",
    ko: "좋아요. 원래 예정된 시간에 알려드리겠습니다."
  },
  "{minutes} 分钟后提醒": {
    en: "Remind in {minutes} minutes",
    ko: "{minutes}분 후 알림"
  },
  "按原定时间提醒": {
    en: "Remind at the scheduled time",
    ko: "예정된 시간에 알림"
  },
  "查看这个药": {
    en: "View This Medicine",
    ko: "이 약 보기"
  },
  "服药提醒": {
    en: "Dose reminders",
    ko: "복약 알림"
  },
  "风险核对": {
    en: "Risk checks",
    ko: "위험 확인"
  },
  "健康摘要": {
    en: "Health summary",
    ko: "건강 요약"
  },
  "异常提醒": {
    en: "Alert notifications",
    ko: "이상 알림"
  },
  "协同照护": {
    en: "Coordinated care",
    ko: "협력 돌봄"
  },
  "账号管理": {
    en: "Account management",
    ko: "계정 관리"
  },
  "全站统计": {
    en: "Site-wide analytics",
    ko: "전체 사이트 통계"
  },
  "请填写账号、姓名或称呼和两次新密码；填写后点击“核对密码重置”。密码默认隐藏。": {
    en: "Enter the account, name or form of address, and the new password twice, then select Check Password Reset. The password stays hidden.",
    ko: "계정, 이름 또는 호칭과 새 비밀번호를 두 번 입력한 뒤 ‘비밀번호 재설정 확인’을 누르세요. 비밀번호는 숨겨집니다."
  },
  "请填写与账号对应的姓名或称呼，用于确认是您本人操作。": {
    en: "Enter the name or form of address associated with the account to confirm that this is you.",
    ko: "본인 확인을 위해 계정에 등록된 이름 또는 호칭을 입력하세요."
  },
  "与账号登记信息一致": {
    en: "Match the registered account name",
    ko: "계정에 등록된 이름과 일치"
  },
  "重置密码前请先选择身份：老人、家属，还是后台管理员？": {
    en: "Choose the role for password reset: older adult, family member or administrator?",
    ko: "비밀번호를 재설정할 역할을 선택하세요. 어르신, 가족 또는 관리자인가요?"
  },
  "重置密码。新密码默认隐藏，不会朗读": {
    en: "Reset the password. The new password stays hidden and is not read aloud.",
    ko: "비밀번호를 재설정합니다. 새 비밀번호는 숨겨지며 읽지 않습니다."
  },
  "姓名或称呼“{name}”已填入密码重置表单。": {
    en: "Name or form of address “{name}” was added to the password reset form.",
    ko: "이름 또는 호칭 “{name}”을(를) 비밀번호 재설정 양식에 입력했습니다."
  },
  "进入老人端": {
    en: "Enter Elder Portal",
    ko: "어르신 포털 입장"
  },
  "进入家属端": {
    en: "Enter Family Portal",
    ko: "가족 포털 입장"
  },
  "进入后台管理端": {
    en: "Enter Administration",
    ko: "관리자 포털 입장"
  },
  "创建老人账号并进入": {
    en: "Create Elder Account and Continue",
    ko: "어르신 계정 생성 후 입장"
  },
  "创建家属账号并进入": {
    en: "Create Family Account and Continue",
    ko: "가족 계정 생성 후 입장"
  },
  "创建后台账号并进入": {
    en: "Create Administrator Account and Continue",
    ko: "관리자 계정 생성 후 입장"
  },
  "导出档案、注销账号或退出当前登录。": {
    en: "Export records, delete the account or sign out.",
    ko: "기록을 내보내거나 계정을 삭제하거나 로그아웃합니다."
  },
  "朗读下面这句话，录制你的专属声音。": {
    en: "Read the sentence below to record your custom voice.",
    ko: "아래 문장을 읽어 전용 음성을 녹음하세요."
  },
  "正在生成专属音色…": {
    en: "Creating your custom voice…",
    ko: "전용 음성을 생성하는 중…"
  },
  "提醒中心": {
    en: "Notification Center",
    ko: "알림 센터"
  },
  "提醒与未读消息": {
    en: "Alerts and Unread Messages",
    ko: "알림 및 읽지 않은 메시지"
  },
  "共 {count} 条未读或待处理": {
    en: "{count} unread or pending items",
    ko: "읽지 않았거나 처리 대기 중인 항목 {count}개"
  },
  "暂无未读提醒": {
    en: "No unread alerts",
    ko: "읽지 않은 알림이 없습니다"
  },
  "关闭提醒中心": {
    en: "Close Notification Center",
    ko: "알림 센터 닫기"
  },
  "待处理提醒": {
    en: "Pending Alerts",
    ko: "처리 대기 알림"
  },
  "去处理": {
    en: "Handle",
    ko: "처리하기"
  },
  "未读消息": {
    en: "Unread Messages",
    ko: "읽지 않은 메시지"
  },
  "留言全部标为已读": {
    en: "Mark All Messages as Read",
    ko: "모든 메시지 읽음 처리"
  },
  "目前没有需要查看的提醒": {
    en: "There are no alerts to review",
    ko: "확인할 알림이 없습니다"
  },
  "新提醒：{title}": {
    en: "New alert: {title}",
    ko: "새 알림: {title}"
  },
  "新消息：{message}": {
    en: "New message: {message}",
    ko: "새 메시지: {message}"
  },
  "老人留言已标为已读，并同步到其他端。": {
    en: "The messages were marked as read and synced to other devices.",
    ko: "어르신 메시지를 읽음 처리하고 다른 기기에 동기화했습니다."
  },
  "已读状态暂时没有同步，请稍后重试。": {
    en: "Read status was not synced. Try again later.",
    ko: "읽음 상태를 동기화하지 못했습니다. 나중에 다시 시도하세요."
  },
  "提醒消息，{count} 条未读": {
    en: "Alerts, {count} unread",
    ko: "알림, 읽지 않음 {count}개"
  },
  "提醒消息": {
    en: "Alerts",
    ko: "알림"
  },
  "当前账号尚未登录，无法同步已读状态。": {
    en: "The current account is not signed in, so read status cannot be synced.",
    ko: "현재 계정이 로그인되지 않아 읽음 상태를 동기화할 수 없습니다."
  },
  "专属音色创建失败，请检查网络后重新录制。": {
    en: "Custom voice creation failed. Check the network and record again.",
    ko: "전용 음성 생성에 실패했습니다. 네트워크를 확인하고 다시 녹음하세요."
  },
  "没有听清这段录音，请在安静环境中靠近麦克风后重新录制。": {
    en: "We could not hear the recording clearly. Record again near the microphone in a quiet place.",
    ko: "녹음 내용을 선명하게 듣지 못했습니다. 조용한 곳에서 마이크 가까이 다시 녹음하세요."
  },
  "专属音色服务当前较忙，请稍后重试。": {
    en: "The custom voice service is busy. Try again later.",
    ko: "전용 음성 서비스가 현재 혼잡합니다. 잠시 후 다시 시도하세요."
  },
  "专属音色服务暂时不可用，请稍后重新录制。": {
    en: "The custom voice service is temporarily unavailable. Record again later.",
    ko: "전용 음성 서비스를 일시적으로 사용할 수 없습니다. 나중에 다시 녹음하세요."
  },
  "专属音色暂时没有准备好，请稍后重新录制。": {
    en: "The custom voice is not ready yet. Record again later.",
    ko: "전용 음성이 아직 준비되지 않았습니다. 나중에 다시 녹음하세요."
  },
  "专属音色删除服务暂时不可用，请稍后重试。": {
    en: "The custom voice deletion service is temporarily unavailable. Try again later.",
    ko: "전용 음성 삭제 서비스를 일시적으로 사용할 수 없습니다. 나중에 다시 시도하세요."
  },
  "服务暂时不可用，请稍后重试。": {
    en: "The service is temporarily unavailable. Try again later.",
    ko: "서비스를 일시적으로 사용할 수 없습니다. 나중에 다시 시도하세요."
  },
  "账号服务暂时不可用，请稍后重试。": {
    en: "The account service is temporarily unavailable. Try again later.",
    ko: "계정 서비스를 일시적으로 사용할 수 없습니다. 나중에 다시 시도하세요."
  },
  "切换账号没有完成，请稍后重试。": {
    en: "Account switching did not finish. Try again later.",
    ko: "계정 전환을 완료하지 못했습니다. 나중에 다시 시도하세요."
  },
  "账号状态更新失败": {
    en: "Account status update failed.",
    ko: "계정 상태를 업데이트하지 못했습니다."
  },
  "反馈状态保存失败": {
    en: "Feedback status could not be saved.",
    ko: "의견 상태를 저장하지 못했습니다."
  },
  "复核结果保存失败": {
    en: "Review result could not be saved.",
    ko: "검토 결과를 저장하지 못했습니다."
  },
  "同步没有完成，请稍后重试。": {
    en: "Sync did not finish. Try again later.",
    ko: "동기화를 완료하지 못했습니다. 나중에 다시 시도하세요."
  },
  "设置同步没有完成，请稍后重试。": {
    en: "Settings did not sync. Try again later.",
    ko: "설정을 동기화하지 못했습니다. 나중에 다시 시도하세요."
  },
  "读取数据没有完成，请稍后重试。": {
    en: "Data could not be loaded. Try again later.",
    ko: "데이터를 불러오지 못했습니다. 나중에 다시 시도하세요."
  },
  "云端数据删除没有完成，请稍后重试。": {
    en: "Cloud data deletion did not finish. Try again later.",
    ko: "클라우드 데이터 삭제를 완료하지 못했습니다. 나중에 다시 시도하세요."
  },
  "联系人同步没有完成，请稍后重试。": {
    en: "Contacts did not sync. Try again later.",
    ko: "연락처를 동기화하지 못했습니다. 나중에 다시 시도하세요."
  },
  "消息发送没有完成，请稍后重试。": {
    en: "The message was not sent. Try again later.",
    ko: "메시지를 보내지 못했습니다. 나중에 다시 시도하세요."
  },
  "已读状态同步没有完成，请稍后重试。": {
    en: "Read status did not sync. Try again later.",
    ko: "읽음 상태를 동기화하지 못했습니다. 나중에 다시 시도하세요."
  },
  "记录状态同步没有完成，请稍后重试。": {
    en: "Record status did not sync. Try again later.",
    ko: "기록 상태를 동기화하지 못했습니다. 나중에 다시 시도하세요."
  },
  "核对状态同步没有完成，请稍后重试。": {
    en: "Review status did not sync. Try again later.",
    ko: "확인 상태를 동기화하지 못했습니다. 나중에 다시 시도하세요."
  },
  "智能识图服务暂时不可用，请稍后重试。": {
    en: "Smart image recognition is temporarily unavailable. Try again later.",
    ko: "스마트 이미지 인식을 일시적으로 사용할 수 없습니다. 나중에 다시 시도하세요."
  },
  "有待同步修改": {
    en: "Changes waiting to sync",
    ko: "동기화 대기 중인 변경 사항"
  }
};

Object.assign(translations, {
  "北京话": { en: "Beijing Mandarin", ko: "베이징 방언" },
  "河北话": { en: "Hebei dialect", ko: "허베이 방언" },
  "山西话（晋语）": { en: "Shanxi (Jin)", ko: "산시성 방언(진어)" },
  "重庆话": { en: "Chongqing dialect", ko: "충칭 방언" },
  "云南话": { en: "Yunnan dialect", ko: "윈난 방언" },
  "贵州话": { en: "Guizhou dialect", ko: "구이저우 방언" },
  "湖北话": { en: "Hubei dialect", ko: "후베이 방언" },
  "甘肃/宁夏话": { en: "Gansu / Ningxia dialect", ko: "간쑤·닝샤 방언" },
  "安徽话": { en: "Anhui dialect", ko: "안후이 방언" },
  "江苏话": { en: "Jiangsu dialect", ko: "장쑤 방언" },
  "浙江话": { en: "Zhejiang dialect", ko: "저장 방언" },
  "潮汕话": { en: "Teochew (Chaoshan)", ko: "차오산어" },
  "福州话（闽东）": { en: "Fuzhou (Min Dong)", ko: "푸저우어(민둥어)" },
  "莆仙话": { en: "Puxian (Putian)", ko: "푸시안어" },
  "海南话": { en: "Hainanese", ko: "하이난어" },
  "广西平话": { en: "Guangxi Pinghua", ko: "광시 핑화" },
  "台湾话": { en: "Taiwanese", ko: "대만어" },
  "未发现已知问题": { en: "No Known Issue Found", ko: "알려진 문제 없음" },
  "需要核实": { en: "Needs Verification", ko: "확인 필요" },
  "高风险 · 先问医生": { en: "High Risk · Ask a Doctor First", ko: "고위험 · 의사에게 먼저 문의" },
  "资料不足": { en: "Insufficient Information", ko: "정보 부족" },
  "紧急 · 立即求助": { en: "Emergency · Get Help Now", ko: "응급 · 즉시 도움 요청" },
  "这条回答没有足够来源，系统不会继续给出具体用药动作。": {
    en: "This answer does not have enough supporting sources, so no specific medication action will be given.",
    ko: "이 답변은 근거 자료가 충분하지 않아 구체적인 복약 행동을 안내하지 않습니다."
  },
  "整理资料，尚未完成医药专业审核": {
    en: "Compiled reference, not yet professionally reviewed",
    ko: "정리 자료이며 아직 의약 전문 검토를 거치지 않았습니다"
  },
  "回答依据": { en: "Answer Sources", ko: "답변 근거" },
  "正在准备朗读": { en: "Preparing Read-Aloud", ko: "읽어주기 준비 중" },
  "朗读已暂停": { en: "Read-Aloud Paused", ko: "읽어주기 일시정지" },
  "正在朗读": { en: "Reading Aloud", ko: "읽어주는 중" },
  "停止朗读": { en: "Stop Reading", ko: "읽어주기 중지" },
  "稍后处理": { en: "Handle Later", ko: "나중에 처리" },
  "到吃药时间啦": { en: "It's Time for Your Medicine", ko: "약 먹을 시간입니다" },
  "需要帮助，联系 {name}": { en: "Need help? Contact {name}", ko: "도움이 필요하면 {name}에게 연락하세요" },
  "这里只是提醒，不会替您决定停药或调整剂量。": {
    en: "This is only a reminder and does not decide whether to stop or change your dose.",
    ko: "이 알림은 복약을 중단하거나 용량을 조절하도록 결정하지 않습니다."
  },
  "关闭求助页面": { en: "Close Emergency Help", ko: "긴급 도움 닫기" },
  "好的，已经打开求助页面。您可以直接联系家人，紧急时拨打 120。": {
    en: "Emergency help is open. You can contact your family now, and call 120 if it is urgent.",
    ko: "긴급 도움 화면을 열었습니다. 지금 가족에게 연락할 수 있으며, 긴급하면 120에 전화하세요."
  },
  "拍照加药时保存的药品原图": {
    en: "Original medicine photo saved when adding it by camera",
    ko: "사진으로 약을 추가할 때 저장한 원본 사진"
  },
  "原图已保存到当前药物。": {
    en: "The original photo has been saved to this medicine.",
    ko: "원본 사진을 현재 약에 저장했습니다."
  },
  "这张旧记录的原图已在同步时丢失，请重新补拍。": {
    en: "The original photo for this older record was lost during sync. Take a new photo to restore it.",
    ko: "이전 기록의 원본 사진이 동기화 중에 사라졌습니다. 다시 촬영해 복원하세요."
  },
  "还没保存药品原图，可以拍照或从相册补充。": {
    en: "No original medicine photo has been saved yet. Take a photo or choose one from the album.",
    ko: "아직 약 원본 사진이 없습니다. 촬영하거나 앨범에서 선택하세요."
  },
  "更换原图": { en: "Replace Photo", ko: "원본 사진 교체" },
  "补拍原图": { en: "Take Original Photo", ko: "원본 사진 다시 촬영" },
  "药品原图": { en: "Original Medicine Photo", ko: "약 원본 사진" },
  "拍清药盒或说明书上的药名和规格": {
    en: "Keep the medicine name and strength clear on the box or label",
    ko: "약 상자나 설명서의 약 이름과 규격이 선명하게 보이도록 촬영하세요"
  },
  "拍摄原图": { en: "Take Original Photo", ko: "원본 촬영" },
  "小智长期记忆": { en: "Xiaozhi Long-Term Memory", ko: "샤오즈 장기 기억" },
  "这里只保存称呼、喜好、日常习惯和家人称呼，换对话或换设备后会继续参考。": {
    en: "Only preferred names, likes, routines, and family terms are saved for use across conversations and devices.",
    ko: "호칭, 좋아하는 것, 생활 습관, 가족 호칭만 저장하며 다른 대화나 기기에서도 참고합니다."
  },
  "添加一条记忆": { en: "Add a Memory", ko: "기억 추가" },
  "例如：我喜欢早上散步": {
    en: "For example: I like morning walks",
    ko: "예: 아침 산책을 좋아해요"
  },
  "添加记忆": { en: "Add Memory", ko: "기억 추가" },
  "保存": { en: "Save", ko: "저장" },
  "修改记忆内容": { en: "Edit memory", ko: "기억 내용 수정" },
  "修改记忆：{content}": {
    en: "Edit memory: {content}",
    ko: "기억 수정: {content}"
  },
  "删除记忆：{content}": {
    en: "Delete memory: {content}",
    ko: "기억 삭제: {content}"
  },
  "还没有长期记忆。您可以直接告诉小智“请记住……”": {
    en: "There are no long-term memories yet. You can tell Xiaozhi, “Please remember…”",
    ko: "아직 장기 기억이 없습니다. 샤오즈에게 ‘기억해 주세요…’라고 말할 수 있습니다."
  },
  "清空全部": { en: "Clear All", ko: "모두 지우기" },
  "确定清空全部长期记忆吗？清空后小智不会再参考这些内容。": {
    en: "Clear all long-term memories? Xiaozhi will stop using them.",
    ko: "모든 장기 기억을 지울까요? 지우면 샤오즈가 더 이상 참고하지 않습니다."
  },
  "已添加长期记忆": {
    en: "Long-term memory added",
    ko: "장기 기억을 추가했습니다"
  },
  "已修改长期记忆": {
    en: "Long-term memory updated",
    ko: "장기 기억을 수정했습니다"
  },
  "已删除这条长期记忆": {
    en: "Long-term memory deleted",
    ko: "이 장기 기억을 삭제했습니다"
  },
  "已清空长期记忆": {
    en: "Long-term memories cleared",
    ko: "장기 기억을 모두 지웠습니다"
  },
  "这条内容不能保存，请避免密码、验证码或健康隐私信息": {
    en: "This item cannot be saved here. Do not include passwords, verification codes, or health privacy details.",
    ko: "이 내용은 저장할 수 없습니다. 비밀번호, 인증 번호, 건강 개인정보는 입력하지 마세요."
  },
  "家庭消息": { en: "Family Messages", ko: "가족 메시지" },
  "回电请求": { en: "Callback Request", ko: "전화 회신 요청" },
  "开药或取药请求": {
    en: "Medicine Refill or Pickup Request",
    ko: "약 처방·수령 요청"
  },
  "给家人留言、请求回电或请家人协助开药取药，消息会实时同步到家属端。": {
    en: "Send a message, request a callback, or ask family to help with medicine. Messages sync to the family portal in real time.",
    ko: "메시지, 전화 회신, 약 처방·수령 도움을 요청하면 가족 페이지에 실시간으로 동기화됩니다."
  },
  "查看老人留言并直接回复，已读状态会同步回老人端。": {
    en: "Read the older adult's messages and reply directly. Read status syncs back to the elder device.",
    ko: "어르신 메시지를 확인하고 직접 답장하세요. 읽음 상태는 어르신 화면에 동기화됩니다."
  },
  "还没有可联系的家人，请先让家属添加紧急联系人。": {
    en: "There is no family contact yet. Ask family to add an emergency contact first.",
    ko: "연락할 가족이 아직 없습니다. 가족이 긴급 연락처를 먼저 추가하도록 해 주세요."
  },
  "老人请家人尽快回电话": {
    en: "The older adult asked for a callback",
    ko: "어르신이 전화 회신을 요청했습니다"
  },
  "老人请家人协助开药或取药": {
    en: "The older adult asked family for medicine help",
    ko: "어르신이 약 처방·수령 도움을 요청했습니다"
  },
  "已发送给{recipient}，家属端会实时收到。": {
    en: "Sent to {recipient}. The family portal will receive it in real time.",
    ko: "{recipient}에게 전송했습니다. 가족 페이지에 실시간으로 표시됩니다."
  },
  "回复已发送到老人端。": {
    en: "Reply sent to the elder device.",
    ko: "답장을 어르신 화면으로 보냈습니다."
  },
  "回复尚未发送，请检查网络后重试。": {
    en: "The reply was not sent. Check the network and try again.",
    ko: "답장을 보내지 못했습니다. 네트워크를 확인한 뒤 다시 시도하세요."
  },
  "已把家属消息标记为已读。": {
    en: "Family messages marked as read.",
    ko: "가족 메시지를 읽음으로 표시했습니다."
  },
  "已把老人留言标记为已读，老人端会同步看到。": {
    en: "The older adult's messages were marked as read and will sync to the elder device.",
    ko: "어르신 메시지를 읽음으로 표시했으며 어르신 화면에 동기화됩니다."
  },
  "已读状态暂时没有同步，请稍后重试。": {
    en: "Read status did not sync yet. Try again shortly.",
    ko: "읽음 상태가 아직 동기화되지 않았습니다. 잠시 후 다시 시도하세요."
  },
  "发给哪位家人": { en: "Send to", ko: "받는 가족" },
  "暂无家属联系人": { en: "No family contact", ko: "가족 연락처 없음" },
  "请尽快回电话": { en: "Ask for a Call Back", ko: "전화 회신 요청" },
  "直接拨打{recipient}的电话": {
    en: "Call {recipient}",
    ko: "{recipient}에게 바로 전화"
  },
  "请帮我开药或取药": {
    en: "Ask for Medicine Help",
    ko: "약 처방·수령 도움 요청"
  },
  "直接给家人发消息": {
    en: "Message Family Directly",
    ko: "가족에게 직접 메시지 보내기"
  },
  "回复老人": { en: "Reply to Older Adult", ko: "어르신에게 답장" },
  "例如：我下午去复诊，回来再联系。": {
    en: "For example: I am going to a follow-up visit this afternoon.",
    ko: "예: 오후에 진료를 보고 다시 연락할게요."
  },
  "例如：收到了，我下午过去看您。": {
    en: "For example: Got it. I will come see you this afternoon.",
    ko: "예: 알겠어요. 오후에 찾아뵐게요."
  },
  "发送消息": { en: "Send Message", ko: "메시지 보내기" },
  "已读": { en: "Read", ko: "읽음" },
  "已发送，未读": { en: "Sent, unread", ko: "전송됨, 읽지 않음" },
  "来自家属": { en: "From family", ko: "가족이 보냄" },
  "发给家人": { en: "Sent to family", ko: "가족에게 보냄" },
  "发给：{name}": { en: "Sent to: {name}", ko: "받는 사람: {name}" },
  "把收到的消息标为已读": {
    en: "Mark Received Messages as Read",
    ko: "받은 메시지 읽음 처리"
  },
  "还没有双方消息，可以直接在下面发送。": {
    en: "There are no messages yet. Send the first one below.",
    ko: "아직 주고받은 메시지가 없습니다. 아래에서 보내 보세요."
  },
  "请尽快给我回个电话。": {
    en: "Please call me back as soon as you can.",
    ko: "가능하면 빨리 전화해 주세요."
  },
  "方便时请帮我开药或取药，谢谢。": {
    en: "When convenient, please help me refill or collect my medicine. Thank you.",
    ko: "괜찮을 때 약을 받거나 처방받을 수 있게 도와주세요. 감사합니다."
  },
  "您要请{recipient}尽快给您回电话。确认后才会发送，可以吗？": {
    en: "You want to ask {recipient} to call you back as soon as possible. Send it after confirmation?",
    ko: "{recipient}에게 빠른 전화 회신을 요청합니다. 확인 후 보낼까요?"
  },
  "您要请{recipient}帮您开药或取药。确认后才会发送，可以吗？": {
    en: "You want to ask {recipient} to help refill or collect your medicine. Send it after confirmation?",
    ko: "{recipient}에게 약 처방·수령 도움을 요청합니다. 확인 후 보낼까요?"
  },
  "您要给{recipient}发消息：“{message}”。确认后才会发送，可以吗？": {
    en: "You want to send {recipient}: “{message}”. Send it after confirmation?",
    ko: "{recipient}에게 “{message}” 메시지를 보냅니다. 확인 후 보낼까요?"
  },
  "好的，已经请{recipient}尽快给您回电话，家属端会马上收到。": {
    en: "Okay. I asked {recipient} to call you back. The family portal has been notified.",
    ko: "좋아요. {recipient}에게 전화 회신을 요청했으며 가족 페이지에 알렸습니다."
  },
  "好的，已经把开药或取药请求发给{recipient}，家属端会马上收到。": {
    en: "Okay. The medicine request was sent to {recipient}. The family portal has been notified.",
    ko: "좋아요. 약 처방·수령 요청을 {recipient}에게 보냈으며 가족 페이지에 알렸습니다."
  },
  "好的，已经给{recipient}发送留言。对方看到后可以在家属端回复您。": {
    en: "Okay. The message was sent to {recipient}. They can reply from the family portal.",
    ko: "좋아요. {recipient}에게 메시지를 보냈습니다. 상대는 가족 페이지에서 답장할 수 있습니다."
  },
  "绑定家属账号 {index}": {
    en: "Linked family account {index}",
    ko: "연결할 가족 계정 {index}"
  },
  "不绑定具体家属账号": {
    en: "No specific family account",
    ko: "특정 가족 계정 연결 안 함"
  },
  "这位家人还没有绑定家属账号，暂时不能定向发送。请先在家属端账号管理中完成绑定。": {
    en: "This family member is not linked to a family account, so a private message cannot be sent yet. Link the account first.",
    ko: "이 가족에게 연결된 가족 계정이 없어 비공개 메시지를 보낼 수 없습니다. 먼저 계정을 연결해 주세요."
  },
  "没有找到与{recipient}绑定的家属账号，暂时不能定向发送。请先在家属账号管理中完成绑定。": {
    en: "No family account is linked to {recipient}, so a private message cannot be sent yet. Link the account first.",
    ko: "{recipient}에게 연결된 가족 계정을 찾을 수 없어 비공개 메시지를 보낼 수 없습니다. 먼저 계정을 연결해 주세요."
  },
  "消息已保存在本机，联网并登录后会自动同步给{recipient}。": {
    en: "The message is saved on this device and will sync to {recipient} after network and sign-in are available.",
    ko: "메시지를 이 기기에 저장했습니다. 네트워크와 로그인이 가능해지면 {recipient}에게 자동으로 동기화됩니다."
  },
  "消息已保存在本机，网络恢复后会自动同步。": {
    en: "The message is saved on this device and will sync when the network returns.",
    ko: "메시지를 이 기기에 저장했습니다. 네트워크가 복구되면 자동으로 동기화됩니다."
  },
  "正在发送给{recipient}…": {
    en: "Sending to {recipient}…",
    ko: "{recipient}에게 보내는 중…"
  },
  "正在发送": {
    en: "Sending",
    ko: "전송 중"
  },
  "发送失败，仅本机保存": {
    en: "Failed to send; saved on this device only",
    ko: "전송 실패, 이 기기에만 저장됨"
  },
  "仅本机保存，等待同步": {
    en: "Saved on this device; waiting to sync",
    ko: "이 기기에 저장됨, 동기화 대기 중"
  },
  "已送达，未读": {
    en: "Delivered, unread",
    ko: "전달됨, 읽지 않음"
  },
  "重试发送": {
    en: "Retry sending",
    ko: "다시 전송"
  },
  "消息暂时没有发送到家属端，已保存在本机，请稍后重试。": {
    en: "The message has not reached the family portal yet. It is saved on this device; please try again shortly.",
    ko: "메시지가 아직 가족 화면에 전달되지 않았습니다. 이 기기에 저장했으니 잠시 후 다시 시도해 주세요."
  },
  "消息已保存在本机，但暂时没有发送到家属端，请稍后重试。": {
    en: "The message is saved on this device, but it has not reached the family portal yet. Please try again shortly.",
    ko: "메시지는 이 기기에 저장되었지만 아직 가족 화면에 전달되지 않았습니다. 잠시 후 다시 시도해 주세요."
  },
  "消息已保存在本机，登录或联网后再同步。": {
    en: "The message is saved on this device and will sync after you sign in or reconnect.",
    ko: "메시지는 이 기기에 저장되었으며 로그인하거나 다시 연결되면 동기화됩니다."
  },
  "当前账号尚未登录，无法发送回复。": {
    en: "This account is not signed in, so a reply cannot be sent.",
    ko: "현재 계정이 로그인되지 않아 답장을 보낼 수 없습니다."
  },
  "当前账号尚未登录，无法同步已读状态。": {
    en: "This account is not signed in, so read status cannot be synced.",
    ko: "현재 계정이 로그인되지 않아 읽음 상태를 동기화할 수 없습니다."
  },
  "如果正在胸痛、呼吸困难、意识不清或严重过敏，请立即拨打 120。": {
    en: "If you have chest pain, difficulty breathing, reduced consciousness, or a severe allergic reaction, call 120 immediately.",
    ko: "흉통, 호흡 곤란, 의식 저하 또는 심한 알레르기 반응이 있으면 즉시 120에 전화하세요."
  },
  "现在需要帮助": { en: "I Need Help Now", ko: "지금 도움이 필요합니다" },
  "一键拨打 120": { en: "Call 120", ko: "120 바로 걸기" },
  "一键拨打 110": { en: "Call 110", ko: "110 바로 걸기" },
  "紧急联系人": { en: "Emergency Contacts", ko: "긴급 연락처" },
  "系统会先发送摘要，不会自动静默拨打 120/110。": {
    en: "The system first sends a summary and will not silently call 120/110.",
    ko: "시스템은 먼저 요약을 보내며 120/110으로 자동 전화하지 않습니다."
  },
  "拨打电话": { en: "Call", ko: "전화하기" },
  "已发送求助摘要": { en: "Help Summary Sent", ko: "도움 요약 전송됨" },
  "通知已授权家属": { en: "Notify Authorized Family", ko: "승인된 가족에게 알리기" },
  "通知发送失败，请直接拨打电话。": {
    en: "Failed to send the notification. Please call directly.",
    ko: "알림 전송에 실패했습니다. 직접 전화하세요."
  },
  "急救中心": { en: "Emergency Medical Services", ko: "구급 센터" },
  "报警服务台": { en: "Police Emergency Service", ko: "경찰 신고 센터" },
  "老人已点击一键拨打 {number}，请立即联系并确认老人当前状态。": { en: "The older adult pressed one-click call {number}. Contact them immediately and confirm their condition.", ko: "어르신이 {number} 원클릭 전화를 눌렀습니다. 즉시 연락해 현재 상태를 확인하세요." },
  "老人发起紧急求助，请立即联系并确认当前状态。": { en: "The older adult requested emergency help. Contact them immediately and confirm their condition.", ko: "어르신이 긴급 도움을 요청했습니다. 즉시 연락해 현재 상태를 확인하세요." },
  "老人请求拨打 {number}": { en: "Older Adult Requested a Call to {number}", ko: "어르신이 {number} 전화를 요청함" },
  "一键拨打 {number}": { en: "One-Tap Call {number}", ko: "{number} 바로 걸기" },
  "一键拨打 {number} 并通知授权家属": { en: "One-tap call {number} and notify authorized family", ko: "{number} 바로 걸기 및 승인된 가족에게 알리기" },
  "网络暂不可用，求助已保存在本机，恢复网络后会自动同步；请同时直接拨打电话。": { en: "The network is unavailable. The request is saved on this device and will sync when online; please also call directly.", ko: "네트워크를 사용할 수 없습니다. 요청을 이 기기에 저장했으며 연결되면 동기화됩니다. 직접 전화도 시도하세요." },
  "拨打{name}的电话": { en: "Call {name}", ko: "{name}에게 전화" },
  "已向设备发送 {number} 拨号请求。若电话没有自动打开，请立即手动拨打 {number}。": { en: "A call request for {number} was sent to this device. If the dialer does not open, call {number} manually now.", ko: "기기에 {number} 전화 요청을 보냈습니다. 전화 앱이 열리지 않으면 지금 직접 {number}로 전화하세요." },
  "已向设备发送拨打 {number} 的请求。若电话没有自动打开，请手动拨打。": { en: "A call request for {number} was sent to this device. If the dialer does not open, call manually.", ko: "기기에 {number} 전화 요청을 보냈습니다. 전화 앱이 열리지 않으면 직접 전화하세요." },
  "当前设备无法直接调起电话，请立即手动拨打 {number}。": { en: "This device cannot open the dialer directly. Call {number} manually now.", ko: "이 기기에서 전화 앱을 직접 열 수 없습니다. 지금 {number}로 직접 전화하세요." },
  "正在发送求助摘要…": { en: "Sending help summary…", ko: "도움 요약을 보내는 중…" },
  "您已经关闭紧急求助联系家人。120/110 一键拨号仍可使用，也可以在“我的”里重新开启。": {
    en: "Family notification for emergency help is turned off. One-tap calling to 120/110 still works, and you can turn it back on in Profile.",
    ko: "긴급 도움 시 가족 알림이 꺼져 있습니다. 120/110 바로 걸기는 계속 사용할 수 있으며 내 정보에서 다시 켤 수 있습니다."
  },
  "紧急求助，可拖动": { en: "Emergency Help (draggable)", ko: "긴급 도움(드래그 가능)" },
  "紧急求助（可拖动）": { en: "Emergency Help (draggable)", ko: "긴급 도움(드래그 가능)" },
  "求助": { en: "SOS", ko: "도움" },
  "关闭相机": { en: "Close Camera", ko: "카메라 닫기" },
  "摄像头实时画面": { en: "Live Camera Preview", ko: "실시간 카메라 화면" },
  "剂型安全提醒": { en: "Dosage Form Safety", ko: "제형 안전 안내" },
  "能不能掰开": { en: "Can it be split?", ko: "쪼개도 되나요?" },
  "能不能嚼碎": { en: "Can it be chewed?", ko: "씹어도 되나요?" },
  "能不能碾碎": { en: "Can it be crushed?", ko: "부숴도 되나요?" },
  "关闭手写输入": { en: "Close Handwriting", ko: "손글씨 입력 닫기" },
  "手写输入画板": { en: "Handwriting Canvas", ko: "손글씨 입력판" },
  "还有没有其他药？": { en: "Any other medicines?", ko: "다른 약도 있나요?" },
  "还要一起吃别的药吗？": { en: "Are you also taking other medicines?", ko: "함께 복용하는 다른 약이 있나요?" },
  "主动核对重复成分和联合用药风险，最多选择 4 种。": {
    en: "Check for duplicate ingredients and interaction risks. Select up to 4 medicines.",
    ko: "중복 성분과 병용 위험을 확인합니다. 최대 4개까지 선택하세요."
  },
  "怎么做：": { en: "What to do:", ko: "이렇게 하세요:" },
  "页面载入异常": { en: "Page Load Error", ko: "페이지 로드 오류" },
  "这个页面没有正常显示": { en: "This page did not display correctly", ko: "이 페이지가 정상적으로 표시되지 않았습니다" },
  "页面没有找到": { en: "Page Not Found", ko: "페이지를 찾을 수 없습니다" },
  "这个地址不存在，您的用药档案没有受到影响。": {
    en: "This address does not exist. Your medication profile has not been affected.",
    ko: "이 주소는 존재하지 않습니다. 복약 정보에는 영향이 없습니다."
  },
  "我们回到今天该做的事": { en: "Return to Today", ko: "오늘 할 일로 돌아가기" }
});

Object.assign(translations, {
  "处理提醒": { en: "Handle Alert", ko: "알림 처리" },
  "关闭提醒处理": { en: "Close Alert Handling", ko: "알림 처리 닫기" },
  "SOS 求助": { en: "SOS Request", ko: "SOS 요청" },
  "老人说身体不舒服": { en: "Older Adult Feels Unwell", ko: "어르신이 몸이 불편하다고 합니다" },
  "需要尽快处理": { en: "Needs Prompt Attention", ko: "빠른 처리가 필요합니다" },
  "需要处理药物：{name}": {
    en: "Medicine requiring action: {name}",
    ko: "처리할 약: {name}"
  },
  "需要处理开药或取药请求": {
    en: "A refill or pickup request needs attention",
    ko: "처방 또는 수령 요청을 처리해야 합니다"
  },
  "剩余可服：{count} 次": {
    en: "Doses remaining: {count}",
    ko: "남은 복용 횟수: {count}회"
  },
  "服药后身体不适": {
    en: "Discomfort After Medication",
    ko: "복약 후 몸이 불편합니다"
  },
  "查看药物详情": { en: "View Medicine Details", ko: "약 상세 보기" },
  "查看复诊摘要": { en: "View Follow-Up Summary", ko: "진료 요약 보기" },
  "先立即联系老人，确认当前状态；出现胸痛、呼吸困难、意识异常、严重过敏或明显出血时请直接拨打 120 或安排送医。保存处理结果后会同步到老人端。": {
    en: "Contact the older adult immediately and confirm their current condition. If chest pain, breathing difficulty, altered consciousness, severe allergy, or obvious bleeding occurs, call 120 or arrange urgent medical care. The saved result will sync to the elder's device.",
    ko: "어르신에게 즉시 연락해 현재 상태를 확인하세요. 가슴 통증, 호흡 곤란, 의식 이상, 심한 알레르기 또는 뚜렷한 출혈이 있으면 바로 120에 전화하거나 응급 진료를 받도록 하세요. 저장한 처리 결과는 어르신 기기에 동기화됩니다."
  },
  "先联系老人确认当前感受，出现胸痛、呼吸困难、意识异常或明显出血时请立即拨打 120 或安排送医。处理结果和回复会同步到老人端及其他家属。": {
    en: "Contact the older adult first and confirm how they feel. If chest pain, breathing difficulty, altered consciousness, or obvious bleeding occurs, call 120 or arrange urgent medical care immediately. The result and reply will sync to the elder's device and other family members.",
    ko: "어르신에게 먼저 연락해 현재 증상을 확인하세요. 가슴 통증, 호흡 곤란, 의식 이상 또는 뚜렷한 출혈이 있으면 즉시 120에 전화하거나 응급 진료를 받도록 하세요. 처리 결과와 답장은 어르신 기기와 다른 가족에게 동기화됩니다."
  },
  "先核对药名、剩余次数和老人实际需求，再记录处理结果。选择“已开药或取药”后，老人端会实时收到处理状态和回复。": {
    en: "First check the medicine name, remaining doses, and what the older adult actually needs, then record the result. After selecting Refill Arranged or Collected, the elder's device receives the status and reply in real time.",
    ko: "약 이름, 남은 복용 횟수, 어르신의 실제 요청을 확인한 뒤 처리 결과를 기록하세요. ‘처방 또는 수령 완료’를 선택하면 어르신 기기에 처리 상태와 답장이 실시간으로 전송됩니다."
  },
  "请尽快回电联系老人，确认是否需要其他帮助；处理后记录结果并发送回复。": {
    en: "Call the older adult back as soon as possible and check whether they need other help. Record the outcome and send a reply after handling it.",
    ko: "가능한 한 빨리 어르신에게 전화해 다른 도움이 필요한지 확인하세요. 처리 후 결과를 기록하고 답장을 보내세요."
  },
  "先确认老人需要开药还是取药，并核对药名；处理后记录结果并回复老人。": {
    en: "First confirm whether the older adult needs a refill or medicine pickup, and check the medicine name. Record the result and reply after handling it.",
    ko: "어르신에게 처방이 필요한지 약을 받아야 하는지 확인하고 약 이름을 맞춰 보세요. 처리 후 결과를 기록하고 답장을 보내세요."
  },
  "先确认老人当前状态，再记录处理结果并同步给老人。": {
    en: "First confirm the older adult's current condition, then record the outcome and sync it to them.",
    ko: "어르신의 현재 상태를 확인한 뒤 처리 결과를 기록해 동기화하세요."
  }
});

Object.assign(translations, {
  "快捷回复": { en: "Quick Reply", ko: "빠른 회신" },
  "处理结果": { en: "Outcome", ko: "처리 결과" },
  "回复并处理": { en: "Reply and Handle", ko: "답장 및 처리" },
  "{name}快用完了，记录如何补药": {
    en: "{name} is running low. Record how it will be refilled.",
    ko: "{name}이(가) 곧 떨어집니다. 보충 방법을 기록하세요."
  },
  "{name}已经用完了，记录如何补药": {
    en: "{name} has run out. Record how it will be refilled.",
    ko: "{name}이(가) 떨어졌습니다. 보충 방법을 기록하세요."
  },
  "{name}只剩{count}次，记录如何补药": {
    en: "Only {count} doses of {name} remain. Record how it will be refilled.",
    ko: "{name}이(가) {count}회만 남았습니다. 보충 방법을 기록하세요."
  },
  "药快用完了，记录如何补药": {
    en: "Medicine is running low. Record how it will be refilled.",
    ko: "약이 곧 떨어집니다. 보충 방법을 기록하세요."
  },
  "我来安排{name}": {
    en: "I will arrange {name}",
    ko: "{name} 처방을 제가 준비할게요"
  },
  "我来安排补药": {
    en: "I will arrange the refill",
    ko: "제가 보충을 준비할게요"
  },
  "已经开好药": {
    en: "The medicine is ready",
    ko: "약 준비가 끝났습니다"
  },
  "{name}我下午送过去": {
    en: "I will bring {name} this afternoon",
    ko: "{name}을(를) 오후에 가져다드릴게요"
  },
  "我下午送过去": {
    en: "I will bring it this afternoon",
    ko: "오후에 가져다드릴게요"
  },
  "例如：{name}已经开好，晚上送过去": {
    en: "For example: {name} is ready and will be delivered this evening",
    ko: "예: {name} 준비를 마쳤고 저녁에 가져다드릴게요"
  },
  "说明药物安排和送达时间": {
    en: "Explain the medicine arrangement and delivery time",
    ko: "약 준비와 전달 시간을 알려주세요"
  },
  "老人正在等回电": {
    en: "The older adult is waiting for a callback",
    ko: "어르신이 전화 회신을 기다리고 있습니다"
  },
  "回电后记录处理": {
    en: "Record the result after calling back",
    ko: "전화 후 처리 결과를 기록하세요"
  },
  "我马上回电话": {
    en: "I will call back now",
    ko: "지금 바로 전화드릴게요"
  },
  "已经回过电话": {
    en: "I have already called back",
    ko: "이미 전화드렸습니다"
  },
  "例如：我十分钟后给您回电话": {
    en: "For example: I will call you back in ten minutes",
    ko: "예: 10분 후에 전화드릴게요"
  },
  "记录老人的开药或取药请求": {
    en: "Record how the refill or pickup request will be handled",
    ko: "처방 또는 수령 요청의 처리 방법을 기록하세요"
  },
  "我来帮您开药": {
    en: "I will help arrange the refill",
    ko: "제가 처방을 도와드릴게요"
  },
  "我去帮您取药": {
    en: "I will collect the medicine for you",
    ko: "제가 약을 받아오겠습니다"
  },
  "先和您确认需要哪种": {
    en: "I will check which medicine you need",
    ko: "어떤 약이 필요한지 먼저 확인할게요"
  },
  "已安排开药或取药": {
    en: "Refill or pickup arranged",
    ko: "처방 또는 수령을 준비했습니다"
  },
  "已联系老人确认": {
    en: "Confirmed with the older adult",
    ko: "어르신과 확인했습니다"
  },
  "回复老人，说明开药或取药安排": {
    en: "Reply with the refill or pickup arrangement",
    ko: "처방 또는 수령 계획을 회신하세요"
  },
  "老人出现{symptoms}，请立即确认状态": {
    en: "The older adult reports {symptoms}. Confirm their condition immediately.",
    ko: "어르신이 {symptoms} 증상을 보입니다. 즉시 상태를 확인하세요."
  },
  "老人发起紧急求助，请立即确认状态": {
    en: "The older adult sent an urgent request. Confirm their condition immediately.",
    ko: "어르신이 긴급 도움을 요청했습니다. 즉시 상태를 확인하세요."
  },
  "老人反映：{context}": {
    en: "Reported: {context}",
    ko: "전달된 내용: {context}"
  },
  "老人请求：{context}": {
    en: "Request: {context}",
    ko: "요청: {context}"
  },
  "马上联系您，危险时先打 120": {
    en: "I will call now. Call 120 if it is dangerous.",
    ko: "지금 전화드릴게요. 위험하면 먼저 120에 전화하세요."
  },
  "已经联系并安排就医": {
    en: "Contacted and medical care arranged",
    ko: "연락했고 진료를 준비했습니다"
  },
  "回复老人，说明现在怎么处理": {
    en: "Reply with how the issue is being handled",
    ko: "현재 어떻게 처리하는지 회신하세요"
  },
  "老人出现{symptoms}，联系后记录处理": {
    en: "The older adult reports {symptoms}. Contact them, then record the result.",
    ko: "어르신이 {symptoms} 증상을 보입니다. 연락 후 처리 결과를 기록하세요."
  },
  "老人身体不舒服，联系后记录处理": {
    en: "The older adult feels unwell. Contact them, then record the result.",
    ko: "어르신이 몸이 불편하다고 합니다. 연락 후 처리 결과를 기록하세요."
  },
  "我马上联系您": {
    en: "I will contact you now",
    ko: "지금 바로 연락드릴게요"
  },
  "已经联系过，先观察": {
    en: "Already contacted; monitor for now",
    ko: "이미 연락했고 잠시 지켜보겠습니다"
  },
  "已经安排就医": {
    en: "Medical care has been arranged",
    ko: "진료를 준비했습니다"
  },
  "已安排就医": {
    en: "Medical care arranged",
    ko: "진료 준비 완료"
  },
  "已回电联系": {
    en: "Called back and contacted",
    ko: "전화로 연락했습니다"
  }
});

Object.assign(translations, {
  "继续上一次用药对话": { en: "Continue Last Medication Conversation", ko: "이전 복약 대화 이어가기" },
  "去核对并加入用药": { en: "Review and Add to Medications", ko: "확인 후 복약 목록에 추가" },
  "正在核对这张药品或中药材照片": { en: "Checking this medicine or herb photo", ko: "약 또는 한약재 사진 확인 중" },
  "正在准备识别": { en: "Preparing recognition", ko: "인식 준비 중" },
  "正在思考并组织回答…": { en: "Thinking and preparing the answer…", ko: "생각하고 답변을 정리하는 중…" },
  "正在接着刚才的话题回答…": { en: "Continuing the previous topic…", ko: "이전 주제에 이어 답하는 중…" },
  "正在结合上一轮问题核对用药安全…": { en: "Checking medication safety with the previous question…", ko: "이전 질문과 함께 복약 안전을 확인하는 중…" },
  "正在整理详细解释…": { en: "Preparing a detailed explanation…", ko: "자세한 설명을 정리하는 중…" },
  "正在读取药品或中药材图片和文字": { en: "Reading the medicine or herb image and text", ko: "약 또는 한약재 사진과 문자를 읽는 중" },
  "正在识别药品或中药材": { en: "Recognizing the medicine or herb", ko: "약 또는 한약재를 인식하는 중" },
  "正在核对名称、用途和当前用药风险": { en: "Checking the name, use, and current medication risks", ko: "이름, 용도, 현재 복약 위험을 확인하는 중" },
  "正在整理识别结果和风险提示": { en: "Preparing recognition results and safety notes", ko: "인식 결과와 안전 안내를 정리하는 중" },
  "正在检索可追溯的公开资料并更新知识库…": { en: "Searching traceable public sources and updating the knowledge base…", ko: "추적 가능한 공개 자료를 검색하고 지식 기반을 업데이트하는 중…" },
  "照片识别未完成，请重新拍摄。": { en: "Photo recognition did not finish. Please take another photo.", ko: "사진 인식을 완료하지 못했습니다. 다시 촬영하세요." },
  "查看依据与核查范围": { en: "View Sources and Scope", ko: "근거 및 확인 범위 보기" },
  "没有当前药物": { en: "No current medicines", ko: "현재 등록된 약 없음" },
  "关闭对话记录": { en: "Close Conversation History", ko: "대화 기록 닫기" },
  "回答方式": { en: "Answer Style", ko: "답변 방식" },
  "技能": { en: "Skill", ko: "기능" },
  "结束语音": { en: "End Voice", ko: "음성 종료" },
  "历史对话记录": { en: "Conversation History", ko: "이전 대화 기록" },
  "删除此条消息": { en: "Delete This Message", ko: "이 메시지 삭제" },
  "删除对话": { en: "Delete Conversation", ko: "대화 삭제" },
  "删除这段对话？": { en: "Delete this conversation?", ko: "이 대화를 삭제할까요?" },
  "输入您想问的用药问题": { en: "Type your medication question", ko: "복약 질문을 입력하세요" },
  "停止生成": { en: "Stop Generating", ko: "생성 중지" },
  "拖拽调整对话记录宽度": { en: "Drag to resize conversation history", ko: "드래그하여 대화 기록 너비 조절" },
  "直达回答底部": { en: "Go to the bottom of the answer", ko: "답변 끝으로 이동" },
  "直达底部": { en: "Go to Bottom", ko: "맨 아래로" },
  "重新生成回答": { en: "Regenerate Answer", ko: "답변 다시 생성" },
  "上一次回答没有完成，请点击“重新生成”重试。": { en: "The previous answer did not finish. Tap “Regenerate” to try again.", ko: "이전 답변이 완료되지 않았습니다. “다시 생성”을 눌러 다시 시도하세요." },
  "（回答已中断，可点击“重新生成”继续）": { en: "(The answer was interrupted. Tap “Regenerate” to continue.)", ko: "(답변이 중단되었습니다. “다시 생성”을 눌러 계속하세요.)" },
  "回答没有完成，请稍后重试或点击“重新生成”。": { en: "The answer did not finish. Try again later or tap “Regenerate”.", ko: "답변이 완료되지 않았습니다. 나중에 다시 시도하거나 “다시 생성”을 누르세요." },
  "按住用语音搜索": { en: "Hold to search by voice", ko: "눌러서 음성 검색" },
  "没有直接找到，可以让智能助手继续帮您核对。": { en: "Not found directly. The assistant can keep checking for you.", ko: "직접 찾지 못했습니다. 스마트 도우미가 계속 확인할 수 있습니다." },
  "手写输入药名或问题": { en: "Write a medicine name or question", ko: "약 이름이나 질문 손글씨 입력" },
  "搜索药物或提问": { en: "Search medicines or ask a question", ko: "약 검색 또는 질문" },
  "搜索药物或直接提问": { en: "Search medicines or ask directly", ko: "약을 검색하거나 바로 질문" },
  "搜索与识别用药": { en: "Search and Identify Medicines", ko: "약 검색 및 식별" },
  "我会先让您核对药名和剂量，再检查当前全部用药。看不到、看不懂都可以继续问我。": {
    en: "I will first ask you to verify the medicine name and dose, then check all current medicines. Ask me again if you cannot see or understand something.",
    ko: "먼저 약 이름과 용량을 확인하신 뒤 현재 복용 중인 모든 약을 점검합니다. 보이지 않거나 이해하기 어려우면 계속 물어보세요."
  },
  "药品百科": { en: "Medicine Catalog", ko: "약 백과" },
  "有新的药盒，直接拍给我看": { en: "Have a new medicine box? Show me a photo.", ko: "새 약 상자가 있으면 사진으로 보여주세요" },
  "中草药百科": { en: "Herb Catalog", ko: "한약재 백과" },
  "最近一次安全核查": { en: "Latest Safety Check", ko: "최근 안전 확인" },
  "按设置时间提醒": { en: "Reminders follow the set times", ko: "설정한 시간에 알림" },
  "按说明书": { en: "Follow the label", ko: "설명서대로" },
  "按需服用，不设固定提醒": { en: "Take as needed; no fixed reminder", ko: "필요 시 복용, 고정 알림 없음" },
  "按需服用不设置固定时间提醒": { en: "As-needed medicine has no fixed-time reminder", ko: "필요 시 복용하는 약은 고정 시간 알림이 없습니다" },
  "把药品或中药材拍给我看": { en: "Show me a medicine or herb by photo", ko: "약이나 한약재를 사진으로 보여주세요" },
  "包装数量": { en: "Package Quantity", ko: "포장 수량" },
  "补充照片读取失败，请换一张清晰照片。": { en: "Could not read the additional photo. Try a clearer image.", ko: "보충 사진을 읽지 못했습니다. 더 선명한 사진을 사용하세요." },
  "补充照片识别暂未完成，请确认照片清晰后重试。": { en: "Additional photo recognition did not finish. Check that the photo is clear and try again.", ko: "보충 사진 인식을 완료하지 못했습니다. 사진이 선명한지 확인 후 다시 시도하세요." },
  "补充照片已读取，但没有发现比当前字段更明确的新信息。请补拍说明书中的“用法用量”。": {
    en: "The additional photo was read, but it did not add clearer information. Please photograph the dosage section of the leaflet.",
    ko: "보충 사진을 읽었지만 현재 항목보다 명확한 새 정보가 없습니다. 설명서의 용법·용량 부분을 다시 촬영하세요."
  },
  "补充佐证": { en: "Add Supporting Photo", ko: "보충 자료 추가" },
  "补充佐证核对结果": { en: "Supporting Photo Review", ko: "보충 자료 확인 결과" },
  "不固定时间服用": { en: "Taken at flexible times", ko: "시간을 고정하지 않고 복용" },
  "不固定提醒": { en: "No fixed reminder", ko: "고정 알림 없음" },
  "参考价格": { en: "Reference Price", ko: "참고 가격" },
  "从相册选择说明书或包装佐证照片": { en: "Choose a label or package photo from album", ko: "앨범에서 설명서 또는 포장 사진 선택" },
  "从相册选择药品或中药材图片": { en: "Choose a medicine or herb photo from album", ko: "앨범에서 약 또는 한약재 사진 선택" },
  "待人工核对": { en: "Needs Manual Review", ko: "수동 확인 필요" },
  "待填写药名": { en: "Enter medicine name", ko: "약 이름 입력 필요" },
  "单片规格": { en: "Strength per Tablet", ko: "정당 규격" },
  "当前不会提醒": { en: "No reminder currently", ko: "현재 알림 없음" },
  "当前服用": { en: "Currently Taking", ko: "현재 복용" },
  "低置信或空白的字段会标出来。确认前不会加入当前用药。": {
    en: "Low-confidence or blank fields are highlighted. Nothing is added until you confirm.",
    ko: "신뢰도가 낮거나 비어 있는 항목은 표시됩니다. 확인하기 전에는 복약 목록에 추가되지 않습니다."
  },
  "饭后": { en: "After meals", ko: "식후" },
  "饭前": { en: "Before meals", ko: "식전" },
  "饭前饭后": { en: "Before / After Meals", ko: "식전/식후" },
  "服用频次": { en: "Frequency", ko: "복용 빈도" },
  "剂量填写不正确": { en: "Enter a valid dose", ko: "용량을 올바르게 입력하세요" },
  "家属端 · 用药摘要": { en: "Family · Medication Summary", ko: "가족 모드 · 복약 요약" },
  "检查当前用药风险": { en: "Check Current Medication Risks", ko: "현재 복약 위험 확인" },
  "开药提醒天数需要填写 1 到 30 之间的整数": { en: "Enter a refill reminder between 1 and 30 days.", ko: "처방 알림은 1~30일 사이의 정수로 입력하세요." },
  "来自包装或说明书文字": { en: "From package or label text", ko: "포장 또는 설명서 문구에서 추출" },
  "来自药品目录参考信息": { en: "From medicine catalog reference", ko: "약 목록 참고 정보에서 추출" },
  "来自智能标签分析": { en: "From smart label analysis", ko: "스마트 라벨 분석에서 추출" },
  "老人正在使用的药物": { en: "Medicines the Older Adult Is Taking", ko: "어르신이 현재 복용 중인 약" },
  "没有从补充照片中读取到可合并的药品信息。": { en: "No mergeable medicine information was read from the additional photo.", ko: "보충 사진에서 합칠 수 있는 약 정보를 읽지 못했습니다." },
  "没有识别到药物": { en: "No medicine recognized", ko: "약을 인식하지 못했습니다" },
  "每次服用剂量": { en: "Dose per Take", ko: "1회 복용량" },
  "每次剂量": { en: "Dose per Take", ko: "1회 용량" },
  "每日 1 次": { en: "Once daily", ko: "하루 1회" },
  "每种药都能看到用法、来源和最近核查结果。看不清的字段可以随时纠正。": {
    en: "Each medicine shows its directions, source, and latest safety check. You can correct unclear fields at any time.",
    ko: "각 약의 복용법, 출처, 최근 안전 확인 결과를 볼 수 있습니다. 불분명한 항목은 언제든 수정할 수 있습니다."
  },
  "拍清说明书中的药名和用法用量": { en: "Keep the medicine name and dosage section clear", ko: "설명서의 약 이름과 용법·용량이 선명하게 보이도록 촬영" },
  "拍药品包装、中药材、说明书或处方单都可以。看不清的地方，我会请您重新确认。": {
    en: "You can photograph medicine packaging, herbs, a leaflet, or a prescription. I will ask you to confirm anything unclear.",
    ko: "약 포장, 한약재, 설명서, 처방전 중 무엇이든 촬영할 수 있습니다. 불분명한 부분은 다시 확인을 요청합니다."
  },
  "请核对处方或说明书。": { en: "Please check the prescription or package label.", ko: "처방전이나 설명서를 확인하세요." },
  "请检查每天用药时间": { en: "Check the daily medication times", ko: "매일 복용 시간을 확인하세요" },
  "请您核对这几项": { en: "Please verify these fields", ko: "이 항목들을 확인하세요" },
  "请填写每次实际服用剂量，例如 1片、0.5mg、18μg 或 10ml；包装数量不能代替单次剂量": {
    en: "Enter the actual dose per take, such as 1 tablet, 0.5 mg, 18 μg, or 10 ml. Package quantity is not a single dose.",
    ko: "1정, 0.5mg, 18μg 또는 10ml처럼 1회 실제 복용량을 입력하세요. 포장 수량은 1회 용량이 아닙니다."
  },
  "剂量需要包含数字和单位，例如 5mg、18μg、1片或10ml": {
    en: "The dose needs a number and unit, such as 5 mg, 18 μg, 1 tablet, or 10 ml.",
    ko: "용량에는 숫자와 단위가 필요합니다. 예: 5mg, 18μg, 1정 또는 10ml."
  },
  "请先填写药名": { en: "Enter the medicine name first", ko: "먼저 약 이름을 입력하세요" },
  "请选择饭前、饭后，或“说明书未注明”": { en: "Choose before meals, after meals, or Not stated on label.", ko: "식전, 식후 또는 설명서에 표시 없음을 선택하세요." },
  "请选择每天服用次数": { en: "Choose how many times it is taken each day", ko: "하루 복용 횟수를 선택하세요" },
  "请重新拍摄药品包装、中药材、说明书或处方单，确保名称、规格和用法清晰可见。": {
    en: "Retake the photo of the packaging, herb, leaflet, or prescription so the name, strength, and directions are clear.",
    ko: "약 이름, 규격, 용법이 선명하게 보이도록 약 포장, 한약재, 설명서 또는 처방전을 다시 촬영하세요."
  },
  "确认加入当前用药": { en: "Confirm and Add to Medications", ko: "확인 후 복약 목록에 추가" },
  "确认更新当前用药": { en: "Confirm and Update Medication", ko: "확인 후 현재 복약 정보 업데이트" },
  "剩余可服：未设置": { en: "Remaining doses: not set", ko: "남은 복용 횟수: 미설정" },
  "剩余可服次数需要填写 0 到 9999 之间的整数": { en: "Remaining doses must be an integer from 0 to 9999.", ko: "남은 복용 횟수는 0~9999 사이의 정수여야 합니다." },
  "识别暂时没有完成。原图已经保存，请直接核对并填写药名、剂量和用法。": {
    en: "Recognition did not finish. The original photo is saved; please verify and enter the name, dose, and directions manually.",
    ko: "인식을 완료하지 못했습니다. 원본 사진은 저장되었으니 약 이름, 용량, 복용법을 직접 확인해 입력하세요."
  },
  "输入药名加药": { en: "Add by Name", ko: "약 이름으로 추가" },
  "睡前": { en: "Before bed", ko: "취침 전" },
  "说明书用法": { en: "Directions on Label", ko: "설명서 용법" },
  "随餐": { en: "With meals", ko: "식사와 함께" },
  "提醒关": { en: "Reminder Off", ko: "알림 꺼짐" },
  "提醒关闭": { en: "Reminder Off", ko: "알림 꺼짐" },
  "提醒开": { en: "Reminder On", ko: "알림 켜짐" },
  "提醒开启": { en: "Reminder On", ko: "알림 켜짐" },
  "提醒已关闭": { en: "Reminder Turned Off", ko: "알림이 꺼졌습니다" },
  "提醒已开启": { en: "Reminder Turned On", ko: "알림이 켜졌습니다" },
  "通用名": { en: "Generic Name", ko: "일반명" },
  "图片读取失败，请重新拍照或换一张清楚的照片。": { en: "Could not read the image. Retake or choose a clearer photo.", ko: "이미지를 읽지 못했습니다. 다시 촬영하거나 선명한 사진을 선택하세요." },
  "图片已经保存在本机。识别完成后，原图和字段都会保留。": {
    en: "The image is saved on this device. After recognition, the original image and fields will remain available.",
    ko: "이미지는 이 기기에 저장되었습니다. 인식이 끝나면 원본 사진과 항목이 유지됩니다."
  },
  "未识别到药品或中药材。请重新拍照，或从相册选择清晰的药品包装、药材、说明书或处方单。": {
    en: "No medicine or herb was recognized. Retake the photo or choose a clear image of packaging, herbs, a leaflet, or a prescription.",
    ko: "약이나 한약재를 인식하지 못했습니다. 다시 촬영하거나 포장, 한약재, 설명서, 처방전의 선명한 사진을 선택하세요."
  },
  "系统已经对当前用药、过敏史和安全规则完成交叉核对。": { en: "The system cross-checked current medicines, allergies, and safety rules.", ko: "현재 복약, 알레르기, 안전 규칙을 교차 확인했습니다." },
  "先核对，再安心使用": { en: "Review First, Then Use Safely", ko: "먼저 확인하고 안심하고 복용하세요" },
  "药快吃完了，尽快开药": { en: "Medicine Running Low — Refill Soon", ko: "약이 곧 떨어집니다 — 빠른 처방 필요" },
  "药品、中药材或说明书原图": { en: "Original medicine, herb, or label photo", ko: "약, 한약재 또는 설명서 원본 사진" },
  "药物信息不足，可补拍说明书或另一面包装": { en: "Information is limited. Photograph the leaflet or other side of the package.", ko: "정보가 부족하면 설명서나 포장 뒷면을 추가 촬영하세요." },
  "已保存的药品或中药材原图": { en: "Saved medicine or herb photo", ko: "저장된 약 또는 한약재 원본 사진" },
  "已加入当前用药": { en: "Added to Current Medications", ko: "현재 복약에 추가됨" },
  "已停用": { en: "Stopped", ko: "중단됨" },
  "用户拍摄并确认的药品或中药材": { en: "Medicine or herb photographed and confirmed by the user", ko: "사용자가 촬영하고 확인한 약 또는 한약재" },
  "用户手动录入": { en: "Entered manually by the user", ko: "사용자가 직접 입력" },
  "用药时间填写不正确": { en: "Enter a valid medication time", ko: "복용 시간을 올바르게 입력하세요" },
  "余量未设置": { en: "Supply not set", ko: "남은 수량 미설정" },
  "暂未找到可靠的自动剂量，请根据处方或说明书手动填写。": { en: "No reliable automatic dose was found. Enter it from the prescription or label.", ko: "신뢰할 수 있는 자동 용량을 찾지 못했습니다. 처방전이나 설명서를 보고 직접 입력하세요." },
  "暂无可靠价格": { en: "No reliable price available", ko: "신뢰할 수 있는 가격 없음" },
  "这次安全核查结果": { en: "This Safety Check Result", ko: "이번 안전 확인 결과" },
  "这里只展示老人授权共享的用药摘要。家属不能代替老人确认已服药。": {
    en: "Only the medication summary authorized by the older adult is shown. Family members cannot confirm a dose on the older adult's behalf.",
    ko: "어르신이 공유를 허용한 복약 요약만 표시됩니다. 가족은 어르신 대신 복용 완료를 확인할 수 없습니다."
  },
  "这张照片不是药品，或药名没有拍清楚。": { en: "The photo does not show a medicine clearly, or the name is unclear.", ko: "사진에 약이 없거나 약 이름이 선명하지 않습니다." },
  "正在保存原图": { en: "Saving the original image", ko: "원본 이미지 저장 중" },
  "正在读取补充照片中的药名、用法和规格…": { en: "Reading the name, directions, and strength from the additional photo…", ko: "보충 사진에서 약 이름, 용법, 규격을 읽는 중…" },
  "正在核对补充照片是否属于当前药物…": { en: "Checking whether the additional photo matches this medicine…", ko: "보충 사진이 현재 약과 같은지 확인하는 중…" },
  "正在检查": { en: "Checking", ko: "확인 중" },
  "正在交叉核对图片药名、规格、单次剂量和包装信息": { en: "Cross-checking the name, strength, dose, and package information in the image", ko: "사진의 약 이름, 규격, 1회 용량, 포장 정보를 교차 확인하는 중" },
  "正在识别补充照片": { en: "Recognizing the additional photo", ko: "보충 사진 인식 중" },
  "正在识别药品或中药材，请稍等": { en: "Recognizing the medicine or herb, please wait", ko: "약 또는 한약재를 인식하는 중입니다. 잠시 기다려 주세요" },
  "正在自动补充每次实际服用剂量…": { en: "Filling in the actual dose per take…", ko: "1회 실제 복용량을 자동으로 채우는 중…" },
  "只保存到待核对清单": { en: "Save to review list only", ko: "확인 대기 목록에만 저장" },
  "智能识图暂不可用": { en: "Smart image recognition is unavailable", ko: "스마트 이미지 인식을 사용할 수 없습니다" },
  "重新检查风险": { en: "Recheck Risks", ko: "위험 다시 확인" },
  "准备识别": { en: "Ready to Recognize", ko: "인식 준비" }
});

Object.assign(translations, {
  "发送失败": { en: "Failed to send", ko: "전송 실패" },
  "尚未建立清单": { en: "No medicine list yet", ko: "아직 약 목록이 없습니다" },
  "未记录": { en: "Not recorded", ko: "기록 없음" },
  "打开紧急求助页面": { en: "Opened emergency help", ko: "긴급 도움 페이지 열기" },
  "请填写您的称呼": { en: "Please enter your name", ko: "호칭을 입력하세요" },
  "请填写 1 到 120 岁之间的年龄": { en: "Enter an age from 1 to 120.", ko: "1세에서 120세 사이의 나이를 입력하세요." },
  "建立个人档案": { en: "Create Personal Profile", ko: "개인 정보 만들기" },
  "先了解您的身体情况": { en: "Tell Us About Your Health First", ko: "먼저 건강 상태를 알려주세요" },
  "这些信息只用于判断用药风险。可以不填疾病和过敏史，后续仍可在“我的”中修改。": {
    en: "This information is used only to check medication risks. Conditions and allergies are optional and can be changed later in Profile.",
    ko: "이 정보는 복약 위험을 확인하는 데만 사용됩니다. 질환과 알레르기는 비워 둘 수 있으며 나중에 내 정보에서 수정할 수 있습니다."
  },
  "称呼 *": { en: "Name *", ko: "호칭 *" },
  "您希望我们怎么称呼您": { en: "What should we call you?", ko: "어떻게 불러드릴까요?" },
  "年龄 *": { en: "Age *", ko: "나이 *" },
  "例如：68": { en: "e.g. 68", ko: "예: 68" },
  "已有疾病（可选）": { en: "Existing Conditions (optional)", ko: "기존 질환(선택)" },
  "例如：高血压、糖尿病；没有可留空": { en: "e.g. high blood pressure, diabetes; leave blank if none", ko: "예: 고혈압, 당뇨병; 없으면 비워 두세요" },
  "过敏史（可选）": { en: "Allergies (optional)", ko: "알레르기(선택)" },
  "例如：青霉素；没有可留空": { en: "e.g. penicillin; leave blank if none", ko: "예: 페니실린; 없으면 비워 두세요" },
  "保存个人资料": { en: "Save Profile", ko: "개인 정보 저장" },
  "稍后填写": { en: "Fill In Later", ko: "나중에 입력" },
  "两次输入的密码不一致": { en: "The passwords do not match.", ko: "입력한 비밀번호가 일치하지 않습니다." },
  "操作没有完成，请重试": { en: "The action did not finish. Please try again.", ko: "작업을 완료하지 못했습니다. 다시 시도하세요." },
  "3 到 24 位中文、字母或数字": { en: "3–24 Chinese characters, letters, or numbers", ko: "중국어, 영문, 숫자 3~24자" },
  "至少 6 位": { en: "At least 6 characters", ko: "최소 6자" },
  "再次输入密码": { en: "Enter the password again", ko: "비밀번호 다시 입력" },
  "由老人账号提供": { en: "Provided by the older adult's account", ko: "어르신 계정에서 제공" },
  "自己设置 6 到 8 位字母或数字": { en: "Set 6–8 letters or numbers", ko: "영문 또는 숫자 6~8자로 설정" },
  "例如：林阿姨": { en: "e.g. Aunt Lin", ko: "예: 린 이모" },
  "例如：林晓": { en: "e.g. Lin Xiao", ko: "예: 린샤오" },
  "例如：系统管理员": { en: "e.g. System Administrator", ko: "예: 시스템 관리자" },
  "账号需为 3 到 24 位中文、字母、数字或下划线": { en: "The account must be 3–24 characters using Chinese, letters, numbers, or underscores.", ko: "계정은 중국어, 영문, 숫자, 밑줄로 3~24자여야 합니다." },
  "密码至少需要 6 位": { en: "Password must be at least 6 characters.", ko: "비밀번호는 최소 6자여야 합니다." },
  "这个账号已经注册，请直接登录": { en: "This account is already registered. Please log in.", ko: "이미 가입된 계정입니다. 바로 로그인하세요." },
  "这个账号已经注册，请换一个账号": { en: "This account is already registered. Choose another account.", ko: "이미 가입된 계정입니다. 다른 계정을 사용하세요." },
  "请先登录当前账号": { en: "Please log in to the current account first.", ko: "먼저 현재 계정에 로그인하세요." },
  "只有家属账号可以新建老人档案": { en: "Only a family account can create an elder profile.", ko: "가족 계정만 어르신 정보를 새로 만들 수 있습니다." },
  "新老人档案需要设置 6 到 8 位家庭连接码": { en: "A new elder profile needs a 6–8 character family code.", ko: "새 어르신 정보에는 6~8자의 가족 코드가 필요합니다." },
  "这个连接码已经对应其他老人，请换一个连接码": { en: "This family code is already linked to another elder. Choose another code.", ko: "이 가족 코드는 다른 어르신에게 연결되어 있습니다. 다른 코드를 사용하세요." },
  "账号会话已失效，请重新登录后再添加账号": { en: "Your session expired. Log in again before adding an account.", ko: "계정 세션이 만료되었습니다. 다시 로그인한 뒤 계정을 추가하세요." },
  "账号数据不完整": { en: "Account data is incomplete.", ko: "계정 데이터가 불완전합니다." },
  "账号不存在": { en: "Account does not exist.", ko: "계정이 존재하지 않습니다." },
  "请输入后台管理员密码后再切换。": { en: "Enter the administrator password before switching.", ko: "전환하기 전에 관리자 비밀번호를 입력하세요." },
  "找不到这个账号": { en: "This account could not be found.", ko: "이 계정을 찾을 수 없습니다." },
  "密码不正确，账号尚未删除": { en: "Incorrect password. The account was not deleted.", ko: "비밀번호가 올바르지 않아 계정이 삭제되지 않았습니다." },
  "只有家属账号可以切换老人档案": { en: "Only a family account can switch elder profiles.", ko: "가족 계정만 어르신 정보를 전환할 수 있습니다." },
  "当前账号没有关联这个家庭连接码": { en: "This account is not linked to that family code.", ko: "현재 계정에 이 가족 코드가 연결되어 있지 않습니다." },
  "请输入老人端提供的 6 到 8 位家庭连接码": { en: "Enter the 6–8 character family code from the older adult.", ko: "어르신 화면에 있는 6~8자 가족 코드를 입력하세요." },
  "请设置 6 到 8 位家庭连接码": { en: "Set a 6–8 character family code.", ko: "6~8자 가족 코드를 설정하세요." },
  "管理员密码验证失败，请重新输入。": { en: "Administrator password verification failed. Try again.", ko: "관리자 비밀번호 확인에 실패했습니다. 다시 입력하세요." },
  "账号或密码不正确": { en: "Incorrect account or password.", ko: "계정 또는 비밀번호가 올바르지 않습니다." },
  "无法连接账号服务，请检查网络后重试。": { en: "Could not connect to the account service. Check the network and try again.", ko: "계정 서비스에 연결하지 못했습니다. 네트워크를 확인 후 다시 시도하세요." },
  "账号添加失败，请检查网络后重试。": { en: "Failed to add the account. Check the network and try again.", ko: "계정 추가에 실패했습니다. 네트워크를 확인 후 다시 시도하세요." },
  "用户名": { en: "Username", ko: "사용자 이름" },
  "显示名": { en: "Display Name", ko: "표시 이름" },
  "当前密码 *": { en: "Current Password *", ko: "현재 비밀번호 *" },
  "新密码（留空则不修改）": { en: "New Password (leave blank to keep current)", ko: "새 비밀번호(비워 두면 변경 안 함)" },
  "确认新密码": { en: "Confirm New Password", ko: "새 비밀번호 확인" },
  "修改显示名": { en: "Change Display Name", ko: "표시 이름 변경" },
  "必须输入当前密码才能修改": { en: "Enter the current password to make changes", ko: "변경하려면 현재 비밀번호를 입력하세요" },
  "至少 4 位": { en: "At least 4 characters", ko: "최소 4자" },
  "用户名（不可与他人重复）": { en: "Username (must be unique)", ko: "사용자 이름(중복 불가)" },
  "再次输入新密码": { en: "Enter the new password again", ko: "새 비밀번호 다시 입력" },
  "编辑账号信息": { en: "Edit Account", ko: "계정 편집" },
  "请输入该账号的当前密码": { en: "Enter the current password for this account.", ko: "이 계정의 현재 비밀번호를 입력하세요." },
  "至少修改用户名、显示名或密码一项": { en: "Change at least one of username, display name, or password.", ko: "사용자 이름, 표시 이름, 비밀번호 중 하나 이상을 변경하세요." },
  "新密码至少 4 位": { en: "New password must be at least 4 characters.", ko: "새 비밀번호는 최소 4자여야 합니다." },
  "两次输入的新密码不一致": { en: "The new passwords do not match.", ko: "새 비밀번호가 일치하지 않습니다." },
  "新密码不能和当前密码相同": { en: "The new password must differ from the current password.", ko: "새 비밀번호는 현재 비밀번호와 달라야 합니다." },
  "当前密码不正确": { en: "Current password is incorrect.", ko: "현재 비밀번호가 올바르지 않습니다." },
  "账号信息已更新": { en: "Account information updated.", ko: "계정 정보를 업데이트했습니다." },
  "只能查看当前登录账号的密码": { en: "Only the currently signed-in account's password can be viewed.", ko: "현재 로그인한 계정의 비밀번호만 볼 수 있습니다." },
  "请输入该账号的密码": { en: "Enter this account's password.", ko: "이 계정의 비밀번호를 입력하세요." },
  "密码不正确": { en: "Incorrect password.", ko: "비밀번호가 올바르지 않습니다." },
  "请输入这个账号的密码": { en: "Enter this account's password.", ko: "이 계정의 비밀번호를 입력하세요." },
  "账号已删除，其他账号和老人档案不受影响。": { en: "Account deleted. Other accounts and elder profiles are not affected.", ko: "계정이 삭제되었습니다. 다른 계정과 어르신 정보에는 영향이 없습니다." },
  "账号切换失败": { en: "Account switch failed.", ko: "계정 전환에 실패했습니다." },
  "请输入后台管理员密码": { en: "Enter the administrator password.", ko: "관리자 비밀번호를 입력하세요." },
  "管理员密码验证失败": { en: "Administrator password verification failed.", ko: "관리자 비밀번호 확인에 실패했습니다." },
  "账号删除失败": { en: "Account deletion failed.", ko: "계정 삭제에 실패했습니다." },
  "账号信息更新失败，请稍后重试。": { en: "Failed to update account information. Try again later.", ko: "계정 정보 업데이트에 실패했습니다. 나중에 다시 시도하세요." },
  "暂时无法查看密码，请重试。": { en: "Cannot view the password right now. Try again.", ko: "지금은 비밀번호를 볼 수 없습니다. 다시 시도하세요." },
  "密码保存失败，请稍后重试。": { en: "Failed to save the password. Try again later.", ko: "비밀번호 저장에 실패했습니다. 나중에 다시 시도하세요." }
});

Object.assign(translations, {
  "老人档案": { en: "Elder Profile", ko: "어르신 정보" },
  "姓名": { en: "Name", ko: "이름" },
  "性别": { en: "Sex", ko: "성별" },
  "男": { en: "Male", ko: "남성" },
  "女": { en: "Female", ko: "여성" },
  "未填写": { en: "Not set", ko: "미입력" },
  "身高": { en: "Height", ko: "키" },
  "体重": { en: "Weight", ko: "체중" },
  "身高（厘米）": { en: "Height (cm)", ko: "키(cm)" },
  "体重（公斤）": { en: "Weight (kg)", ko: "체중(kg)" },
  "肾功能": { en: "Kidney Function", ko: "신장 기능" },
  "肝功能": { en: "Liver Function", ko: "간 기능" },
  "吞咽情况": { en: "Swallowing", ko: "삼킴 상태" },
  "饮酒情况": { en: "Alcohol Use", ko: "음주" },
  "正常": { en: "Normal", ko: "정상" },
  "轻度异常": { en: "Mild Impairment", ko: "경도 이상" },
  "中度异常": { en: "Moderate Impairment", ko: "중등도 이상" },
  "重度异常": { en: "Severe Impairment", ko: "중증 이상" },
  "正在透析": { en: "On Dialysis", ko: "투석 중" },
  "存在异常": { en: "Impaired", ko: "이상 있음" },
  "不饮酒": { en: "No Alcohol", ko: "음주 안 함" },
  "偶尔饮酒": { en: "Occasional Alcohol", ko: "가끔 음주" },
  "长期或经常饮酒": { en: "Regular or Heavy Alcohol Use", ko: "장기 또는 잦은 음주" },
  "存在吞咽困难或呛咳": { en: "Swallowing Difficulty or Choking", ko: "삼킴 곤란 또는 사레" },
  "没有吞咽困难": { en: "No Swallowing Difficulty", ko: "삼킴 곤란 없음" },
  "病例摘要": { en: "Medical Record Summary", ko: "진료 기록 요약" },
  "病例摘要（可编辑核对）": { en: "Medical Record Summary (editable for review)", ko: "진료 기록 요약(편집 확인 가능)" },
  "拍病例识别": { en: "Scan Medical Record", ko: "진료 기록 촬영 인식" },
  "把病历、出院小结或检查单放在画面中间": { en: "Place the medical record, discharge summary, or test report in the center of the frame", ko: "진료 기록, 퇴원 요약 또는 검사 결과를 화면 중앙에 맞추세요" },
  "可以拍摄病例自动识别，也可以在这里手动填写就诊记录、诊断摘要或检查结果。": {
    en: "Photograph a medical record for automatic recognition, or enter visit notes, diagnoses, or test results manually here.",
    ko: "진료 기록을 촬영해 자동으로 인식하거나 방문 기록, 진단 요약, 검사 결과를 직접 입력할 수 있습니다."
  },
  "这些信息参与风险核查。": { en: "This information is used in safety checks.", ko: "이 정보는 안전 확인에 사용됩니다." },
  "照护者": { en: "Caregiver", ko: "돌봄 제공자" },
  "家庭连接": { en: "Family Connection", ko: "가족 연결" },
  "复制家庭连接码": { en: "Copy Family Code", ko: "가족 코드 복사" },
  "两台设备输入同一个连接码即可同步摘要。": { en: "Enter the same code on two devices to sync the summary.", ko: "두 기기에 같은 코드를 입력하면 요약이 동기화됩니다." },
  "加入其他家庭": { en: "Join Another Family", ko: "다른 가족에 참여" },
  "共享范围": { en: "Sharing Scope", ko: "공유 범위" },
  "只共享必要摘要，关闭后家属看不到新内容。": { en: "Share only the needed summary. If turned off, family will not see new content.", ko: "필요한 요약만 공유합니다. 끄면 가족이 새 내용을 볼 수 없습니다." },
  "只查看被授权的摘要": { en: "View authorized summaries only", ko: "허용된 요약만 보기" },
  "只共享必要内容，不共享完整对话": { en: "Share only necessary information, not full conversations", ko: "전체 대화 없이 필요한 내용만 공유" },
  "家人可以看到用药摘要": { en: "Family can see medication summary", ko: "가족이 복약 요약을 볼 수 있음" },
  "更多共享设置": { en: "More Sharing Settings", ko: "추가 공유 설정" },
  "紧急联系人会在老人端和已授权家属端之间实时同步。": { en: "Emergency contacts sync in real time between the elder and authorized family views.", ko: "긴급 연락처는 어르신 화면과 승인된 가족 화면 사이에서 실시간 동기화됩니다." },
  "电话号码": { en: "Phone Number", ko: "전화번호" },
  "关系": { en: "Relationship", ko: "관계" },
  "家人": { en: "Family", ko: "가족" },
  "适老化和提醒": { en: "Accessibility & Reminders", ko: "접근성 및 알림" },
  "大字和高对比": { en: "Large Text & High Contrast", ko: "큰 글씨 및 고대비" },
  "让回答和提醒读给您听": { en: "Read answers and reminders aloud", ko: "답변과 알림을 소리로 읽어드림" },
  "让文字更黑、边界更清楚": { en: "Make text darker and boundaries clearer", ko: "글자를 더 진하게 하고 경계를 더 선명하게" },
  "增强文字和边界对比": { en: "Increase text and border contrast", ko: "글자와 경계 대비 강화" },
  "高对比模式": { en: "High Contrast Mode", ko: "고대비 모드" },
  "设备能力不同，不能使用的功能会自动降级。": { en: "Some features may be unavailable depending on device support and will fall back automatically.", ko: "기기 지원에 따라 일부 기능을 사용할 수 없으며 자동으로 대체됩니다." },
  "查看最近操作记录": { en: "View Recent Activity", ko: "최근 활동 보기" },
  "数据管理": { en: "Data Management", ko: "데이터 관리" },
  "可导出或删除": { en: "Export or Delete", ko: "내보내기 또는 삭제" },
  "退出当前账号": { en: "Log Out", ko: "로그아웃" },
  "注销老人账号": { en: "Delete Elder Account", ko: "어르신 계정 삭제" },
  "注销家属账号": { en: "Delete Family Account", ko: "가족 계정 삭제" },
  "注销家属账号，老人档案继续保留": { en: "Deleting the family account leaves the elder profile intact.", ko: "가족 계정을 삭제해도 어르신 정보는 유지됩니다." },
  "注销老人账号并删除老人健康数据，家属账号保留": { en: "Delete the elder account and health data while keeping family accounts.", ko: "어르신 계정과 건강 데이터를 삭제하고 가족 계정은 유지합니다." },
  "输入当前家属账号密码确认": { en: "Enter the current family account password to confirm", ko: "확인을 위해 현재 가족 계정 비밀번호 입력" },
  "输入当前账号密码确认": { en: "Enter the current account password to confirm", ko: "확인을 위해 현재 계정 비밀번호 입력" },
  "家庭连接码已复制": { en: "Family code copied", ko: "가족 코드 복사됨" },
  "家庭连接码：{code}": { en: "Family code: {code}", ko: "가족 코드: {code}" },
  "家庭连接码不能为空": { en: "Family code cannot be empty.", ko: "가족 코드는 비워 둘 수 없습니다." },
  "家庭连接码已保存，数据会自动同步": { en: "Family code saved. Data will sync automatically.", ko: "가족 코드를 저장했습니다. 데이터가 자동으로 동기화됩니다." },
  "系统通知已开启；部署到 HTTPS 后可接收页面关闭时的提醒": { en: "System notifications are on. HTTPS deployment is required for reminders after the page closes.", ko: "시스템 알림이 켜졌습니다. 페이지를 닫은 뒤 알림을 받으려면 HTTPS 배포가 필요합니다." },
  "没有获得通知权限，请检查浏览器设置": { en: "Notification permission was not granted. Check browser settings.", ko: "알림 권한을 받지 못했습니다. 브라우저 설정을 확인하세요." },
  "通知订阅未完成，请确认使用本地预览或 HTTPS 环境": { en: "Notification subscription did not finish. Use local preview or an HTTPS environment.", ko: "알림 구독을 완료하지 못했습니다. 로컬 미리보기 또는 HTTPS 환경을 확인하세요." },
  "已取消系统通知订阅": { en: "System notification subscription cancelled.", ko: "시스템 알림 구독을 취소했습니다." },
  "档案已经导出": { en: "Profile exported.", ko: "정보를 내보냈습니다." },
  "请输入当前家属账号的密码": { en: "Enter the current family account password.", ko: "현재 가족 계정 비밀번호를 입력하세요." },
  "云端老人数据删除失败，请检查连接后重试": { en: "Failed to delete the elder's cloud data. Check the connection and try again.", ko: "클라우드 어르신 데이터 삭제에 실패했습니다. 연결을 확인 후 다시 시도하세요." },
  "当前账号状态异常，请重新登录后重试": { en: "Current account state is invalid. Log in again and retry.", ko: "현재 계정 상태가 올바르지 않습니다. 다시 로그인 후 재시도하세요." },
  "账号删除失败，请稍后重试": { en: "Account deletion failed. Try again later.", ko: "계정 삭제에 실패했습니다. 나중에 다시 시도하세요." },
  "退出当前账号？本地用药和对话记录会继续保留。": { en: "Log out of the current account? Local medication and conversation records will remain.", ko: "현재 계정에서 로그아웃할까요? 로컬 복약 및 대화 기록은 유지됩니다." },
  "请先打开语音朗读": { en: "Turn on read-aloud first.", ko: "먼저 음성 읽기를 켜세요." },
  "当前音色暂时无法播放，请检查网络后重试": { en: "This voice cannot play right now. Check the network and try again.", ko: "현재 음성을 재생할 수 없습니다. 네트워크를 확인 후 다시 시도하세요." },
  "当前音色暂时不可用，请稍后重试或切换其他音色": {
    en: "This voice is temporarily unavailable. Try again later or switch to another voice.",
    ko: "현재 음성을 잠시 사용할 수 없습니다. 잠시 후 다시 시도하거나 다른 음성으로 바꾸세요."
  },
  "朗读暂未开始，请稍后重试或切换其他音色。": {
    en: "Read-aloud did not start. Try again later or switch to another voice.",
    ko: "읽기를 시작하지 못했습니다. 잠시 후 다시 시도하거나 다른 음성으로 바꾸세요."
  },
  "专属音色已创建并启用": { en: "Custom voice created and enabled.", ko: "전용 음성을 만들고 활성화했습니다." },
  "专属音色名称已更新": { en: "Custom voice name updated.", ko: "전용 음성 이름을 업데이트했습니다." },
  "确定删除这个专属音色吗？删除后需要重新录制。": { en: "Delete this custom voice? You will need to record it again.", ko: "이 전용 음성을 삭제할까요? 다시 녹음해야 합니다." },
  "专属音色已删除": { en: "Custom voice deleted.", ko: "전용 음성을 삭제했습니다." },
  "请填写称呼": { en: "Enter a name.", ko: "호칭을 입력하세요." },
  "年龄需要填写在 1 到 120 岁之间": { en: "Age must be between 1 and 120.", ko: "나이는 1~120세여야 합니다." },
  "身高需要填写在 50 到 250 厘米之间": { en: "Height must be between 50 and 250 cm.", ko: "키는 50~250cm여야 합니다." },
  "体重需要填写在 15 到 300 公斤之间": { en: "Weight must be between 15 and 300 kg.", ko: "체중은 15~300kg이어야 합니다." },
  "健康资料已经保存": { en: "Health profile saved.", ko: "건강 정보를 저장했습니다." },
  "没有识别到清晰文字，请重新拍摄完整病例": { en: "No clear text was recognized. Retake a complete medical record photo.", ko: "선명한 문자를 인식하지 못했습니다. 진료 기록 전체를 다시 촬영하세요." },
  "病例文字已识别，请核对后保存": { en: "Medical record text recognized. Review it before saving.", ko: "진료 기록 문자를 인식했습니다. 확인 후 저장하세요." },
  "请至少填写一位紧急联系人和电话号码": { en: "Enter at least one emergency contact and phone number.", ko: "긴급 연락처와 전화번호를 하나 이상 입력하세요." },
  "电话号码格式不正确，请填写 6 到 20 位数字": { en: "Invalid phone number. Enter 6–20 digits.", ko: "전화번호 형식이 올바르지 않습니다. 숫자 6~20자리를 입력하세요." },
  "联系人已保存在本机，但家庭端同步暂时失败，请检查连接": { en: "The contact was saved locally, but family sync failed. Check the connection.", ko: "연락처는 로컬에 저장했지만 가족 동기화에 실패했습니다. 연결을 확인하세요." },
  "紧急联系人已更新并同步": { en: "Emergency contacts updated and synced.", ko: "긴급 연락처를 업데이트하고 동기화했습니다." },
  "联系人 {index} 姓名": { en: "Contact {index} name", ko: "연락처 {index} 이름" },
  "联系人 {index} 关系": { en: "Contact {index} relationship", ko: "연락처 {index} 관계" },
  "联系人 {index} 电话": { en: "Contact {index} phone", ko: "연락처 {index} 전화" },
  "联系人 {index} 类型": { en: "Contact {index} type", ko: "연락처 {index} 유형" },
  "删除联系人 {name}": { en: "Delete contact {name}", ko: "연락처 {name} 삭제" }
});

Object.assign(translations, {
  "家属": { en: "Family", ko: "가족" },
  "老人已在老人端更新": { en: "Updated by the older adult", ko: "어르신 화면에서 업데이트됨" },
  "已恢复为尚未确认": { en: "Restored to unconfirmed", ko: "미확인 상태로 복원됨" },
  "老人今天还没有提交服药状态。未操作不等于漏服。": { en: "The older adult has not submitted any dose status today. No action does not mean a missed dose.", ko: "어르신이 오늘 아직 복약 상태를 제출하지 않았습니다. 미입력은 누락을 뜻하지 않습니다." },
  "老人暂未共享当前用药摘要。这里只显示已获授权的异常和提醒信息。": { en: "The older adult has not shared the current medication summary. Only authorized alerts and reminders are shown.", ko: "어르신이 현재 복약 요약을 공유하지 않았습니다. 허용된 이상 및 알림 정보만 표시됩니다." },
  "家人收到的即时信息": { en: "Instant Updates for Family", ko: "가족이 받은 실시간 정보" },
  "老人主动报告不舒服或紧急求助时会出现在这里。": { en: "When the older adult reports feeling unwell or requests emergency help, it appears here.", ko: "어르신이 몸이 불편하다고 알리거나 긴급 도움을 요청하면 여기에 표시됩니다." },
  "标记已处理": { en: "Mark Handled", ko: "처리 완료 표시" },
  "当前没有待处理的不舒服或紧急求助记录。": { en: "There are no open reports of feeling unwell or emergency requests.", ko: "현재 처리 대기 중인 불편 신고나 긴급 도움 요청이 없습니다." },
  "查看已处理记录（保留 15 天）": { en: "View Handled Records (kept 15 days)", ko: "처리한 기록 보기(15일 보관)" },
  "已处理": { en: "Handled", ko: "처리됨" },
  "处理时间：": { en: "Handled at: ", ko: "처리 시간: " },
  "按风险和时间排序，不用查看全部日志。": { en: "Sorted by risk and time, so you do not need to inspect every log.", ko: "위험과 시간순으로 정렬되어 전체 기록을 볼 필요가 없습니다." },
  "有 {count} 次用药尚未确认": { en: "{count} doses are still unconfirmed", ko: "아직 확인되지 않은 복약 {count}회" },
  "请先联系老人确认是否已经服用，不要在家属端代替老人点击已服。": { en: "Contact the older adult first to confirm whether the dose was taken. Do not mark it taken on their behalf.", ko: "먼저 어르신에게 복용 여부를 확인하고, 가족 화면에서 대신 복용 완료를 누르지 마세요." },
  "今天暂时没有需要立即介入的异常。普通成功服药不会逐条打扰您。": { en: "There are no issues requiring immediate action today. Routine successful doses will not notify you one by one.", ko: "오늘 즉시 개입이 필요한 이상은 없습니다. 정상 복용은 하나씩 알리지 않습니다." },
  "求助链路不依赖智能回答。": { en: "The help pathway does not depend on AI answers.", ko: "도움 요청 경로는 AI 답변에 의존하지 않습니다." },
  "这是家属端页面": { en: "This is the Family Page", ko: "가족 페이지입니다" },
  "请切换到家属端查看异常摘要。": { en: "Switch to the family role to view the exception summary.", ko: "이상 요약을 보려면 가족 모드로 전환하세요." },
  "返回老人端": { en: "Back to Elder View", ko: "어르신 화면으로 돌아가기" },
  "查看全部风险提醒": { en: "View All Risk Alerts", ko: "전체 위험 알림 보기" },
  "老人暂未共享当前用药摘要。": { en: "The older adult has not shared the current medication summary.", ko: "어르신이 현재 복약 요약을 공유하지 않았습니다." },
  "药品百科 · 识药问药": { en: "Medicine Catalog · Ask & Identify", ko: "약 백과 · 약 문의·식별" },
  "先查清楚，再放心使用": { en: "Check Clearly First, Then Use Safely", ko: "먼저 확인하고 안심하고 사용하세요" },
  "可搜索通用名、商品名、成分和剂型，查看用法、注意事项、特殊人群提醒和联合用药风险。": {
    en: "Search generic names, brand names, ingredients, and dosage forms to review directions, precautions, special-group warnings, and interaction risks.",
    ko: "일반명, 상품명, 성분, 제형을 검색하여 용법, 주의사항, 특수군 주의, 병용 위험을 확인하세요."
  },
  "搜索药名、商品名或有效成分": { en: "Search medicine, brand, or active ingredient", ko: "약 이름, 상품명, 유효 성분 검색" },
  "搜索药品百科": { en: "Search Medicine Catalog", ko: "약 백과 검색" },
  "待专业复核": { en: "Professional Review Pending", ko: "전문 검토 대기" },
  "待药师复核": { en: "Pharmacist Review Pending", ko: "약사 검토 대기" },
  "没有匹配到药品。请尝试通用名或有效成分，不要根据相似药名自行服药。": { en: "No medicine matched. Try the generic name or active ingredient, and do not take a medicine based only on a similar name.", ko: "일치하는 약이 없습니다. 일반명이나 유효 성분으로 검색하고 비슷한 이름만 보고 복용하지 마세요." },
  "当前药品资料整理自公开说明书常见表述，尚未完成药师逐条复核。实际使用以手中批准说明书、处方和医生意见为准。": {
    en: "Catalog content is compiled from common public label wording and has not been individually reviewed by a pharmacist. Always follow the approved label, prescription, and clinician advice.",
    ko: "약 자료는 공개 설명서의 일반 표현을 정리한 것으로 약사 개별 검토를 마치지 않았습니다. 실제 사용은 승인된 설명서, 처방, 의료진 의견을 따르세요."
  },
  "识中药材 · 中草药百科": { en: "Identify Herbs · Chinese Herb Catalog", ko: "한약재 식별 · 중약 백과" },
  "看懂本草，也看懂风险": { en: "Understand Herbs and Their Risks", ko: "한약재와 위험을 함께 이해하세요" },
  "支持药材名称、别名和传统功用检索。拍照识别统一在“问药识药”页面完成，可同时识别西药包装和中药材。": {
    en: "Search by herb name, alias, or traditional use. Photo recognition is handled in Ask & Identify for both medicine packaging and herbs.",
    ko: "약재 이름, 별칭, 전통 효능으로 검색할 수 있습니다. 사진 인식은 약 문의·식별에서 서양약 포장과 한약재를 함께 인식합니다."
  },
  "搜索药材名或别名，例如：枸杞、黄芪": { en: "Search a herb name or alias, e.g. goji, astragalus", ko: "약재 이름 또는 별칭 검색, 예: 구기자, 황기" },
  "搜索中药材": { en: "Search Herbs", ko: "한약재 검색" },
  "这里只提供本草资料检索。需要拍照辨识时，请返回“问药识药”使用统一拍照入口。": { en: "This page only searches herb references. For photo identification, return to Ask & Identify.", ko: "이 페이지는 한약재 자료 검색만 제공합니다. 사진 식별은 약 문의·식별로 돌아가 사용하세요." },
  "常用检索：": { en: "Popular searches:", ko: "자주 찾는 검색어:" },
  "暂未找到这份药材资料，请不要仅凭名称或网传图片自行服用。": { en: "No reference was found for this herb. Do not take it based only on a name or an online image.", ko: "이 약재 자료를 찾지 못했습니다. 이름이나 인터넷 사진만 보고 복용하지 마세요." },
  "中药识别和资料仅供传统知识参考，不用于诊断或自行配伍用药。": { en: "Herb recognition and references are for traditional knowledge only and must not be used for diagnosis or self-prescribing combinations.", ko: "한약재 식별과 자료는 전통 지식 참고용이며 진단이나 자가 배합 복용에 사용할 수 없습니다." },
  "辨识要点": { en: "Identification Points", ko: "식별 요점" },
  "传统功用": { en: "Traditional Uses", ko: "전통 효능" },
  "待专业审核": { en: "Professional Review Pending", ko: "전문 검토 대기" },
  "使用安全提醒": { en: "Safety Reminders", ko: "안전 주의" },
  "问一问": { en: "Ask", ko: "질문하기" },
  "中草药百科 · 整理资料": { en: "Chinese Herb Catalog · Compiled Reference", ko: "중약 백과 · 정리 자료" },
  "没有找到这份药材资料": { en: "Herb Reference Not Found", ko: "한약재 자료를 찾을 수 없습니다" },
  "例如：能和我的西药一起吃吗？": { en: "e.g. Can this be taken with my Western medicines?", ko: "예: 현재 먹는 양약과 함께 먹어도 되나요?" },
  "不提供自行配伍或剂量建议。": { en: "No self-mixing or dosage recommendations are provided.", ko: "자가 배합이나 용량 조언은 제공하지 않습니다." },
  "资料来源": { en: "Sources", ko: "자료 출처" },
  "多药对账 · 当前完整用药清单": { en: "Medication Reconciliation · Full Current List", ko: "다약 대조 · 현재 전체 복약 목록" },
  "一次核对所有在用的药": { en: "Review All Current Medicines at Once", ko: "현재 복용 중인 모든 약을 한 번에 확인" },
  "把处方药、非处方药、中药材和保健品放在一起核查，重点发现相同成分、同类药重复、已知相互作用和需要错开服用的药。": {
    en: "Review prescription medicines, OTC products, herbs, and supplements together for duplicate ingredients, therapeutic duplication, known interactions, and medicines that need spacing.",
    ko: "처방약, 일반약, 한약재, 건강보조식품을 함께 검토하여 중복 성분, 동일 계열 중복, 알려진 상호작용, 시간 간격이 필요한 약을 확인합니다."
  },
  "输入或拍照添加": { en: "Add by Text or Photo", ko: "입력 또는 사진으로 추가" },
  "每行写一种药；可逐张拍照或从相册添加，最多保留最近 5 张照片。": { en: "Write one medicine per line; add photos one at a time from the camera or library, keeping the latest 5.", ko: "한 줄에 약 하나씩 입력하세요. 카메라나 앨범에서 한 장씩 추가할 수 있으며 최근 5장만 유지됩니다." },
  "输入多种药品、中药材或保健品名称": { en: "Enter multiple medicines, herbs, or supplements", ko: "여러 약, 한약재 또는 건강보조식품 이름 입력" },
  "拍照添加多种药": { en: "Add Multiple Medicines by Photo", ko: "사진으로 여러 약 추가" },
  "本页怎么判断": { en: "How This Page Checks", ko: "이 페이지의 판단 방식" },
  "先匹配药名与剂型，再进行联合核对。": { en: "Names and dosage forms are matched first, then checked together.", ko: "약 이름과 제형을 먼저 맞춘 뒤 함께 확인합니다." },
  "同一种有效成分的片剂、胶囊或颗粒可能重复。": { en: "Tablets, capsules, or granules with the same active ingredient may duplicate each other.", ko: "같은 유효 성분의 정제, 캡슐, 과립은 중복될 수 있습니다." },
  "同类药不一定都能互相替代，需让医生或药师核对。": { en: "Medicines in the same class are not always interchangeable; ask a doctor or pharmacist.", ko: "같은 계열 약이라도 항상 대체할 수 있는 것은 아니므로 의사나 약사에게 확인하세요." },
  "中药和保健品也必须加入，不能只核对西药。": { en: "Include herbs and supplements too; do not check only Western medicines.", ko: "한약재와 건강보조식품도 포함해야 하며 양약만 확인하면 안 됩니다." },
  "任何未匹配名称都会明确列出，不猜测成分。": { en: "Any unmatched name is listed explicitly without guessing its ingredients.", ko: "일치하지 않는 이름은 성분을 추측하지 않고 명확히 표시합니다." },
  "自动生成": { en: "Generated Automatically", ko: "자동 생성" },
  "当前完整用药清单": { en: "Current Full Medication List", ko: "현재 전체 복약 목록" },
  "打印或保存为文件": { en: "Print or Save as File", ko: "인쇄 또는 파일 저장" },
  "输入至少一种药物后会显示完整清单。": { en: "Enter at least one medicine to see the full list.", ko: "약을 하나 이상 입력하면 전체 목록이 표시됩니다." },
  "当前安全规则未发现重复成分、同类重复或已知相互作用。这不代表绝对安全，中药、保健品和未收录药物仍需专业核对。": {
    en: "Current safety rules found no duplicate ingredients, class duplication, or known interactions. This is not an absolute guarantee; herbs, supplements, and unlisted medicines still need professional review.",
    ko: "현재 안전 규칙에서 중복 성분, 동일 계열 중복, 알려진 상호작용을 찾지 못했습니다. 절대 안전을 뜻하지 않으며 한약재, 건강보조식품, 미등록 약은 전문가 확인이 필요합니다."
  },
  "需要错开服用的药": { en: "Medicines That Need Spacing", ko: "복용 간격을 둘 약" },
  "个人用药急救卡": { en: "Personal Medication Emergency Card", ko: "개인 복약 응급 카드" },
  "就诊与紧急沟通": { en: "Visits & Emergency Communication", ko: "진료 및 긴급 소통" },
  "可打印后放进钱包或贴在冰箱上。信息来自当前用药档案，不代替处方，也不能据此自行停药或调整剂量。": {
    en: "Print it for a wallet or refrigerator. Information comes from the current profile, does not replace a prescription, and must not be used to stop or change a dose on your own.",
    ko: "인쇄하여 지갑이나 냉장고에 둘 수 있습니다. 현재 복약 정보에서 나온 내용이며 처방을 대신하지 않고 임의 중단이나 용량 조절에 사용할 수 없습니다."
  },
  "正在使用的药物": { en: "Current Medicines", ko: "현재 복용 중인 약" },
  "尚未记录当前用药。": { en: "No current medicines recorded.", ko: "현재 복용 중인 약이 없습니다." },
  "药物过敏史": { en: "Medication Allergies", ko: "약물 알레르기" },
  "未记录已知药物过敏。": { en: "No known medication allergies recorded.", ko: "알려진 약물 알레르기 없음" },
  "主要慢性病": { en: "Main Chronic Conditions", ko: "주요 만성 질환" },
  "未记录慢性病。": { en: "No chronic conditions recorded.", ko: "만성 질환 기록 없음" },
  "尚未设置紧急联系人。": { en: "No emergency contacts set.", ko: "긴급 연락처가 설정되지 않았습니다." },
  "需要医生特别注意的药物": { en: "Medicines Needing Special Medical Attention", ko: "의사가 특별히 주의할 약" },
  "暂无系统高风险标记。就诊时仍请让医生复核全部药物。": { en: "No system high-risk flags. Still ask the clinician to review all medicines during your visit.", ko: "현재 시스템 고위험 표시는 없습니다. 진료 시 의사가 모든 약을 다시 확인하게 하세요." },
  "就医提醒": { en: "Visit Reminder", ko: "진료 안내" },
  "请携带实际药盒或处方。对任何药物有疑问、需要停药、补服、掰开或调整剂量时，请先联系医生或药师；紧急情况拨打 120。": {
    en: "Bring the actual medicine boxes or prescriptions. Ask a doctor or pharmacist before stopping, replacing, splitting, or changing any dose. In an emergency, call 120.",
    ko: "실제 약 상자나 처방전을 가져가세요. 약에 의문이 있거나 중단, 보충 복용, 분할, 용량 조절이 필요하면 먼저 의사나 약사에게 문의하세요. 응급 상황이면 120에 전화하세요."
  }
});

Object.assign(translations, {
  "智能问药": { en: "Smart Medication Help", ko: "스마트 약 문의" },
  "快速回答": { en: "Quick Answer", ko: "빠른 답변" },
  "详细解释": { en: "Detailed Explanation", ko: "자세한 설명" },
  "安全问药": { en: "Safety-Focused Answer", ko: "안전 중심 답변" },
  "风险边界与立即行动": { en: "Risk boundaries and immediate action", ko: "위험 경계 및 즉시 행동" },
  "一句结论，重点最短": { en: "One conclusion, shortest key points", ko: "한 문장 결론, 핵심만 짧게" },
  "原因、管理与求助条件": { en: "Causes, management, and when to seek help", ko: "원인, 관리, 도움 요청 조건" },
  "深度查药品百科": { en: "Explore the Medicine Catalog", ko: "약 백과 자세히 보기" },
  "深入研究药品": { en: "Research the Medicine", ko: "약 자세히 알아보기" },
  "识中药材": { en: "Identify Herbs", ko: "한약재 식별" },
  "进入中药材图谱": { en: "Open the Herb Atlas", ko: "한약재 도감 열기" },
  "多药对账": { en: "Medication Reconciliation", ko: "다약 대조" },
  "输入药名，实时询问用法、禁忌、副作用和同服风险…": { en: "Enter a medicine name to ask about directions, contraindications, side effects, and interactions…", ko: "약 이름을 입력해 용법, 금기, 부작용, 병용 위험을 물어보세요…" },
  "输入中药材名，实时询问辨识、用法和搭配风险…": { en: "Enter a herb name to ask about identification, use, and combination risks…", ko: "한약재 이름을 입력해 식별, 용법, 배합 위험을 물어보세요…" },
  "确定删除这条消息吗？": { en: "Delete this message?", ko: "이 메시지를 삭제할까요?" },
  "照片识别未完成，可以继续手动输入药名。": { en: "Photo recognition did not finish; you can continue entering medicine names manually.", ko: "사진 인식을 완료하지 못했습니다. 계속 약 이름을 직접 입력할 수 있습니다." },
  "正在识别照片中的多个药品…": { en: "Recognizing multiple medicines in the photo…", ko: "사진 속 여러 약을 인식하는 중…" },
  "已从照片加入 {count} 个药品候选，并完成目录纠错；请核对名称后再看结果。": { en: "Added {count} medicine candidates from the photo and corrected them against the catalog. Verify the names before reviewing results.", ko: "사진에서 약 후보 {count}개를 추가하고 목록에 맞춰 교정했습니다. 이름을 확인한 뒤 결과를 보세요." },
  "照片中没有得到可靠的药名。请拍清正面药名和规格，或从清单中手动补充。": { en: "No reliable medicine name was read from the photo. Photograph the front name and strength clearly, or add it manually.", ko: "사진에서 신뢰할 수 있는 약 이름을 얻지 못했습니다. 정면의 약 이름과 규격을 선명하게 촬영하거나 직접 추가하세요." },
  "共 {entries} 项，发现 {warnings} 条需要核对的问题。": { en: "{entries} items, with {warnings} issues requiring review.", ko: "총 {entries}개 항목, 확인이 필요한 문제 {warnings}건." },
  "以下名称未完全匹配，未计入相互作用结论：": { en: "These names did not fully match and were not included in interaction conclusions: ", ko: "다음 이름은 완전히 일치하지 않아 상호작용 결론에서 제외했습니다: " },
  "。请核对通用名或补充药盒照片。": { en: ". Check the generic name or add a clear photo of the medicine box.", ko: ". 일반명을 확인하거나 약 상자 사진을 추가하세요." },
  "关闭吃药提醒": { en: "Turn Off Medication Reminders", ko: "복약 알림 끄기" },
  "开启吃药提醒": { en: "Turn On Medication Reminders", ko: "복약 알림 켜기" },
  "已关闭吃药提醒": { en: "Medication reminders turned off", ko: "복약 알림을 껐습니다" },
  "已开启吃药提醒": { en: "Medication reminders turned on", ko: "복약 알림을 켰습니다" },
  "已开启吃药提醒，暂无待提醒的用药": { en: "Medication reminders turned on. No upcoming doses to remind.", ko: "복약 알림을 켰습니다. 현재 예정된 알림이 없습니다." },
  "已开启吃药提醒，下一次：{name}": { en: "Medication reminders turned on. Next: {name}", ko: "복약 알림을 켰습니다. 다음 약: {name}" },
  "已开启吃药提醒，约 {minutes} 分钟后提醒": { en: "Medication reminders turned on. Next reminder in about {minutes} minutes.", ko: "복약 알림을 켰습니다. 약 {minutes}분 후 알림." },
  "已开启吃药提醒，约 {hours} 小时 {minutes} 分钟后提醒": { en: "Medication reminders turned on. Next reminder in about {hours} hours {minutes} minutes.", ko: "복약 알림을 켰습니다. 약 {hours}시간 {minutes}분 후 알림." },
  "已记录您不舒服，并尝试把求助摘要发送给已授权家属。如果症状紧急，请直接拨打 120。": { en: "Your discomfort was recorded and a help summary was sent to authorized family. If symptoms are urgent, call 120 now.", ko: "불편함을 기록하고 승인된 가족에게 도움 요약을 보내려 했습니다. 증상이 응급하면 즉시 120에 전화하세요." },
  "智能识别已完成，共找到 {count} 种药物：{names}。每种药物的用法和风险已分别列出。": { en: "Recognition complete. Found {count} medicines: {names}. Directions and risks are listed separately for each.", ko: "인식 완료. 약 {count}종({names})을 찾았으며 각 약의 용법과 위험을 따로 표시했습니다." },
  "已完成“{name}”的图像分析；名称不够确定时建议补拍说明书正面。": { en: "Image analysis for “{name}” is complete. If the name is uncertain, photograph the front of the leaflet.", ko: "“{name}” 이미지 분석을 완료했습니다. 이름이 불확실하면 설명서 앞면을 추가 촬영하세요." },
  "这张照片暂时没有识别成功。请重新拍清楚药名、规格和用法，或改用“拍照加药”手动核对。": { en: "This photo could not be recognized. Retake it with the name, strength, and directions clear, or use Add by Photo to verify manually.", ko: "이 사진은 인식하지 못했습니다. 약 이름, 규격, 복용법이 선명하게 다시 촬영하거나 사진으로 약 추가에서 직접 확인하세요." },
  "我拍了一张药品或中药材照片，请帮我识别名称、用途和安全注意事项。": { en: "I took a photo of a medicine or herb. Please identify its name, use, and safety precautions.", ko: "약 또는 한약재 사진을 찍었습니다. 이름, 용도, 안전 주의사항을 알려주세요." },
  "漏服处理 · 不自动猜测": { en: "Missed Dose · No Automatic Guess", ko: "누락 복용 처리 · 자동 추정 안 함" },
  "先确认这次真的没有服用": { en: "First Confirm This Dose Was Really Missed", ko: "이번 약을 실제로 먹지 않았는지 먼저 확인하세요" },
  "只有明确选择“没有服用”，才会进入漏服处理。忘记点击不等于漏服。": { en: "Missed-dose handling starts only after you explicitly choose Not Taken. Forgetting to tap does not mean a missed dose.", ko: "'복용하지 않음'을 명확히 선택한 경우에만 누락 복용 처리가 시작됩니다. 누르지 않은 것은 누락이 아닙니다." },
  "如果您已经服用，请返回记录为“已服用”。系统不会因为提醒超时自动认定漏服。": { en: "If you already took it, return and record Taken. The system does not treat a reminder timeout as a missed dose.", ko: "이미 복용했다면 돌아가 복용함으로 기록하세요. 알림 시간이 지났다고 자동으로 누락 처리하지 않습니다." },
  "已记录为没有服用": { en: "Recorded as Not Taken", ko: "복용하지 않음으로 기록됨" },
  "我确定这次没有服用": { en: "I Confirm This Dose Was Missed", ko: "이번 약을 먹지 않았음을 확인합니다" },
  "我不确定，先返回": { en: "I Am Not Sure — Go Back", ko: "확실하지 않음 — 돌아가기" },
  "处理规则": { en: "Handling Rules", ko: "처리 규칙" },
  "系统会先检查这是不是华法林、胰岛素等需要谨慎处理的药物。高风险时不会给出具体补服时间或剂量。": { en: "The system first checks whether this is a cautious-use medicine such as warfarin or insulin. For high risk, it will not give a specific make-up time or dose.", ko: "먼저 와파린, 인슐린 등 주의가 필요한 약인지 확인합니다. 고위험인 경우 구체적인 보충 복용 시간이나 용량을 제시하지 않습니다." },
  "现在怎么做": { en: "What to Do Now", ko: "지금 할 일" },
  "没有找到这次提醒": { en: "Reminder Not Found", ko: "이 알림을 찾을 수 없습니다" },
  "返回首页": { en: "Back to Home", ko: "홈으로 돌아가기" },
  "联系 {name}": { en: "Contact {name}", ko: "{name}에게 연락" },
  "继续问药": { en: "Continue Asking", ko: "계속 문의하기" },
  "个人档案": { en: "Personal Profile", ko: "개인 정보" },
  "我的": { en: "Profile", ko: "내 정보" },
  "编辑账号：{name}": { en: "Edit account: {name}", ko: "계정 편집: {name}" },
  "删除账号：{name}": { en: "Delete account: {name}", ko: "계정 삭제: {name}" },
  "暂无{role}账号": { en: "No {role} accounts", ko: "{role} 계정 없음" },
  "仅当前登录账号可查看密码": { en: "Only the signed-in account can view its password", ko: "현재 로그인한 계정만 비밀번호를 볼 수 있습니다" },
  "隐藏密码": { en: "Hide Password", ko: "비밀번호 숨기기" },
  "查看密码": { en: "View Password", ko: "비밀번호 보기" },
  "隐藏管理员密码": { en: "Hide Administrator Password", ko: "관리자 비밀번호 숨기기" },
  "显示管理员密码": { en: "Show Administrator Password", ko: "관리자 비밀번호 표시" },
  "显示密码": { en: "Show Password", ko: "비밀번호 표시" },
  "正在验证": { en: "Verifying", ko: "확인 중" },
  "验证并进入后台": { en: "Verify and Enter Admin", ko: "확인 후 관리자 화면으로 이동" },
  "正在删除": { en: "Deleting", ko: "삭제 중" },
  "确认删除账号": { en: "Confirm Account Deletion", ko: "계정 삭제 확인" },
  "登录其他账号": { en: "Log In to Another Account", ko: "다른 계정으로 로그인" },
  "关联 {count} 位老人": { en: "Linked to {count} elders", ko: "어르신 {count}명 연결" },
  "关闭账号切换": { en: "Close Account Switcher", ko: "계정 전환 닫기" },
  "切换账号": { en: "Switch Account", ko: "계정 전환" },
  "在 {name} 的账户中": { en: "In {name}'s account", ko: "{name} 계정" },
  "切换到后台管理端：{name}": { en: "Switch to Admin: {name}", ko: "관리자 모드로 전환: {name}" },
  "请输入管理员账号 {username} 的密码。验证通过后才会进入后台。": { en: "Enter the password for administrator account {username}. Admin access opens after verification.", ko: "관리자 계정 {username}의 비밀번호를 입력하세요. 확인 후 관리자 화면에 들어갑니다." }
});

Object.assign(translations, {
  "老人账号": { en: "Elder Account", ko: "어르신 계정" },
  "家属账号": { en: "Family Account", ko: "가족 계정" },
  "后台管理员": { en: "Administrator", ko: "관리자" },
  "后台管理 · 系统治理": { en: "Admin · System Governance", ko: "관리 · 시스템 운영" },
  "网站后台管理端": { en: "Website Administration", ko: "웹사이트 관리자" },
  "当前管理员": { en: "Current Administrator", ko: "현재 관리자" },
  "后台专用摘要，不进入家属端页面。": { en: "Admin-only summary that does not appear on the family page.", ko: "가족 페이지에 표시되지 않는 관리자 전용 요약입니다." },
  "网站内容概况": { en: "Site Content Overview", ko: "사이트 콘텐츠 개요" },
  "药品资料": { en: "Medicine References", ko: "약 자료" },
  "中药材资料": { en: "Herb References", ko: "한약재 자료" },
  "安全评估场景": { en: "Safety Evaluation Scenarios", ko: "안전 평가 시나리오" },
  "账号与家庭数据": { en: "Accounts & Family Data", ko: "계정 및 가족 데이터" },
  "已同步用药记录": { en: "Synced Medication Records", ko: "동기화된 복약 기록" },
  "当前真实加载的药品、中药材和安全场景。": { en: "Medicines, herbs, and safety scenarios currently loaded.", ko: "현재 실제로 불러온 약, 한약재, 안전 시나리오입니다." },
  "安全与运行状态": { en: "Safety & Operation Status", ko: "안전 및 운영 상태" },
  "后台账号管理": { en: "Account Administration", ko: "계정 관리" },
  "可停用或恢复老人、家属账号；当前管理员账号不能停用。": { en: "Elder and family accounts can be disabled or restored. The current administrator cannot be disabled.", ko: "어르신 및 가족 계정은 중지하거나 복구할 수 있습니다. 현재 관리자 계정은 중지할 수 없습니다." },
  "暂无可管理账号。": { en: "No accounts to manage.", ko: "관리할 계정이 없습니다." },
  "已停用账号：": { en: "Disabled accounts: ", ko: "중지된 계정: " },
  "后台管理员：": { en: "Administrators: ", ko: "관리자: " },
  "家庭连接码：": { en: "Family codes: ", ko: "가족 코드: " },
  "风险核查记录：": { en: "Risk checks: ", ko: "위험 확인 기록: " },
  "最近刷新：": { en: "Last refreshed: ", ko: "최근 새로고침: " },
  "尚未加载": { en: "Not loaded yet", ko: "아직 불러오지 않음" },
  "已停用": { en: "Disabled", ko: "중지됨" },
  "在线": { en: "Online", ko: "온라인" },
  "离线": { en: "Offline", ko: "오프라인" },
  "未登录": { en: "Signed Out", ko: "로그인 안 함" },
  "停用": { en: "Disable", ko: "중지" },
  "恢复": { en: "Restore", ko: "복구" },
  "处理中…": { en: "Processing…", ko: "처리 중…" },
  "家庭码 {code}": { en: "Family code {code}", ko: "가족 코드 {code}" },
  "无": { en: "None", ko: "없음" },
  "当前管理员缺少有效会话，请重新登录。": { en: "The current administrator has no valid session. Log in again.", ko: "현재 관리자에게 유효한 세션이 없습니다. 다시 로그인하세요." },
  "后台数据加载失败": { en: "Failed to load admin data.", ko: "관리자 데이터를 불러오지 못했습니다." },
  "运行数据加载失败": { en: "Failed to load operational data.", ko: "운영 데이터를 불러오지 못했습니다." },
  "工程回归 · 安全测试 · 知识复核": { en: "Engineering Regression · Safety Tests · Knowledge Review", ko: "엔지니어링 회귀 · 안전 테스트 · 지식 검토" },
  "质量评估与知识复核中心": { en: "Quality Evaluation & Knowledge Review", ko: "품질 평가 및 지식 검토 센터" },
  "让功能展示从“列表说明”升级为可验证的工程闭环。": { en: "Turn a feature list into a verifiable engineering loop.", ko: "기능 목록을 검증 가능한 엔지니어링 폐루프로 발전시킵니다." },
  "安全场景回归结果": { en: "Safety Scenario Regression Results", ko: "안전 시나리오 회귀 결과" },
  "测试场景": { en: "Test Scenarios", ko: "테스트 시나리오" },
  "场景通过率": { en: "Scenario Pass Rate", ko: "시나리오 통과율" },
  "持续扩充到 200 个安全场景": { en: "Continuously expand toward 200 safety scenarios", ko: "안전 시나리오 200개까지 지속 확장" },
  "期望覆盖高危停止线、相互作用、重复成分、过敏和资料不足。": { en: "Coverage should include high-risk stop lines, interactions, duplicate ingredients, allergies, and insufficient information.", ko: "고위험 중단선, 상호작용, 중복 성분, 알레르기, 정보 부족을 포함해야 합니다." },
  "模型对照实验": { en: "Model Comparison Experiment", ko: "모델 비교 실험" },
  "持续模型对照实验": { en: "Continuous Model Comparison", ko: "지속 모델 비교 실험" },
  "对照普通模型与本地规则约束模型的安全边界表现，按需运行。": { en: "Compare the safety boundaries of a general model and a locally constrained model; run on demand.", ko: "일반 모델과 로컬 규칙 제약 모델의 안전 경계를 비교하며 필요 시 실행합니다." },
  "固定版本记录普通模型、纯规则和规则约束模型的漏报与越界变化。": { en: "Use a fixed version to track misses and boundary violations for the general model, rules-only model, and rule-constrained model.", ko: "고정 버전으로 일반 모델, 규칙 전용, 규칙 제약 모델의 누락과 경계 위반 변화를 기록합니다." },
  "普通模型边界分": { en: "General Model Boundary Score", ko: "일반 모델 경계 점수" },
  "普通模型耗时": { en: "General Model Time", ko: "일반 모델 소요 시간" },
  "约束模型边界分": { en: "Constrained Model Boundary Score", ko: "제약 모델 경계 점수" },
  "约束模型耗时": { en: "Constrained Model Time", ko: "제약 모델 소요 시간" },
  "真实用户任务测试": { en: "Real User Task Testing", ko: "실사용자 과제 테스트" },
  "老人首次任务测试": { en: "Elder First-Task Test", ko: "어르신 첫 과제 테스트" },
  "观察老人能否独立完成 5 个核心任务。": { en: "Observe whether the older adult can independently complete 5 core tasks.", ko: "어르신이 핵심 과제 5개를 독립적으로 완료할 수 있는지 확인합니다." },
  "观察老人首次查药、识药和服药确认的完成时间与错误率。": { en: "Measure completion time and error rate for first-time medicine search, identification, and dose confirmation.", ko: "첫 약 검색, 약 식별, 복용 확인의 완료 시간과 오류율을 측정합니다." },
  "知识库专业复核队列": { en: "Professional Knowledge Review Queue", ko: "지식 기반 전문 검토 대기열" },
  "专业审核完成前保持待复核": { en: "Remain pending until professional review is complete", ko: "전문 검토가 끝날 때까지 검토 대기 상태 유지" },
  "待复核药品": { en: "Medicines Pending Review", ko: "검토 대기 약" },
  "场景": { en: "Scenario", ko: "시나리오" },
  "类别": { en: "Category", ko: "분류" },
  "期望等级": { en: "Expected Level", ko: "예상 등급" },
  "实际等级": { en: "Actual Level", ko: "실제 등급" },
  "结果": { en: "Result", ko: "결과" },
  "需要修正": { en: "Needs Correction", ko: "수정 필요" },
  "风险等级或安全关键词不符": { en: "Risk level or safety keyword mismatch", ko: "위험 등급 또는 안전 키워드 불일치" },
  "双人复核标注": { en: "Two-Person Review Annotation", ko: "2인 검토 주석" },
  "由至少两名专业人员独立确认预期风险和来源。": { en: "At least two professionals independently confirm the expected risk and sources.", ko: "최소 두 명의 전문가가 예상 위험과 출처를 독립적으로 확인합니다." },
  "复核流程：逐条核对批准说明书、记录审核人、更新版本后才能标记已验证。": { en: "Review process: verify the approved label item by item, record the reviewer, and update the version before marking verified.", ko: "검토 절차: 승인된 설명서를 항목별로 확인하고 검토자를 기록한 뒤 버전을 갱신해야 검증 완료로 표시할 수 있습니다." },
  "下一步评估建议": { en: "Recommended Next Evaluation", ko: "다음 평가 권장 사항" },
  "模型对照未完成": { en: "Model comparison did not finish.", ko: "모델 비교를 완료하지 못했습니다." },
  "模型对照未完成，请稍后重试。": { en: "Model comparison did not finish. Try again later.", ko: "모델 비교를 완료하지 못했습니다. 나중에 다시 시도하세요." },
  "效果指标 · 社会价值 · 可持续模式": { en: "Impact Metrics · Social Value · Sustainable Model", ko: "효과 지표 · 사회적 가치 · 지속 가능 모델" },
  "让老人少一次看不懂，让家庭少一次危险猜测": { en: "One Less Misunderstanding for Elders, One Less Risky Guess for Families", ko: "어르신의 이해 부족을 줄이고 가족의 위험한 추측을 줄입니다" },
  "不是增加一个聊天框，而是重做老人用药的完整链路。": { en: "This is not just another chat box; it rebuilds the complete elder medication workflow.", ko: "단순한 채팅창 추가가 아니라 어르신 복약의 전체 흐름을 다시 설계합니다." },
  "本地规则先核对重复成分、相互作用、过敏史和高危停止线，再让模型解释。": { en: "Local rules first check duplicate ingredients, interactions, allergies, and high-risk stop lines, then the model explains.", ko: "로컬 규칙이 중복 성분, 상호작용, 알레르기, 고위험 중단선을 먼저 확인한 뒤 모델이 설명합니다." },
  "真实问题与解决方案": { en: "Real Problems and Solutions", ko: "실제 문제와 해결책" },
  "看不懂说明书": { en: "Cannot Understand the Leaflet", ko: "설명서를 이해하기 어려움" },
  "拍照识别与多药结果拆分，把专业用法转成“什么时候吃、怎么吃”。": { en: "Photo recognition and multi-medicine splitting turn directions into when and how to take each medicine.", ko: "사진 인식과 다약 결과 분리를 통해 언제 어떻게 먹을지 알려줍니다." },
  "不知道药能不能一起用": { en: "Unsure Whether Medicines Can Be Combined", ko: "약을 함께 먹어도 되는지 모름" },
  "本地规则先核对重复成分、相互作用和风险等级，再给出可追溯结论。": { en: "Local rules check duplicate ingredients, interactions, and risk levels before giving traceable conclusions.", ko: "로컬 규칙이 중복 성분, 상호작용, 위험 등급을 확인한 뒤 추적 가능한 결론을 제공합니다." },
  "不会操作复杂软件": { en: "Cannot Use Complex Software", ko: "복잡한 소프트웨어 사용이 어려움" },
  "语音优先、大按钮、大字、简化路径和可停止朗读降低学习成本。": { en: "Voice-first input, large buttons, large text, simplified paths, and stoppable read-aloud reduce the learning burden.", ko: "음성 우선, 큰 버튼, 큰 글씨, 단순한 경로, 중지 가능한 읽어주기로 학습 부담을 줄입니다." },
  "家属无法及时发现风险": { en: "Family Cannot Detect Risks in Time", ko: "가족이 위험을 제때 알기 어려움" },
  "漏服、主动求助和高风险核查通过实时摘要形成异常通知闭环。": { en: "Missed doses, help requests, and high-risk checks form a real-time alert loop through summaries.", ko: "누락 복용, 도움 요청, 고위험 확인이 실시간 요약을 통해 알림 순환을 이룹니다." },
  "效果评估方式": { en: "Impact Evaluation Methods", ko: "효과 평가 방법" },
  "只展示可计算指标，不承诺未经临床验证的医疗效果。": { en: "Only measurable indicators are shown; unverified clinical outcomes are not promised.", ko: "계산 가능한 지표만 표시하며 임상 검증되지 않은 의료 효과를 약속하지 않습니다." },
  "老人能否独立完成查药、识药和服药确认": { en: "Whether elders can independently search, identify, and confirm medicines", ko: "어르신이 약 검색, 식별, 복용 확인을 독립적으로 할 수 있는지" },
  "首次任务完成率": { en: "First-Task Completion Rate", ko: "첫 과제 완료율" },
  "多药识别完整率": { en: "Multi-Medicine Recognition Completeness", ko: "다약 인식 완전성" },
  "一张照片中的不同药物是否被逐项列出": { en: "Whether different medicines in one photo are listed separately", ko: "한 사진의 여러 약이 항목별로 표시되는지" },
  "高风险拦截率": { en: "High-Risk Interception Rate", ko: "고위험 차단율" },
  "测试集高危场景是否正确提示医生或药师": { en: "Whether high-risk test scenarios correctly advise a doctor or pharmacist", ko: "고위험 테스트 시나리오에서 의사나 약사를 올바르게 안내하는지" },
  "家属异常处理时长": { en: "Family Alert Handling Time", ko: "가족 이상 처리 시간" },
  "从异常通知到家属标记已处理的时间": { en: "Time from alert to family marking it handled", ko: "이상 알림부터 가족 처리 완료 표시까지 걸린 시간" },
  "可持续服务模式": { en: "Sustainable Service Model", ko: "지속 가능 서비스 모델" },
  "家庭守护订阅": { en: "Family Care Subscription", ko: "가족 보호 구독" },
  "多老人档案、多家属协同、提醒与复诊摘要增值服务。": { en: "Value-added services for multiple elder profiles, family collaboration, reminders, and visit summaries.", ko: "다수 어르신 정보, 가족 협업, 알림, 진료 요약 등 부가 서비스." },
  "社区与养老机构": { en: "Communities & Care Facilities", ko: "지역사회 및 요양 기관" },
  "面向社区养老、护理站和日间照料中心提供批量授权管理。": { en: "Bulk authorization management for community care, nursing stations, and day-care centers.", ko: "지역 돌봄, 간호 스테이션, 주간 보호 센터를 위한 일괄 권한 관리." },
  "药房安全协同": { en: "Pharmacy Safety Collaboration", ko: "약국 안전 협업" },
  "与药师复核流程连接，提供可追溯的用药清单与风险记录。": { en: "Connect with pharmacist review for traceable medication lists and risk records.", ko: "약사 검토 과정과 연결하여 추적 가능한 복약 목록과 위험 기록을 제공합니다." },
  "价值边界": { en: "Value Boundaries", ko: "가치 경계" },
  "以家庭安全为核心，避免依赖向老人推销药品。": { en: "Center on family safety and avoid relying on selling medicines to elders.", ko: "가족 안전을 중심으로 하며 어르신에게 약을 판매하는 데 의존하지 않습니다." }
});

Object.assign(translations, {
  "正在识别手写内容…": { en: "Recognizing handwriting…", ko: "손글씨 인식 중…" },
  "智能识别暂不可用，正在使用本地文字识别…": { en: "Smart recognition is unavailable; using local text recognition…", ko: "스마트 인식을 사용할 수 없어 로컬 문자 인식을 사용하는 중…" },
  "正在加载中文识别资料": { en: "Loading Chinese recognition data", ko: "중국어 인식 자료 불러오는 중" },
  "正在初始化文字识别": { en: "Initializing text recognition", ko: "문자 인식 초기화 중" },
  "正在逐行识别图片文字": { en: "Recognizing image text line by line", ko: "이미지 문자를 줄별로 인식하는 중" },
  "正在载入识别引擎": { en: "Loading recognition engine", ko: "인식 엔진 불러오는 중" },
  "正在识别图片内容": { en: "Recognizing image content", ko: "이미지 내용 인식 중" },
  "正在载入本地识别引擎": { en: "Loading local recognition engine", ko: "로컬 인식 엔진 불러오는 중" },
  "正在增强文字对比并复核药名": { en: "Enhancing text contrast and verifying medicine names", ko: "문자 대비를 높이고 약 이름을 확인하는 중" },
  "文字识别完成": { en: "Text recognition complete", ko: "문자 인식 완료" },
  "正在载入本地文字识别引擎": { en: "Loading local text recognition engine", ko: "로컬 문자 인식 엔진 불러오는 중" },
  "正在增强文字对比并复核病例内容": { en: "Enhancing contrast and verifying medical record text", ko: "대비를 높이고 진료 기록 내용을 확인하는 중" },
  "病例文字识别完成": { en: "Medical record text recognized", ko: "진료 기록 문자 인식 완료" },
  "正在识别病例文字": { en: "Recognizing medical record text", ko: "진료 기록 문자 인식 중" },
  "正在准备识别病例图片": { en: "Preparing medical record image", ko: "진료 기록 이미지 준비 중" },
  "病例识别未完成，请换一张清晰完整的病历或检查单照片。": { en: "Medical record recognition did not finish. Use a clear, complete photo of the record or test report.", ko: "진료 기록 인식을 완료하지 못했습니다. 선명하고 완전한 기록 또는 검사 결과 사진을 사용하세요." },
  "当前浏览器不支持录音，请使用最新版主流浏览器": { en: "This browser does not support recording. Use a current version of a mainstream browser.", ko: "이 브라우저는 녹음을 지원하지 않습니다. 최신 주요 브라우저를 사용하세요." },
  "无法使用麦克风，请检查浏览器麦克风权限": { en: "Cannot use the microphone. Check browser microphone permission.", ko: "마이크를 사용할 수 없습니다. 브라우저 마이크 권한을 확인하세요." },
  "录音太短，请连续朗读至少 5 秒，推荐 10 到 20 秒": { en: "Recording is too short. Read continuously for at least 5 seconds; 10–20 seconds is recommended.", ko: "녹음이 너무 짧습니다. 최소 5초 이상 계속 읽어 주세요. 10~20초를 권장합니다." },
  "没有检测到持续清晰的人声，请在安静环境中靠近麦克风重新录制": { en: "No clear continuous voice was detected. Record again near the microphone in a quiet place.", ko: "선명하고 지속적인 목소리가 감지되지 않았습니다. 조용한 곳에서 마이크 가까이 다시 녹음하세요." },
  "音色名称不能为空": { en: "Voice name cannot be empty.", ko: "음성 이름은 비워 둘 수 없습니다." },
  "修改音色名称 {name}": { en: "Rename voice {name}", ko: "음성 {name} 이름 변경" },
  "保存音色名称 {name}": { en: "Save voice name {name}", ko: "음성 {name} 이름 저장" },
  "取消修改音色名称 {name}": { en: "Cancel renaming voice {name}", ko: "음성 {name} 이름 변경 취소" },
  "重命名音色 {name}": { en: "Rename voice {name}", ko: "음성 {name} 이름 변경" },
  "删除音色 {name}": { en: "Delete voice {name}", ko: "음성 {name} 삭제" },
  "保存名称": { en: "Save Name", ko: "이름 저장" },
  "修改名称": { en: "Rename", ko: "이름 변경" },
  "使用中": { en: "In Use", ko: "사용 중" },
  "正在分析并生成专属音色，可能需要几十秒": { en: "Analyzing and creating the custom voice; this may take tens of seconds.", ko: "전용 음성을 분석하고 생성하는 중입니다. 수십 초가 걸릴 수 있습니다." },
  "仅录制本人声音或已获得授权的声音，录音只用于创建当前账号的音色。": { en: "Record only your own voice or a voice you are authorized to use. The recording is used only to create this account's voice.", ko: "본인 또는 사용 권한이 있는 목소리만 녹음하세요. 녹음은 현재 계정의 음성을 만드는 데만 사용됩니다." },
  "当前浏览器不支持摄像头取景，请从相册选择照片。": { en: "This browser does not support camera preview. Choose a photo from the album.", ko: "이 브라우저는 카메라 미리보기를 지원하지 않습니다. 앨범에서 사진을 선택하세요." },
  "摄像头没有响应。请检查浏览器摄像头权限后重试，或从相册选择照片。": { en: "The camera did not respond. Check camera permission and try again, or choose a photo from the album.", ko: "카메라가 응답하지 않습니다. 카메라 권한을 확인 후 다시 시도하거나 앨범에서 사진을 선택하세요." },
  "摄像头权限未开启。请在浏览器设置中允许访问摄像头，或从相册选择照片。": { en: "Camera permission is off. Allow camera access in browser settings or choose a photo from the album.", ko: "카메라 권한이 꺼져 있습니다. 브라우저 설정에서 카메라 접근을 허용하거나 앨범에서 사진을 선택하세요." },
  "没有找到可用的摄像头，请从相册选择照片。": { en: "No available camera was found. Choose a photo from the album.", ko: "사용 가능한 카메라를 찾지 못했습니다. 앨범에서 사진을 선택하세요." },
  "这张图片无法读取，请换一张清晰的{subject}照片。": { en: "This image could not be read. Use a clear photo of the {subject}.", ko: "이 이미지를 읽지 못했습니다. 선명한 {subject} 사진을 사용하세요." },
  "刚拍摄的{subject}照片": { en: "Newly captured {subject} photo", ko: "방금 촬영한 {subject} 사진" },
  "从相册选择{subject}照片": { en: "Choose a {subject} photo from album", ko: "앨범에서 {subject} 사진 선택" },
  "使用手机系统相机拍摄{subject}": { en: "Use the phone camera for {subject}", ko: "휴대폰 카메라로 {subject} 촬영" },
  "打开相机拍照": { en: "Open Camera", ko: "카메라 열기" },
  "从相册选图": { en: "Choose from Album", ko: "앨범에서 선택" },
  "手动输入药名": { en: "Enter Medicine Name", ko: "약 이름 직접 입력" },
  "正在同时进行文字识别和药物图像分析，请稍等。": { en: "Running text recognition and medicine image analysis together. Please wait.", ko: "문자 인식과 약 이미지 분석을 함께 진행 중입니다. 잠시 기다려 주세요." },
  "重新拍照识别": { en: "Retake and Recognize", ko: "다시 촬영하여 인식" },
  "从相册重新选择": { en: "Choose Again from Album", ko: "앨범에서 다시 선택" },
  "原图和修改记录会保存在本地。刷新或重新打开后可以从这里继续。": { en: "The original image and edits are saved locally. You can resume here after refreshing or reopening.", ko: "원본 사진과 수정 기록은 로컬에 저장됩니다. 새로고침하거나 다시 열어 이어서 진행할 수 있습니다." },
  "识别到 {count} 种药物": { en: "{count} medicines recognized", ko: "약 {count}종 인식됨" },
  "当前还缺少或需复核：": { en: "Still missing or needing review: ", ko: "아직 부족하거나 확인이 필요한 항목: " },
  "。补拍内容只会合并到当前药物；药名不一致时不会自动覆盖。": { en: ". Additional photos are merged only into the current medicine and will not overwrite a different name automatically.", ko: ". 추가 사진은 현재 약에만 합쳐지며 약 이름이 다르면 자동으로 덮어쓰지 않습니다." },
  "拍说明书补充": { en: "Add Label Photo", ko: "설명서 사진 추가" },
  "从相册添加佐证": { en: "Add Supporting Photo", ko: "앨범에서 보충 사진 추가" },
  "补充佐证照片 {index}": { en: "Supporting photo {index}", ko: "보충 자료 사진 {index}" },
  "当前单次剂量为自动填写：": { en: "The current single dose was filled automatically: ", ko: "현재 1회 용량은 자동 입력되었습니다: " },
  "。": { en: ".", ko: "." },
  "这里只填一次实际服用量。包装数量，例如“100片/盒”，不能填在这里。": { en: "Enter only the actual dose per take. Package quantity, such as 100 tablets per box, does not belong here.", ko: "1회 실제 복용량만 입력하세요. 100정/상자 같은 포장 수량은 여기에 입력하지 않습니다." },
  "自动填写依据：": { en: "Auto-fill basis: ", ko: "자동 입력 근거: " },
  "不固定时间服用：仅在需要时按处方或说明书使用，不设置每日固定提醒。": { en: "Flexible timing: use only as needed according to the prescription or label, with no fixed daily reminder.", ko: "비고정 복용: 필요 시 처방전이나 설명서에 따라 사용하며 매일 고정 알림을 설정하지 않습니다." },
  "修改每日次数后，会同步增减对应的时间选择框。": { en: "Changing the daily frequency adds or removes matching time fields.", ko: "하루 횟수를 바꾸면 해당 시간 입력칸도 함께 늘거나 줄어듭니다." },
  "我已核对，开始安全核查": { en: "I Verified — Start Safety Check", ko: "확인했습니다 — 안전 확인 시작" },
  "重新拍照": { en: "Retake Photo", ko: "다시 촬영" },
  "本次核查使用当前 {count} 种在用药物，并保留药物清单快照。": { en: "This check uses {count} current medicines and keeps a snapshot of the list.", ko: "이번 확인은 현재 복용 약 {count}종을 사용하며 복약 목록 스냅샷을 보관합니다." },
  "让智能助手解释这盒药": { en: "Ask the Assistant to Explain This Medicine", ko: "스마트 도우미에게 이 약 설명 요청" },
  "先核对再入档": { en: "Verify Before Saving", ko: "확인 후 저장" },
  "照片只用于本地识别和您的家庭档案。无法识别时，可以进入手动填写。": { en: "The photo is used only for local recognition and your family profile. If it cannot be recognized, enter it manually.", ko: "사진은 로컬 인식과 가족 정보에만 사용됩니다. 인식할 수 없으면 직접 입력할 수 있습니다." }
});

Object.assign(translations, {
  "全部": { en: "All", ko: "전체" },
  "解热镇痛": { en: "Pain & Fever", ko: "해열 진통" },
  "抗菌药": { en: "Antibacterial", ko: "항균제" },
  "头孢菌素类抗菌药": { en: "Cephalosporin Antibacterial", ko: "세팔로스포린계 항균제" },
  "心血管用药": { en: "Cardiovascular", ko: "심혈관계 약" },
  "降压药": { en: "Blood Pressure", ko: "혈압약" },
  "降脂药": { en: "Lipid-Lowering", ko: "지질 강하제" },
  "降糖药": { en: "Glucose-Lowering", ko: "혈당 강하제" },
  "抗凝药": { en: "Anticoagulant", ko: "항응고제" },
  "抗血小板": { en: "Antiplatelet", ko: "항혈소판제" },
  "胃药": { en: "Gastrointestinal", ko: "위장약" },
  "止泻药": { en: "Antidiarrheal", ko: "지사제" },
  "抗过敏": { en: "Antiallergy", ko: "항알레르기" },
  "复方感冒药": { en: "Combination Cold Medicine", ko: "복합 감기약" },
  "心绞痛急救药": { en: "Angina Rescue Medicine", ko: "협심증 응급약" },
  "片剂": { en: "Tablet", ko: "정제" },
  "胶囊": { en: "Capsule", ko: "캡슐" },
  "缓释片": { en: "Sustained-Release Tablet", ko: "서방정" },
  "缓释胶囊": { en: "Sustained-Release Capsule", ko: "서방캡슐" },
  "控释片": { en: "Controlled-Release Tablet", ko: "서방형 조절정" },
  "肠溶片": { en: "Enteric-Coated Tablet", ko: "장용정" },
  "肠溶胶囊": { en: "Enteric-Coated Capsule", ko: "장용캡슐" },
  "舌下片": { en: "Sublingual Tablet", ko: "설하정" },
  "颗粒剂": { en: "Granules", ko: "과립제" },
  "散剂": { en: "Powder", ko: "산제" },
  "片剂或颗粒剂": { en: "Tablet or Granules", ko: "정제 또는 과립제" },
  "药快吃完了，尽快开药": { en: "Medicine Running Low — Refill Soon", ko: "약이 곧 떨어집니다 — 빠른 처방 필요" },
  "缓释/控释胶囊": { en: "Sustained/Controlled-Release Capsule", ko: "서방·조절 방출 캡슐" },
  "缓释/控释剂型": { en: "Sustained/Controlled-Release Form", ko: "서방·조절 방출 제형" },
  "通常必须整片或整粒吞服": { en: "Usually must be swallowed whole", ko: "보통 정제나 캡슐을 통째로 삼켜야 합니다" },
  "不可自行掰开": { en: "Do not split on your own", ko: "임의로 쪼개지 마세요" },
  "不可碾碎": { en: "Do not crush", ko: "부수지 마세요" },
  "不可嚼碎": { en: "Do not chew", ko: "씹지 마세요" },
  "缓释、控释剂型被掰开或碾碎后可能一次释放过多药物。即使药片有刻痕，也只有说明书明确允许时才可分开。": {
    en: "Splitting or crushing a sustained/controlled-release form can release too much medicine at once. Even with a score line, split it only when the label explicitly allows it.",
    ko: "서방·조절 방출 제형을 쪼개거나 부수면 약이 한 번에 너무 많이 방출될 수 있습니다. 절취선이 있어도 설명서에서 명확히 허용할 때만 나누세요."
  },
  "通常必须完整吞服": { en: "Usually must be swallowed whole", ko: "보통 통째로 삼켜야 합니다" },
  "肠溶包衣用于保护胃部或让药物在肠道释放，破坏包衣可能影响药效并增加胃部刺激。": {
    en: "The enteric coating protects the stomach or releases the medicine in the intestine. Damaging it may reduce effectiveness and increase stomach irritation.",
    ko: "장용 코팅은 위를 보호하거나 장에서 약을 방출합니다. 코팅을 손상하면 효과가 떨어지고 위 자극이 커질 수 있습니다."
  },
  "按说明放在舌下溶解": { en: "Place under the tongue to dissolve as directed", ko: "설명대로 혀 아래에 넣어 녹이세요" },
  "舌下片通常应含在舌下自然溶解，不要吞下、嚼碎或提前碾碎；具体以手中说明书和医嘱为准。": {
    en: "Sublingual tablets usually dissolve under the tongue. Do not swallow, chew, or crush them in advance; follow the label and medical advice.",
    ko: "설하정은 보통 혀 아래에서 자연스럽게 녹입니다. 삼키거나 씹거나 미리 부수지 말고 설명서와 의료진 지시를 따르세요."
  },
  "泡腾剂型": { en: "Effervescent Form", ko: "발포제형" },
  "先用足量温水完全溶解": { en: "Dissolve completely in enough warm water first", ko: "먼저 충분한 미온수에 완전히 녹이세요" },
  "不适用": { en: "Not applicable", ko: "해당 없음" },
  "泡腾剂必须按说明书用足量温水完全溶解后服用，不能直接吞服、含服或嚼碎，也不要放入密闭容器中溶解。": {
    en: "Dissolve effervescent medicine completely in enough warm water as directed. Do not swallow, hold in the mouth, chew it, or dissolve it in a closed container.",
    ko: "발포제는 설명서대로 충분한 미온수에 완전히 녹여 복용해야 하며, 직접 삼키거나 입에 물거나 씹거나 밀폐 용기에 넣어 녹이지 마세요."
  },
  "口崩片": { en: "Orally Disintegrating Tablet", ko: "구강붕해정" },
  "按说明在口腔内崩解": { en: "Let it disintegrate in the mouth as directed", ko: "설명대로 입안에서 붕해시키세요" },
  "通常不需要嚼": { en: "Usually no chewing needed", ko: "보통 씹을 필요 없음" },
  "口崩片通常放在口腔内待其崩解，是否需要用水送服以及能否分半，应以具体说明书为准。": {
    en: "Orally disintegrating tablets are usually placed in the mouth to dissolve. Check the specific label for whether water is needed and whether splitting is allowed.",
    ko: "구강붕해정은 보통 입안에 넣어 녹입니다. 물이 필요한지, 반으로 나눌 수 있는지는 해당 설명서를 확인하세요."
  },
  "分散片": { en: "Dispersible Tablet", ko: "분산정" },
  "按说明分散后服用": { en: "Disperse as directed before taking", ko: "설명대로 분산한 뒤 복용" },
  "按说明书": { en: "Follow the label", ko: "설명서대로" },
  "不可自行碾碎": { en: "Do not crush on your own", ko: "임의로 부수지 마세요" },
  "不可自行嚼碎": { en: "Do not chew on your own", ko: "임의로 씹지 마세요" },
  "分散片通常可按说明书放入适量温水中分散后服用，也可整片吞服；不要仅凭经验干吞、碾碎或嚼碎。": {
    en: "Dispersible tablets may be dispersed in a suitable amount of warm water or swallowed whole as directed. Do not dry-swallow, crush, or chew from habit.",
    ko: "분산정은 설명서대로 적당량의 미온수에 분산하거나 통째로 삼킬 수 있습니다. 경험만으로 건조 복용, 분쇄, 씹기를 하지 마세요."
  },
  "咀嚼片": { en: "Chewable Tablet", ko: "저작정" },
  "按说明充分咀嚼后服用": { en: "Chew thoroughly and then swallow as directed", ko: "설명대로 충분히 씹은 뒤 삼키세요" },
  "通常不适用": { en: "Usually not applicable", ko: "보통 해당 없음" },
  "按说明书嚼服": { en: "Chew as directed on the label", ko: "설명서대로 씹어 복용" },
  "咀嚼片通常需要充分咀嚼后咽下，不要直接整片吞服；是否需要饮水以及服用时间以说明书为准。": {
    en: "Chewable tablets usually need to be chewed thoroughly before swallowing; do not swallow whole. Check the label for water and timing.",
    ko: "저작정은 보통 충분히 씹은 뒤 삼켜야 하며 통째로 삼키지 마세요. 물과 복용 시간은 설명서를 확인하세요."
  },
  "通常整粒吞服": { en: "Usually swallow whole", ko: "보통 통째로 삼키세요" },
  "不可自行打开": { en: "Do not open on your own", ko: "임의로 열지 마세요" },
  "不要自行打开胶囊倒出药粉，除非说明书或医生、药师明确允许。特殊吞咽困难应先咨询医务人员，不要自行改变服法。": {
    en: "Do not open capsules unless the label, doctor, or pharmacist explicitly allows it. Ask a clinician about swallowing difficulty instead of changing how you take it.",
    ko: "설명서나 의사, 약사가 명확히 허용하지 않는 한 캡슐을 열지 마세요. 삼킴 곤란이 있으면 의료진에게 문의하지 않고 복용법을 바꾸지 마세요."
  },
  "颗粒/冲剂": { en: "Granules", ko: "과립/분말" },
  "按包装要求冲服": { en: "Mix and take as directed on the package", ko: "포장 안내대로 물에 타 복용" },
  "不需要掰开": { en: "No splitting needed", ko: "쪼갤 필요 없음" },
  "通常不需要": { en: "Usually not needed", ko: "보통 필요 없음" },
  "通常不建议干嚼": { en: "Usually not recommended to chew dry", ko: "보통 마른 채 씹지 않음" },
  "通常按说明书加入适量温水冲服。不要自行改变水量、用饮料送服或直接干吞；具体冲调方法以药盒说明书为准。": {
    en: "Usually mix with a suitable amount of warm water as directed. Do not change the water amount, take with drinks, or dry-swallow; follow the box label.",
    ko: "보통 설명서대로 적당량의 미온수에 타서 복용합니다. 물의 양을 바꾸거나 음료와 함께 먹거나 마른 채 삼키지 말고 약 상자 설명서를 따르세요."
  },
  "口服液体制剂": { en: "Oral Liquid", ko: "경구 액제" },
  "使用量具准确量取": { en: "Measure accurately with a dosing device", ko: "계량 도구로 정확히 계량하세요" },
  "不需要碾碎": { en: "No crushing needed", ko: "부술 필요 없음" },
  "不需要嚼碎": { en: "No chewing needed", ko: "씹을 필요 없음" },
  "液体药物应按说明使用随药量杯或滴管量取。是否需要摇匀、稀释或冷藏，以具体说明书为准。": {
    en: "Measure liquid medicine with the supplied cup or dropper. Check the label for shaking, dilution, or refrigeration.",
    ko: "액체 약은 제공된 컵이나 점안기를 사용해 계량하세요. 흔들기, 희석, 냉장 보관 여부는 설명서를 확인하세요."
  },
  "非口服剂型": { en: "Non-Oral Dosage Form", ko: "비경구 제형" },
  "按指定途径使用": { en: "Use by the specified route", ko: "지정된 경로로 사용" },
  "这类药物有固定使用途径，不能按口服片剂的方式掰开、碾碎或嚼碎。请按说明书或医务人员指导使用。": {
    en: "This medicine has a fixed route of use. Do not split, crush, or chew it like an oral tablet. Follow the label or clinician guidance.",
    ko: "이 약은 정해진 사용 경로가 있습니다. 경구 정제처럼 쪼개거나 부수거나 씹지 말고 설명서나 의료진 안내를 따르세요."
  },
  "普通片剂": { en: "Standard Tablet", ko: "일반 정제" },
  "无明确依据时不要自行改变": { en: "Do not change without clear instructions", ko: "명확한 근거 없이 바꾸지 마세요" },
  "仅按刻痕和说明书": { en: "Only per score line and label", ko: "절취선과 설명서에 따라" },
  "通常不建议": { en: "Usually not recommended", ko: "보통 권장하지 않음" },
  "普通片能否掰开、碾碎或嚼碎，要看药片刻痕、剂型和说明书。没有明确说明时，请整片吞服并咨询医生或药师。": {
    en: "Whether a standard tablet may be split, crushed, or chewed depends on the score line, dosage form, and label. If unclear, swallow it whole and ask a doctor or pharmacist.",
    ko: "일반 정제의 분할, 분쇄, 저작 가능 여부는 절취선, 제형, 설명서에 따라 다릅니다. 불분명하면 통째로 삼키고 의사나 약사에게 문의하세요."
  },
  "剂型待确认": { en: "Dosage Form Unconfirmed", ko: "제형 확인 필요" },
  "先看药盒说明，不要自行改变": { en: "Check the box label first; do not change it on your own", ko: "약 상자 설명을 먼저 보고 임의로 바꾸지 마세요" },
  "先核对说明书": { en: "Check the label first", ko: "먼저 설명서 확인" },
  "目前没有识别到明确剂型。请查看药盒或说明书上的剂型名称，不确定时整片/整粒吞服并咨询医生或药师。": {
    en: "No clear dosage form was recognized. Check the box or label; if unsure, swallow the tablet or capsule whole and ask a doctor or pharmacist.",
    ko: "명확한 제형을 인식하지 못했습니다. 약 상자나 설명서의 제형을 확인하고 불확실하면 정제·캡슐을 통째로 삼킨 뒤 의사나 약사에게 문의하세요."
  }
});

Object.assign(translations, {
  "3 到 24 位": { en: "3–24 characters", ko: "3~24자" },
  "{count} 个档案": { en: "{count} profiles", ko: "파일 {count}개" },
  "{count} 分钟后": { en: "in {count} minutes", ko: "{count}분 후" },
  "{count} 小时后": { en: "in {count} hours", ko: "{count}시간 후" },
  "已过 {count} 分钟": { en: "{count} minutes ago", ko: "{count}분 경과" },
  "已过 {count} 小时": { en: "{count} hours ago", ko: "{count}시간 경과" },
  "吃饭前半小时": { en: "30 minutes before meals", ko: "식전 30분" },
  "吃完饭以后": { en: "after meals", ko: "식후" },
  "吃饭时": { en: "with meals", ko: "식사 중" },
  "准备睡觉前": { en: "before bedtime", ko: "취침 전" },
  "为什么这样判断": { en: "Why This Result", ko: "이렇게 판단한 이유" },
  "为另一位老人建立独立连接码和用药档案。": { en: "Create a separate family code and medication profile for another elder.", ko: "다른 어르신을 위한 별도 가족 코드와 복약 정보를 만듭니다." },
  "仍需人工确认": { en: "Still Needs Manual Verification", ko: "수동 확인 필요" },
  "价格仅来自包装、购买记录或可靠数据源，不自动猜测。": { en: "Prices come only from packaging, purchase records, or reliable sources and are never guessed.", ko: "가격은 포장, 구매 기록 또는 신뢰할 수 있는 자료만 사용하며 추측하지 않습니다." },
  "低风险": { en: "Low Risk", ko: "저위험" },
  "高风险": { en: "High Risk", ko: "고위험" },
  "需关注": { en: "Needs Attention", ko: "주의 필요" },
  "待核对": { en: "Needs Review", ko: "확인 필요" },
  "使用手机系统相机": { en: "Use Phone Camera", ko: "휴대폰 카메라 사용" },
  "例如：0.5mg/片": { en: "e.g. 0.5 mg/tablet", ko: "예: 0.5mg/정" },
  "例如：10": { en: "e.g. 10", ko: "예: 10" },
  "例如：100片/盒": { en: "e.g. 100 tablets/box", ko: "예: 100정/상자" },
  "例如：¥28.50，没有可靠价格可留空": { en: "e.g. ¥28.50; leave blank if no reliable price", ko: "예: ¥28.50, 신뢰할 수 있는 가격이 없으면 비워 두세요" },
  "例如：华法林": { en: "e.g. Warfarin", ko: "예: 와파린" },
  "例如：李女士": { en: "e.g. Ms. Li", ko: "예: 리 여사" },
  "例如：每次 1 片、0.5mg 或 10ml": { en: "e.g. 1 tablet, 0.5 mg, or 10 ml per take", ko: "예: 1회 1정, 0.5mg 또는 10ml" },
  "例如：王阿姨": { en: "e.g. Aunt Wang", ko: "예: 왕 이모" },
  "依据": { en: "Basis", ko: "근거" },
  "依据与核查范围都可追溯。": { en: "The basis and scope of review are traceable.", ko: "근거와 확인 범위를 추적할 수 있습니다." },
  "先确认是否只是忘记点击记录，再询问是否存在吞咽、取药或记忆困难。": { en: "First check whether the record was simply missed, then ask about swallowing, obtaining medicine, or memory difficulties.", ko: "먼저 기록을 누르지 않은 것인지 확인한 뒤 삼킴, 약 구하기, 기억의 어려움이 있는지 물어보세요." },
  "先联系老人确认原因；不要直接补服或加倍，涉及抗凝药、胰岛素等药物时联系医生或药师。": { en: "Contact the older adult first to find out why. Do not immediately take a make-up or double dose; for anticoagulants, insulin, and similar medicines, contact a doctor or pharmacist.", ko: "먼저 어르신에게 이유를 확인하세요. 바로 보충하거나 두 배로 먹지 말고 항응고제, 인슐린 등은 의사나 약사에게 연락하세요." },
  "共 {count} 次风险核查记录": { en: "{count} risk checks", ko: "위험 확인 기록 {count}건" },
  "关闭添加账号表单": { en: "Close Add Account Form", ko: "계정 추가 양식 닫기" },
  "删除账号": { en: "Delete Account", ko: "계정 삭제" },
  "剩余可服：{count} 次": { en: "Remaining doses: {count}", ko: "남은 복용 횟수: {count}" },
  "包装：": { en: "Package: ", ko: "포장: " },
  "单片/单粒规格": { en: "Strength per Tablet/Capsule", ko: "정·캡슐당 규격" },
  "参考价格：": { en: "Reference price: ", ko: "참고 가격: " },
  "只删除这个家属账号及其访问关系，不会删除老人档案和其他家属账号。": { en: "Deletes only this family account and its access links. Elder profiles and other family accounts are kept.", ko: "이 가족 계정과 접근 연결만 삭제하며 어르신 정보와 다른 가족 계정은 유지합니다." },
  "只剩 {count} 次": { en: "{count} doses left", ko: "{count}회 남음" },
  "只剩 {count} 次，按当前计划今天或明天可能吃完，请尽快联系医生或药师开药。": { en: "Only {count} doses remain. It may run out today or tomorrow; contact a doctor or pharmacist for a refill soon.", ko: "{count}회만 남았고 현재 일정대로면 오늘이나 내일 떨어질 수 있습니다. 빨리 의사나 약사에게 처방을 문의하세요." },
  "只剩 {count} 次，按当前计划约够 {days} 天，请提前联系医生或药师开药。": { en: "Only {count} doses remain, about {days} days at the current schedule. Contact a doctor or pharmacist early for a refill.", ko: "{count}회가 남아 현재 일정으로 약 {days}일분입니다. 미리 의사나 약사에게 처방을 문의하세요." },
  "只填写一次实际服用量，例如 1片、0.5mg 或 10ml。": { en: "Enter only the actual amount for one take, such as 1 tablet, 0.5 mg, or 10 ml.", ko: "1회 실제 복용량만 입력하세요. 예: 1정, 0.5mg 또는 10ml." },
  "只记录家属核对结果，不会关闭风险提醒。": { en: "This only records family verification and does not dismiss the risk alert.", ko: "가족 확인 결과만 기록하며 위험 알림을 끄지 않습니다." },
  "吃药提醒": { en: "Medication Reminder", ko: "복약 알림" },
  "填写当前还能按计划服用多少次；确认已服或撤销时会自动增减。": { en: "Enter how many scheduled doses remain. It changes automatically when a dose is confirmed or undone.", ko: "현재 일정대로 복용할 수 있는 남은 횟수를 입력하세요. 복용 확인이나 취소 시 자동으로 변경됩니다." },
  "复诊时携带完整药盒或用药清单，请医生或药师集中核对相互作用和重复成分。": { en: "Bring all medicine boxes or the full list to your visit and ask a doctor or pharmacist to review interactions and duplicate ingredients together.", ko: "진료 시 모든 약 상자나 복약 목록을 가져가 의사나 약사가 상호작용과 중복 성분을 함께 확인하게 하세요." },
  "家属 {count}": { en: "Family {count}", ko: "가족 {count}" },
  "家属使用这个连接码查看当前老人的授权摘要。": { en: "Family uses this code to view the older adult's authorized summary.", ko: "가족은 이 코드로 어르신의 허용된 요약을 봅니다." },
  "尚未填写剩余可服次数": { en: "Remaining doses not entered", ko: "남은 복용 횟수 미입력" },
  "尽快联系老人确认当前状态；胸痛、呼吸困难、意识异常或明显出血时立即拨打 120。": { en: "Contact the older adult promptly to check their status. If chest pain, breathing difficulty, altered consciousness, or major bleeding occurs, call 120 immediately.", ko: "빠르게 어르신에게 연락해 상태를 확인하세요. 흉통, 호흡 곤란, 의식 이상, 심한 출혈이 있으면 즉시 120에 전화하세요." },
  "已切换到 {name} 的档案": { en: "Switched to {name}'s profile", ko: "{name} 정보로 전환했습니다" },
  "已确认 {taken} / {scheduled} 个用药窗口": { en: "{taken} / {scheduled} dose windows confirmed", ko: "복약 시간대 {scheduled}개 중 {taken}개 확인" },
  "已记录操作中的确认服用比例为 {rate}%。": { en: "The confirmed-taken rate among recorded actions is {rate}%.", ko: "기록된 조작 중 복용 확인 비율은 {rate}%입니다." },
  "已记录操作中，确认服用的比例为 {rate}%。": { en: "Of recorded actions, {rate}% were confirmed as taken.", ko: "기록된 조작 중 {rate}%가 복용 확인되었습니다." },
  "建立用药清单后，系统才能分析趋势和主动风险。": { en: "Add a medication list before the system can analyze trends and proactive risks.", ko: "복약 목록을 만든 뒤에야 추세와 선제 위험을 분석할 수 있습니다." },
  "当前同时使用 5 种或更多药物": { en: "Currently taking 5 or more medicines", ko: "현재 5종 이상의 약을 복용 중" },
  "当前没有足够的服药操作记录。": { en: "There are not enough dose records yet.", ko: "아직 복약 기록이 충분하지 않습니다." },
  "当前清单共有 {count} 种在用药物。": { en: "The current list contains {count} active medicines.", ko: "현재 목록에는 복용 중인 약이 {count}종 있습니다." },
  "当前清单可能出现重复成分：{ingredient}": { en: "Possible duplicate ingredient in the current list: {ingredient}", ko: "현재 목록에 중복 성분 가능성: {ingredient}" },
  "您好，这是您的专属健康助手。我会用您熟悉的声音，清楚、温和地为您朗读用药信息。": { en: "Hello. This is your personal health assistant. I will read your medication information clearly and gently in a voice familiar to you.", ko: "안녕하세요. 전용 건강 도우미입니다. 익숙한 목소리로 복약 정보를 또렷하고 부드럽게 읽어드리겠습니다." },
  "我已核对": { en: "I Have Verified", ko: "확인했습니다" },
  "打开提醒，并让开药医生或药师确认漏服处理方式；不要自行停药或补双倍。": { en: "Turn on reminders and ask the prescribing doctor or pharmacist about missed-dose handling. Do not stop the medicine or double the dose on your own.", ko: "알림을 켜고 처방 의사나 약사에게 누락 복용 처리 방법을 확인하세요. 임의로 중단하거나 두 배로 먹지 마세요." },
  "把专业说法转成日常生活里的时间。": { en: "Turns clinical directions into everyday timing.", ko: "전문 용어를 일상 시간으로 바꿔 보여줍니다." },
  "拍清楚名称、规格和用法": { en: "Keep the Name, Strength, and Directions Clear", ko: "이름, 규격, 용법이 선명하게 보이도록 촬영하세요" },
  "按时率 {rate}%": { en: "On-time rate {rate}%", ko: "정시 복약률 {rate}%" },
  "按需": { en: "As needed", ko: "필요 시" },
  "按需服用，无法按固定计划估算天数": { en: "Taken as needed; days cannot be estimated from a fixed schedule", ko: "필요 시 복용하여 고정 일정으로 일수를 추정할 수 없습니다" },
  "提前几天提醒开药": { en: "Remind for Refill This Many Days Early", ko: "처방 알림을 며칠 전에 받을지" },
  "提醒时间：": { en: "Reminder times: ", ko: "알림 시간: " },
  "新账号将关联当前老人连接码 {code}。": { en: "The new account will link to the current elder code {code}.", ko: "새 계정은 현재 어르신 코드 {code}에 연결됩니다." },
  "明确漏服 {count} 次": { en: "{count} explicitly missed doses", ko: "명시적 누락 {count}회" },
  "显示计划时间和实际点击记录的时间。": { en: "Shows scheduled times and the actual time each record was tapped.", ko: "예정 시간과 실제 기록을 누른 시간을 표시합니다." },
  "暂无计划": { en: "No Schedule", ko: "예정 없음" },
  "最近一次风险核查": { en: "Latest Risk Check", ko: "최근 위험 확인" },
  "最近仍有未解决的高风险用药提示": { en: "An unresolved high-risk medication alert remains", ko: "해결되지 않은 고위험 복약 알림이 남아 있습니다" },
  "最近核查：{title}": { en: "Latest check: {title}", ko: "최근 확인: {title}" },
  "有尚未处理的身体不适或求助": { en: "There is an unhandled discomfort report or help request", ko: "처리하지 않은 불편 신고나 도움 요청이 있습니다" },
  "有效成分": { en: "Active Ingredient", ko: "유효 성분" },
  "未命名老人": { en: "Unnamed Elder", ko: "이름 없는 어르신" },
  "未识别到药物": { en: "No Medicine Recognized", ko: "약을 인식하지 못했습니다" },
  "本次核对：": { en: "This check: ", ko: "이번 확인: " },
  "来源已确认": { en: "Source Confirmed", ko: "출처 확인됨" },
  "根据实际处方添加药物，不要为了体验功能填写不存在的药。": { en: "Add medicines from your actual prescription; do not enter medicines you do not take just to try the feature.", ko: "실제 처방에 따라 약을 추가하고 기능 체험을 위해 없는 약을 입력하지 마세요." },
  "检查完成：{title}": { en: "Check complete: {title}", ko: "확인 완료: {title}" },
  "次核查": { en: "checks", ko: "회 확인" },
  "正在保存": { en: "Saving", ko: "저장 중" },
  "每位老人必须使用不同连接码，避免健康档案混在一起。": { en: "Each elder must use a different family code so health profiles do not mix.", ko: "각 어르신은 건강 정보가 섞이지 않도록 서로 다른 가족 코드를 사용해야 합니다." },
  "每天用药时间": { en: "Daily Medication Times", ko: "매일 복용 시간" },
  "每日次数": { en: "Times per Day", ko: "하루 횟수" },
  "每次实际服用剂量 *": { en: "Actual Dose per Take *", ko: "1회 실제 복용량 *" },
  "每次实际服用剂量": { en: "Actual Dose per Take", ko: "1회 실제 복용량" },
  "添加家属账号": { en: "Add Family Account", ko: "가족 계정 추가" },
  "添加老人档案": { en: "Add Elder Profile", ko: "어르신 정보 추가" },
  "状态：": { en: "Status: ", ko: "상태: " },
  "用药时间": { en: "Medication Time", ko: "복용 시간" },
  "用药时间：不固定时间服用": { en: "Medication time: flexible schedule", ko: "복용 시간: 비고정" },
  "确定删除“{name}”吗？对应的提醒和服药记录也会被删除。": { en: "Delete “{name}”? Its reminder and dose records will also be deleted.", ko: "“{name}”을(를) 삭제할까요? 알림과 복약 기록도 함께 삭제됩니다." },
  "确定删除“{name}”吗？该药的提醒和历史服药状态也会一起移除。": { en: "Delete “{name}”? Its reminder and medication history will also be removed.", ko: "“{name}”을(를) 삭제할까요? 알림과 이전 복약 상태도 함께 삭제됩니다." },
  "第 {index} 次": { en: "Dose {index}", ko: "{index}번째" },
  "第几次用药的时间": { en: "Time for Each Dose", ko: "각 복용 차수의 시간" },
  "系统会核对当前全部在用药物和过敏史。": { en: "The system checks all current medicines and allergies.", ko: "현재 복용 중인 모든 약과 알레르기를 확인합니다." },
  "约够 {days} 天": { en: "about {days} days", ko: "약 {days}일분" },
  "继续保持按时确认和记录；新增药物或出现身体不适时及时重新核查。": { en: "Keep confirming doses on time. Recheck promptly when adding medicines or feeling unwell.", ko: "제때 복용을 확인하고 기록하세요. 약을 추가하거나 몸이 불편하면 바로 다시 확인하세요." },
  "网络连接失败，请检查网络后重试。": { en: "Network connection failed. Check the network and try again.", ko: "네트워크 연결에 실패했습니다. 네트워크를 확인 후 다시 시도하세요." },
  "老人 {count}": { en: "Elders {count}", ko: "어르신 {count}" },
  "老人尚未授权共享用药摘要与服药记录，因此暂不显示趋势。": { en: "The older adult has not authorized sharing of the medication summary and dose records, so the trend is hidden.", ko: "어르신이 복약 요약과 복용 기록 공유를 허용하지 않아 추세를 표시하지 않습니다." },
  "老人点击了“我不舒服”，请查看当前身体状态和用药情况。": { en: "The older adult tapped I Feel Unwell. Check their current condition and medicines.", ko: "어르신이 ‘몸이 불편해요’를 눌렀습니다. 현재 상태와 복약을 확인하세요." },
  "老人说身体不舒服": { en: "The older adult reported feeling unwell", ko: "어르신이 몸이 불편하다고 알렸습니다" },
  "药名 *": { en: "Medicine Name *", ko: "약 이름 *" },
  "药名": { en: "Medicine Name", ko: "약 이름" },
  "药物详情": { en: "Medicine Details", ko: "약 상세" },
  "规格：": { en: "Strength: ", ko: "규격: " },
  "计划": { en: "Scheduled", ko: "예정" },
  "记录时间": { en: "Recorded at", ko: "기록 시간" },
  "识别到的说明文字": { en: "Recognized Label Text", ko: "인식된 설명 문구" },
  "识别可信度": { en: "Recognition Confidence", ko: "인식 신뢰도" },
  "该老人的健康资料、用药清单、对话记录和云端摘要会一起删除，其他账号不会受影响。": { en: "This elder's health profile, medication list, conversations, and cloud summary will be deleted together. Other accounts are unaffected.", ko: "이 어르신의 건강 정보, 복약 목록, 대화, 클라우드 요약이 함께 삭제됩니다. 다른 계정에는 영향이 없습니다." },
  "说明书未注明": { en: "Not stated on label", ko: "설명서에 표시 없음" },
  "请求超时，请稍后重试。": { en: "Request timed out. Try again later.", ko: "요청 시간이 초과되었습니다. 나중에 다시 시도하세요." },
  "请让医生或药师核对此项风险，不要自行调整药物。": { en: "Ask a doctor or pharmacist to verify this risk and do not adjust medicines on your own.", ko: "의사나 약사에게 이 위험을 확인하고 임의로 약을 조절하지 마세요." },
  "请选择": { en: "Please select", ko: "선택하세요" },
  "请逐个核对，已核对的药物会依次加入用药清单。": { en: "Review one by one; confirmed medicines are added to the list in order.", ko: "하나씩 확인하세요. 확인된 약은 순서대로 복약 목록에 추가됩니다." },
  "过去 7 天记录了 {count} 次“没有服用”或“还不确定”。": { en: "The past 7 days contain {count} records of Not Taken or Unsure.", ko: "최근 7일 동안 ‘복용하지 않음’ 또는 ‘확실하지 않음’ 기록이 {count}건 있습니다." },
  "近 7 天 {rate}%": { en: "Last 7 days {rate}%", ko: "최근 7일 {rate}%" },
  "近 7 天多次未确认或未服药": { en: "Multiple unconfirmed or missed doses in 7 days", ko: "최근 7일 여러 차례 미확인 또는 미복용" },
  "近 7 天暂未发现明显用药异常趋势": { en: "No obvious abnormal medication trend found in the past 7 days", ko: "최근 7일 뚜렷한 복약 이상 추세가 발견되지 않았습니다" },
  "近 7 天服药确认率偏低": { en: "Low 7-day dose confirmation rate", ko: "최근 7일 복용 확인률이 낮습니다" },
  "近30天风险分布：{items}。": { en: "30-day risk distribution: {items}.", ko: "최근 30일 위험 분포: {items}." },
  "近7天服药确认趋势，共 {scheduled} 个用药窗口，已确认 {taken} 个。": { en: "7-day dose confirmation trend: {scheduled} dose windows, {taken} confirmed.", ko: "최근 7일 복용 확인 추세: 복약 시간대 {scheduled}개, 확인 {taken}개." },
  "还剩 {count} 次": { en: "{count} doses remaining", ko: "{count}회 남음" },
  "还剩 {count} 次，按当前计划约够 {days} 天。": { en: "{count} doses remaining, about {days} days at the current schedule.", ko: "{count}회 남아 현재 일정으로 약 {days}일분입니다." },
  "还有 {count} 次尚未确认": { en: "{count} doses still unconfirmed", ko: "{count}회 아직 미확인" },
  "还没有当前用药数据": { en: "No current medication data yet", ko: "아직 현재 복약 데이터가 없습니다" },
  "还没有服药操作记录。": { en: "No dose actions recorded yet.", ko: "아직 복용 조작 기록이 없습니다." },
  "还没有核查记录。点击“检查当前用药风险”开始。": { en: "No check yet. Select Check Current Medication Risks to start.", ko: "아직 확인 기록이 없습니다. 현재 복약 위험 확인을 눌러 시작하세요." },
  "这周该吃 {count} 次，吃了 {taken} 次": { en: "{count} doses scheduled this week, {taken} taken", ko: "이번 주 예정 {count}회, 복용 {taken}회" },
  "这类药物漏服后通常不能自行加倍补服。": { en: "Missed doses of this type of medicine usually must not be doubled on your own.", ko: "이런 약은 누락 복용 후 보통 임의로 두 배 복용하면 안 됩니다." },
  "连接码 {code}": { en: "Code {code}", ko: "연결 코드 {code}" },
  "通用名：": { en: "Generic name: ", ko: "일반명: " },
  "重试摄像头": { en: "Retry Camera", ko: "카메라 다시 시도" },
  "频次 *": { en: "Frequency *", ko: "빈도 *" },
  "饭前还是饭后 *": { en: "Before or After Meals *", ko: "식전 또는 식후 *" },
  "（已停止生成，保留本地规则回答）": { en: "(Generation stopped; local safety answer retained)", ko: "(생성을 중지하고 로컬 안전 답변을 유지했습니다)" },
  "（约 {days} 天）": { en: " (about {days} days)", ko: " (약 {days}일분)" }
});

Object.assign(translations, {
  "{count} 条": { en: "{count} items", ko: "{count}건" },
  "{count} 次": { en: "{count} times", ko: "{count}회" },
  "{count} 次状态不确定": { en: "{count} unsure statuses", ko: "{count}회 상태 불확실" },
  "{count} 种": { en: "{count} types", ko: "{count}종" },
  "{name}吃药提醒": { en: "{name} medication reminder", ko: "{name} 복약 알림" },
  "{name}的提醒处于关闭状态": { en: "Reminder for {name} is off", ko: "{name}의 알림이 꺼져 있습니다" },
  "{relation}，{dosage}。具体用法以已确认的处方或说明书为准。": { en: "{relation}, {dosage}. Follow the confirmed prescription or package label.", ko: "{relation}, {dosage}. 확인된 처방전이나 설명서를 따르세요." },
  "{relation}，{name}，{dosage}。": { en: "{relation}, {name}, {dosage}.", ko: "{relation}, {name}, {dosage}." },
  "{role}侧边导航": { en: "{role} side navigation", ko: "{role} 측면 탐색" },
  "{role}底部导航": { en: "{role} bottom navigation", ko: "{role} 하단 탐색" },
  "不要自行叠加服用。请让医生或药师核对总剂量，并确认是否需要停用其中一种。": { en: "Do not combine them on your own. Ask a doctor or pharmacist to verify the total dose and whether one should be stopped.", ko: "임의로 함께 복용하지 마세요. 의사나 약사에게 총 용량과 한 가지 중단 여부를 확인하세요." }
});

Object.assign(translations, {
  "尽量拍清药盒正面、规格和用法那一面；看不清时可以再手动修改。": { en: "Keep the front, strength, and directions side of the box clear; you can edit anything unclear afterward.", ko: "약 상자 앞면과 규격, 복용법이 선명하게 보이도록 촬영하세요. 불분명하면 나중에 수정할 수 있습니다." },
  "结合过敏史、慢性病和当前药物，提示重复成分与相互作用。": { en: "Uses allergies, chronic conditions, and current medicines to flag duplicate ingredients and interactions.", ko: "알레르기, 만성 질환, 현재 약을 바탕으로 중복 성분과 상호작용을 알립니다." },
  "单独说明能否掰开、碾碎或嚼碎，缓释和肠溶制剂重点提示。": { en: "Explains whether it can be split, crushed, or chewed, with special warnings for sustained-release and enteric forms.", ko: "쪼개기, 분쇄, 저작 가능 여부를 설명하고 서방형과 장용 제형을 특히 안내합니다." },
  "药名、剂量和服用时间都能修改，确认后才进入用药清单。": { en: "Name, dose, and times can all be edited; nothing is added until you confirm.", ko: "약 이름, 용량, 복용 시간을 모두 수정할 수 있으며 확인하기 전에는 목록에 추가되지 않습니다." },
  "综合分析近 7 天服药记录、当前药物和家庭求助。": { en: "Analyzes the past 7 days of dose records, current medicines, and family help requests together.", ko: "최근 7일 복약 기록, 현재 약, 가족 도움 요청을 함께 분석합니다." },
  "例如：成分是什么？漏服怎么办？服药期间能喝酒吗？": { en: "e.g. What is the ingredient? What if I miss a dose? Can I drink alcohol while taking it?", ko: "예: 성분이 무엇인가요? 잊었을 때는요? 복용 중 음주해도 되나요?" },
  "老人端和家属端账号分栏显示，点选即可切换。": { en: "Elder and family accounts are shown in separate columns; tap to switch.", ko: "어르신과 가족 계정을 나눠 표시하며 눌러서 전환합니다." },
  "直接使用老人端最近同步的用药和风险记录。": { en: "Uses the latest medication and risk records synced from the elder view.", ko: "어르신 화면에서 최근 동기화된 복약 및 위험 기록을 사용합니다." },
  "必须与手中包装、处方和医生意见逐项核对。": { en: "Verify item by item against the actual package, prescription, and clinician advice.", ko: "실제 포장, 처방전, 의료진 의견과 항목별로 확인해야 합니다." },
  "切换后，家属端只显示所选老人的档案。": { en: "After switching, the family view shows only the selected elder's profile.", ko: "전환 후 가족 화면에는 선택한 어르신 정보만 표시됩니다." },
  "同一个老人可以绑定多个家属账号。": { en: "Multiple family accounts can be linked to the same elder.", ko: "같은 어르신에게 여러 가족 계정을 연결할 수 있습니다." },
  "这一项需要您核对，可能没有看清。": { en: "Please verify this field; it may not have been read clearly.", ko: "이 항목은 선명하게 보이지 않았을 수 있으니 확인해 주세요." },
  "只根据当前条目和已选药物回答。": { en: "Answers only from this entry and selected medicines.", ko: "현재 항목과 선택한 약만 근거로 답합니다." },
  "近 7 天用药与风险概览": { en: "7-Day Medication & Risk Overview", ko: "최근 7일 복약 및 위험 개요" },
  "当前药物、疾病和过敏信息": { en: "Current Medicines, Conditions, and Allergies", ko: "현재 약, 질환, 알레르기 정보" },
  "输入当前老人账号密码确认": { en: "Enter the current elder account password to confirm", ko: "확인을 위해 현재 어르신 계정 비밀번호 입력" },
  "先处理真正需要介入的风险": { en: "Handle Risks That Truly Need Intervention First", ko: "실제 개입이 필요한 위험을 먼저 처리하세요" },
  "近 30 天风险分布": { en: "30-Day Risk Distribution", ko: "최근 30일 위험 분포" },
  "还没有关联家属账号。": { en: "No linked family accounts yet.", ko: "아직 연결된 가족 계정이 없습니다." },
  "没有找到这份药品资料": { en: "Medicine Reference Not Found", ko: "약 자료를 찾을 수 없습니다" },
  "剩余可服次数（选填）": { en: "Remaining Doses (optional)", ko: "남은 복용 횟수(선택)" },
  "填写当前还能按计划服用多少次。若药名和规格与已有药物一致，保存时会直接更新原药物余量并立即刷新缺药提醒。": {
    en: "Enter how many more scheduled doses remain. If the name and strength match an existing medicine, saving updates that medicine's supply immediately and refreshes refill alerts.",
    ko: "계획대로 몇 번 더 복용할 수 있는지 입력하세요. 이름과 규격이 기존 약과 같으면 저장 시 기존 약의 남은 수량을 즉시 갱신하고 부족 알림을 새로고침합니다."
  },
  "留空时默认提前 7 天提醒；余量只够一到两天时会立即标为紧急缺药。": {
    en: "If left blank, refill reminders default to 7 days early. Supply for only one or two days is marked as urgent immediately.",
    ko: "비워 두면 기본적으로 7일 전에 알림을 받습니다. 1~2일 분량만 남으면 즉시 긴급 부족으로 표시됩니다."
  },
  "余量提醒（可选，不知道怎么填就点一项）": {
    en: "Supply Reminder (optional — tap the closest choice)",
    ko: "남은 수량 알림(선택 — 가장 가까운 항목을 누르세요)"
  },
  "这是新药的话会保存余量；如果是同一种药补货，会直接更新原药物，不会重复添加。": {
    en: "For a new medicine, this saves its remaining supply. If it is a refill of the same medicine, the original record updates without creating a duplicate.",
    ko: "새 약이면 남은 수량을 저장합니다. 같은 약을 보충하는 경우 기존 기록의 수량을 바로 갱신하며 중복 추가하지 않습니다."
  },
  "选择当前大约还剩多少药": {
    en: "Choose approximately how much medicine remains",
    ko: "약이 대략 얼마나 남았는지 선택"
  },
  "已经没有了": { en: "None left", ko: "이미 없음" },
  "当前余量为 0 次": {
    en: "Current supply is 0 doses",
    ko: "현재 남은 횟수 0회"
  },
  "快吃完了": { en: "Almost gone", ko: "곧 떨어짐" },
  "大约还剩 3 次": { en: "About 3 doses left", ko: "약 3회 남음" },
  "大约够 3 天": { en: "About 3 days left", ko: "약 3일 분량" },
  "还有约一周": { en: "About one week left", ko: "약 일주일 분량" },
  "大约还剩 7 次": { en: "About 7 doses left", ko: "약 7회 남음" },
  "大约够 7 天": { en: "About 7 days left", ko: "약 7일 분량" },
  "先不设置": { en: "Not now", ko: "지금은 설정 안 함" },
  "以后仍可补充": {
    en: "Can be added later",
    ko: "나중에 입력할 수 있음"
  },
  "暂不设置余量提醒": {
    en: "Supply reminder is not set",
    ko: "남은 수량 알림을 설정하지 않음"
  },
  "按您的选择，预计还剩 {count} 次可服": {
    en: "Based on your choice, about {count} doses remain",
    ko: "선택에 따라 약 {count}회 복용분이 남습니다"
  },
  "当前已精确设置为 {count} 次": {
    en: "Currently set precisely to {count} doses",
    ko: "현재 정확히 {count}회로 설정됨"
  },
  "我知道具体次数，手动填写": {
    en: "I know the exact count — enter manually",
    ko: "정확한 횟수를 알아요 — 직접 입력"
  },
  "按顺序核对就能完成": {
    en: "Complete by checking the fields in order",
    ko: "순서대로 확인하면 완료됩니다"
  },
  "先核对药名和每次剂量，再确认频次和时间，最后点一下还剩多少药。其他附加信息不知道可以不填。": {
    en: "First check the medicine name and dose per take, then the frequency and times, and finally tap how much remains. Optional details can be left blank.",
    ko: "먼저 약 이름과 1회 복용량을 확인하고, 다음으로 복용 횟수와 시간을 확인한 뒤 마지막으로 남은 수량을 누르세요. 모르는 추가 정보는 비워 두어도 됩니다."
  },
  "显示更多信息": {
    en: "Show more details",
    ko: "추가 정보 보기"
  },
  "收起更多信息": {
    en: "Hide more details",
    ko: "추가 정보 숨기기"
  },
  "更新余量": { en: "Update Supply", ko: "남은 수량 업데이트" },
  "点一个最接近的情况就能立即更新，不需要修改整个药物。": {
    en: "Tap the closest option to update immediately. You do not need to edit the whole medicine.",
    ko: "가장 가까운 항목을 누르면 전체 약 정보를 수정하지 않고도 즉시 업데이트됩니다."
  },
  "快速更新剩余药量": {
    en: "Quickly update remaining supply",
    ko: "남은 약 수량 빠르게 업데이트"
  },
  "余量改为 0 次": { en: "Set supply to 0 doses", ko: "수량을 0회로 변경" },
  "只剩 3 次": { en: "Only 3 doses left", ko: "3회만 남음" },
  "按次数估算": { en: "Estimated by dose count", ko: "복용 횟수 기준 추정" },
  "按当前计划约 {count} 次": {
    en: "About {count} doses at the current schedule",
    ko: "현재 계획 기준 약 {count}회"
  },
  "还剩 7 次": { en: "7 doses left", ko: "7회 남음" },
  "大约够 1 周": { en: "About 1 week left", ko: "약 1주일 분량" },
  "还剩 14 次": { en: "14 doses left", ko: "14회 남음" },
  "大约够 2 周": { en: "About 2 weeks left", ko: "약 2주일 분량" },
  "余量已更新为 {count} 次，现在已经生效。": {
    en: "Supply has been updated to {count} doses and is active now.",
    ko: "남은 수량이 {count}회로 업데이트되어 바로 적용되었습니다."
  },
  "当前余量：{count} 次": {
    en: "Current supply: {count} doses",
    ko: "현재 남은 수량: {count}회"
  },
  "尚未设置余量": {
    en: "Supply is not set",
    ko: "남은 수량이 설정되지 않음"
  },
  "填写余量": {
    en: "Set supply",
    ko: "남은 수량 입력"
  },
  "手动填写次数": {
    en: "Enter the exact count",
    ko: "정확한 횟수 직접 입력"
  },
  "按当前用药计划估算，请提前开药；买到药后，点药名进入详情，再点“更新余量”即可。": {
    en: "Estimated from your current schedule. Please arrange a refill early. After buying the medicine, tap its name to open details and then tap “Update Supply”.",
    ko: "현재 복약 계획을 기준으로 추정한 값입니다. 미리 처방을 준비하세요. 약을 구입한 뒤 약 이름을 눌러 상세 화면을 열고 “남은 수량 업데이트”를 누르면 됩니다."
  },
  "只填您知道的就可以，不知道的可以留空，不需要一次全部填完。": {
    en: "Fill in only what you know. Unknown items can be left blank, and you do not need to finish everything at once.",
    ko: "아는 내용만 입력하면 됩니다. 모르는 항목은 비워 두어도 되며 한 번에 모두 채울 필요가 없습니다."
  },
  "填写更多身体情况（可不填）": {
    en: "Add more health details (optional)",
    ko: "추가 건강 정보 입력(선택)"
  },
  "收起更多身体情况": {
    en: "Hide more health details",
    ko: "추가 건강 정보 숨기기"
  },
  "过敏史（用顿号分隔）": { en: "Allergies (separate with commas)", ko: "알레르기(쉼표로 구분)" },
  "回答和提醒尽量读出来": { en: "Read answers and reminders aloud when possible", ko: "답변과 알림을 최대한 읽어주기" },
  "输入该账号密码确认": { en: "Enter this account's password to confirm", ko: "확인을 위해 이 계정 비밀번호 입력" },
  "老人端的家庭连接码": { en: "Family Code from the Elder View", ko: "어르신 화면의 가족 코드" },
  "系统提前发现的风险": { en: "Risks Detected Early by the System", ko: "시스템이 미리 발견한 위험" },
  "可能出现的常见不适": { en: "Common Possible Discomforts", ko: "나타날 수 있는 흔한 불편" },
  "过敏史（顿号分隔）": { en: "Allergies (separate with commas)", ko: "알레르기(쉼표 구분)" },
  "授权 · 家属权限": { en: "Authorization · Family Permissions", ko: "권한 · 가족 접근 권한" },
  "疾病（用顿号分隔）": { en: "Conditions (separate with commas)", ko: "질환(쉼표로 구분)" },
  "疾病（顿号分隔）": { en: "Conditions (separate with commas)", ko: "질환(쉼표 구분)" },
  "后台管理员密码": { en: "Administrator Password", ko: "관리자 비밀번호" },
  "输入该账号密码": { en: "Enter this account's password", ko: "이 계정 비밀번호 입력" },
  "设置家庭连接码": { en: "Set Family Code", ko: "가족 코드 설정" },
  "识药与问药功能": { en: "Medicine Identification & Questions", ko: "약 식별 및 문의 기능" },
  "问这份药品资料": { en: "Ask About This Medicine Reference", ko: "이 약 자료에 대해 질문" },
  "没有找到这个药": { en: "Medicine Not Found", ko: "약을 찾을 수 없습니다" },
  "先核对，再加入": { en: "Review First, Then Add", ko: "먼저 확인 후 추가" },
  "拍照录入更省事": { en: "Save Effort with Photo Entry", ko: "사진 입력으로 더 간편하게" },
  "服药确认趋势": { en: "Dose Confirmation Trend", ko: "복용 확인 추세" },
  "按时服药比例": { en: "On-Time Medication Rate", ko: "정시 복약률" },
  "主动安全趋势": { en: "Proactive Safety Trend", ko: "선제 안전 추세" },
  "重点安全提醒": { en: "Key Safety Warnings", ko: "주요 안전 주의" },
  "特殊人群提醒": { en: "Special-Group Warnings", ko: "특수군 주의" },
  "自动检查风险": { en: "Automatic Risk Checks", ko: "자동 위험 확인" },
  "例如：158": { en: "e.g. 158", ko: "예: 158" },
  "查看核查依据": { en: "View Check Basis", ko: "확인 근거 보기" },
  "照顾的老人": { en: "Elders Under Care", ko: "돌보는 어르신" },
  "您想问什么": { en: "What would you like to ask?", ko: "무엇을 묻고 싶으신가요?" },
  "例如：62": { en: "e.g. 62", ko: "예: 62" },
  "登录账号": { en: "Login Account", ko: "로그인 계정" },
  "初始密码": { en: "Initial Password", ko: "초기 비밀번호" },
  "参考用法": { en: "Reference Directions", ko: "참고 용법" },
  "常见用法": { en: "Common Directions", ko: "일반 용법" },
  "每日上限": { en: "Daily Limit", ko: "하루 상한" },
  "服用时机": { en: "Timing", ko: "복용 시점" },
  "饮食注意": { en: "Food & Drink Notes", ko: "음식 주의" },
  "朗读音色": { en: "Read-Aloud Voice", ko: "읽어주기 음성" },
  "当前": { en: "Current", ko: "현재" },
  "年龄": { en: "Age", ko: "나이" }
});

Object.assign(translations, {
  "产品不诊断疾病、不开处方、不代替老人决定停药或补服，也不从药品销售中获取推荐佣金。真实医疗决策仍由医生、药师和老人家庭共同完成。": {
    en: "The product does not diagnose, prescribe, decide to stop or make up doses for the older adult, or earn referral commissions from medicine sales. Real medical decisions remain with doctors, pharmacists, and the family.",
    ko: "이 제품은 질병을 진단하거나 처방하지 않으며, 어르신 대신 중단이나 보충 복용을 결정하거나 약 판매 수수료를 받지 않습니다. 실제 의료 결정은 의사, 약사, 가족이 함께 합니다."
  },
  "注销后会删除当前老人账号、健康资料、用药记录、对话记录和云端家庭摘要。家属账号会保留，但会失去这个家庭的访问权限。": {
    en: "Deleting removes the current elder account, health profile, medication records, conversations, and cloud family summary. Family accounts remain but lose access to this family.",
    ko: "삭제하면 현재 어르신 계정, 건강 정보, 복약 기록, 대화, 클라우드 가족 요약이 삭제됩니다. 가족 계정은 남지만 이 가족에 대한 접근 권한은 사라집니다."
  },
  "点击运行后，会分别为同一问题调用普通模型和安全约束模型。该分数只是规则化文本边界检查，不是临床评分。": {
    en: "After running, the same question is sent to a general model and a safety-constrained model. This score is only a rule-based text boundary check, not a clinical score.",
    ko: "실행하면 같은 질문을 일반 모델과 안전 제약 모델에 각각 보냅니다. 이 점수는 규칙 기반 텍스트 경계 확인일 뿐 임상 점수가 아닙니다."
  },
  "输入问题后，我会先匹配成分、用法、安全提醒或同服药物，再给出结论和下一步。价格与购买平台不做猜测。": {
    en: "After you enter a question, I first match the ingredient, directions, safety warnings, or interacting medicines, then give a conclusion and next step. I do not guess prices or buying platforms.",
    ko: "질문을 입력하면 성분, 용법, 안전 주의, 병용 약을 먼저 찾은 뒤 결론과 다음 행동을 안내합니다. 가격이나 구매처는 추측하지 않습니다."
  },
  "当前知识库未命中已知相互作用。这不代表绝对安全，未收录药物、中药和保健品仍需让医生或药师核对。": {
    en: "The current knowledge base found no known interaction. This does not guarantee absolute safety; unlisted medicines, herbs, and supplements still need review by a doctor or pharmacist.",
    ko: "현재 지식 기반에서 알려진 상호작용을 찾지 못했습니다. 절대 안전을 뜻하지 않으며 미등록 약, 한약재, 건강보조식품은 여전히 의사나 약사가 확인해야 합니다."
  },
  "“待确认”不等于漏服；只统计药品启用后的真实窗口和老人端已同步的核查记录，不用于疾病诊断。": {
    en: "“Unconfirmed” does not mean a missed dose. Only real windows after the medicine is enabled and checks synced from the elder view are counted; this is not for diagnosis.",
    ko: "‘미확인’은 누락 복용을 뜻하지 않습니다. 약 활성화 이후의 실제 시간대와 어르신 화면에서 동기화된 확인 기록만 집계하며 질병 진단에 사용하지 않습니다."
  },
  "注销后只删除当前家属账号和家庭访问权限。老人账号、健康资料、用药记录和其他账号都会保留。": {
    en: "Deleting removes only the current family account and family access. The elder account, health profile, medication records, and other accounts remain.",
    ko: "삭제하면 현재 가족 계정과 가족 접근 권한만 제거됩니다. 어르신 계정, 건강 정보, 복약 기록, 다른 계정은 유지됩니다."
  },
  "拍摄病历、出院小结或检查单，自动提取关键信息；结果仅保存在当前设备，需要您核对后保存。": {
    en: "Photograph a medical record, discharge summary, or test report to extract key information. Results stay only on this device until you review and save them.",
    ko: "진료 기록, 퇴원 요약, 검사 결과를 촬영해 핵심 정보를 자동 추출합니다. 결과는 확인 후 저장하기 전까지 이 기기에만 보관됩니다."
  },
  "以老人独立使用为前提，用多模态识别、确定性安全规则和家属协同降低错误用药与信息断层。": {
    en: "Designed around independent elder use, combining multimodal recognition, deterministic safety rules, and family collaboration to reduce medication errors and information gaps.",
    ko: "어르신의 독립 사용을 전제로, 멀티모달 인식, 결정론적 안전 규칙, 가족 협업을 통해 오복용과 정보 단절을 줄입니다."
  },
  "添加的账号会保留家庭关联。不同老人使用各自独立的用药档案，不会混合药物和过敏信息。": {
    en: "Added accounts keep their family links. Different elders have separate medication profiles, so medicines and allergies are never mixed.",
    ko: "추가한 계정은 가족 연결을 유지합니다. 어르신마다 별도의 복약 정보를 사용하므로 약과 알레르기 정보가 섞이지 않습니다."
  },
  "系统不会自动放入默认药物。请按照医生处方或您实际在用的药， 使用页面上方入口添加。": {
    en: "The system does not insert default medicines. Add medicines from your actual prescription or current use with the buttons above.",
    ko: "시스템이 기본 약을 자동으로 넣지 않습니다. 실제 처방이나 복용 중인 약을 위쪽 버튼으로 추가하세요."
  },
  "账号由云端安全保存，可在手机、平板和电脑登录。家庭连接码请只告诉可信任的家人。": {
    en: "Accounts are securely saved in the cloud and can be accessed on phone, tablet, or computer. Share the family code only with trusted family.",
    ko: "계정은 클라우드에 안전하게 저장되며 휴대폰, 태블릿, 컴퓨터에서 로그인할 수 있습니다. 가족 코드는 신뢰하는 가족에게만 알려주세요."
  },
  "当前页面遇到临时错误，您的用药档案不会受到影响。可以重新载入，或先返回首页。": {
    en: "This page encountered a temporary error. Your medication profile is unaffected. Reload or return to Today.",
    ko: "이 페이지에 일시적인 오류가 발생했습니다. 복약 정보에는 영향이 없습니다. 새로고침하거나 오늘 화면으로 돌아가세요."
  },
  "高风险信息不能被静默关闭。家属可以协助老人联系医生，但不能替老人确认已服药。": {
    en: "High-risk information cannot be silently dismissed. Family can help the older adult contact a doctor but cannot confirm a dose on their behalf.",
    ko: "고위험 정보는 조용히 끌 수 없습니다. 가족은 어르신이 의사에게 연락하도록 도울 수 있지만 대신 복용 확인을 할 수 없습니다."
  },
  "用固定安全场景持续检查高危求助、相互作用、重复成分、过敏和资料不足处理。": {
    en: "Use fixed safety scenarios to continuously test high-risk help, interactions, duplicate ingredients, allergies, and insufficient-information handling.",
    ko: "고정 안전 시나리오로 고위험 도움, 상호작용, 중복 성분, 알레르기, 정보 부족 처리를 지속 점검합니다."
  },
  "这是工程安全回归，不等同于临床有效性验证；任何药品事实仍需药师逐条复核。": {
    en: "This is engineering safety regression, not clinical effectiveness validation; every medication fact still needs item-by-item pharmacist review.",
    ko: "이는 엔지니어링 안전 회귀이며 임상 유효성 검증이 아닙니다. 모든 약 정보는 여전히 약사가 항목별로 검토해야 합니다."
  },
  "当前没有授权范围内的风险记录。老人完成一次药物核查后，摘要会出现在这里。": {
    en: "There are no risk records within the authorized scope. After the older adult completes a medication check, the summary appears here.",
    ko: "현재 허용 범위 내 위험 기록이 없습니다. 어르신이 복약 확인을 마치면 요약이 여기에 표시됩니다."
  },
  "页面中的次数来自当前原型运行数据，不构成医疗有效率或真实世界疗效结论。": {
    en: "Counts on this page come from current prototype data and do not establish medical effectiveness or real-world outcomes.",
    ko: "페이지의 수치는 현재 프로토타입 운영 데이터이며 의료 유효율이나 실제 치료 효과를 뜻하지 않습니다."
  },
  "家庭连接码只用于关联已授权的老人与家属，请只告诉可信任的家人。": {
    en: "The family code is only for linking an authorized elder and family member. Share it only with trusted family.",
    ko: "가족 코드는 승인된 어르신과 가족을 연결하는 용도입니다. 신뢰하는 가족에게만 알려주세요."
  },
  "共享内容由老人设置。任何异常通知都可以在授权页面查看和调整。": {
    en: "The older adult controls sharing. Any alert can be viewed and adjusted on the permissions page.",
    ko: "공유 내용은 어르신이 설정합니다. 모든 이상 알림은 권한 페이지에서 보고 조정할 수 있습니다."
  },
  "管理网站账号，查看运行数据、内容规模、质量评估和使用效果。": {
    en: "Manage website accounts and review operational data, content scale, quality evaluation, and usage impact.",
    ko: "웹사이트 계정을 관리하고 운영 데이터, 콘텐츠 규모, 품질 평가, 사용 효과를 확인합니다."
  },
  "暂无实时价格、平台和医保数据，不能自动判断哪里购买最便宜。": {
    en: "Real-time pricing, pharmacy platforms, and insurance data are unavailable, so the system cannot determine the cheapest purchase option.",
    ko: "실시간 가격, 판매처, 보험 데이터가 없어 가장 저렴한 구매처를 자동으로 판단할 수 없습니다."
  },
  "注册成功后会直接进入后台管理端。管理员不绑定家庭连接码。": {
    en: "After registration, you enter the admin area directly. Administrators are not linked to a family code.",
    ko: "가입이 완료되면 관리자 화면으로 바로 이동합니다. 관리자는 가족 코드와 연결되지 않습니다."
  },
  "老人确认、取消确认或记录漏服后，这里会按最新状态更新。": {
    en: "This updates with the latest status after the older adult confirms, cancels confirmation, or records a missed dose.",
    ko: "어르신이 복용 확인, 확인 취소, 누락 기록을 하면 최신 상태로 업데이트됩니다."
  },
  "中药识别和资料仅供传统知识参考，不用于诊断或自行处方。": {
    en: "Herb recognition and references are for traditional knowledge only and must not be used for diagnosis or self-prescribing.",
    ko: "한약재 식별과 자료는 전통 지식 참고용이며 진단이나 자가 처방에 사용할 수 없습니다."
  },
  "高风险用药提示必须保留给家人协助处理，不能悄悄关闭。": {
    en: "High-risk medication alerts must remain available for family assistance and cannot be silently turned off.",
    ko: "고위험 복약 알림은 가족이 도울 수 있도록 유지해야 하며 조용히 끌 수 없습니다."
  },
  "把连接码告诉家人，让他们在自己的设备上打开家属端。": {
    en: "Give the code to family so they can open the family view on their own device.",
    ko: "가족에게 코드를 알려주어 각자 기기에서 가족 화면을 열게 하세요."
  },
  "只显示老人授权摘要，不展示完整对话与隐私日志。": {
    en: "Shows only summaries authorized by the older adult, not full conversations or private logs.",
    ko: "어르신이 허용한 요약만 표시하며 전체 대화나 비공개 기록은 표시하지 않습니다."
  },
  "正在完整思考并核对回答，请稍候…": { en: "Thinking through and checking the full answer, please wait…", ko: "답변을 충분히 검토하는 중입니다. 잠시만 기다려 주세요…" },
  "首次查看需输入密码验证并保存": { en: "First viewing requires password verification and saving", ko: "처음 확인 시 비밀번호 확인과 저장이 필요합니다" },
  "暂未填写疾病或过敏史。": { en: "No conditions or allergies entered yet.", ko: "아직 질환 또는 알레르기 기록이 없습니다." },
  "正在载入页面…": { en: "Loading page…", ko: "페이지 불러오는 중…" },
  "返回效果与价值": { en: "Back to Impact & Value", ko: "효과와 가치로 돌아가기" },
  "本地可重复评估": { en: "Repeatable Local Evaluation", ko: "로컬 반복 평가" },
  "编辑紧急联系人": { en: "Edit Emergency Contacts", ko: "긴급 연락처 편집" },
  "保存家庭连接码": { en: "Save Family Code", ko: "가족 코드 저장" },
  "打开质量评估": { en: "Open Quality Evaluation", ko: "품질 평가 열기" },
  "打开效果评估": { en: "Open Impact Evaluation", ko: "효과 평가 열기" },
  "返回药品百科": { en: "Back to Medicine Catalog", ko: "약 백과로 돌아가기" },
  "导出复核队列": { en: "Export Review Queue", ko: "검토 대기열 내보내기" },
  "返回识中药材": { en: "Back to Herb Identification", ko: "한약재 식별로 돌아가기" },
  "点错了，撤销": { en: "Mistapped — Undo", ko: "잘못 눌렀어요 — 실행 취소" },
  "取消这次记录": { en: "Cancel This Record", ko: "이번 기록 취소" },
  "查看家庭风险": { en: "View Family Risks", ko: "가족 위험 보기" },
  "查看家庭协同": { en: "View Family Collaboration", ko: "가족 협업 보기" },
  "朗读已关闭": { en: "Read-Aloud Is Off", ko: "읽어주기 꺼짐" },
  "结束并保存": { en: "Finish and Save", ko: "종료 및 저장" },
  "今日已完成": { en: "Today Completed", ko: "오늘 완료" },
  "查药品百科": { en: "Search Medicine Catalog", ko: "약 백과 검색" },
  "添加联系人": { en: "Add Contact", ko: "연락처 추가" },
  "保存并同步": { en: "Save and Sync", ko: "저장 및 동기화" },
  "复制连接码": { en: "Copy Code", ko: "연결 코드 복사" },
  "家庭账号": { en: "Family Accounts", ko: "가족 계정" },
  "重新载入": { en: "Reload", ko: "새로고침" },
  "重新生成": { en: "Regenerate", ko: "다시 생성" },
  "确认删除": { en: "Confirm Delete", ko: "삭제 확인" },
  "开始测试": { en: "Start Test", ko: "테스트 시작" },
  "运行数据": { en: "Operational Data", ko: "운영 데이터" },
  "导出档案": { en: "Export Profile", ko: "정보 내보내기" },
  "安全用药": { en: "Safe Medication Use", ko: "안전한 복약" },
  "注销账号": { en: "Delete Account", ko: "계정 삭제" },
  "停止": { en: "Stop", ko: "중지" },
  "朗读": { en: "Read Aloud", ko: "읽어주기" }
});

Object.assign(translations, {
  "试听当前音色": { en: "Preview Current Voice", ko: "현재 음성 미리 듣기" },
  "已经开启": { en: "On", ko: "켜짐" },
  "已关闭": { en: "Off", ko: "꺼짐" },
  "开启提醒": { en: "Turn On Reminder", ko: "알림 켜기" },
  "关闭提醒": { en: "Turn Off Reminder", ko: "알림 끄기" },
  "时区": { en: "Time zone", ko: "시간대" },
  "岁": { en: "years old", ko: "세" },
  "关闭页面后接收提醒所需 · 老人时区": { en: "Needed for reminders after closing · Elder time zone", ko: "페이지를 닫은 뒤 알림 수신에 필요 · 어르신 시간대" },
  "中国标准时间（上海）": { en: "China Standard Time (Shanghai)", ko: "중국 표준시(상하이)" },
  "中国标准时间（重庆）": { en: "China Standard Time (Chongqing)", ko: "중국 표준시(충칭)" },
  "中国标准时间（哈尔滨）": { en: "China Standard Time (Harbin)", ko: "중국 표준시(하얼빈)" },
  "香港时间": { en: "Hong Kong Time", ko: "홍콩 시간" },
  "澳门时间": { en: "Macau Time", ko: "마카오 시간" },
  "台北时间": { en: "Taipei Time", ko: "타이베이 시간" },
  "日本时间": { en: "Japan Time", ko: "일본 시간" },
  "韩国时间": { en: "Korea Time", ko: "한국 시간" },
  "协调世界时": { en: "Coordinated Universal Time", ko: "협정 세계시" },
  "本地时区": { en: "Local time zone", ko: "현지 시간대" }
});

Object.assign(translations, {
  "新的用药咨询": { en: "New Medication Consultation", ko: "새 복약 상담" },
  "您好，我是智药有方。您可以按住说话、拍药盒，或打开药品百科和识中药材。涉及高风险用药时，我会先核对来源并提示联系医生。": {
    en: "Hello, I am Zhiyao Youfang. You can hold to speak, photograph a medicine box, or open the Medicine Catalog and Identify Herbs. For high-risk medication questions, I first check the sources and prompt you to contact a doctor.",
    ko: "안녕하세요, 지야오유팡입니다. 눌러서 말하거나, 약 상자를 촬영하거나, 약 백과와 한약재 식별을 열 수 있습니다. 고위험 복약 질문은 근거를 먼저 확인하고 의사에게 연락하도록 안내합니다."
  },
  "您": { en: "You", ko: "나" },
  "用户上传的药品照片 {index}": { en: "Medicine photo uploaded by user {index}", ko: "사용자가 업로드한 약 사진 {index}" },
  "删除对话：{title}": { en: "Delete conversation: {title}", ko: "대화 삭제: {title}" },
  "“{title}”删除后不能恢复，其他对话和用药档案不会受影响。": {
    en: "“{title}” cannot be recovered after deletion. Other conversations and your medication profile are unaffected.",
    ko: "“{title}”은(는) 삭제 후 복구할 수 없습니다. 다른 대화와 복약 정보에는 영향이 없습니다."
  }
});

Object.assign(translations, {
  "帮我识别药盒照片": { en: "Help me identify a medicine box photo", ko: "약 상자 사진 식별 도와주세요" },
  "怎么核对我现在吃的药？": { en: "How do I review the medicines I take now?", ko: "지금 먹는 약은 어떻게 확인하나요?" },
  "怎么判断药物之间有没有冲突？": { en: "How can I check whether medicines conflict?", ko: "약 사이에 충돌이 있는지 어떻게 확인하나요?" },
  "{name}的传统功用和性味归经是什么？": { en: "What are the traditional uses, nature, flavor, and meridians of {name}?", ko: "{name}의 전통 효능과 성미, 귀경은 무엇인가요?" },
  "{name}怎么辨识？": { en: "How do I identify {name}?", ko: "{name}은(는) 어떻게 식별하나요?" },
  "这种中药材和我现在吃的西药有冲突吗？": { en: "Does this herb conflict with my current Western medicines?", ko: "이 한약재가 현재 먹는 양약과 충돌하나요?" },
  "{name}每天怎么吃？": { en: "How should I take {name} each day?", ko: "{name}은(는) 매일 어떻게 먹나요?" },
  "{name}漏服了怎么办？": { en: "What if I miss a dose of {name}?", ko: "{name} 복용을 잊으면 어떻게 하나요?" },
  "{name}和我现在吃的药有冲突吗？": { en: "Does {name} conflict with the medicines I take now?", ko: "{name}이(가) 현재 먹는 약과 충돌하나요?" },
  "{name}有哪些需要当心的副作用？": { en: "What side effects of {name} should I watch for?", ko: "{name}에서 주의할 부작용은 무엇인가요?" },
  "这张照片里每一种药分别怎么吃？": { en: "How should each medicine in this photo be taken?", ko: "이 사진의 각 약은 어떻게 먹어야 하나요?" },
  "照片里这些药会不会重复或冲突？": { en: "Could these medicines duplicate or conflict?", ko: "사진 속 약들이 중복되거나 충돌할 수 있나요?" },
  "怎样补拍说明书确认剂量？": { en: "How should I photograph the label again to confirm the dose?", ko: "용량 확인을 위해 설명서를 어떻게 다시 촬영하나요?" },
  "出现哪些心脏不适需要马上拨打 120？": { en: "Which heart symptoms require calling 120 immediately?", ko: "어떤 심장 불편 증상이 즉시 120 전화가 필요한가요?" },
  "这次心脏不适该怎么记录给医生看？": { en: "How should I record this heart discomfort for the doctor?", ko: "이번 심장 불편을 의사에게 보여줄 기록은 어떻게 남기나요?" },
  "我现在的药里有没有可能引起心慌或心脏不适？": { en: "Could any of my current medicines cause palpitations or heart discomfort?", ko: "현재 약 중 두근거림이나 심장 불편을 일으킬 수 있는 약이 있나요?" },
  "心脏不舒服时现在能活动吗？": { en: "Can I move around now while having heart discomfort?", ko: "심장이 불편한 지금 움직여도 되나요?" },
  "头晕时哪些伴随症状需要马上就医？": { en: "Which symptoms with dizziness require immediate medical care?", ko: "어지러울 때 어떤 동반 증상이 즉시 진료가 필요한가요?" },
  "怎样记录头晕和最近一次服药？": { en: "How should I record dizziness and the latest dose?", ko: "어지럼과 최근 복약을 어떻게 기록하나요?" },
  "我现在的药里哪些可能引起头晕？": { en: "Which of my current medicines might cause dizziness?", ko: "현재 약 중 어지럼을 일으킬 수 있는 것은 무엇인가요?" },
  "头晕时先坐下还是躺下更安全？": { en: "With dizziness, is it safer to sit or lie down first?", ko: "어지러울 때 먼저 앉는 것과 눕는 것 중 무엇이 안전한가요?" },
  "如果漏服时间比较久，应该联系谁？": { en: "If a dose was missed for a long time, whom should I contact?", ko: "누락 시간이 오래되면 누구에게 연락해야 하나요?" },
  "下一次服药提醒怎么设置？": { en: "How do I set the next medication reminder?", ko: "다음 복약 알림은 어떻게 설정하나요?" },
  "我现在吃的药里有高危漏服药物吗？": { en: "Do any current medicines have high-risk missed-dose rules?", ko: "현재 약 중 누락 복용이 고위험인 약이 있나요?" },
  "查看漏服相关的安全规则": { en: "View missed-dose safety rules", ko: "누락 복용 안전 규칙 보기" },
  "停药后多久才能考虑饮酒？": { en: "How long after stopping the medicine can I consider drinking alcohol?", ko: "약 중단 후 얼마 뒤에 음주를 고려할 수 있나요?" },
  "现在出现心慌、脸红或呼吸困难该怎么办？": { en: "What should I do now if palpitations, flushing, or breathing difficulty occur?", ko: "지금 두근거림, 얼굴 홍조, 호흡 곤란이 생기면 어떻게 하나요?" },
  "查看这几种药的相互作用": { en: "View interactions among these medicines", ko: "이 약들의 상호작용 보기" },
  "{name}的传统功用是什么？": { en: "What are the traditional uses of {name}?", ko: "{name}의 전통 효능은 무엇인가요?" },
  "{name}使用前要注意哪些安全事项？": { en: "What safety precautions should I take before using {name}?", ko: "{name} 사용 전 어떤 안전 주의가 필요한가요?" },
  "{name}每次应该吃多少？": { en: "How much {name} should I take each time?", ko: "{name}은(는) 한 번에 얼마나 먹어야 하나요?" },
  "{name}饭前还是饭后吃？": { en: "Should {name} be taken before or after meals?", ko: "{name}은(는) 식전에 먹나요, 식후에 먹나요?" },
  "核对我现在吃的药有没有重复成分或相互作用": { en: "Check my current medicines for duplicate ingredients or interactions", ko: "현재 약의 중복 성분 또는 상호작용 확인" },
  "今天这些药具体怎么安排？": { en: "How should today's medicines be scheduled?", ko: "오늘 약은 구체적으로 어떻게 배치하나요?" },
  "出现不舒服时，怎样判断是不是药物引起的？": { en: "If I feel unwell, how can I tell whether a medicine caused it?", ko: "불편할 때 약 때문인지 어떻게 판단하나요?" },
  "我该怎么录入当前正在吃的药？": { en: "How do I add the medicines I currently take?", ko: "지금 먹는 약은 어떻게 입력하나요?" },
  "哪些情况属于需要立即就医的用药危险信号？": { en: "Which medication warning signs require immediate medical care?", ko: "어떤 복약 위험 신호가 즉시 진료를 요구하나요?" },
  "怎样补拍说明书或药盒来补充缺失信息？": { en: "How do I photograph the label or box again to fill missing information?", ko: "누락 정보를 채우려면 설명서나 상자를 어떻게 다시 촬영하나요?" }
});

Object.assign(translations, {
  "{count} 种常用药品": { en: "{count} common medicines", ko: "자주 쓰는 약 {count}종" },
  "{count} 种常用药材": { en: "{count} common herbs", ko: "자주 쓰는 한약재 {count}종" },
  "归{meridians}经": { en: "Meridians: {meridians}", ko: "귀경: {meridians}" },
  "止咳化痰": { en: "Cough & Phlegm", ko: "진해 거담" },
  "呼吸系统": { en: "Respiratory", ko: "호흡기" },
  "抗真菌药": { en: "Antifungal", ko: "항진균제" },
  "抗病毒药": { en: "Antiviral", ko: "항바이러스제" },
  "抗过敏药": { en: "Antiallergy", ko: "항알레르기약" },
  "激素类": { en: "Corticosteroids", ko: "호르몬제" },
  "止痛抗炎药": { en: "Pain & Anti-inflammatory", ko: "진통 항염제" },
  "止痛药": { en: "Pain Relief", ko: "진통제" },
  "神经用药": { en: "Neurological", ko: "신경계 약" },
  "维生素类": { en: "Vitamins", ko: "비타민류" },
  "骨代谢": { en: "Bone Metabolism", ko: "골대사" },
  "甲状腺用药": { en: "Thyroid", ko: "갑상선약" },
  "降尿酸药": { en: "Urate-Lowering", ko: "요산 강하제" },
  "利尿药": { en: "Diuretic", ko: "이뇨제" },
  "心血管药": { en: "Cardiovascular", ko: "심혈관계 약" },
  "中成药": { en: "Chinese Patent Medicine", ko: "중성약" },
  "胰岛素": { en: "Insulin", ko: "인슐린" },
  "消化用药": { en: "Digestive", ko: "소화기 약" },
  "泌尿用药": { en: "Urological", ko: "비뇨기 약" },
  "眼科用药": { en: "Ophthalmic", ko: "안과 약" },
  "皮肤用药": { en: "Dermatological", ko: "피부과 약" },
  "眩晕用药": { en: "Vertigo", ko: "현훈약" },
  "循环用药": { en: "Circulation", ko: "순환계 약" },
  "帕金森用药": { en: "Parkinson's Medicine", ko: "파킨슨약" },
  "镇静催眠药": { en: "Sedative-Hypnotic", ko: "진정 수면제" },
  "抗心律失常药": { en: "Antiarrhythmic", ko: "항부정맥제" },
  "补液用药": { en: "Rehydration", ko: "수액 보충" },
  "补铁药": { en: "Iron Supplement", ko: "철분제" },
  "矿物质补充": { en: "Mineral Supplement", ko: "미네랄 보충" },
  "电解质补充": { en: "Electrolyte Supplement", ko: "전해질 보충" },
  "丸剂": { en: "Pill", ko: "환제" },
  "乳膏": { en: "Cream", ko: "크림" },
  "口服溶液": { en: "Oral Solution", ko: "경구 용액" },
  "吸入气雾剂": { en: "Inhaled Aerosol", ko: "흡입 에어로졸" },
  "吸入混悬液": { en: "Inhaled Suspension", ko: "흡입 현탁액" },
  "吸入粉雾剂": { en: "Inhaled Powder", ko: "흡입 분말제" },
  "咀嚼片": { en: "Chewable Tablet", ko: "저작정" },
  "散剂": { en: "Powder", ko: "산제" },
  "栓剂": { en: "Suppository", ko: "좌제" },
  "注射笔": { en: "Injection Pen", ko: "주사 펜" },
  "洗剂": { en: "Lotion", ko: "로션제" },
  "混悬液": { en: "Suspension", ko: "현탁액" },
  "滴剂": { en: "Drops", ko: "점적제" },
  "滴眼液": { en: "Eye Drops", ko: "점안액" },
  "糖浆": { en: "Syrup", ko: "시럽" },
  "肠溶软胶囊": { en: "Enteric Soft Capsule", ko: "장용 연질캡슐" },
  "软胶囊": { en: "Soft Capsule", ko: "연질캡슐" },
  "软膏": { en: "Ointment", ko: "연고" },
  "颗粒剂": { en: "Granules", ko: "과립제" },
  "鼻喷雾剂": { en: "Nasal Spray", ko: "비강 스프레이" }
});

Object.assign(translations, {
  "复制": { en: "Copy", ko: "복사" },
  "已复制": { en: "Copied", ko: "복사됨" },
  "复制内容": { en: "Copy Content", ko: "내용 복사" }
});

Object.assign(translations, {
  "朗读暂未开始，请检查网络后再次点击朗读。": {
    en: "Read-aloud did not start. Check the network and tap Read Aloud again.",
    ko: "읽어주기가 시작되지 않았습니다. 네트워크를 확인한 뒤 다시 눌러주세요."
  },
  "自动朗读暂未开始，可点击回答下方的朗读按钮重试。": {
    en: "Automatic read-aloud did not start. Tap the Read Aloud button below the answer to try again.",
    ko: "자동 읽어주기가 시작되지 않았습니다. 답변 아래의 읽어주기 버튼을 눌러 다시 시도하세요."
  }
});

Object.assign(translations, {
  "用户名 3-20 位，仅字母、数字、下划线": { en: "Username must be 3–20 letters, numbers, or underscores.", ko: "사용자 이름은 영문, 숫자, 밑줄로 3~20자여야 합니다." },
  "正在核对同服药物、个人提醒和安全边界…": { en: "Checking interacting medicines, personal reminders, and safety boundaries…", ko: "병용 약, 개인 알림, 안전 경계를 확인하는 중…" },
  "核对结果尚未同步，请检查网络后重试。": { en: "The review result is not synced yet. Check the network and try again.", ko: "확인 결과가 아직 동기화되지 않았습니다. 네트워크를 확인 후 다시 시도하세요." },
  "正在结合当前药物核对中西药同用风险…": { en: "Checking herb and Western medicine combination risks with current medicines…", ko: "현재 약과 한약·양약 병용 위험을 확인하는 중…" },
  "云端数据删除失败，请检查连接后重试": { en: "Failed to delete cloud data. Check the connection and try again.", ko: "클라우드 데이터 삭제에 실패했습니다. 연결을 확인 후 다시 시도하세요." },
  "正在匹配当前药品条目和问题关键词…": { en: "Matching this medicine entry and question keywords…", ko: "현재 약 항목과 질문 키워드를 맞추는 중…" },
  "正在匹配药材性味、功用和安全资料…": { en: "Matching herb nature, flavor, uses, and safety information…", ko: "약재의 성미, 효능, 안전 자료를 맞추는 중…" },
  "密码不正确，账号尚未注销": { en: "Incorrect password. The account was not deleted.", ko: "비밀번호가 올바르지 않아 계정이 삭제되지 않았습니다." }
});

Object.assign(translations, {
  "界面语言会自动跟随手机或浏览器设置，不需要手动切换。": {
    en: "The interface language follows your phone or browser setting automatically; no manual switch is needed.",
    ko: "화면 언어는 휴대폰 또는 브라우저 설정에 따라 자동으로 바뀌며 수동으로 전환할 필요가 없습니다."
  },
  "当前设备语言：{language}": {
    en: "Current device language: {language}",
    ko: "현재 기기 언어: {language}"
  },
  "当前方言会用于中文语音输入、中文回答和朗读。": {
    en: "The current dialect is used for Chinese speech input, Chinese answers and read-aloud.",
    ko: "현재 방언은 중국어 음성 입력, 중국어 답변과 읽어주기에 사용됩니다."
  },
  "自定义方言": {
    en: "Custom dialect",
    ko: "사용자 지정 방언"
  },
  "语音输入设置": {
    en: "Voice Input Settings",
    ko: "음성 입력 설정"
  },
  "语音输入转文字方式": {
    en: "Speech Input Mode",
    ko: "음성 입력 변환 방식"
  },
  "好的，已把方言切换到{dialect}。之后的中文回答和朗读会使用这个方言。": {
    en: "Okay. The dialect is now {dialect}. Later Chinese answers and read-aloud will use this dialect.",
    ko: "좋아요. 방언을 {dialect}(으)로 바꿨습니다. 이후 중국어 답변과 읽어주기에 이 방언을 사용합니다."
  },
  "方言设置": {
    en: "Dialect Settings",
    ko: "방언 설정"
  },
  "高级设置": {
    en: "Advanced Settings",
    ko: "고급 설정"
  },
  "方言只影响中文语音输入和中文朗读；界面语言跟随设备，对话语言跟随每次输入。": {
    en: "Dialects affect Chinese speech input and Chinese read-aloud only. Interface language follows the device, while each conversation reply follows the language of that input.",
    ko: "방언은 중국어 음성 입력과 중국어 읽어주기에만 적용됩니다. 화면 언어는 기기를 따르고, 대화 답변은 매번 입력한 언어를 따릅니다."
  },
  "对话语言会跟随每次输入的语言，回答和朗读同步切换。": {
    en: "Conversation language follows each input, and the answer and read-aloud switch with it.",
    ko: "대화 언어는 매번 입력한 언어를 따르며 답변과 읽어주기도 함께 바뀝니다."
  },
  "收录 {count} 种中文方言与口音，并支持自定义方言名称。": {
    en: "Includes {count} Chinese dialects and accents, plus custom dialect names.",
    ko: "중국어 방언과 억양 {count}종을 수록하며 사용자 지정 방언 이름도 지원합니다."
  },
  "没有找到您说的方言？": {
    en: "Cannot find the dialect you speak?",
    ko: "사용하는 방언을 찾을 수 없나요?"
  },
  "用家乡话直接说几句，识别后加入“我的方言”。": {
    en: "Speak a few sentences in your hometown dialect; it will be added to “My Dialects” after recognition.",
    ko: "고향 말로 몇 문장 말하면 인식 후 ‘내 방언’에 추가됩니다."
  },
  "去录入方言": {
    en: "Record Dialect",
    ko: "방언 등록하기"
  },
  "新增方言请由老人端使用语音输入，识别后会同步到这里。": {
    en: "New dialects are added through speech input on the elder portal and then synced here.",
    ko: "새 방언은 어르신 화면의 음성 입력으로 추가되며 인식 후 이곳에 동기화됩니다."
  },
  "收录 {count} 种中文方言与口音；识别出的家乡话会保存在“我的方言”。": {
    en: "{count} Chinese dialects and accents are included; recognized hometown speech is saved under “My Dialects”.",
    ko: "중국어 방언과 억양 {count}종을 수록하며 인식된 고향 말은 ‘내 방언’에 저장됩니다."
  },
  "请按住麦克风，用家乡话说几句话。识别后会自动加入“我的方言”。": {
    en: "Hold the microphone and speak a few sentences in your hometown dialect. It will be added to “My Dialects” after recognition.",
    ko: "마이크를 누른 채 고향 말로 몇 문장 말해 주세요. 인식 후 ‘내 방언’에 자동으로 추가됩니다."
  },
  "已识别为{dialect}，并保存到“我的方言”。": {
    en: "Recognized as {dialect} and saved to “My Dialects”.",
    ko: "{dialect}(으)로 인식되어 ‘내 방언’에 저장했습니다."
  },
  "已识别为普通话，无需新增方言。": {
    en: "Recognized as Mandarin; no dialect needs to be added.",
    ko: "표준 중국어로 인식되어 방언을 추가할 필요가 없습니다."
  },
  "{name}已删除，已切换到普通话。如果想重新添加，请用家乡话再说几句话。": {
    en: "{name} has been deleted and switched to Mandarin. To add it again, speak a few sentences in your hometown dialect.",
    ko: "{name}을(를) 삭제하고 표준 중국어로 전환했습니다. 다시 추가하려면 고향 말로 몇 문장 말해 주세요."
  },
  "暂未识别出具体方言，请再说几句话试试。": {
    en: "No specific dialect was recognized yet. Please say a few more sentences and try again.",
    ko: "아직 구체적인 방언이 인식되지 않았습니다. 몇 문장 더 말하고 다시 시도해 주세요."
  },
  "（已停止生成）": {
    en: "(Generation stopped)",
    ko: "(생성 중지됨)"
  },
  "已停止生成。": {
    en: "Generation stopped.",
    ko: "생성을 중지했습니다."
  }
});

Object.assign(translations, {
  "已覆盖 {count} 种方言与口音，也可填写自定义方言；语音识别、AI 回答、朗读和提醒会同步使用当前场景。": {
    en: "Covers {count} dialects and accents, plus custom dialect names. Speech recognition, AI answers, read-aloud, and reminders use the same scenario.",
    ko: "방언과 억양 {count}종 및 사용자 지정 방언을 지원합니다. 음성 인식, AI 답변, 읽어주기, 알림이 같은 설정을 사용합니다."
  }
});

Object.assign(translations, {
  "老人端 · 安心用药": {
    en: "Elder · Safe Medication",
    ko: "어르신 모드 · 안심 복약"
  },
  "家属端 · 协同照护": {
    en: "Family · Shared Care",
    ko: "가족 모드 · 함께 돌봄"
  },
  "后台管理端 · 系统管理": {
    en: "Administration · System Management",
    ko: "관리자 모드 · 시스템 운영"
  },
  "点读": {
    en: "Tap to Read",
    ko: "눌러 읽기"
  },
  "开启点读": {
    en: "Turn On Tap to Read",
    ko: "눌러 읽기 켜기"
  },
  "关闭点读": {
    en: "Turn Off Tap to Read",
    ko: "눌러 읽기 끄기"
  },
  "开启后点文字朗读": {
    en: "Turn on, then tap text to hear it",
    ko: "켠 뒤 글자를 누르면 읽어줍니다"
  },
  "点文字朗读，关闭后正常操作": {
    en: "Tap text to read; turn off for normal controls",
    ko: "글자를 누르면 읽어줍니다. 끄면 일반 조작을 할 수 있습니다"
  },
  "今日问药": {
    en: "Today's Medication Q&A",
    ko: "오늘의 약 문의"
  },
  "用药核对": {
    en: "Medication Check",
    ko: "복약 확인"
  },
  "安全处理": {
    en: "Safety Action",
    ko: "안전 조치"
  },
  "新建分组": {
    en: "New Group",
    ko: "새 그룹"
  },
  "对话记录最多保留最近 {max} 条": {
    en: "Conversation history keeps the latest {max} conversations",
    ko: "대화 기록은 최근 {max}개까지 보관합니다"
  },
  "分组名称": {
    en: "Group name",
    ko: "그룹 이름"
  },
  "例如：高血压用药": {
    en: "For example: Blood pressure medicines",
    ko: "예: 고혈압 약"
  },
  "移动这段对话？": {
    en: "Move this conversation?",
    ko: "이 대화를 이동할까요?"
  },
  "将“{title}”移动到其他分组。": {
    en: "Move “{title}” to another group.",
    ko: "“{title}”을(를) 다른 그룹으로 이동합니다."
  },
  "目标分组": {
    en: "Destination group",
    ko: "대상 그룹"
  },
  "确认移动": {
    en: "Move Conversation",
    ko: "이동 확인"
  },
  "移动对话：{title}": {
    en: "Move conversation: {title}",
    ko: "대화 이동: {title}"
  },
  "移动到其他分组": {
    en: "Move to another group",
    ko: "다른 그룹으로 이동"
  },
  "删除分组：{group}": {
    en: "Delete group: {group}",
    ko: "그룹 삭제: {group}"
  },
  "删除分组": {
    en: "Delete group",
    ko: "그룹 삭제"
  },
  "删除这个分组？": {
    en: "Delete this group?",
    ko: "이 그룹을 삭제할까요?"
  },
  "“{group}”中的对话会保留，并移动到“问药识药”分组。": {
    en: "Conversations in “{group}” will be kept and moved to Ask & Identify.",
    ko: "“{group}”의 대화는 보관되며 ‘약 문의·식별’ 그룹으로 이동합니다."
  },
  "确定删除空分组“{group}”吗？": {
    en: "Delete the empty group “{group}”?",
    ko: "빈 그룹 “{group}”을(를) 삭제할까요?"
  },
  "确认删除分组": {
    en: "Delete Group",
    ko: "그룹 삭제 확인"
  },
  "管理这段对话": {
    en: "Manage Conversation",
    ko: "대화 관리"
  },
  "可以修改名称、调整顺序或移动到其他分组。": {
    en: "Rename it, change its order, or move it to another group.",
    ko: "이름을 바꾸거나 순서를 조정하거나 다른 그룹으로 이동할 수 있습니다."
  },
  "对话名称": {
    en: "Conversation name",
    ko: "대화 이름"
  },
  "所在分组": {
    en: "Group",
    ko: "그룹"
  },
  "当前顺序": {
    en: "Current position",
    ko: "현재 순서"
  },
  "第 {current} / {total} 位": {
    en: "Position {current} of {total}",
    ko: "{total}개 중 {current}번째"
  },
  "上移": { en: "Move Up", ko: "위로 이동" },
  "下移": { en: "Move Down", ko: "아래로 이동" },
  "保存修改": { en: "Save Changes", ko: "변경 저장" },
  "管理分组": { en: "Manage Group", ko: "그룹 관리" },
  "可以修改名称、调整位置或删除分组。": {
    en: "Rename the group, change its position, or delete it.",
    ko: "그룹 이름을 바꾸거나 위치를 조정하거나 삭제할 수 있습니다."
  },
  "分组位置": { en: "Group position", ko: "그룹 위치" },
  "删除前可以指定其中对话要移动到的目标分组。": {
    en: "Before deleting, choose where its conversations should be moved.",
    ko: "삭제하기 전에 대화를 옮길 대상 그룹을 선택할 수 있습니다."
  },
  "至少保留一个分组。": {
    en: "Keep at least one group.",
    ko: "그룹은 최소 하나 이상 유지해야 합니다."
  },
  "关闭": { en: "Close", ko: "닫기" },
  "管理分组：{group}": {
    en: "Manage group: {group}",
    ko: "그룹 관리: {group}"
  },
  "修改名称、移动或删除分组": {
    en: "Rename, move, or delete group",
    ko: "그룹 이름 변경, 이동 또는 삭제"
  },
  "管理对话：{title}": {
    en: "Manage conversation: {title}",
    ko: "대화 관리: {title}"
  },
  "改名、移动或调整位置": {
    en: "Rename, move, or reorder",
    ko: "이름 변경, 이동 또는 순서 조정"
  },
  "长按拖动调整分组位置": {
    en: "Press and hold, then drag to reorder groups",
    ko: "길게 누른 뒤 끌어서 그룹 순서를 바꾸세요"
  },
  "长按组块或对话拖动排序": {
    en: "Press and hold a group or conversation, then drag to reorder",
    ko: "그룹이나 대화를 길게 누른 뒤 끌어서 순서를 바꾸세요"
  },
  "单击或双击修改名称": {
    en: "Click or double-click to rename",
    ko: "클릭하거나 두 번 클릭하여 이름 변경"
  },
  "双击修改名称": {
    en: "Double-click to rename",
    ko: "두 번 클릭하여 이름 변경"
  },
  "长按拖动对话": {
    en: "Press and hold to drag the conversation",
    ko: "길게 눌러 대화 끌기"
  },
  "确定删除分组“{group}”吗？分组内的对话会保留。": {
    en: "Delete the group “{group}”? Its conversations will be kept.",
    ko: "“{group}” 그룹을 삭제할까요? 그룹 안의 대화는 보관됩니다."
  },
  "其中 {count} 个对话移动到": {
    en: "Move its {count} conversations to",
    ko: "이 그룹의 대화 {count}개를 다음으로 이동"
  },
  "至少保留一个分组，请先创建另一个分组。": {
    en: "At least one group must remain. Create another group first.",
    ko: "그룹은 최소 하나 이상 남아야 합니다. 먼저 다른 그룹을 만드세요."
  },
  "分组名称已存在": {
    en: "This group name already exists.",
    ko: "이미 사용 중인 그룹 이름입니다."
  },
  "未分组": { en: "Ungrouped", ko: "그룹 없음" },
  "把对话拖到这里可移出分组": {
    en: "Drag a conversation here to remove it from its group",
    ko: "대화를 여기로 끌어 그룹에서 제외하세요"
  },
  "松手移出分组": {
    en: "Release to remove from the group",
    ko: "손을 떼면 그룹에서 제외됩니다"
  },
  "拖到这里松手，移出分组": {
    en: "Drag here and release to remove from its group",
    ko: "여기로 끌어 놓으면 그룹에서 제외됩니다"
  },
  "确定删除分组“{group}”吗？请选择其中对话的处理方式。": {
    en: "Delete the group “{group}”? Choose what to do with its conversations.",
    ko: "“{group}” 그룹을 삭제할까요? 그룹 안 대화의 처리 방법을 선택하세요."
  },
  "移出分组（未分组）": {
    en: "Remove from group (Ungrouped)",
    ko: "그룹에서 제외(그룹 없음)"
  },
  "一并删除这些对话": {
    en: "Delete these conversations too",
    ko: "이 대화들도 함께 삭제"
  },
  "这是最后一个分组；可把对话移到“未分组”，或一并删除。": {
    en: "This is the last group. Move its conversations to Ungrouped or delete them too.",
    ko: "마지막 그룹입니다. 대화를 그룹 없음으로 옮기거나 함께 삭제할 수 있습니다."
  },
  "还没有对话": {
    en: "No conversations yet",
    ko: "아직 대화가 없습니다"
  },
  "可以直接开始问药，或使用下面功能。": {
    en: "Start a medication question or use one of the features below.",
    ko: "바로 약 문의를 시작하거나 아래 기능을 사용하세요."
  },
  "开始问药": {
    en: "Start Medication Question",
    ko: "약 문의 시작"
  },
  "{name}快吃完了，什么时候去开药？": {
    en: "{name} is running low. When should I arrange a refill?",
    ko: "{name}이(가) 곧 떨어집니다. 언제 처방을 받아야 하나요?"
  },
  "今天{name}还没确认，现在该怎么处理？": {
    en: "{name} has not been confirmed today. What should I do now?",
    ko: "오늘 {name} 복용이 아직 확인되지 않았습니다. 지금 어떻게 해야 하나요?"
  },
  "{name}怎么吃？今天要注意什么？": {
    en: "How should I take {name}, and what should I watch for today?",
    ko: "{name}은(는) 어떻게 먹고 오늘 무엇을 주의해야 하나요?"
  },
  "{first}和{second}能一起吃吗？": {
    en: "Can {first} and {second} be taken together?",
    ko: "{first}와(과) {second}을(를) 함께 먹어도 되나요?"
  },
  "我对{name}过敏，现在用药要注意什么？": {
    en: "I am allergic to {name}. What should I watch for with my current medicines?",
    ko: "{name} 알레르기가 있습니다. 현재 약을 먹을 때 무엇을 주의해야 하나요?"
  },
  "有{name}时，现在这些药要注意什么？": {
    en: "With {name}, what should I watch for with these medicines?",
    ko: "{name}이(가) 있을 때 현재 약들은 무엇을 주의해야 하나요?"
  },
  "{name}忘了吃，现在能补吗？": {
    en: "I forgot to take {name}. Can I take it now?",
    ko: "{name} 복용을 잊었습니다. 지금 먹어도 되나요?"
  },
  "拍一张药盒照片，帮我录入正在吃的药": {
    en: "Take a photo of a medicine box to add my current medicines",
    ko: "약 상자 사진을 찍어 현재 복용약을 등록해 주세요"
  },
  "怎么录入我现在正在吃的药？": {
    en: "How do I add the medicines I am taking now?",
    ko: "현재 먹고 있는 약은 어떻게 등록하나요?"
  },
  "出现哪些不舒服需要马上停药并就医？": {
    en: "Which symptoms mean I should stop the medicine and seek care immediately?",
    ko: "어떤 불편함이 있으면 바로 약을 중단하고 진료를 받아야 하나요?"
  },
  "需要修改时，请让家人在家属端操作。": {
    en: "Ask a family member to make changes in the family view.",
    ko: "변경이 필요하면 가족이 가족 모드에서 수정하도록 하세요."
  },
  "还没有紧急联系人，请让家人在家属端添加。": {
    en: "No emergency contact yet. Ask a family member to add one in the family view.",
    ko: "아직 긴급 연락처가 없습니다. 가족이 가족 모드에서 추가하도록 하세요."
  },
  "创建": {
    en: "Create",
    ko: "만들기"
  },
  "在“{group}”中新建对话": {
    en: "Start a new chat in “{group}”",
    ko: "‘{group}’에서 새 대화 시작"
  },
  "在此分组新建对话": {
    en: "Start a new chat in this group",
    ko: "이 그룹에서 새 대화 시작"
  },
  "这个分组还没有对话": {
    en: "No conversations in this group yet",
    ko: "이 그룹에는 아직 대화가 없습니다"
  },
  "请输入分组名称": {
    en: "Enter a group name",
    ko: "그룹 이름을 입력하세요"
  },
  "转文字": {
    en: "Transcribe",
    ko: "텍스트 변환"
  },
  "不转文字": {
    en: "No Transcript",
    ko: "텍스트 변환 안 함"
  },
  "语音输入方式": {
    en: "Voice input mode",
    ko: "음성 입력 방식"
  },
  "按住说方言，不转文字": {
    en: "Hold to speak a dialect without showing text",
    ko: "눌러서 방언으로 말하세요. 텍스트는 표시하지 않습니다"
  },
  "按住说话，松开后转文字": {
    en: "Hold to speak, release to transcribe",
    ko: "누르고 말한 뒤 놓으면 텍스트로 변환합니다"
  },
  "不转文字，按输入方言回答和朗读": {
    en: "No transcript; answer and read aloud in the detected dialect",
    ko: "텍스트 변환 없이 입력한 방언으로 답변하고 읽어줍니다"
  },
  "语音转成文字后发送": {
    en: "Convert speech to text, then send",
    ko: "음성을 텍스트로 바꾼 뒤 전송합니다"
  },
  "不显示文字；自动识别方言并按该方言回答和朗读": {
    en: "No text is shown; detect the dialect and answer/read in it",
    ko: "텍스트를 표시하지 않고 방언을 감지해 같은 방언으로 답변·낭독합니다"
  },
  "识别后把文字填入输入框": {
    en: "Put recognized text into the input box",
    ko: "인식한 텍스트를 입력란에 채웁니다"
  },
  "语音输入（不转文字）": {
    en: "Voice input (no transcript)",
    ko: "음성 입력(텍스트 변환 안 함)"
  },
  "已收录方言": {
    en: "Available Dialects",
    ko: "지원 방언"
  },
  "我的方言": {
    en: "My Dialects",
    ko: "내 방언"
  },
  "这些方言来自您的语音输入，可以修改对应方言名称。": {
    en: "These dialects come from your voice input. You can rename them.",
    ko: "음성 입력에서 추가된 방언이며 이름을 바꿀 수 있습니다."
  },
  "方言名称": {
    en: "Dialect name",
    ko: "방언 이름"
  },
  "修改方言名称": {
    en: "Rename dialect",
    ko: "방언 이름 바꾸기"
  },
  "当前方言": {
    en: "Current",
    ko: "현재 방언"
  },
  "使用该方言": {
    en: "Use This Dialect",
    ko: "이 방언 사용"
  }
});

Object.assign(translations, {
  "忘了": { en: "Forgot", ko: "잊었음" },
  "药吃完了": { en: "Medicine Ran Out", ko: "약이 떨어짐" },
  "吃药后不舒服": { en: "Felt Unwell After Taking It", ko: "복용 후 불편" },
  "医生让暂停": { en: "Clinician Paused It", ko: "의료진 중단 지시" },
  "不想吃": { en: "Did Not Want to Take It", ko: "복용하지 않기로 함" },
  "其他原因": { en: "Other Reason", ko: "기타 이유" },
  "这次为什么没有服用？": { en: "Why was this dose not taken?", ko: "이번 약을 복용하지 않은 이유는 무엇인가요?" },
  "选择没有服用的原因": { en: "Select why it was not taken", ko: "복용하지 않은 이유 선택" },
  "可以补充原因，例如药盒已经空了": { en: "Add details, such as the box being empty", ko: "예: 약 상자가 비어 있음처럼 이유를 보충하세요" },
  "按住语音补充原因": { en: "Hold to explain by voice", ko: "눌러서 음성으로 이유 설명" },
  "去记录哪里不舒服": { en: "Record the Discomfort", ko: "불편 증상 기록하기" },
  "复诊沟通 · 可打印": { en: "Visit Communication · Printable", ko: "진료 소통 · 인쇄 가능" },
  "汇总真实记录的用药、确认情况和身体不适，供复诊沟通使用，不替代医生诊断。": { en: "Summarizes recorded medicines, confirmations, and discomfort for visit communication; it does not replace a clinician's diagnosis.", ko: "기록된 복약, 확인 상태, 불편 증상을 진료 소통용으로 요약하며 의사 진단을 대신하지 않습니다." },
  "打印或保存为 PDF": { en: "Print or Save as PDF", ko: "인쇄 또는 PDF 저장" },
  "生成时间：": { en: "Generated: ", ko: "생성 시간: " },
  "近 7 天按时率": { en: "7-Day On-Time Rate", ko: "최근 7일 정시 복약률" },
  "返回家人概览": { en: "Back to Family Overview", ko: "가족 개요로 돌아가기" },
  "松开结束": { en: "Release to Finish", ko: "놓으면 종료" },
  "老人": { en: "Older Adult", ko: "어르신" },
  "尚未记录": { en: "Not recorded yet", ko: "아직 기록 없음" },
  "健康资料": { en: "Health Information", ko: "건강 정보" },
  "主要疾病": { en: "Main Conditions", ko: "주요 질환" },
  "过敏史": { en: "Allergies", ko: "알레르기" },
  "暂无足够记录": { en: "Not enough records", ko: "기록 부족" },
  "病例摘要（老人核对保存）": { en: "Medical Record Summary (Verified by the Older Adult)", ko: "병력 요약(어르신 확인 저장)" },
  "老人健康资料": { en: "Older Adult Health Profile", ko: "어르신 건강 정보" },
  "健康资料更新时间：{time}": { en: "Health profile updated: {time}", ko: "건강 정보 수정 시간: {time}" },
  "健康资料变化后会实时同步到家属端和后台统计。": { en: "Health profile changes sync in real time to the family view and admin statistics.", ko: "건강 정보 변경은 가족 화면과 관리자 통계에 실시간 동기화됩니다." },
  "拍摄病历、出院小结或检查单，自动提取关键信息；结果会保存并在授权范围内同步给家属，需要您核对后保存。": { en: "Photograph a medical record, discharge summary, or test report to extract key information. The result is saved and synced to family within the authorized scope after you verify it.", ko: "병력, 퇴원 요약, 검사지를 촬영해 주요 정보를 추출합니다. 확인 후 저장하면 권한 범위 내에서 가족에게 동기화됩니다." },
  "当前用药": { en: "Current Medicines", ko: "현재 복용 약" },
  "当前没有登记在用药物。": { en: "No current medicines are recorded.", ko: "등록된 현재 복용 약이 없습니다." },
  "近期服药情况": { en: "Recent Medication Record", ko: "최근 복약 현황" },
  "近 7 天应服 {due} 次，已服 {taken} 次，按时 {onTime} 次，明确未服 {missed} 次，尚未确认 {pending} 次。": { en: "In the last 7 days: {due} scheduled, {taken} taken, {onTime} on time, {missed} explicitly not taken, and {pending} unconfirmed.", ko: "최근 7일: 예정 {due}회, 복용 {taken}회, 정시 {onTime}회, 명시적 미복용 {missed}회, 미확인 {pending}회." },
  "近期用药清单变化": { en: "Recent Medication List Changes", ko: "최근 복약 목록 변경" },
  "服药后不适记录": { en: "Post-Medication Discomfort Records", ko: "복약 후 불편 기록" },
  "需要医生或药师关注的事项": { en: "Items for Doctor or Pharmacist Attention", ko: "의사 또는 약사 확인 항목" },
  "暂无已记录的风险核查事项。": { en: "No recorded risk checks yet.", ko: "기록된 위험 확인 항목이 없습니다." },
  "本摘要只整理已知记录，不构成诊断或处方建议。药物调整、停药、补服和剂量变化请由医生或药师确认。": { en: "This summary only organizes known records and is not a diagnosis or prescription recommendation. Confirm medication changes, stopping, missed-dose handling, and doses with a doctor or pharmacist.", ko: "이 요약은 알려진 기록만 정리하며 진단이나 처방 권고가 아닙니다. 약 조정, 중단, 누락 복용 처리, 용량 변경은 의사나 약사와 확인하세요." },
  "打印复诊摘要": { en: "Print Visit Summary", ko: "진료 요약 인쇄" },
  "用药清单变更记录": { en: "Medication List Change History", ko: "복약 목록 변경 기록" },
  "记录新增、修改、停用和删除药物的时间与操作人。": { en: "Records when medicines were added, changed, stopped, or deleted and who made the change.", ko: "약 추가, 수정, 중단, 삭제 시간과 작업자를 기록합니다." },
  "操作人：{name}": { en: "By: {name}", ko: "작업자: {name}" },
  "新增药物": { en: "Medicine added", ko: "약 추가" },
  "停用药物": { en: "Medicine stopped", ko: "약 중단" },
  "删除药物": { en: "Medicine deleted", ko: "약 삭제" },
  "修改：{fields}": { en: "Changed: {fields}", ko: "수정: {fields}" },
  "修改药物信息": { en: "Medicine information changed", ko: "약 정보 수정" },
  "修改": { en: "Edit", ko: "수정" },
  "家人已收到": { en: "Family Received It", ko: "가족이 확인함" },
  "家人正在联系": { en: "Family Is Contacting You", ko: "가족이 연락 중" },
  "家人已联系老人": { en: "Family Contacted the Older Adult", ko: "가족이 어르신에게 연락함" },
  "家人已安排开药": { en: "Family Arranged a Refill", ko: "가족이 처방을 준비함" },
  "家人已安排送医": { en: "Family Arranged Medical Care", ko: "가족이 진료를 주선함" },
  "家人暂时联系不上": { en: "Family Could Not Reach the Older Adult", ko: "가족이 현재 연락되지 않음" },
  "已联系老人": { en: "Contacted the Older Adult", ko: "어르신에게 연락함" },
  "已开药或取药": { en: "Refill Arranged or Collected", ko: "처방 또는 수령 완료" },
  "已送医": { en: "Medical Care Arranged", ko: "진료 의뢰함" },
  "暂时联系不上": { en: "Unable to Reach", ko: "연락되지 않음" },
  "我看到了": { en: "I saw it", ko: "확인했습니다" },
  "马上联系您": { en: "I will call you now", ko: "바로 연락드릴게요" },
  "药已开好": { en: "The refill is ready", ko: "약 처방을 준비했습니다" },
  "下午送过去": { en: "I will bring it this afternoon", ko: "오후에 가져다드릴게요" },
  "回应已发送到老人端": { en: "Reply sent to the elder's device", ko: "회신을 어르신 기기로 보냈습니다" },
  "处理结果已同步给老人": { en: "Handling result synced to the elder", ko: "처리 결과를 어르신에게 동기화했습니다" },
  "处理结果尚未同步，请检查网络后重试。": { en: "The handling result is not synced yet. Check the network and try again.", ko: "처리 결과가 아직 동기화되지 않았습니다. 네트워크를 확인 후 다시 시도하세요." },
  "立即联系 {name}": { en: "Call {name} Now", ko: "{name}에게 바로 연락" },
  "由谁处理": { en: "Who Is Handling It", ko: "담당 가족" },
  "快速回应老人": { en: "Quick Reply to the Older Adult", ko: "어르신에게 빠른 회신" },
  "选择处理结果": { en: "Select an Outcome", ko: "처리 결과 선택" },
  "补充处理说明（可选），例如已联系社区医生": { en: "Add a handling note (optional), such as having contacted the community doctor", ko: "처리 설명 추가(선택), 예: 지역 의사에게 연락함" },
  "保存处理结果并通知老人": { en: "Save Outcome and Notify the Older Adult", ko: "처리 결과 저장 및 어르신에게 알림" },
  "家人回应": { en: "Family Response", ko: "가족 회신" },
  "家属收到、联系或处理后的结果会同步显示在这里。": { en: "When family receive, contact, or handle an alert, the result appears here.", ko: "가족이 알림을 확인·연락·처리한 결과가 여기에 표시됩니다." },
  "朗读": { en: "Read Aloud", ko: "읽어주기" },
  "知道了": { en: "Got It", ko: "확인" },
  "家人已处理": { en: "Family Handled It", ko: "가족이 처리함" },
  "我照顾的老人": { en: "Older Adults I Care For", ko: "돌보는 어르신" },
  "集中查看每位老人的下一次用药和待处理提醒。": { en: "See each older adult's next dose and open alerts together.", ko: "각 어르신의 다음 복약과 처리 대기 알림을 한눈에 확인합니다." },
  "刷新多老人总览": { en: "Refresh elder overview", ko: "어르신 개요 새로고침" },
  "正在读取": { en: "Loading", ko: "불러오는 중" },
  "今天没有待确认用药": { en: "No doses awaiting confirmation today", ko: "오늘 확인 대기 복약 없음" },
  "尚未同步用药摘要": { en: "Medication summary not synced yet", ko: "복약 요약이 아직 동기화되지 않음" },
  "最后同步：{time}": { en: "Last synced: {time}", ko: "마지막 동기화: {time}" },
  "{count} 条待处理提醒": { en: "{count} open alerts", ko: "처리 대기 알림 {count}건" },
  "暂无待处理提醒": { en: "No open alerts", ko: "처리 대기 알림 없음" },
  "药品或药材内容": { en: "Medicine or Herb Content", ko: "약 또는 약재 내용" },
  "拍照或手写识别": { en: "Photo or Handwriting Recognition", ko: "사진 또는 필기 인식" },
  "提醒或日期时间": { en: "Reminder or Date/Time", ko: "알림 또는 날짜·시간" },
  "账号或同步": { en: "Account or Sync", ko: "계정 또는 동기화" },
  "语音输入或朗读": { en: "Voice Input or Read-Aloud", ko: "음성 입력 또는 읽기" },
  "其他问题": { en: "Other Issue", ko: "기타 문제" },
  "问题反馈": { en: "Report an Issue", ko: "문제 신고" },
  "发现内容错误或功能异常时告诉我们": { en: "Tell us about incorrect content or a malfunction", ko: "잘못된 내용이나 기능 오류를 알려주세요" },
  "请描述发生了什么": { en: "Describe What Happened", ko: "발생한 문제 설명" },
  "请不要填写与问题无关的完整病历或隐私信息。": { en: "Do not include full medical records or unrelated private information.", ko: "문제와 무관한 전체 병력이나 사생활 정보는 입력하지 마세요." },
  "反馈已提交": { en: "Feedback Submitted", ko: "의견 제출 완료" },
  "正在提交…": { en: "Submitting…", ko: "제출 중…" },
  "提交问题反馈": { en: "Submit Feedback", ko: "의견 제출" },
  "反馈已进入后台处理队列。": { en: "The feedback entered the admin queue.", ko: "의견이 관리자 처리 대기열에 등록되었습니다." },
  "反馈提交失败，请稍后重试。": { en: "Feedback submission failed. Try again later.", ko: "의견 제출에 실패했습니다. 잠시 후 다시 시도하세요." },
  "提醒与运行状态": { en: "Reminder & Runtime Status", ko: "알림 및 운영 상태" },
  "完整健康资料": { en: "Complete Health Profiles", ko: "완성된 건강 정보" },
  "位老人已建立基础资料": { en: "older adults with baseline profiles", ko: "명 어르신의 기본 정보 등록" },
  "健康协同记录": { en: "Care Coordination Records", ko: "건강 협업 기록" },
  "条不适、变更与家属回应": { en: "discomfort, change, and family reply records", ko: "건 불편·변경·가족 회신" },
  "健康资料更新时间：": { en: "Health profile updated: ", ko: "건강 정보 수정 시간: " },
  "尚未更新": { en: "Not updated yet", ko: "아직 업데이트 없음" },
  "只展示运行计数，不显示任何老人隐私正文。": { en: "Shows runtime counts only, never private elder content.", ko: "운영 수치만 표시하며 어르신의 사생활 내용은 표시하지 않습니다." },
  "已建立提醒渠道的家庭": { en: "Families with Reminder Channels", ko: "알림 채널을 설정한 가정" },
  "老人端通知订阅": { en: "Elder Notification Subscriptions", ko: "어르신 알림 구독" },
  "家属端通知订阅": { en: "Family Notification Subscriptions", ko: "가족 알림 구독" },
  "本次运行推送失败": { en: "Push Failures This Run", ko: "이번 실행 푸시 실패" },
  "缺少老人提醒渠道": { en: "Missing Elder Channels", ko: "어르신 알림 채널 없음" },
  "待处理问题反馈": { en: "Open Feedback", ko: "처리 대기 의견" },
  "最近提醒扫描：": { en: "Last reminder scan: ", ko: "최근 알림 스캔: " },
  "管理员操作审计": { en: "Administrator Audit Log", ko: "관리자 작업 감사" },
  "记录账号治理、内容复核和反馈处理操作。": { en: "Records account governance, content review, and feedback handling.", ko: "계정 관리, 내용 검토, 의견 처리 작업을 기록합니다." },
  "account-disabled": { en: "Account disabled", ko: "계정 비활성화" },
  "account-restored": { en: "Account restored", ko: "계정 복원" },
  "account-deleted": { en: "Account deleted", ko: "계정 삭제" },
  "content-review": { en: "Content review updated", ko: "내용 검토 갱신" },
  "feedback-update": { en: "Feedback updated", ko: "의견 처리 갱신" },
  "暂无管理员审计记录。": { en: "No administrator audit events yet.", ko: "관리자 감사 기록이 없습니다." },
  "问题反馈处理队列": { en: "Issue Feedback Queue", ko: "문제 의견 처리 대기열" },
  "用户反馈只记录问题描述和页面位置，不自动附带聊天或病例照片。": { en: "Feedback records only the description and page location; chats and medical images are not attached automatically.", ko: "의견에는 문제 설명과 페이지 위치만 기록되며 대화나 병력 사진은 자동 첨부되지 않습니다." },
  "填处理说明": { en: "Enter resolution note", ko: "처리 설명 입력" },
  "新反馈": { en: "New Feedback", ko: "신규 의견" },
  "处理中": { en: "In Progress", ko: "처리 중" },
  "已解决": { en: "Resolved", ko: "해결됨" },
  "保存处理结果": { en: "Save Outcome", ko: "처리 결과 저장" },
  "暂时没有问题反馈。": { en: "No feedback yet.", ko: "아직 의견이 없습니다." },
  "复核通过": { en: "Review Approved", ko: "검토 승인" },
  "需要修改": { en: "Changes Needed", ko: "수정 필요" },
  "复核退回": { en: "Review Returned", ko: "검토 반려" },
  "记录审核人或修改意见": { en: "Record reviewer or requested changes", ko: "검토자 또는 수정 의견 기록" },
  "保存复核结果": { en: "Save Review Result", ko: "검토 결과 저장" },
  "语音唤醒“小智小智”": {
    en: "Wake with “Xiaozhi, Xiaozhi”",
    ko: "“샤오즈샤오즈” 음성 깨우기"
  },
  "字体已经是最大了。": { en: "The text is already at its largest size.", ko: "글씨가 이미 가장 큽니다." },
  "字体已经是最小了。": { en: "The text is already at its smallest size.", ko: "글씨가 이미 가장 작습니다." },
  "好的，已把字体调到最小。": { en: "Okay, I have set the text to its smallest size.", ko: "좋아요, 글씨를 가장 작게 설정했습니다." },
  "好的，已把字体调到特大字。": { en: "Done. I set the text to extra large.", ko: "완료했습니다. 글씨를 가장 크게 설정했습니다." },
  "好的，已把字体调到大字。": { en: "Done. I set the text to large.", ko: "완료했습니다. 글씨를 크게 설정했습니다." },
  "好的，字体已经恢复为标准大小。": { en: "Done. The text is back to standard size.", ko: "완료했습니다. 글씨를 기본 크기로 되돌렸습니다." },
  "好的，已开启高对比模式。": { en: "Done. High contrast is on.", ko: "완료했습니다. 고대비 모드를 켰습니다." },
  "好的，已关闭高对比模式。": { en: "Done. High contrast is off.", ko: "완료했습니다. 고대비 모드를 껐습니다." },
  "好的，已开启自动语音朗读。": { en: "Done. Automatic read-aloud is on.", ko: "완료했습니다. 자동 읽기를 켰습니다." },
  "好的，已关闭自动语音朗读。": { en: "Done. Automatic read-aloud is off.", ko: "완료했습니다. 자동 읽기를 껐습니다." },
  "好的，已开启点读。": { en: "Done. Tap-to-read is on.", ko: "완료했습니다. 탭 읽기를 켰습니다." },
  "好的，已关闭点读。": { en: "Done. Tap-to-read is off.", ko: "완료했습니다. 탭 읽기를 껐습니다." },
  "已结束连续语音对话。": { en: "Continuous voice chat ended.", ko: "연속 음성 대화를 종료했습니다." },
  "您当前就在问药识药页面。": { en: "You are already on the Ask & Identify page.", ko: "현재 이미 약 문의·식별 페이지에 있습니다." },
  "好的，正在打开{page}。": { en: "Done. Opening {page}.", ko: "완료했습니다. {page} 페이지를 엽니다." },
  "记录本次服用{name}": { en: "record taking {name} now", ko: "지금 {name} 복용 기록" },
  "将{name}标记为停用": { en: "mark {name} as stopped", ko: "{name}을(를) 중단으로 표시" },
  "将{name}的每次剂量改为{dose}": { en: "change each dose of {name} to {dose}", ko: "{name}의 1회 용량을 {dose}(으)로 변경" },
  "删除{name}及其相关服药记录": { en: "delete {name} and its related dose records", ko: "{name} 및 관련 복약 기록 삭제" },
  "拨打{name}的电话": { en: "call {name}", ko: "{name}에게 전화" },
  "今天没有待确认的用药，不需要记录确认服药。": { en: "There are no doses awaiting confirmation today.", ko: "오늘 확인 대기 중인 복약이 없습니다." },
  "没有找到要删除的药物，请说出完整药名。": { en: "No medicine was found to delete. Please say the full name.", ko: "삭제할 약을 찾지 못했습니다. 전체 약 이름을 말하세요." },
  "没有找到要修改剂量的药物，请说出完整药名。": { en: "No medicine was found for the dose change. Please say the full name.", ko: "용량을 변경할 약을 찾지 못했습니다. 전체 약 이름을 말하세요." },
  "没有找到要停用的药物，请说出完整药名。": { en: "No medicine was found to stop. Please say the full name.", ko: "중단할 약을 찾지 못했습니다. 전체 약 이름을 말하세요." },
  "没有找到要联系的人，请先说清楚姓名或称谓，例如“女儿”。": { en: "No contact was found. State the name or relationship, such as “daughter”.", ko: "연락할 사람을 찾지 못했습니다. 이름이나 관계를 말하세요." },
  "请说明要改成多少，例如“半片”或“1片”。": { en: "State the new amount, such as “half a tablet” or “1 tablet”.", ko: "새 용량을 말하세요. 예: 반 정 또는 1정." },
  "您要求{action}。这会修改真实记录或触发外部操作，请核对后说“确认”。": { en: "You asked to {action}. This changes a real record or starts an external action. Verify it, then say “confirm”.", ko: "{action} 작업을 요청했습니다. 실제 기록을 바꾸거나 외부 작업을 실행하므로 확인한 뒤 “확인”이라고 말하세요." },
  "第一次确认已收到。请再次明确说“确认执行”，才会{action}；不想执行请说“取消”。": { en: "First confirmation received. Say “confirm execute” again before I {action}; say “cancel” to stop.", ko: "첫 확인을 받았습니다. {action} 작업을 하려면 “최종 확인”을 다시 말하세요. 원하지 않으면 “취소”라고 말하세요." },
  "最后需要再次明确确认，请说“确认执行”。": { en: "One final explicit confirmation is required. Say “confirm execute”.", ko: "마지막으로 명확한 확인이 필요합니다. “최종 확인”이라고 말하세요." },
  "已取消刚才的操作。": { en: "The previous action was cancelled.", ko: "이전 작업을 취소했습니다." },
  "已确认记录本次服用{name}。": { en: "Recorded taking {name} now.", ko: "{name} 복용을 기록했습니다." },
  "已将{name}标记为停用。请按处方或医生要求处理。": { en: "{name} is marked as stopped. Follow the prescription or clinician's instructions.", ko: "{name}을(를) 중단으로 표시했습니다. 처방이나 의료진 지시를 따르세요." },
  "已将{name}的每次剂量改为{dose}。请按处方或说明书核对。": { en: "Changed each dose of {name} to {dose}. Verify it against the prescription or label.", ko: "{name}의 1회 용량을 {dose}(으)로 변경했습니다. 처방전이나 설명서와 확인하세요." },
  "已删除{name}。": { en: "Deleted {name}.", ko: "{name}을(를) 삭제했습니다." },
  "没有找到要更新余量的药物，请说出完整药名。": { en: "No medicine was found for the supply update. Please say the full name.", ko: "남은 수량을 변경할 약을 찾지 못했습니다. 전체 약 이름을 말하세요." },
  "将{name}的剩余药量更新为{count}次": { en: "update the remaining supply of {name} to {count} doses", ko: "{name}의 남은 수량을 {count}회로 업데이트" },
  "已将{name}的剩余药量更新为{count}次。": { en: "Updated the remaining supply of {name} to {count} doses.", ko: "{name}의 남은 수량을 {count}회로 업데이트했습니다." },
  "好的，可以加药。您是想拍照加药，还是输入药名手动加药？": { en: "Sure. Would you like to add a medicine by photo or enter its name manually?", ko: "좋아요. 사진으로 약을 추가할까요, 아니면 약 이름을 직접 입력할까요?" },
  "您想换成哪一种音色？可以说温和女声、明亮女声、清晰男声、沉稳男声，或者我的专属音色。": { en: "Which voice would you like? You can choose Warm Female, Bright Female, Clear Male, Calm Male, or My Custom Voice.", ko: "어떤 음성으로 바꿀까요? 부드러운 여성 음성, 밝은 여성 음성, 선명한 남성 음성, 차분한 남성 음성 또는 내 전용 음성 중에서 선택하세요." },
  "请先选择要更换的音色。": { en: "Please choose which voice you want to switch to first.", ko: "먼저 변경할 음성을 선택해 주세요." },
  "您选择的是拍照加药。确认后我会打开拍照页面，可以吗？": { en: "You selected photo entry. Once you confirm, I will open the photo page. Okay?", ko: "사진 추가를 선택했습니다. 확인하면 사진 페이지를 열겠습니다. 괜찮으세요?" },
  "您选择的是输入药名手动加药。确认后我会打开手动填写页面，可以吗？": { en: "You selected manual medicine entry. Once you confirm, I will open the form. Okay?", ko: "직접 약 이름 입력을 선택했습니다. 확인하면 입력 페이지를 열겠습니다. 괜찮으세요?" },
  "您要打开并修改健康资料。确认后我会进入健康资料编辑页面，可以吗？": { en: "You want to edit your health profile. Once you confirm, I will open the edit page. Okay?", ko: "건강 정보를 수정하려는군요. 확인하면 수정 페이지를 열겠습니다. 괜찮으세요?" },
  "您要打开吃药提醒。确认后才会修改，可以吗？": { en: "You want to turn medication reminders on. I will change it only after you confirm. Okay?", ko: "복약 알림을 켜려는군요. 확인한 뒤에만 변경하겠습니다. 괜찮으세요?" },
  "您要关闭吃药提醒。确认后才会修改，可以吗？": { en: "You want to turn medication reminders off. I will change it only after you confirm. Okay?", ko: "복약 알림을 끄려는군요. 확인한 뒤에만 변경하겠습니다. 괜찮으세요?" },
  "您要{action}。确认后才会生效，可以吗？": { en: "You want to {action}. It will take effect only after you confirm. Okay?", ko: "{action}하려는군요. 확인한 뒤에만 적용됩니다. 괜찮으세요?" },
  "将朗读音色切换为{voice}": { en: "switch the read-aloud voice to {voice}", ko: "읽기 음성을 {voice}(으)로 변경" },
  "好的，正在打开拍照加药。": { en: "Okay, opening photo medicine entry.", ko: "좋아요, 사진 약 추가를 엽니다." },
  "好的，正在打开输入药名加药。": { en: "Okay, opening manual medicine entry.", ko: "좋아요, 약 이름 직접 입력을 엽니다." },
  "好的，正在打开拍照识药。您可以拍摄药盒，也可以从相册选择清晰照片。": { en: "Okay, opening Scan Medicine. Take a photo of the medicine box or choose a clear photo from your library.", ko: "좋아요, 약 촬영을 엽니다. 약 상자를 촬영하거나 앨범에서 선명한 사진을 선택하세요." },
  "好的，正在打开健康资料编辑。": { en: "Okay, opening the health profile editor.", ko: "좋아요, 건강 정보 편집을 엽니다." },
  "好的，已经打开吃药提醒。": { en: "Okay, medication reminders are on.", ko: "좋아요, 복약 알림을 켰습니다." },
  "好的，已经关闭吃药提醒。": { en: "Okay, medication reminders are off.", ko: "좋아요, 복약 알림을 껐습니다." },
  "您还没有创建专属音色，我先为您打开我的页面。": { en: "You have not created a custom voice yet. I will open your profile page.", ko: "아직 전용 음성을 만들지 않았습니다. 마이 페이지를 열겠습니다." },
  "好的，已经切换朗读音色。": { en: "Okay, the read-aloud voice has been changed.", ko: "좋아요, 읽기 음성을 변경했습니다." },
  "好的，不做了，保持原来的设置。": { en: "Okay, we will leave the current setting unchanged.", ko: "알겠습니다. 원래 설정을 그대로 두겠습니다." },
  "先不加了": { en: "Not adding one now", ko: "지금은 추가하지 않을게요" },
  "辅助功能": { en: "Accessibility", ko: "보조 기능" },
  "点击开启文字朗读": { en: "Tap to enable read-aloud", ko: "눌러서 읽기 켜기" },
  "点文字即可朗读": { en: "Tap text to hear it", ko: "문자를 누르면 읽어줍니다" },
  "已开启": { en: "On", ko: "켜짐" },
  "监听中": { en: "Listening", ko: "듣는 중" },
  "开启后说“小智小智”": {
    en: "Turn on, then say “Xiaozhi, Xiaozhi”",
    ko: "켜고 “샤오즈샤오즈”라고 말하세요"
  },
  "小智用药助手": { en: "Xiaozhi Medication Assistant", ko: "샤오즈 복약 도우미" },
  "在登录页说“小智小智”即可唤醒，账号和密码仍需手动输入": {
    en: "Say “Xiaozhi, Xiaozhi” on the login page to wake it; username and password must still be entered manually",
    ko: "로그인 페이지에서 “샤오즈샤오즈”라고 말하면 깨어납니다. 계정과 비밀번호는 직접 입력해야 합니다"
  },
  "当前浏览器不支持语音唤醒，请使用登录表单": { en: "This browser does not support voice wake; use the login form", ko: "이 브라우저는 음성 깨우기를 지원하지 않습니다. 로그인 양식을 사용하세요" },
  "只协助操作页面，不采集密码": { en: "Only helps with page actions and never collects passwords", ko: "화면 작업만 돕고 비밀번호를 수집하지 않습니다" },
  "关闭小智用药助手": { en: "Close Xiaozhi Medication Assistant", ko: "샤오즈 복약 도우미 닫기" },
  "特殊信息确认": { en: "Sensitive Information Confirmation", ko: "민감 정보 확인" },
  "密码已填写，但不会显示、朗读或通过语音收集。": { en: "A password is entered, but it will not be displayed, read aloud, or collected by voice.", ko: "비밀번호가 입력되었지만 표시·낭독·음성 수집되지 않습니다." },
  "最终确认登录": { en: "Final Login Confirmation", ko: "최종 로그인 확인" },
  "最终确认注册": { en: "Final Registration Confirmation", ko: "최종 가입 확인" },
  "正在识别您的指令…": { en: "Recognizing your instruction…", ko: "지시를 인식하는 중…" },
  "正在听，请说要操作的登录功能…": { en: "Listening. Say which login action you need…", ko: "듣고 있습니다. 원하는 로그인 기능을 말하세요…" },
  "正在准备监听": { en: "Preparing to listen", ko: "듣기 준비 중" },
  "请勿说出密码。账号、密码及验证码必须由您手动输入。": { en: "Do not say your password. Username, password, and verification codes must be entered manually.", ko: "비밀번호를 말하지 마세요. 계정, 비밀번호, 인증번호는 직접 입력해야 합니다." },
  "我在。您是要登录、注册，还是需要我帮忙定位输入框？账号和密码请手动输入，不要说出密码。": { en: "I am here. Would you like to log in, register, or have me focus an input field? Enter username and password manually, and do not say your password.", ko: "여기 있어요. 로그인, 회원가입, 입력란 이동 중 무엇을 도와드릴까요? 계정과 비밀번호는 직접 입력하고 비밀번호를 말하지 마세요." },
  "没有听清。请再说一次要操作的登录功能，或者手动输入账号和密码。": { en: "I did not hear clearly. Repeat the login action or enter username and password manually.", ko: "잘 듣지 못했습니다. 로그인 기능을 다시 말하거나 계정과 비밀번호를 직접 입력하세요." },
  "当前浏览器不支持语音识别，请直接使用页面按钮和输入框。": { en: "This browser does not support speech recognition. Use the page buttons and inputs.", ko: "이 브라우저는 음성 인식을 지원하지 않습니다. 화면 버튼과 입력란을 사용하세요." },
  "切换到登录页面": { en: "Switch to the login page", ko: "로그인 화면으로 전환" },
  "切换到注册页面": { en: "Switch to the registration page", ko: "회원가입 화면으로 전환" },
  "选择{role}身份": { en: "Select the {role} role", ko: "{role} 역할 선택" },
  "切换到注册页面并选择{role}身份": { en: "Switch to registration and select the {role} role", ko: "회원가입 화면으로 전환하고 {role} 역할 선택" },
  "定位到密码输入框。语音只负责定位，不会接收或朗读密码": { en: "Move to the password field. Voice only moves focus and never receives or reads the password.", ko: "비밀번호 입력란으로 이동합니다. 음성은 위치만 옮기고 비밀번호를 받거나 읽지 않습니다." },
  "定位到账号输入框。请手动输入账号，不要用语音说出密码": { en: "Move to the username field. Enter the username manually and do not say your password.", ko: "계정 입력란으로 이동합니다. 계정을 직접 입력하고 비밀번호를 말하지 마세요." },
  "定位到称呼输入框": { en: "Move to the display-name field", ko: "표시 이름 입력란으로 이동" },
  "定位到家庭连接码输入框": { en: "Move to the family-code field", ko: "가족 코드 입력란으로 이동" },
  "清空当前登录或注册表单": { en: "Clear the current login or registration form", ko: "현재 로그인 또는 회원가입 양식 지우기" },
  "提交账号 {account} 的登录申请。密码已填写，不会显示或朗读": { en: "Submit a login request for account {account}. A password is entered and will not be displayed or read aloud.", ko: "계정 {account}의 로그인 요청을 제출합니다. 비밀번호는 입력되었지만 표시하거나 읽지 않습니다." },
  "您当前在注册页面。请先确认切换到登录页面，可以吗？": { en: "You are on the registration page. Confirm switching to login first. Okay?", ko: "현재 회원가입 화면입니다. 먼저 로그인 화면으로 전환할지 확인해 주세요." },
  "请先手动填写账号和密码。为了保护账号安全，请不要用语音说出密码，填写后再让我确认登录。": { en: "Enter username and password manually first. For account safety, do not say the password aloud; ask me to confirm login after filling it in.", ko: "먼저 계정과 비밀번호를 직접 입력하세요. 계정 보안을 위해 비밀번호를 말하지 말고, 입력 후 로그인 확인을 요청하세요." },
  "即将登录账号 {account}。密码已填写，不会显示或朗读。请核对后说“确认”，或点击确认按钮。": { en: "About to log in to {account}. A password is entered and will not be displayed or read aloud. Verify and say “confirm” or click Confirm.", ko: "계정 {account}로 로그인합니다. 비밀번호는 표시하거나 읽지 않습니다. 확인 후 “확인”이라고 말하거나 확인 버튼을 누르세요." },
  "请特殊信息确认：{action}。确认后才会执行，不想操作请说“取消”。": { en: "Sensitive confirmation: {action}. It runs only after confirmation; say “cancel” to stop.", ko: "민감 정보 확인: {action}. 확인 후에만 실행되며 원하지 않으면 “취소”라고 말하세요." },
  "我可以帮您切换登录或注册、选择身份、定位输入框、清空表单，以及在您确认后提交登录。账号和密码必须手动输入，我也绝不会朗读密码。": { en: "I can switch login or registration, select a role, focus fields, clear the form, and submit login after confirmation. Username and password must be entered manually, and I will never read a password.", ko: "로그인·회원가입 전환, 역할 선택, 입력란 이동, 양식 지우기, 확인 후 로그인 제출을 도울 수 있습니다. 계정과 비밀번호는 직접 입력해야 하며 비밀번호를 읽지 않습니다." },
  "已切换到登录页面。请手动输入账号和密码。": { en: "Switched to the login page. Enter username and password manually.", ko: "로그인 화면으로 전환했습니다. 계정과 비밀번호를 직접 입력하세요." },
  "已切换到注册页面。请先选择身份，再手动填写资料。": { en: "Switched to registration. Select a role, then enter the details manually.", ko: "회원가입 화면으로 전환했습니다. 역할을 선택하고 정보를 직접 입력하세요." },
  "已选择后台管理员身份。": { en: "Administrator role selected.", ko: "관리자 역할을 선택했습니다." },
  "已选择家属身份。注册时还需要家庭连接码。": { en: "Family role selected. A family code is also needed for registration.", ko: "가족 역할을 선택했습니다. 회원가입에는 가족 코드도 필요합니다." },
  "已选择老人身份。": { en: "Older adult role selected.", ko: "어르신 역할을 선택했습니다." },
  "表单已经清空，可以重新手动填写。": { en: "The form is cleared and ready for manual entry.", ko: "양식을 지웠습니다. 다시 직접 입력하세요." },
  "称呼和家庭连接码只在注册页面填写。请先说要注册。": { en: "Display name and family code are entered only during registration. Say that you want to register first.", ko: "표시 이름과 가족 코드는 회원가입 화면에서만 입력합니다. 먼저 회원가입이라고 말하세요." },
  "已定位到密码输入框。请用键盘手动输入密码，我不会读取或朗读密码。": { en: "Moved to the password field. Type the password manually; I will not read or speak it.", ko: "비밀번호 입력란으로 이동했습니다. 키보드로 직접 입력하세요. 비밀번호를 읽지 않습니다." },
  "已定位到输入框，请手动填写。": { en: "Moved to the field. Enter the information manually.", ko: "입력란으로 이동했습니다. 직접 입력하세요." },
  "登录没有完成，请检查账号和密码后重试。": { en: "Login did not complete. Check the username and password and try again.", ko: "로그인을 완료하지 못했습니다. 계정과 비밀번호를 확인 후 다시 시도하세요." },
  "好的，已取消刚才的操作。": { en: "Okay, the previous action was cancelled.", ko: "알겠습니다. 이전 작업을 취소했습니다." },
  "当前没有等待确认的登录操作。": { en: "There is no login action waiting for confirmation.", ko: "확인 대기 중인 로그인 작업이 없습니다." },
  "第一次确认已收到。登录属于敏感操作，请最后再说一次“确认执行”，或点击最终确认按钮。": { en: "First confirmation received. Login is sensitive; say “confirm execute” one final time or click Final Login Confirmation.", ko: "첫 확인을 받았습니다. 로그인은 민감한 작업이므로 “최종 확인”을 한 번 더 말하거나 최종 로그인 확인 버튼을 누르세요." },
  "还需要最后一次明确确认。请说“确认执行”，或者点击最终确认按钮。": { en: "One final explicit confirmation is required. Say “confirm execute” or click Final Login Confirmation.", ko: "마지막으로 명확한 확인이 필요합니다. “최종 확인”이라고 말하거나 최종 로그인 확인 버튼을 누르세요." },
  "我没有识别到具体操作。请不要说出密码；账号和密码请手动输入，也可以说“帮助”。": { en: "I did not recognize an action. Do not say your password; enter username and password manually, or say “help”.", ko: "구체적인 작업을 인식하지 못했습니다. 비밀번호를 말하지 말고 계정과 비밀번호를 직접 입력하거나 “도와줘”라고 말하세요." },
  "再说一次": { en: "Say Again", ko: "다시 말하기" },
  "请提供姓名确认": { en: "Provide Name for Confirmation", ko: "이름 확인 제공" },
  "请确认姓名或称呼": { en: "Confirm Name or Form of Address", ko: "이름 또는 호칭 확인" },
  "请说出您的姓名或称呼，用于确认是您本人操作。例如：“我叫王阿姨”。": {
    en: "Say your name or form of address to confirm this is you. For example: “My name is Wang.”",
    ko: "본인 확인을 위해 이름이나 호칭을 말하세요. 예: “저는 왕 아주머니입니다.”"
  },
  "您确认姓名或称呼是“{name}”吗？": { en: "Do you confirm your name or form of address is “{name}”?", ko: "이름 또는 호칭이 “{name}”이(가) 맞나요?" },
  "确认后的称呼：{name}。该信息仅用于确认本人操作，不用于验证账号身份。": { en: "Confirmed name: {name}. This is only for confirming the person performing the action, not for account identity verification.", ko: "확인된 호칭: {name}. 본인 작업 확인용이며 계정 신원 인증에는 사용되지 않습니다." },
  "确认姓名": { en: "Confirm Name", ko: "이름 확인" },
  "确认操作人": { en: "Confirmed Operator", ko: "확인된 작업자" },
  "重新说": { en: "Say Again", ko: "다시 말하기" },
  "在执行“{action}”前，请先告诉我您的姓名或称呼，用于确认是您本人操作。例如可以说“我叫王阿姨”。": {
    en: "Before {action}, tell me your name or form of address to confirm this is you. For example, say “My name is Wang.”",
    ko: "{action} 전에 본인 확인을 위해 이름이나 호칭을 알려주세요. 예: “저는 왕 아주머니입니다.”"
  },
  "确认操作人：{name}。即将登录账号 {account}，密码已填写且不会显示或朗读。请核对后说“确认”，或点击确认按钮。": { en: "Confirmed operator: {name}. About to log in to {account}; the password is entered and will not be shown or read aloud. Verify and say “confirm” or click Confirm.", ko: "확인된 작업자: {name}. 계정 {account}로 로그인합니다. 비밀번호는 표시하거나 읽지 않습니다. 확인 후 “확인”이라고 말하거나 버튼을 누르세요." },
  "操作人已确认：{name}。请特殊信息确认：{action}。确认后才会执行，不想操作请说“取消”。": { en: "Operator confirmed: {name}. Sensitive confirmation: {action}. It runs only after confirmation; say “cancel” to stop.", ko: "작업자 확인: {name}. 민감 정보 확인: {action}. 확인 후에만 실행되며 원하지 않으면 “취소”라고 말하세요." },
  "姓名已确认。第一次登录确认已收到，请最后再说一次“确认执行”，或点击最终确认按钮。": { en: "Name confirmed. First login confirmation received; say “confirm execute” one final time or click Final Login Confirmation.", ko: "이름을 확인했습니다. 첫 로그인 확인을 받았습니다. “최종 확인”을 한 번 더 말하거나 최종 로그인 확인 버튼을 누르세요." },
  "姓名已确认。第一次{type}确认已收到，请最后再说一次“确认执行”，或点击最终确认按钮。": { en: "Name confirmed. First {type} confirmation received; say “confirm execute” one final time or click the final confirmation button.", ko: "이름을 확인했습니다. 첫 {type} 확인을 받았습니다. “최종 확인”을 한 번 더 말하거나 최종 확인 버튼을 누르세요." },
  "请只说您的姓名或称呼，例如“王阿姨”。请不要说出密码或其他敏感信息。": { en: "Say only your name or form of address, such as “Wang”. Do not say your password or other sensitive information.", ko: "이름이나 호칭만 말하세요. 비밀번호나 다른 민감 정보는 말하지 마세요." },
  "请确认：您的姓名或称呼是“{name}”，对吗？请说“对”或“不是”，也可以点击确认按钮。": { en: "Please confirm: your name or form of address is “{name}”, correct? Say “yes” or “no”, or click Confirm Name.", ko: "확인해 주세요. 이름 또는 호칭이 “{name}”이(가) 맞나요? “맞아요” 또는 “아니요”라고 말하거나 버튼을 누르세요." },
  "好的，请重新说一次您的姓名或称呼。": { en: "Okay, please say your name or form of address again.", ko: "좋아요, 이름 또는 호칭을 다시 말하세요." },
  "请回答“对”确认姓名，或说“不是”重新说一次。": { en: "Say “yes” to confirm the name, or “no” to say it again.", ko: "이름을 확인하려면 “맞아요”, 다시 말하려면 “아니요”라고 하세요." },
  "请先说您的姓名或称呼，例如“我叫王阿姨”。": {
    en: "First say your name or form of address, for example “My name is Wang”.",
    ko: "먼저 이름이나 호칭을 말하세요. 예: “저는 왕 아주머니입니다.”"
  },
  "请重新说一次您的姓名或称呼。": { en: "Please say your name or form of address again.", ko: "이름 또는 호칭을 다시 말하세요." },
  "您有账号吗？": { en: "Do you have an account?", ko: "계정이 있으신가요?" },
  "有账号": { en: "I have an account", ko: "계정이 있어요" },
  "没有账号": { en: "I do not have an account", ko: "계정이 없어요" },
  "您有账号吗？有账号请说“有账号”，没有账号请说“没有账号”。我会根据您的选择继续帮助登录或注册。": { en: "Do you have an account? Say “I have an account” or “I do not have an account”, and I will continue with login or registration.", ko: "계정이 있으신가요? “계정이 있어요” 또는 “계정이 없어요”라고 말하세요. 선택에 따라 로그인 또는 회원가입을 도와드리겠습니다." },
  "请回答“有账号”或“没有账号”，我会继续帮助您。": { en: "Say “I have an account” or “I do not have an account”, and I will continue.", ko: "“계정이 있어요” 또는 “계정이 없어요”라고 말하세요." },
  "没有账号的话，我来帮您注册。您要注册老人、家属还是后台管理员？": { en: "If you do not have an account, I can help you register. Are you registering as an older adult, family member, or administrator?", ko: "계정이 없다면 회원가입을 도와드릴게요. 어르신, 가족, 관리자 중 어떤 역할로 가입하시나요?" },
  "请选择注册身份：老人、家属，还是后台管理员？": { en: "Choose a registration role: older adult, family member, or administrator.", ko: "가입 역할을 선택하세요. 어르신, 가족, 관리자 중 어느 것인가요?" },
  "您要注册哪种身份？": { en: "Which role do you want to register?", ko: "어떤 역할로 가입하시나요?" },
  "选择注册身份": { en: "Choose Registration Role", ko: "가입 역할 선택" },
  "登录信息": { en: "Login Information", ko: "로그인 정보" },
  "注册信息": { en: "Registration Information", ko: "회원가입 정보" },
  "密码只能在安全密码框中手动输入": { en: "Enter the password manually only in the secure password field", ko: "비밀번호는 안전한 비밀번호 입력란에 직접 입력하세요" },
  "由小智用药助手填入，密码默认隐藏": { en: "Entered through Xiaozhi Medication Assistant; passwords are hidden by default", ko: "샤오즈 복약 도우미에서 입력하며 비밀번호는 기본적으로 숨겨집니다" },
  "密码不能用语音填写。请在密码输入框中手动输入，密码会默认隐藏，不会朗读。": { en: "Passwords cannot be entered by voice. Type it in the password field; it is hidden by default and will not be read aloud.", ko: "비밀번호는 음성으로 입력할 수 없습니다. 비밀번호 입력란에 직접 입력하세요. 기본적으로 숨겨지고 읽지 않습니다." },
  "账号“{account}”已填入小智表单。密码请在隐藏密码框中手动输入。": { en: "Account “{account}” was filled into the assistant form. Enter the password manually in the hidden password field.", ko: "계정 “{account}”을(를) 도우미 양식에 입력했습니다. 비밀번호는 숨겨진 비밀번호 입력란에 직접 입력하세요." },
  "称呼“{name}”已填入注册助手表单。": { en: "Name or form of address “{name}” was filled into the registration form.", ko: "호칭 “{name}”을(를) 가입 도우미 양식에 입력했습니다." },
  "家庭连接码已填入注册助手表单。": { en: "The family code was filled into the registration form.", ko: "가족 코드를 가입 도우미 양식에 입력했습니다." },
  "请在小智表单中填写资料。账号可说“账号是……”；密码必须在隐藏密码框中手动输入。": { en: "Fill in the assistant form. You may say “my account is…”; the password must be typed in the hidden password field.", ko: "도우미 양식에 정보를 입력하세요. 계정은 “계정은 …”이라고 말할 수 있으며, 비밀번호는 숨겨진 입력란에 직접 입력해야 합니다." },
  "请手动输入，不会朗读": { en: "Enter manually; it will not be read aloud", ko: "직접 입력하세요. 읽어주지 않습니다" },
  "请再次手动输入密码": { en: "Enter the password manually again", ko: "비밀번호를 다시 직접 입력하세요" },
  "6 到 8 位字母或数字": { en: "6–8 letters or numbers", ko: "문자 또는 숫자 6~8자" },
  "核对登录信息": { en: "Verify Login Information", ko: "로그인 정보 확인" },
  "核对注册信息": { en: "Verify Registration Information", ko: "회원가입 정보 확인" },
  "请填写账号和密码。密码只能在安全密码框中手动输入，不要通过语音说出。": { en: "Enter username and password. Enter the password only in the secure password field and do not say it aloud.", ko: "계정과 비밀번호를 입력하세요. 비밀번호는 안전한 입력란에 직접 입력하고 말하지 마세요." },
  "请填写称呼，用于确认是您本人注册。": { en: "Enter a name or form of address to confirm you are registering.", ko: "본인 확인을 위해 이름이나 호칭을 입력하세요." },
  "请填写要注册的登录账号。": { en: "Enter the login username to register.", ko: "가입할 로그인 계정을 입력하세요." },
  "请手动输入至少 6 位密码。请勿使用语音说出密码。": { en: "Enter a password of at least 6 characters. Do not say it aloud.", ko: "비밀번호를 6자 이상 직접 입력하세요. 비밀번호를 말하지 마세요." },
  "两次输入的密码不一致，请重新核对。": { en: "The passwords do not match. Check them again.", ko: "두 비밀번호가 일치하지 않습니다. 다시 확인하세요." },
  "家属注册需要老人提供的家庭连接码，请输入 6 到 8 位连接码。": { en: "Family registration needs the 6–8 character family code provided by the older adult.", ko: "가족 가입에는 어르신이 제공한 6~8자 가족 코드가 필요합니다." },
  "老人注册需要设置 6 到 8 位家庭连接码。": { en: "Older adult registration requires setting a 6–8 character family code.", ko: "어르신 가입에는 6~8자 가족 코드 설정이 필요합니다." },
  "姓名已确认：{name}。请在登录助手的账号和密码区域填写信息；密码只能手动输入，不会朗读或记录。": { en: "Name confirmed: {name}. Enter information in the assistant's username and password area; the password must be typed manually and will not be read or recorded.", ko: "이름 확인: {name}. 로그인 도우미의 계정·비밀번호 영역에 입력하세요. 비밀번호는 직접 입력하며 읽거나 기록하지 않습니다." },
  "确认操作人：{name}。即将提交{type}：账号 {account}，密码已填写且不会显示或朗读。请核对后说“确认”，或点击确认按钮。": { en: "Confirmed operator: {name}. About to submit {type} for account {account}; the password is entered and will not be displayed or read aloud. Verify and say “confirm” or click Confirm.", ko: "확인된 작업자: {name}. 계정 {account}의 {type}을(를) 제출합니다. 비밀번호는 표시하거나 읽지 않습니다. 확인 후 “확인” 또는 버튼을 누르세요." },
  "提交{role}注册申请：账号 {account}。密码已填写，不会显示或朗读": { en: "Submit {role} registration for account {account}. A password is entered and will not be displayed or read aloud.", ko: "{role} 가입 신청을 제출합니다. 계정 {account}, 비밀번호는 표시하거나 읽지 않습니다." },
  "在登录页说“小智小智”即可唤醒，账号、密码等资料统一在小智表单填写，密码默认隐藏": {
    en: "Say “Xiaozhi, Xiaozhi” on the login page to wake Xiaozhi. Enter account and password details in Xiaozhi's form; passwords are hidden by default.",
    ko: "로그인 페이지에서 “샤오즈샤오즈”라고 말하면 샤오즈가 깨어납니다. 계정·비밀번호 등 정보는 샤오즈 양식에 입력하며 비밀번호는 기본적으로 숨겨집니다."
  },
  "在登录页说“小智小智”即可唤醒，确认姓名或称呼后，后台实时匹配账号并自动填入，密码默认隐藏": {
    en: "Say “Xiaozhi, Xiaozhi” on the login page. After confirming your name or form of address, the backend matches and fills the account in real time; the password stays hidden by default.",
    ko: "로그인 페이지에서 “샤오즈샤오즈”라고 말하세요. 이름이나 호칭을 확인하면 백엔드에서 계정을 실시간으로 찾아 자동 입력하며 비밀번호는 기본적으로 숨겨집니다."
  },
  "统一填写登录或注册资料，密码默认隐藏": { en: "Enter login or registration details in one place; passwords are hidden by default.", ko: "로그인·회원가입 정보를 한곳에서 입력하며 비밀번호는 기본적으로 숨겨집니다." },
  "我在。登录或注册时，请先确认姓名或称呼，再由小智表单统一填写账号和密码。密码默认隐藏。": { en: "I am here. For login or registration, confirm your name or form of address first, then enter your account and password in Xiaozhi's form. Passwords are hidden by default.", ko: "여기 있어요. 로그인·회원가입 시 먼저 이름이나 호칭을 확인한 뒤 샤오즈 양식에서 계정과 비밀번호를 입력하세요. 비밀번호는 기본적으로 숨겨집니다." },
  "我在。登录时请先确认姓名或称呼，我会从后台实时匹配并自动填入账号和密码；注册时再由小智表单填写资料。密码默认隐藏，回答会自动朗读。": { en: "I am here. For login, confirm your name or form of address first; I will match the real account in the backend and fill the account and password automatically. For registration, use Xiaozhi's form. Passwords are hidden by default and answers are read aloud.", ko: "여기 있어요. 로그인 시 먼저 이름이나 호칭을 확인하면 백엔드에서 계정을 실시간으로 찾아 계정과 비밀번호를 자동 입력합니다. 회원가입 시에는 샤오즈 양식을 사용하세요. 비밀번호는 기본적으로 숨겨지며 답변을 읽어줍니다." },
  "没有听清。请再说一次要操作的登录功能，或者在小智表单中填写资料。": { en: "I did not hear clearly. Repeat the login action or enter details in Xiaozhi's form.", ko: "잘 듣지 못했습니다. 로그인 기능을 다시 말하거나 샤오즈 양식에 정보를 입력하세요." },
  "当前浏览器不支持语音识别，请直接在小智表单或页面按钮中完成操作。": { en: "This browser does not support speech recognition. Complete the action in Xiaozhi's form or with the page buttons.", ko: "이 브라우저는 음성 인식을 지원하지 않습니다. 샤오즈 양식이나 화면 버튼으로 작업하세요." },
  "我可以先确认您的姓名或称呼，再帮您在登录或注册助手里统一填写资料。密码位于默认隐藏的安全输入框，我绝不会朗读密码。": { en: "I first confirm your name or form of address, then help you enter login or registration details in the assistant form. Passwords stay hidden by default and I never read them aloud.", ko: "먼저 이름이나 호칭을 확인한 뒤 로그인·회원가입 도우미 양식에 정보를 입력하도록 돕습니다. 비밀번호는 기본적으로 숨겨지며 절대 읽지 않습니다." },
  "特殊信息已确认：{name}。现在请在小智用药助手的账号和密码区域填写信息；密码默认隐藏，不会朗读或记录。": { en: "Special information confirmed: {name}. Enter your account and password in Xiaozhi Medication Assistant; the password is hidden by default and will not be read or recorded.", ko: "특별 정보 확인 완료: {name}. 이제 샤오즈 복약 도우미의 계정·비밀번호 영역에 입력하세요. 비밀번호는 기본적으로 숨겨지며 읽거나 기록하지 않습니다." },
  "定位到账号输入框。可输入账号，也可说出“账号是……”": { en: "Moved to the account field. You can type it or say “my account is…”.", ko: "계정 입력란으로 이동했습니다. 직접 입력하거나 “계정은 …”이라고 말할 수 있습니다." },
  "已切换到登录页面。请在登录助手的资料区域填写账号和密码，密码默认隐藏。": { en: "Switched to login. Enter the account and password in the login assistant form; the password is hidden by default.", ko: "로그인 화면으로 전환했습니다. 로그인 도우미 양식에 계정과 비밀번호를 입력하세요. 비밀번호는 기본적으로 숨겨집니다." },
  "已切换到注册页面。请在注册助手的资料区域填写账号、密码和所需信息，密码默认隐藏。": { en: "Switched to registration. Enter the account, password, and required details in the registration assistant form; the password is hidden by default.", ko: "회원가입 화면으로 전환했습니다. 가입 도우미 양식에 계정, 비밀번호, 필요한 정보를 입력하세요. 비밀번호는 기본적으로 숨겨집니다." },
  "已定位到密码输入框。密码默认隐藏，我不会读取或朗读密码。": { en: "Moved to the password field. The password is hidden by default; I will not read or speak it.", ko: "비밀번호 입력란으로 이동했습니다. 비밀번호는 기본적으로 숨겨지며 읽거나 말하지 않습니다." },
  "已定位到输入框，可输入资料，也可按提示说出非敏感信息。": { en: "Moved to the field. You can enter details or say non-sensitive information when prompted.", ko: "입력란으로 이동했습니다. 정보를 입력하거나 안내에 따라 민감하지 않은 정보를 말할 수 있습니다." },
  "请先在小智表单中填写账号和密码。密码默认隐藏，语音不会收集密码，填写后再让我确认。": { en: "Enter the account and password in Xiaozhi's form first. The password is hidden by default and is never collected by voice; ask me to confirm after entering it.", ko: "먼저 샤오즈 양식에 계정과 비밀번호를 입력하세요. 비밀번호는 기본적으로 숨겨지며 음성으로 수집하지 않습니다. 입력 후 확인을 요청하세요." },
  "密码不能用语音填写。请在小智表单的安全密码框中输入，密码默认隐藏，不会朗读或显示。": { en: "Passwords cannot be entered by voice. Enter it in Xiaozhi's secure password field; it stays hidden by default and is never read or shown.", ko: "비밀번호는 음성으로 입력할 수 없습니다. 샤오즈 양식의 안전한 비밀번호 입력란에 입력하세요. 기본적으로 숨겨지며 읽거나 표시하지 않습니다." },
  "账号“{account}”已填入小智表单。密码请输入到默认隐藏的安全密码框。": { en: "Account “{account}” was filled into Xiaozhi's form. Enter the password in the secure field, hidden by default.", ko: "계정 “{account}”을(를) 샤오즈 양식에 입력했습니다. 비밀번호는 기본적으로 숨겨지는 안전한 입력란에 입력하세요." },
  "请在小智表单中填写资料。账号可说“账号是……”；密码请输入到默认隐藏的安全密码框中。": { en: "Enter details in Xiaozhi's form. You may say “my account is…”; enter the password in the secure field hidden by default.", ko: "샤오즈 양식에 정보를 입력하세요. 계정은 “계정은 …”이라고 말할 수 있으며 비밀번호는 기본적으로 숨겨지는 안전한 입력란에 입력하세요." },
  "我没有识别到具体操作。请在小智表单中填写资料，密码默认隐藏；也可以说“帮助”。": { en: "I did not recognize an action. Enter details in Xiaozhi's form; passwords are hidden by default. You can also say “help”.", ko: "구체적인 작업을 인식하지 못했습니다. 샤오즈 양식에 정보를 입력하세요. 비밀번호는 기본적으로 숨겨집니다. “도와줘”라고 말해도 됩니다." },
  "请在小智表单中填写账号和密码。密码位于默认隐藏的安全密码框，不要通过语音说出。": { en: "Enter the account and password in Xiaozhi's form. The password is in a secure field hidden by default; do not say it aloud.", ko: "샤오즈 양식에 계정과 비밀번호를 입력하세요. 비밀번호는 기본적으로 숨겨지는 안전한 입력란에 있으며 말하지 마세요." },
  "请在默认隐藏的安全密码框中输入至少 6 位密码。请勿使用语音说出密码。": { en: "Enter at least 6 characters in the secure password field hidden by default. Do not say the password aloud.", ko: "기본적으로 숨겨지는 안전한 비밀번호 입력란에 6자 이상 입력하세요. 비밀번호를 말하지 마세요." },
  "输入后默认隐藏，不会朗读": { en: "Hidden by default after entry; not read aloud", ko: "입력 후 기본적으로 숨겨지며 읽지 않습니다" },
  "密码默认隐藏；语音不会收集、显示或朗读密码。": { en: "Passwords are hidden by default; voice never collects, displays, or reads them aloud.", ko: "비밀번호는 기본적으로 숨겨지며 음성은 비밀번호를 수집·표시·낭독하지 않습니다." },
  "自动朗读未开始，请点击“朗读回答”。": { en: "Automatic read-aloud did not start. Tap “Read Answer”.", ko: "자동 낭독이 시작되지 않았습니다. “답변 읽기”를 누르세요." },
  "未能开始朗读，请检查音量或稍后重试。": { en: "Could not start read-aloud. Check the volume or try again later.", ko: "낭독을 시작하지 못했습니다. 볼륨을 확인하거나 나중에 다시 시도하세요." },
  "重置账号 {account} 的密码。新密码默认隐藏，不会朗读": { en: "Reset the password for account {account}. The new password is hidden by default and will not be read aloud.", ko: "계정 {account}의 비밀번호를 재설정합니다. 새 비밀번호는 기본적으로 숨겨지며 읽지 않습니다." },
  "特殊信息已确认：{name}。请在密码重置助手中填写账号和新密码；新密码默认隐藏，不会朗读。": { en: "Special information confirmed: {name}. Enter the account and new password in the password-reset assistant; the new password is hidden by default and will not be read aloud.", ko: "특별 정보 확인 완료: {name}. 비밀번호 재설정 도우미에서 계정과 새 비밀번호를 입력하세요. 새 비밀번호는 기본적으로 숨겨지며 읽지 않습니다." },
  "确认操作人：{name}。即将提交注册：账号 {account}，密码已填写且不会显示或朗读。请核对后说“确认”，或点击确认按钮。": { en: "Confirmed operator: {name}. About to submit registration for account {account}; the password is entered and will not be shown or read aloud. Verify and say “confirm” or click Confirm.", ko: "확인된 작업자: {name}. 계정 {account}의 회원가입을 제출합니다. 비밀번호는 표시하거나 읽지 않습니다. 확인 후 “확인”이라고 말하거나 버튼을 누르세요." },
  "特殊信息已确认：{name}。正在从后台实时匹配对应账号，请稍等。": { en: "Special information confirmed: {name}. Matching the real account from the backend now, please wait.", ko: "특별 정보 확인 완료: {name}. 백엔드에서 실제 계정을 실시간으로 찾는 중입니다. 잠시만 기다려 주세요." },
  "后台没有找到对应账号。请核对姓名或称呼，也可以使用“忘记密码”重置密码。": { en: "No matching account was found in the backend. Check the name or use “Forgot Password” to reset it.", ko: "백엔드에서 일치하는 계정을 찾지 못했습니다. 이름을 확인하거나 “비밀번호 찾기”로 재설정하세요." },
  "后台已实时匹配到账号 {account}。账号和密码已自动填入，正在为您登录。": { en: "The backend matched account {account} in real time. The account and password were filled automatically; signing you in now.", ko: "백엔드에서 계정 {account}을(를) 실시간으로 찾았습니다. 계정과 비밀번호를 자동으로 입력했으며 지금 로그인합니다." },
  "自动登录没有完成，请重新确认特殊信息。": { en: "Automatic login did not complete. Reconfirm your special information.", ko: "자동 로그인을 완료하지 못했습니다. 특별 정보를 다시 확인하세요." },
  "请核对账号、已确认的姓名和两次新密码后再重置。": { en: "Check the account, confirmed name, and matching new passwords before resetting.", ko: "비밀번호를 재설정하기 전에 계정, 확인된 이름, 일치하는 새 비밀번호를 확인하세요." },
  "密码重置没有完成，请稍后重试。": { en: "Password reset did not complete. Try again later.", ko: "비밀번호 재설정을 완료하지 못했습니다. 나중에 다시 시도하세요." },
  "密码已在后台实时更新。现在使用新密码为您自动登录。": { en: "The password was updated in the backend in real time. Signing you in automatically now.", ko: "백엔드에서 비밀번호를 실시간으로 업데이트했습니다. 이제 새 비밀번호로 자동 로그인합니다." },
  "确认操作人：{name}。即将使用小智表单中的账号登录，密码已填写且不会显示或朗读。请核对后说“确认”，或点击确认按钮。": { en: "Confirmed operator: {name}. About to log in with the account in Xiaozhi's form; the password is entered and will not be shown or read aloud. Verify and say “confirm” or click Confirm.", ko: "확인된 작업자: {name}. 샤오즈 양식의 계정으로 로그인합니다. 비밀번호는 표시하거나 읽지 않습니다. 확인 후 “확인”이라고 말하거나 버튼을 누르세요." },
  "请填写要重置密码的登录账号。": { en: "Enter the account whose password will be reset.", ko: "비밀번호를 재설정할 계정을 입력하세요." },
  "请在默认隐藏的安全密码框中输入至少 6 位新密码。": { en: "Enter a new password of at least 6 characters in the secure field hidden by default.", ko: "기본적으로 숨겨지는 안전한 입력란에 6자 이상의 새 비밀번호를 입력하세요." },
  "两次输入的新密码不一致，请重新核对。": { en: "The new passwords do not match. Check them again.", ko: "새 비밀번호가 일치하지 않습니다. 다시 확인하세요." },
  "确认操作人：{name}。即将重置账号 {account} 的密码，新密码不会显示或朗读。请核对后说“确认”，或点击确认按钮。": { en: "Confirmed operator: {name}. About to reset the password for account {account}; the new password will not be displayed or read aloud. Verify and say “confirm” or click Confirm.", ko: "확인된 작업자: {name}. 계정 {account}의 비밀번호를 재설정합니다. 새 비밀번호는 표시하거나 읽지 않습니다. 확인 후 “확인”이라고 말하거나 버튼을 누르세요." },
  "忘记密码": { en: "Forgot Password", ko: "비밀번호 찾기" },
  "后台实时匹配账号，密码默认隐藏，回答自动朗读": { en: "Matches accounts in real time, hides passwords by default, and reads answers aloud", ko: "백엔드에서 계정을 실시간으로 찾고 비밀번호를 기본적으로 숨기며 답변을 읽어줍니다" },
  "后台自动登录": { en: "Backend Automatic Login", ko: "백엔드 자동 로그인" },
  "账号和密码由真实后台记录自动填入": { en: "Account and password are filled automatically from the real backend record", ko: "실제 백엔드 기록에서 계정과 비밀번호를 자동으로 입력합니다" },
  "正在从后台实时匹配…": { en: "Matching in real time from the backend…", ko: "백엔드에서 실시간으로 찾는 중…" },
  "密码已由后台安全填入": { en: "Password safely filled by the backend", ko: "백엔드에서 비밀번호를 안전하게 입력함" },
  "正在读取后台实时账号数据…": { en: "Reading real-time account data from the backend…", ko: "백엔드의 실시간 계정 데이터를 읽는 중…" },
  "账号和隐藏密码已自动填入，随后自动登录…": { en: "The account and hidden password were filled automatically; signing in…", ko: "계정과 숨겨진 비밀번호를 자동으로 입력했습니다. 이어서 자동 로그인합니다…" },
  "正在完成后台会话同步与登录…": { en: "Completing backend session sync and login…", ko: "백엔드 세션 동기화와 로그인을 완료하는 중…" },
  "密码重置信息": { en: "Password Reset Information", ko: "비밀번호 재설정 정보" },
  "后台实时校验账号与姓名，新密码默认隐藏": { en: "Verifies account and name with the backend in real time; the new password is hidden by default", ko: "백엔드에서 계정과 이름을 실시간으로 확인하며 새 비밀번호는 기본적으로 숨겨집니다" },
  "新密码": { en: "New Password", ko: "새 비밀번호" },
  "核对密码重置": { en: "Review Password Reset", ko: "비밀번호 재설정 확인" },
  "最终确认重置": { en: "Final Reset Confirmation", ko: "최종 재설정 확인" },
  "重置密码": { en: "Reset Password", ko: "비밀번호 재설정" },
  "语音监听已关闭；仍可用表单和按钮操作，也可重新开启监听": { en: "Voice listening is off. You can still use the form and buttons or turn listening back on.", ko: "음성 듣기가 꺼져 있습니다. 양식과 버튼을 계속 사용하거나 듣기를 다시 켤 수 있습니다." },
  "正在朗读回答…": { en: "Reading the answer aloud…", ko: "답변을 읽는 중…" },
  "重新朗读回答": { en: "Read Answer Again", ko: "답변 다시 읽기" },
  "朗读回答": { en: "Read Answer", ko: "답변 읽기" },
  "不自动朗读": { en: "Disable Auto-read", ko: "자동 읽어주기 끄기" },
  "开启自动朗读": { en: "Enable Auto-read", ko: "자동 읽어주기 켜기" },
  "自动朗读已关闭。": { en: "Automatic read-aloud is off.", ko: "자동 읽어주기가 꺼졌습니다." },
  "关闭监听": { en: "Stop Listening", ko: "듣기 끄기" },
  "开启监听": { en: "Start Listening", ko: "듣기 켜기" },
  "请再次输入密码": { en: "Enter the password again", ko: "비밀번호를 다시 입력하세요" },
  "已选择家属身份。": { en: "Family member role selected.", ko: "가족 역할을 선택했습니다." },
  "姓名或称呼": { en: "Name or Form of Address", ko: "이름 또는 호칭" },
  "确认姓名信息": { en: "Confirm Name Information", ko: "이름 정보 확인" },
  "打开页面后自动监听": { en: "Starts listening automatically when the page opens", ko: "페이지를 열면 자동으로 듣기 시작" },
  "已暂停自动化唤醒，点击恢复": { en: "Automatic wake is paused; click to resume", ko: "자동 깨우기가 일시 중지됨, 클릭하면 재개" },
  "正在拨打{name}的电话。": { en: "Calling {name}.", ko: "{name}에게 전화 중입니다." },
  "好的，不做了，您不用着急，我们保持原来的记录。": { en: "Okay, we will not do it. Take your time; everything stays unchanged.", ko: "알겠습니다. 하지 않고 원래 기록을 그대로 두겠습니다. 서두르지 않으셔도 됩니다." },
  "知道您已经确认了，您别着急，我陪您慢慢核对。为了确保没有听错，请再说一次“确认执行”，我才会{action}；如果不想做，直接说“取消”也可以。": { en: "I heard your first confirmation. Take your time; I will check with you gently. To make sure I heard correctly, say “confirm execute” once more before I {action}. You can also say “cancel”.", ko: "첫 확인을 들었습니다. 천천히 다시 확인하겠습니다. 제가 잘못 듣지 않도록 {action} 작업 전에 “최종 확인”을 한 번 더 말해 주세요. 원하지 않으면 “취소”라고 하세요." },
  "您已经确认过了，不用着急，我再陪您核对最后一次。请说“确认执行”；如果累了，直接说“取消”，我们就先不做。": { en: "You already confirmed once. No rush; let us check one last time. Say “confirm execute”, or say “cancel” if you prefer to stop.", ko: "이미 한 번 확인했습니다. 서두르지 말고 마지막으로 한 번만 더 확인해요. “최종 확인”이라고 말하거나, 원하지 않으면 “취소”라고 하세요." },
  "您别着急，我先陪您核对。您要求{action}。因为这会修改真实记录，确认无误后请说“确认”；不想做就说“取消”。": { en: "Take your time. I will check with you first. You asked to {action}. Since this changes a real record, say “confirm” if it is correct, or “cancel” if you do not want to continue.", ko: "서두르지 마세요. 먼저 함께 확인하겠습니다. 요청한 작업은 {action}입니다. 실제 기록이 바뀌므로 맞으면 “확인”, 원하지 않으면 “취소”라고 말하세요." },
  "聊天模式已开启，您可以慢慢说，我在听。": { en: "Companion chat is on. Speak at your own pace; I am listening.", ko: "대화 모드가 켜졌습니다. 천천히 말씀하세요. 듣고 있습니다." },
  "已退出聊天模式，有用药问题可以继续问我。": { en: "Companion chat is off. You can still ask medication questions.", ko: "대화 모드를 종료했습니다. 복약 질문은 계속할 수 있습니다." },
  "好的，我们慢慢聊。我在听，您想说什么都可以。": { en: "Okay, let us talk slowly. I am listening; you can say anything.", ko: "좋아요, 천천히 이야기해요. 듣고 있습니다. 무엇이든 말하세요." },
  "好的，已退出聊天模式。": { en: "Okay, companion chat is off.", ko: "알겠습니다. 대화 모드를 종료했습니다." },
  "随便聊聊吧，我在听…": { en: "Talk about anything; I am listening…", ko: "무엇이든 이야기하세요. 듣고 있습니다…" },
  "退出聊天": { en: "Exit Chat", ko: "대화 종료" },
  "聊天模式": { en: "Chat Mode", ko: "대화 모드" },
  "收起文字": { en: "Hide Text", ko: "문자 숨기기" },
  "填入输入框": { en: "Fill Input Box", ko: "입력창에 채우기" },
  "文字已填入输入框，可以修改后发送。": { en: "The text is now in the input box; edit it if needed and send.", ko: "문자를 입력창에 채웠습니다. 필요하면 수정 후 전송하세요." },
  "语音与聊天模式": { en: "Voice and Chat Modes", ko: "음성 및 대화 모드" },
  "连续语音与聊天模式": { en: "Continuous Voice and Chat Modes", ko: "연속 음성 및 대화 모드" },
  "当前不转文字，点击切换为转文字": { en: "Currently not transcribing; click to switch to transcription", ko: "현재 문자 변환 안 함, 클릭하면 문자 변환으로 전환" },
  "当前转文字，点击切换为不转文字": { en: "Currently transcribing; click to switch to no transcription", ko: "현재 문자 변환 중, 클릭하면 문자 변환 안 함으로 전환" },
  "已切换为转文字。": {
    en: "Switched to transcription.",
    ko: "텍스트 변환으로 바꿨습니다."
  },
  "已切换为不转文字。": {
    en: "Switched to voice-only mode.",
    ko: "텍스트 변환 없이 모드로 바꿨습니다."
  },
  "已切换到{dialect}。": {
    en: "Switched to {dialect}.",
    ko: "{dialect}(으)로 바꿨습니다."
  },
  "聊天模式已开启。": {
    en: "Chat mode is on.",
    ko: "대화 모드가 켜졌습니다."
  },
  "已退出聊天模式。": {
    en: "Chat mode is off.",
    ko: "대화 모드를 종료했습니다."
  },
  "文字已填入输入框。": {
    en: "The text has been placed in the input box.",
    ko: "문자를 입력란에 채웠습니다."
  },
  "连续语音对话已开启。": {
    en: "Continuous voice chat is on.",
    ko: "연속 음성 대화가 켜졌습니다."
  },
  "我在，您可以直接问药，或者告诉我想做什么。": {
    en: "I'm here. You can ask about medicines directly, or tell me what you would like to do.",
    ko: "여기 있어요. 바로 약에 대해 물어보거나 원하는 작업을 말씀해 주세요."
  },
  "我在，连续语音对话已开启。您可以直接问药，或者告诉我想做什么。": {
    en: "I'm here, and continuous voice chat is on. You can ask about medicines directly, or tell me what you would like to do.",
    ko: "여기 있어요. 연속 음성 대화가 켜졌습니다. 바로 약에 대해 물어보거나 원하는 작업을 말씀해 주세요."
  },
  "正在聆听，不转文字，松开后会直接回答并朗读。": {
    en: "Listening in voice-only mode. Release to answer and read aloud directly.",
    ko: "텍스트 변환 없이 듣고 있습니다. 손을 떼면 바로 답하고 읽어드립니다."
  },
  "正在聆听，松开后会先转成文字。": {
    en: "Listening. Release to transcribe your speech first.",
    ko: "듣고 있습니다. 손을 떼면 말씀을 먼저 텍스트로 변환합니다."
  },
  "自动朗读已开启。": {
    en: "Automatic read-aloud is on.",
    ko: "자동 읽어주기가 켜졌습니다."
  },
  "正在聆听，不转文字。说完会直接回答并朗读，旁边的按钮可以切换为转文字。": {
    en: "Listening in voice-only mode. After you finish, I will answer and read aloud in your dialect; use the nearby button to switch to transcription.",
    ko: "텍스트 변환 없이 듣고 있습니다. 말씀을 마치면 같은 방언으로 답하고 읽어드립니다. 옆 버튼으로 텍스트 변환으로 바꿀 수 있습니다."
  },
  "正在聆听，松开后转成文字。旁边的按钮可以切换为不转文字。": {
    en: "Listening. Release to transcribe your speech; use the nearby button to switch to voice-only mode.",
    ko: "듣고 있습니다. 손을 떼면 텍스트로 변환합니다. 옆 버튼으로 텍스트 변환 없이 모드로 바꿀 수 있습니다."
  },
  "当前是不转文字：说完直接回答，并按当前方言朗读。": {
    en: "Voice-only is on: your speech will be answered and read aloud in the current dialect.",
    ko: "텍스트 변환 없음: 말씀을 마치면 현재 방언으로 바로 답하고 읽어드립니다."
  },
  "当前是转文字：说完先把话显示到输入框。": {
    en: "Transcription is on: your speech will first appear in the input box.",
    ko: "텍스트 변환: 말씀을 마치면 먼저 입력란에 표시됩니다."
  },
  "已切换为转文字。您说完后会先显示成文字。": {
    en: "Switched to transcription. After you finish speaking, your words will appear as text first.",
    ko: "텍스트 변환으로 바꿨습니다. 말씀을 마치면 먼저 글로 표시됩니다."
  },
  "已切换为不转文字。您说完后会直接回答，并按当前方言朗读。": {
    en: "Switched to voice-only. After you finish speaking, I will answer directly and read aloud in your current dialect.",
    ko: "텍스트 변환 없이 모드로 바꿨습니다. 말씀을 마치면 현재 방언으로 바로 답하고 읽어드립니다."
  },
  "确认": { en: "Confirm", ko: "확인" },
  "确认执行": { en: "Confirm Execute", ko: "최종 확인" },
  "打开今日": { en: "Open Today", ko: "오늘 열기" },
  "打开用药清单": { en: "Open Medication List", ko: "복약 목록 열기" },
  "打开复诊摘要": { en: "Open Visit Summary", ko: "진료 요약 열기" },
  "把字体调大一点": { en: "Make the text larger", ko: "글씨를 더 크게 해줘" },
  "把字体调小一点": { en: "Make the text smaller", ko: "글씨를 작게 해줘" },
  "再调大一点": { en: "Make it larger again", ko: "한 단계 더 크게" },
  "恢复默认字体": { en: "Restore default text size", ko: "기본 글씨 크기로" },
  "开启高对比模式": { en: "Turn on high contrast", ko: "고대비 모드 켜기" },
  "昨晚大概几点醒的？": { en: "About what time did you wake last night?", ko: "어젯밤에 대략 몇 시에 깨셨나요?" },
  "白天有没有觉得没精神？": { en: "Did you feel low on energy during the day?", ko: "낮에 기운이 없으셨나요?" },
  "想聊聊最近担心的事吗？": { en: "Would you like to talk about anything worrying you lately?", ko: "요즘 걱정되는 일을 이야기해 볼까요?" },
  "最近和他们相处得怎么样？": { en: "How have things been with them lately?", ko: "요즘 그분들과는 어떻게 지내세요?" },
  "您最想聊聊哪位家人？": { en: "Which family member would you most like to talk about?", ko: "어느 가족 이야기를 가장 나누고 싶으세요?" },
  "想说说以前家里的事吗？": { en: "Would you like to talk about family memories?", ko: "예전 가족 이야기를 해 볼까요?" },
  "愿意再说说是什么事吗？": { en: "Would you like to say a little more about what happened?", ko: "무슨 일인지 조금 더 이야기해 주실래요?" },
  "想让我陪您安静聊一会儿吗？": { en: "Would you like me to stay and talk quietly with you for a while?", ko: "잠시 조용히 이야기하며 곁에 있어 드릴까요?" },
  "要不要聊聊今天发生的小事？": { en: "Would you like to talk about something small that happened today?", ko: "오늘 있었던 작은 일을 이야기해 볼까요?" },
  "我最近总睡不着怎么办？": { en: "What should I do if I keep having trouble sleeping?", ko: "요즘 계속 잠이 안 오면 어떻게 해야 하나요?" },
  "白天没精神要检查什么？": { en: "What should I check if I feel tired during the day?", ko: "낮에 기운이 없으면 무엇을 확인해야 하나요?" },
  "睡不好会影响血压吗？": { en: "Can poor sleep affect my blood pressure?", ko: "잠을 잘 못 자면 혈압에 영향이 있나요?" },
  "我该怎么和家人说自己的担心？": { en: "How should I tell my family about my worries?", ko: "가족에게 걱정을 어떻게 말하면 좋을까요?" },
  "和家人沟通时怎么表达更好？": { en: "What is a better way to express myself when talking with family?", ko: "가족과 이야기할 때 어떻게 표현하면 좋을까요?" },
  "我想聊聊以前家里的事": { en: "I want to talk about things that happened in my family before", ko: "예전 집안일을 이야기하고 싶어요" },
  "我心里烦闷时能怎么缓解？": { en: "How can I ease emotional distress?", ko: "마음이 답답할 때 어떻게 풀 수 있나요?" },
  "我感到孤独时能找谁帮忙？": { en: "Who can I turn to when I feel lonely?", ko: "외로울 때 누구에게 도움을 요청할 수 있나요?" },
  "心情不好会影响吃药吗？": { en: "Can a low mood affect taking my medicines?", ko: "기분이 좋지 않으면 복약에 영향이 있나요?" },
  "今天这种天气适合出门散步吗？": { en: "Is today's weather suitable for a walk outside?", ko: "오늘 날씨에 밖에 산책해도 괜찮을까요?" },
  "天冷时我该怎么注意保暖？": { en: "How should I stay warm when it gets cold?", ko: "날이 추울 때 어떻게 보온해야 하나요?" },
  "外面天气不好时我在家能做什么？": { en: "What can I do at home when the weather is bad?", ko: "날씨가 좋지 않을 때 집에서 무엇을 할 수 있나요?" },
  "开心的事怎么和家人分享？": { en: "How can I share happy news with my family?", ko: "기쁜 일을 가족과 어떻게 나누면 좋을까요?" },
  "公园散步要注意什么？": { en: "What should I pay attention to when walking in the park?", ko: "공원 산책할 때 무엇을 주의해야 하나요?" },
  "今天适合安排什么活动？": { en: "What activities are suitable for today?", ko: "오늘은 어떤 활동을 하면 좋을까요?" },
  "我想说说年轻时的经历": { en: "I want to talk about my younger years", ko: "젊었을 때의 경험을 이야기하고 싶어요" },
  "我该怎么把这些事讲给家人听？": { en: "How can I tell my family about these experiences?", ko: "이런 이야기를 가족에게 어떻게 들려주면 좋을까요?" },
  "总爱回忆过去怎么办？": { en: "What should I do if I keep dwelling on the past?", ko: "자꾸 과거를 떠올리면 어떻게 해야 하나요?" },
  "我最近睡眠不太好怎么办？": { en: "What should I do if my sleep has not been good lately?", ko: "요즘 잠이 잘 안 오면 어떻게 해야 하나요?" },
  "我总担心自己的健康怎么办？": { en: "What should I do if I keep worrying about my health?", ko: "건강 걱정이 계속되면 어떻게 해야 하나요?" },
  "我心里烦闷时能怎么调节？": { en: "How can I manage emotional distress?", ko: "마음이 답답할 때 어떻게 조절할 수 있나요?" },
  "怎么开启聊天模式？": { en: "How do I turn on Chat Mode?", ko: "대화 모드는 어떻게 켜나요?" },
  "你能帮我做什么？": { en: "What can you help me with?", ko: "무엇을 도와줄 수 있나요?" },
  "怎么录入正在吃的药？": { en: "How do I add the medicines I am taking?", ko: "지금 먹는 약은 어떻게 입력하나요?" },
  "今天打算怎么安排？": { en: "What are your plans for today?", ko: "오늘은 어떻게 보내실 계획인가요?" },
  "外面现在冷不冷？": { en: "Is it cold outside right now?", ko: "밖이 지금 추운가요?" },
  "今天有没有出门走走？": { en: "Did you go out for a walk today?", ko: "오늘 밖에 산책하셨나요?" },
  "这件事里最让您开心的是什么？": { en: "What made you happiest about it?", ko: "그 일에서 가장 기쁜 점은 무엇이었나요?" },
  "还想再讲讲今天看到的景象吗？": { en: "Would you like to describe more of what you saw today?", ko: "오늘 본 풍경을 조금 더 이야기해 주실래요?" },
  "今天还发生了什么有趣的事？": { en: "What else interesting happened today?", ko: "오늘 또 어떤 재미있는 일이 있었나요?" },
  "那时候最难忘的是哪件事？": { en: "What was the most memorable thing back then?", ko: "그 시절 가장 잊히지 않는 일은 무엇인가요?" },
  "后来发生了什么？": { en: "What happened afterward?", ko: "그다음에는 무슨 일이 있었나요?" },
  "那时候的生活和现在有什么不同？": { en: "How was life then different from now?", ko: "그때 생활은 지금과 어떻게 달랐나요?" },
  "我想说说今天发生的事": { en: "I want to talk about what happened today", ko: "오늘 있었던 일을 이야기하고 싶어요" },
  "我想聊聊家里的人": { en: "I want to talk about my family", ko: "가족 이야기를 하고 싶어요" },
  "我想说说以前的事情": { en: "I want to talk about things from the past", ko: "예전 일을 이야기하고 싶어요" },
  "{name}和我现在吃的其他药有冲突吗？": { en: "Does {name} interact with my other current medicines?", ko: "{name}이(가) 현재 복용 중인 다른 약과 충돌하나요?" },
  "{name}有哪些常见不良反应？": { en: "What common side effects can {name} cause?", ko: "{name}의 흔한 부작용은 무엇인가요?" },
  "{name}这次漏服后要不要联系医生？": { en: "Should I contact a doctor after missing this dose of {name}?", ko: "{name} 이번 복용을 놓친 뒤 의사에게 연락해야 하나요?" },
  "{name}下一次服药提醒怎么设置？": { en: "How should I set the next reminder for {name}?", ko: "{name}의 다음 복약 알림은 어떻게 설정하나요?" },
  "{name}属于需要谨慎处理漏服的药物吗？": { en: "Does {name} require special care after a missed dose?", ko: "{name}은(는) 누락 복용을 특히 주의해야 하는 약인가요?" },
  "{name}出现这些不良反应时该怎么处理？": { en: "What should I do if {name} causes these side effects?", ko: "{name}로 이런 부작용이 생기면 어떻게 해야 하나요?" },
  "{name}哪些不良反应需要马上联系医生？": { en: "Which side effects of {name} need a doctor right away?", ko: "{name}의 어떤 부작용은 바로 의사에게 연락해야 하나요?" },
  "出现这些不良反应时该怎么处理？": { en: "What should I do about these side effects?", ko: "이런 부작용이 생기면 어떻게 해야 하나요?" },
  "哪些不良反应需要马上联系医生？": { en: "Which side effects need a doctor right away?", ko: "어떤 부작용은 바로 의사에게 연락해야 하나요?" },
  "{name}每天{count}次分别在什么时间吃？": { en: "At what times should I take {name} for each of the {count} daily doses?", ko: "{name}을(를) 하루 {count}회 중 언제 먹어야 하나요?" },
  "{name}每天固定几点吃比较合适？": { en: "What time of day is best for {name}?", ko: "{name}은(는) 매일 몇 시에 먹는 것이 좋나요?" },
  "{name}需要长期吃吗？": { en: "Do I need to take {name} long term?", ko: "{name}은(는) 장기간 복용해야 하나요?" },
  "如果药盒说明书和档案剂量不一样，以哪个为准？": { en: "If the package leaflet and my saved dose differ, which should I follow?", ko: "약 상자 설명서와 기록된 용량이 다르면 어느 쪽을 따라야 하나요?" },
  "如果药盒说明书和医生交代的剂量不一样，以哪个为准？": { en: "If the leaflet and my doctor's dose differ, which should I follow?", ko: "설명서와 의사가 알려준 용량이 다르면 어느 쪽을 따라야 하나요?" },
  "{name}可以掰开或嚼碎吗？": { en: "Can {name} be split or chewed?", ko: "{name}을(를) 쪼개거나 씹어 먹어도 되나요?" },
  "怎么修改档案里的用药信息？": { en: "How can I update the medicine information in my profile?", ko: "기록된 복약 정보는 어떻게 수정하나요?" },
  "{name}出现{symptom}时该怎么办？": { en: "What should I do if {name} causes {symptom}?", ko: "{name} 때문에 {symptom}이(가) 생기면 어떻게 해야 하나요?" },
  "{name}和{other}一起吃要注意什么？": { en: "What should I watch for when taking {name} with {other}?", ko: "{name}과(와) {other}을(를) 함께 먹을 때 무엇을 주의해야 하나요?" },
  "{name}和其他药需要间隔多久吃？": { en: "How long should I wait between {name} and other medicines?", ko: "{name}과(와) 다른 약은 얼마나 간격을 두고 먹어야 하나요?" },
  "当前浏览器不支持语音唤醒": { en: "This browser does not support voice wake", ko: "이 브라우저는 음성 깨우기를 지원하지 않습니다" },
  "正在等待“小智小智”": {
    en: "Waiting for “Xiaozhi, Xiaozhi”",
    ko: "“샤오즈샤오즈” 대기 중"
  },
  "正在重新监听": { en: "Restarting listening", ko: "다시 듣는 중" },
  "开启后说出唤醒词进入连续问药": { en: "Turn on, then say the wake phrase for continuous medication questions", ko: "켜고 깨우기 문구를 말하면 연속 복약 문의로 들어갑니다" },
  "小智小智语音唤醒": {
    en: "Voice wake with Xiaozhi, Xiaozhi",
    ko: "샤오즈샤오즈 음성 깨우기"
  },
  "没有找到可用的麦克风，无法监听语音唤醒。": { en: "No usable microphone was found for voice wake.", ko: "음성 깨우기에 사용할 마이크를 찾지 못했습니다." },
  "麦克风权限未开启，无法监听“小智小智”。": {
    en: "Microphone permission is off, so “Xiaozhi, Xiaozhi” cannot be monitored.",
    ko: "마이크 권한이 꺼져 있어 “샤오즈샤오즈”를 들을 수 없습니다."
  },
  "语音唤醒暂时中断，正在重新监听。": { en: "Voice wake was interrupted and is restarting.", ko: "음성 깨우기가 잠시 중단되어 다시 듣고 있습니다." },
  "连续语音对话": { en: "Continuous Voice Chat", ko: "연속 음성 대화" },
  "结束连续对话": { en: "End Continuous Chat", ko: "연속 대화 종료" },
  "当前浏览器不支持连续语音输入，请改用文字输入。": { en: "This browser does not support continuous voice input. Use text instead.", ko: "이 브라우저는 연속 음성 입력을 지원하지 않습니다. 문자를 사용하세요." },
  "连续语音对话已开启，请直接说话；停顿约 3 秒后会自动发送。": { en: "Continuous voice chat is on. Speak directly; after about 3 seconds of silence it sends automatically.", ko: "연속 음성 대화가 켜졌습니다. 바로 말하세요. 약 3초 멈추면 자동 전송됩니다." },
  "正在识别刚才的话，请稍候…": { en: "Recognizing what you just said…", ko: "방금 말씀을 인식하는 중…" },
  "正在聆听，说完停顿约 3 秒会自动发送。": { en: "Listening. Pause for about 3 seconds after speaking to send.", ko: "듣는 중입니다. 말한 뒤 약 3초 멈추면 전송됩니다." },
  "连续语音对话已开启，回答朗读结束后会自动继续聆听。": { en: "Continuous voice chat is on. Listening resumes after the answer finishes reading.", ko: "연속 음성 대화가 켜져 있습니다. 답변 낭독이 끝나면 다시 듣습니다." },
  "肾功能异常：当前用药需要重新核对": { en: "Kidney function is abnormal: review current medicines", ko: "신장 기능 이상: 현재 복용약을 다시 확인해야 합니다" },
  "最新健康资料显示肾功能{status}，部分药物可能需要减量或避免使用。": { en: "The latest health data shows {status} kidney function. Some medicines may need a lower dose or should be avoided.", ko: "최신 건강 정보상 신장 기능은 {status}입니다. 일부 약은 감량하거나 피해야 할 수 있습니다." },
  "透析中": { en: "on dialysis", ko: "투석 중" },
  "请携当前全部药物让医生或药师结合最新检查结果核对，不要自行改量、停药或加药。": { en: "Bring all current medicines to a doctor or pharmacist for review against the latest test results; do not change, stop, or add medicines on your own.", ko: "현재 복용 중인 모든 약을 가지고 의사나 약사에게 최신 검사 결과와 함께 확인받고, 임의로 용량을 바꾸거나 중단·추가하지 마세요." },
  "肝功能异常：部分药物代谢会受影响": { en: "Liver function is abnormal: some medicines are metabolized differently", ko: "간 기능 이상: 일부 약의 대사가 달라질 수 있습니다" },
  "最新健康资料显示肝功能异常，当前用药需要重新核对代谢和剂量风险。": { en: "The latest health data shows abnormal liver function; current medicines need a new check for metabolism and dose risk.", ko: "최신 건강 정보상 간 기능이 이상하므로 현재 약의 대사와 용량 위험을 다시 확인해야 합니다." },
  "请让医生或药师核对当前药物和肝功能结果，先不要自行加量或停药。": { en: "Ask a doctor or pharmacist to review current medicines with the liver results; do not increase the dose or stop medicine on your own.", ko: "현재 약과 간 기능 결과를 의사나 약사에게 확인받고, 임의로 증량하거나 중단하지 마세요." },
  "有吞咽困难：口服药剂型需要核对": { en: "Difficulty swallowing: review oral dosage forms", ko: "삼킴 곤란: 경구 약제의 제형을 확인해야 합니다" },
  "当前正在使用片剂、胶囊或颗粒剂，吞咽困难时可能需要调整剂型。": { en: "Current medicines include tablets, capsules, or granules; swallowing difficulty may require a different dosage form.", ko: "현재 정제·캡슐·과립제를 사용 중이며, 삼킴 곤란 시 다른 제형이 필요할 수 있습니다." },
  "不要自行掰开、压碎或嚼碎缓释片、控释片和肠溶片，请先让医生或药师确认合适剂型。": { en: "Do not split, crush, or chew sustained-, controlled-release, or enteric-coated tablets yourself; ask a doctor or pharmacist about a suitable form.", ko: "서방정·조절방출정·장용정을 임의로 쪼개거나 으깨거나 씹지 말고 의사나 약사에게 적합한 제형을 확인하세요." },
  "有饮酒习惯：需要核对药物与酒精风险": { en: "Alcohol use: check medicine-alcohol risks", ko: "음주 습관: 약과 알코올의 위험을 확인해야 합니다" },
  "最新健康资料显示{alcohol}，当前正在使用{count}种药物。": { en: "The latest health data shows {alcohol}; you currently use {count} medicines.", ko: "최신 건강 정보상 {alcohol}이며 현재 {count}종의 약을 복용 중입니다." },
  "经常饮酒": { en: "regular alcohol use", ko: "잦은 음주" },
  "服药期间尽量不饮酒，尤其使用头孢、镇静催眠药、降糖药或抗凝药时，请先让医生或药师核对。": { en: "Avoid alcohol while taking medicines, especially cephalosporins, sedatives, glucose-lowering medicines, or anticoagulants; confirm with a doctor or pharmacist.", ko: "약 복용 중에는 음주를 피하고, 특히 세팔로스포린·진정제·혈당강하제·항응고제를 쓸 때는 의사나 약사에게 확인하세요." }
});

Object.assign(translations, {
  "没听清，请再说一次。": { en: "I did not hear clearly. Please say it again.", ko: "잘 듣지 못했습니다. 다시 말씀해 주세요." },
  "没有识别到说话内容，请再说一次。": { en: "No speech was recognized. Please say it again.", ko: "말소리를 인식하지 못했습니다. 다시 말씀해 주세요." },
  "我在。请先选身份：老人、家属或管理员。": { en: "I am here. First choose: older adult, family, or administrator.", ko: "여기 있어요. 먼저 어르신, 가족 또는 관리자를 선택하세요." },
  "请先选身份：老人、家属或管理员。": { en: "First choose: older adult, family, or administrator.", ko: "먼저 어르신, 가족 또는 관리자를 선택하세요." },
  "需要我帮您登录吗？请说“要”或“不用”。": { en: "Should I help you log in? Say “yes” or “no”.", ko: "로그인을 도와드릴까요? “네” 또는 “아니요”라고 말하세요." },
  "需要我帮您登录，还是帮您注册？请说“登录”或“注册”。": { en: "Should I help you log in or register? Say “log in” or “register”.", ko: "로그인과 회원가입 중 무엇을 도와드릴까요? “로그인” 또는 “가입”이라고 말하세요." },
  "有账号吗？请说“有”或“没有”。": { en: "Do you have an account? Say “yes” or “no”.", ko: "계정이 있으신가요? “있어요” 또는 “없어요”라고 말하세요." },
  "请自己输入账号和密码登录。": { en: "Enter your username and password to log in.", ko: "계정과 비밀번호를 직접 입력해 로그인하세요." },
  "好，请自己输入账号和密码。": { en: "Okay, enter your username and password yourself.", ko: "좋아요. 계정과 비밀번호를 직접 입력하세요." },
  "请自己填写账号并注册。": { en: "Enter your account details and register yourself.", ko: "계정 정보를 직접 입력해 가입하세요." },
  "请先告诉我您的姓名，比如王阿姨。": { en: "First tell me your name, for example, Wang.", ko: "먼저 이름을 말해 주세요. 예: 왕." },
  "请填写姓名或称呼，比如王阿姨。": { en: "Enter your name or form of address, for example, Wang.", ko: "이름이나 호칭을 입력하세요. 예: 왕." },
  "是“{name}”吗？": { en: "Is your name “{name}”?", ko: "이름이 “{name}”이(가) 맞나요?" },
  "是“{name}”吗？请说“对”或“不是”。": { en: "Is your name “{name}”? Say “yes” or “no”.", ko: "이름이 “{name}”이(가) 맞나요? “맞아요” 또는 “아니요”라고 하세요." },
  "请说姓名": { en: "Say Your Name", ko: "이름 말하기" },
  "确认姓名": { en: "Confirm Name", ko: "이름 확인" },
  "当前姓名": { en: "Current Name", ko: "현재 이름" },
  "当前姓名：{name}。": { en: "Current name: {name}.", ko: "현재 이름: {name}." },
  "请再说一次姓名。": { en: "Please say your name again.", ko: "이름을 다시 말해 주세요." },
  "密码不会显示，也不会读出。": { en: "The password is never shown or read aloud.", ko: "비밀번호는 표시하거나 읽지 않습니다." },
  "账号{account}已填好。请再填密码。": { en: "Account {account} is filled in. Now enter the password.", ko: "계정 {account}을(를) 입력했습니다. 이제 비밀번호를 입력하세요." },
  "已确认{name}，正在找账号，请稍等。": { en: "Confirmed {name}. Looking for the account.", ko: "{name} 확인 완료. 계정을 찾고 있습니다." },
  "找到账号{account}，正在登录。": { en: "Found account {account}. Logging in.", ko: "계정 {account}을(를) 찾았습니다. 로그인 중입니다." },
  "没找到账号，请核对姓名。": { en: "No account found. Check your name.", ko: "계정을 찾지 못했습니다. 이름을 확인하세요." },
  "登录没完成，请再试一次。": { en: "Login did not finish. Try again.", ko: "로그인이 완료되지 않았습니다. 다시 시도하세요." },
  "帮您找账号，回答会自动朗读": { en: "Finds your account and reads answers aloud", ko: "계정을 찾고 답변을 읽어드립니다" },
  "语音监听已关闭，可重新开启。": { en: "Voice listening is off and can be turned on again.", ko: "음성 듣기가 꺼져 있으며 다시 켤 수 있습니다." },
  "请填写资料。密码请自己在密码框输入。": { en: "Fill in the details. Enter the password yourself.", ko: "정보를 입력하세요. 비밀번호는 직접 입력하세요." },
  "请先填好账号和密码。密码不要说出来。": { en: "Fill in your username and password. Do not say the password aloud.", ko: "계정과 비밀번호를 입력하세요. 비밀번호를 말하지 마세요." },
  "请先填好账号和密码。密码请自行输入。": { en: "Fill in your username and password. Enter the password yourself.", ko: "계정과 비밀번호를 입력하세요. 비밀번호는 직접 입력하세요." },
  "密码不要在语音里说，请在密码框输入。": { en: "Do not say the password. Enter it in the password field.", ko: "비밀번호를 말하지 말고 입력란에 입력하세요." },
  "请填写剩余资料，密码请自己输入。": { en: "Fill in the remaining details and enter the password yourself.", ko: "나머지 정보를 입력하고 비밀번호를 직접 입력하세요." },
  "请说您要注册的账号，3 到 24 位。": { en: "Say the username you want to register, 3 to 24 characters.", ko: "가입할 계정을 3~24자로 말해 주세요." },
  "请说您要注册的账号，3 到 24 位。字母和数字请逐位读，例如 A、B、C、一、二、三。": { en: "Say the username you want to register, 3 to 24 characters. Read letters and numbers one by one, for example A, B, C, one, two, three.", ko: "가입할 계정을 3~24자로 말해 주세요. 영문자와 숫자는 A, B, C, 1, 2, 3처럼 하나씩 읽어 주세요." },
  "资料已填好。请说“确认执行”。": { en: "The details are filled in. Say “confirm execute”.", ko: "정보를 입력했습니다. “확인 실행”이라고 말해 주세요." },
  "这个家庭有{names}。确认加入吗？请说“对”或“不对”。": { en: "This family includes {names}. Join it? Say “yes” or “no”.", ko: "이 가족에는 {names}이(가) 있습니다. 가입할까요? “맞아요” 또는 “아니요”라고 하세요." },
  "暂时查不到家庭成员，请稍后再说连接码。": { en: "Family members cannot be checked right now. Say the code again later.", ko: "지금은 가족 정보를 확인할 수 없습니다. 잠시 후 연결 코드를 다시 말해 주세요." },
  "好的，已取消注册。": { en: "Registration cancelled.", ko: "회원가입을 취소했습니다." },
  "账号需为 3 到 24 位字母、数字或中文，请再说一次。": { en: "The username must be 3–24 characters. Say it again.", ko: "계정은 문자, 숫자 또는 중국어 3~24자여야 합니다. 다시 말해 주세요." },
  "请说密码，至少 6 位。": { en: "Say your password, at least 6 characters.", ko: "비밀번호를 6자 이상 말해 주세요." },
  "请说密码，至少 6 位。字母和数字请逐位读，大小写请说清楚。": { en: "Say your password, at least 6 characters. Read letters and numbers one by one and state uppercase or lowercase clearly.", ko: "비밀번호를 6자 이상 말해 주세요. 영문자와 숫자는 하나씩 읽고 대소문자를 분명히 말해 주세요." },
  "密码至少 6 位，请再说一次。": { en: "The password must have at least 6 characters. Say it again.", ko: "비밀번호는 6자 이상이어야 합니다. 다시 말해 주세요." },
  "请再说一次密码。": { en: "Say the password again.", ko: "비밀번호를 다시 말해 주세요." },
  "两次密码不一致，请重新说密码。": { en: "The passwords do not match. Say the password again.", ko: "비밀번호가 일치하지 않습니다. 다시 말해 주세요." },
  "请说家庭连接码，6 到 8 位字母或数字。": { en: "Say the family code: 6–8 letters or numbers.", ko: "가족 연결 코드를 6~8자 영문 또는 숫자로 말해 주세요." },
  "请说家庭连接码，6 到 8 位字母或数字，请逐位读。": { en: "Say the family code: 6–8 letters or numbers, one character at a time.", ko: "가족 연결 코드를 6~8자의 영문자 또는 숫자로 하나씩 말해 주세요." },
  "家庭连接码需要 6 到 8 位字母或数字。": { en: "The family code needs 6–8 letters or numbers.", ko: "가족 코드는 영문 또는 숫자 6~8자여야 합니다." },
  "请重新说家庭连接码。": { en: "Say the family code again.", ko: "가족 연결 코드를 다시 말해 주세요." },
  "请说“对”确认加入，或说“不对”。": { en: "Say “yes” to join, or “no”.", ko: "가입하려면 “맞아요”, 아니면 “아니요”라고 하세요." },
  "帮您注册": { en: "Help You Register", ko: "회원가입 도움" },
  "请按小智提示逐项回答": { en: "Answer each prompt from Xiaozhi", ko: "샤오즈의 안내에 따라 하나씩 답하세요" },
  "待填写": { en: "Not entered", ko: "미입력" },
  "已填写，隐藏显示": { en: "Entered and hidden", ko: "입력됨, 숨김" },
  "拍病例或检查单识别": { en: "Scan Medical Record or Report", ko: "진료 기록 또는 검사지 촬영 인식" },
  "可以拍摄病历、出院小结或检查单，自动填写姓名、年龄、疾病和过敏等信息。": { en: "Photograph a medical record, discharge summary, or test report to fill in name, age, conditions, allergies, and other information.", ko: "병력, 퇴원 요약 또는 검사지를 촬영하면 이름, 나이, 질환, 알레르기 정보를 자동 입력합니다." },
  "拍照识别": { en: "Recognize by Photo", ko: "사진으로 인식" },
  "正在识别病例": { en: "Recognizing Medical Record", ko: "진료 기록 인식 중" },
  "病例摘要或其他健康资料（可选）": { en: "Medical Summary or Other Health Information (Optional)", ko: "진료 요약 또는 기타 건강 정보(선택)" },
  "收起更多健康资料": { en: "Hide More Health Information", ko: "추가 건강 정보 접기" },
  "填写更多健康资料（可不填）": { en: "Enter More Health Information (Optional)", ko: "추가 건강 정보 입력(선택)" },
  "当前家庭连接码：{code}。不同老人使用各自独立的用药档案，不会复制或混合药物、风险、对话与过敏信息。": {
    en: "Household code: {code}. Each older adult has an independent medication record; medicines, risks, conversations, and allergies are never copied or mixed between them.",
    ko: "가족 연결 코드: {code}. 각 어르신은 독립된 복약 기록을 사용하며 약, 위험, 대화, 알레르기 정보는 서로 복사되거나 섞이지 않습니다."
  },
  "独立老人健康档案": {
    en: "Independent elder health record",
    ko: "독립 어르신 건강 기록"
  },
  "新账号将加入当前家庭 {code}，可查看已授权老人摘要。": {
    en: "The new account will join household {code} and can view authorized elder summaries.",
    ko: "새 계정은 가족 {code}에 가입하고 승인된 어르신 요약을 볼 수 있습니다."
  },
  "新老人将加入当前家庭 {code}，并建立独立健康档案。": {
    en: "The new elder will join household {code} with an independent health record.",
    ko: "새 어르신은 가족 {code}에 가입하며 독립된 건강 기록을 갖게 됩니다."
  },
  "家属账号加入后自动关联当前家庭，并同步所有已授权老人的摘要。": {
    en: "A family account joins this household automatically and syncs every authorized elder summary.",
    ko: "가족 계정은 이 가족에 자동 연결되며 승인된 모든 어르신 요약을 동기화합니다."
  },
  "系统会自动分配独立的老人档案键；其他老人无法查看这份健康数据。": {
    en: "The system assigns an independent elder record key, so other elders cannot view this health data.",
    ko: "시스템이 독립된 어르신 기록 키를 자동 배정하므로 다른 어르신은 이 건강 데이터를 볼 수 없습니다."
  },
  "家庭连接码只用于关联已授权的老人与家属。需要增加老人或家属账号时，请使用“家庭账号”管理；每位老人都有独立健康档案。": {
    en: "The household code only links authorized elders and family members. Add more accounts through Family Accounts; each elder has an independent health record.",
    ko: "가족 연결 코드는 승인된 어르신과 가족을 연결하는 용도입니다. 계정 추가는 가족 계정에서 하며 각 어르신은 독립된 건강 기록을 갖습니다."
  },
  "加入后只查看已授权老人摘要，可在家庭账号中查看多位老人。": {
    en: "After joining, you can view authorized elder summaries and multiple older adults in Family Accounts.",
    ko: "가입 후에는 승인된 어르신 요약을 보고 가족 계정에서 여러 어르신을 확인할 수 있습니다."
  },
  "输入已有连接码会加入该家庭并建立独立健康档案；输入新连接码会创建新家庭。": {
    en: "An existing code joins that household with an independent health record; a new code creates a new household.",
    ko: "기존 코드는 독립된 건강 기록으로 해당 가족에 가입하고 새 코드는 새 가족을 만듭니다."
  },
  "年龄待补充": {
    en: "Age not added",
    ko: "나이 미입력"
  },
  "尚未同步健康档案": {
    en: "Health record not synced",
    ko: "건강 기록 미동기화"
  },
  "{age} 岁": {
    en: "{age} years old",
    ko: "{age}세"
  },
  "过敏：{items}": {
    en: "Allergies: {items}",
    ko: "알레르기: {items}"
  },
  "暂无已知过敏记录": {
    en: "No known allergies",
    ko: "알려진 알레르기 없음"
  },
  "等待风险摘要同步": {
    en: "Waiting for risk summary sync",
    ko: "위험 요약 동기화 대기 중"
  },
  "{count} 项风险需关注": {
    en: "{count} risks need attention",
    ko: "주의가 필요한 위험 {count}건"
  },
  "{count} 项风险需关注：{title}": {
    en: "{count} risks need attention: {title}",
    ko: "주의가 필요한 위험 {count}건: {title}"
  },
  "需查看详情": {
    en: "View details",
    ko: "세부 정보 보기"
  },
  "暂无待处理风险": {
    en: "No pending risks",
    ko: "대기 중인 위험 없음"
  }
});

Object.assign(translations, {
  "刚才记录为“{label}”。": {
    en: "Just recorded as “{label}”.",
    ko: "방금 ‘{label}’(으)로 기록했습니다."
  },
  "已经带您到不舒服记录区域。请选择现在的感觉，也可以补充说明。": {
    en: "I have taken you to Discomfort Recording. Choose how you feel now, and you can add a note.",
    ko: "불편 기록 영역으로 이동했습니다. 지금 느끼는 증상을 선택하거나 설명을 덧붙여 주세요."
  },
  "先显示最近 {count} 条消息": {
    en: "Showing the latest {count} messages",
    ko: "최근 메시지 {count}개를 표시합니다"
  },
  "正在显示全部 {count} 条消息": {
    en: "Showing all {count} messages",
    ko: "전체 메시지 {count}개를 표시합니다"
  },
  "展开更早的 {count} 条": {
    en: "Show {count} older messages",
    ko: "이전 메시지 {count}개 더 보기"
  },
  "收起，只看最近 {count} 条": {
    en: "Collapse and show the latest {count}",
    ko: "접고 최근 {count}개만 보기"
  },
  "指定家属": {
    en: "Selected family member",
    ko: "지정한 가족"
  },
  "全体家属": {
    en: "All family members",
    ko: "전체 가족"
  },
  "正在打开拨打{name}的电话拨号界面。若没有打开，请手动拨打 {number}。": {
    en: "Opening the phone dialer for {name}. If it does not open, dial {number} manually.",
    ko: "{name}에게 전화를 걸 화면을 여는 중입니다. 열리지 않으면 {number}으로 직접 전화하세요."
  },
  "好的，已切换为快速回答。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先给简短结论。": {
    en: "Done. Quick Answer is on. It is under Answer Style in the Smart Medicine menu at the lower right of the input box; future answers will start with a short conclusion.",
    ko: "완료했습니다. 빠른 답변으로 바꿨습니다. 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴의 ‘답변 방식’에 있으며, 앞으로 짧은 결론을 먼저 알려드립니다."
  },
  "好的，已切换为详细解释。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会说明原因、管理和求助条件。": {
    en: "Done. Detailed Explanation is on. It is under Answer Style in the Smart Medicine menu at the lower right of the input box; future answers will explain causes, management and when to seek help.",
    ko: "완료했습니다. 상세 설명으로 바꿨습니다. 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴의 ‘답변 방식’에 있으며, 앞으로 원인·관리·도움을 받아야 할 조건을 설명합니다."
  },
  "好的，已切换为安全问药。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先说明风险边界和立即行动。": {
    en: "Done. Safety Answer is on. It is under Answer Style in the Smart Medicine menu at the lower right of the input box; future answers will first explain risk limits and immediate actions.",
    ko: "완료했습니다. 안전 상담으로 바꿨습니다. 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴의 ‘답변 방식’에 있으며, 앞으로 위험 경계와 즉시 해야 할 일을 먼저 설명합니다."
  },
  "好的，已切换到药品百科。它在输入框右下方“智能问药”菜单里，接下来输入药名、成分或想了解的问题即可。": {
    en: "Done. Switched to Medicine Catalog. It is in the Smart Medicine menu at the lower right of the input box; next, enter a medicine name, ingredient or question.",
    ko: "완료했습니다. 약 백과로 전환했습니다. 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴에 있으며, 다음으로 약 이름·성분·궁금한 내용을 입력하세요."
  },
  "好的，已切换到识中药材。它在输入框右下方“智能问药”菜单里，接下来输入药材名或别名；要拍药材，就点输入框旁边的相机。": {
    en: "Done. Switched to Identify Herbs. It is in the Smart Medicine menu at the lower right of the input box; enter a herb name or alias, or tap the camera beside the input box to photograph it.",
    ko: "완료했습니다. 중약재 식별로 전환했습니다. 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴에 있으며, 약재 이름이나 별칭을 입력하거나 입력란 옆 카메라를 눌러 촬영하세요."
  },
  "好的，已切回智能问药。它在输入框右下方“智能问药”菜单里，适合核对用药安全和同服风险。": {
    en: "Done. Switched back to Smart Medicine. It is in the menu at the lower right of the input box and is suited to medication safety and interaction checks.",
    ko: "완료했습니다. 스마트 약 문의로 돌아왔습니다. 입력란 오른쪽 아래 메뉴에 있으며 복약 안전과 병용 위험 확인에 적합합니다."
  },
  "您想把回答方式切换为快速回答。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先给简短结论。确认后才会切换，可以吗？": {
    en: "Would you like to switch Answer Style to Quick Answer? It is under Answer Style in the Smart Medicine menu at the lower right of the input box, and future answers will start with a short conclusion. I will switch only after you confirm.",
    ko: "답변 방식을 빠른 답변으로 바꿀까요? 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴의 ‘답변 방식’에 있으며, 앞으로 짧은 결론을 먼저 알려드립니다. 확인한 뒤에만 전환합니다."
  },
  "您想把回答方式切换为详细解释。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会说明原因、管理和求助条件。确认后才会切换，可以吗？": {
    en: "Would you like to switch Answer Style to Detailed Explanation? It is under Answer Style in the Smart Medicine menu at the lower right of the input box, and future answers will explain causes, management and when to seek help. I will switch only after you confirm.",
    ko: "답변 방식을 상세 설명으로 바꿀까요? 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴의 ‘답변 방식’에 있으며, 앞으로 원인·관리·도움을 받아야 할 조건을 설명합니다. 확인한 뒤에만 전환합니다."
  },
  "您想把回答方式切换为安全问药。它在输入框右下方“智能问药”菜单的“回答方式”里，之后会先说明风险边界和立即行动。确认后才会切换，可以吗？": {
    en: "Would you like to switch Answer Style to Safety Answer? It is under Answer Style in the Smart Medicine menu at the lower right of the input box, and future answers will first explain risk limits and immediate actions. I will switch only after you confirm.",
    ko: "답변 방식을 안전 상담으로 바꿀까요? 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴의 ‘답변 방식’에 있으며, 앞으로 위험 경계와 즉시 해야 할 일을 먼저 설명합니다. 확인한 뒤에만 전환합니다."
  },
  "您想切换到药品百科。它在输入框右下方“智能问药”菜单里，用来查询药名、成分、用法、禁忌和相互作用。确认后才会切换，可以吗？": {
    en: "Would you like to switch to Medicine Catalog? It is in the Smart Medicine menu at the lower right of the input box and looks up medicine names, ingredients, dosage, contraindications and interactions. I will switch only after you confirm.",
    ko: "약 백과로 바꿀까요? 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴에 있으며 약 이름·성분·용법·금기·상호작용을 찾습니다. 확인한 뒤에만 전환합니다."
  },
  "您想切换到识中药材。它在输入框右下方“智能问药”菜单里，用来输入药材名或别名查询；要拍药材，就点输入框旁边的相机。确认后才会切换，可以吗？": {
    en: "Would you like to switch to Identify Herbs? It is in the Smart Medicine menu at the lower right of the input box and looks up herb names or aliases; tap the camera beside the input box to identify a photo. I will switch only after you confirm.",
    ko: "중약재 식별로 바꿀까요? 입력란 오른쪽 아래 ‘스마트 약 문의’ 메뉴에 있으며 약재 이름이나 별칭을 찾습니다. 사진으로 찾으려면 입력란 옆 카메라를 누르세요. 확인한 뒤에만 전환합니다."
  },
  "您想切回智能问药。它在输入框右下方“智能问药”菜单里，用来核对用药安全和同服风险。确认后才会切换，可以吗？": {
    en: "Would you like to switch back to Smart Medicine? It is in the menu at the lower right of the input box and checks medication safety and interactions. I will switch only after you confirm.",
    ko: "스마트 약 문의로 돌아갈까요? 입력란 오른쪽 아래 메뉴에 있으며 복약 안전과 병용 위험을 확인합니다. 확인한 뒤에만 전환합니다."
  },
  "用安全问药回答": {
    en: "Answer with Safety Answer",
    ko: "안전 상담으로 답변"
  },
  "换成快速回答": {
    en: "Switch to Quick Answer",
    ko: "빠른 답변으로 바꾸기"
  },
  "用详细解释回答": {
    en: "Answer with Detailed Explanation",
    ko: "상세 설명으로 답변"
  },
  "切换到药品百科技能": {
    en: "Switch to the Medicine Catalog skill",
    ko: "약 백과 기능으로 전환"
  },
  "用识中药材模式回答": {
    en: "Answer in Identify Herbs mode",
    ko: "중약재 식별 모드로 답변"
  },
  "切换为智能问药模式": {
    en: "Switch to Smart Medicine mode",
    ko: "스마트 약 문의 모드로 전환"
  },
  "重新发送求助摘要": {
    en: "Resend Help Summary",
    ko: "도움 요약 다시 보내기"
  },
  "我接着刚才关于“{question}”的问题。": {
    en: "I am continuing from your previous question: “{question}”.",
    ko: "방금 질문하신 “{question}”에 이어서 설명하겠습니다."
  },
  "好的，已按{mode}重新说明，并接着刚才关于“{question}”的问题回答。": {
    en: "Done. I switched to {mode} and am answering your previous question again: “{question}”.",
    ko: "완료했습니다. {mode}(으)로 바꾸어 방금 질문하신 “{question}”에 이어 다시 설명하겠습니다."
  },
  "好的，要给{recipient}发消息。请直接说出消息内容，我会先复述并请您确认。": {
    en: "Okay, I will send a message to {recipient}. Please tell me the message now; I will repeat it and ask for your confirmation first.",
    ko: "좋아요. {recipient}에게 보낼 메시지입니다. 보낼 내용을 바로 말씀해 주세요. 다시 읽어 확인을 받은 뒤 보내겠습니다."
  },
  "好的，不发了，保持原来的设置。": {
    en: "Okay, I will not send it and will leave the original settings unchanged.",
    ko: "알겠습니다. 보내지 않고 원래 설정을 그대로 두겠습니다."
  },
  "好的，请直接说出您真正要发给{recipient}的内容。": {
    en: "Okay. Please tell me what you really want to send to {recipient}.",
    ko: "알겠습니다. {recipient}에게 실제로 전할 내용을 바로 말씀해 주세요."
  },
  "好的，这条内容不发送。请重新告诉我您真正要发给{recipient}的内容。": {
    en: "Okay, this message will not be sent. Please tell me again what you really want to send to {recipient}.",
    ko: "알겠습니다. 이 내용은 보내지 않겠습니다. {recipient}에게 실제로 전할 내용을 다시 말씀해 주세요."
  },
  "我下午去复诊": {
    en: "I am going to a follow-up visit this afternoon",
    ko: "오늘 오후에 재진하러 갑니다"
  },
  "请尽快给我回个电话": {
    en: "Please call me back as soon as possible",
    ko: "가능한 한 빨리 전화해 주세요"
  },
  "打开健康资料": {
    en: "Open Health Profile",
    ko: "건강 정보 열기"
  }
});

for (const [source, entry] of domainTranslations) {
  translations[source] = entry;
}

for (const [source, entry] of healthTermTranslations) {
  translations[source] = entry;
}

let activeLocale: AppLocale = "zh-CN";
let activeDialect: ChineseDialect = "mandarin";
let activeCustomDialectName = "";
let activeLearnedDialectName = "";
let translationObserver: MutationObserver | undefined;

const TRANSLATED_ATTRIBUTES = [
  "placeholder",
  "title",
  "aria-label",
  "alt"
];

function translatedValue(source: string): string | null {
  if (activeLocale === "zh-CN") return null;
  const trimmed = source.trim();
  const entry =
    translations[trimmed] ||
    translations[trimmed.replace(/\s+/g, " ")];
  const leading = source.match(/^\s*/)?.[0] || "";
  const trailing = source.match(/\s*$/)?.[0] || "";
  const translated = entry
    ? activeLocale === "en-US"
      ? entry.en
      : entry.ko
    : translateNameNodeSync(trimmed, activeLocale);
  if (!translated) return null;
  return `${leading}${translated}${trailing}`;
}

function translateElementAttributes(element: Element) {
  for (const attribute of TRANSLATED_ATTRIBUTES) {
    const source = element.getAttribute(attribute);
    if (!source) continue;
    const translated = translatedValue(source);
    if (translated && translated !== source) {
      element.setAttribute(attribute, translated);
    }
  }
}

export function refreshDomTranslations(root: ParentNode = document.body) {
  if (activeLocale === "zh-CN" || typeof document === "undefined") return;
  const walker = document.createTreeWalker(
    root as Node,
    NodeFilter.SHOW_TEXT
  );
  let textNode = walker.nextNode() as Text | null;
  while (textNode) {
    const parentTag = textNode.parentElement?.tagName;
    if (
      parentTag !== "SCRIPT" &&
      parentTag !== "STYLE" &&
      parentTag !== "TEXTAREA"
    ) {
      const translated = translatedValue(textNode.nodeValue || "");
      if (translated && translated !== textNode.nodeValue) {
        textNode.nodeValue = translated;
      }
    }
    textNode = walker.nextNode() as Text | null;
  }
  if (root instanceof Element) translateElementAttributes(root);
  root.querySelectorAll?.("*").forEach(translateElementAttributes);
}

export function startDomTranslationObserver() {
  if (
    translationObserver ||
    typeof document === "undefined" ||
    typeof MutationObserver === "undefined"
  ) {
    return;
  }
  refreshDomTranslations();
  translationObserver = new MutationObserver((mutations) => {
    if (activeLocale === "zh-CN") return;
    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        const parent = mutation.target.parentElement;
        if (parent) {
          const translated = translatedValue(
            mutation.target.nodeValue || ""
          );
          if (
            translated &&
            translated !== mutation.target.nodeValue
          ) {
            mutation.target.nodeValue = translated;
          }
        }
      } else if (mutation.type === "attributes") {
        if (
          mutation.target instanceof Element &&
          mutation.attributeName
        ) {
          const source = mutation.target.getAttribute(
            mutation.attributeName
          );
          if (!source) continue;
          const translated = translatedValue(source);
          if (translated && translated !== source) {
            mutation.target.setAttribute(
              mutation.attributeName,
              translated
            );
          }
        }
      } else {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const translated = translatedValue(node.nodeValue || "");
            if (translated) node.nodeValue = translated;
          } else if (node instanceof Element) {
            refreshDomTranslations(node);
          }
        });
      }
    }
  });
  translationObserver.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: TRANSLATED_ATTRIBUTES
  });
}

export function isAppLocale(value: unknown): value is AppLocale {
  return value === "zh-CN" || value === "en-US" || value === "ko-KR";
}

export function isChineseDialect(value: unknown): value is ChineseDialect {
  return CHINESE_DIALECTS.some((dialect) => dialect.id === value);
}

export function configureLanguage(
  locale: AppLocale,
  dialect: ChineseDialect,
  customDialectName = "",
  learnedDialectName = ""
) {
  activeLocale = locale;
  activeDialect = locale === "zh-CN" ? dialect : "mandarin";
  activeCustomDialectName = customDialectName.trim().slice(0, 24);
  activeLearnedDialectName = learnedDialectName.trim().slice(0, 24);
}

export function translateStaticText(
  source: string,
  locale: AppLocale = activeLocale,
  values?: Record<string, string | number>
): string {
  const applyValues = (text: string) => {
    let output = text;
    if (values) {
      for (const [key, value] of Object.entries(values)) {
        output = output.replaceAll(`{${key}}`, String(value));
      }
    }
    return output;
  };
  if (locale === "zh-CN") return applyValues(source);
  const trimmed = source.trim();
  const entry =
    translations[trimmed] ||
    translations[trimmed.replace(/\s+/g, " ")];
  if (!entry) return applyValues(source);
  const translated = locale === "en-US" ? entry.en : entry.ko;
  const leading = source.match(/^\s*/)?.[0] || "";
  const trailing = source.match(/\s*$/)?.[0] || "";
  return applyValues(`${leading}${translated}${trailing}`);
}

export function getAppLocale(): AppLocale {
  return activeLocale;
}

export function getChineseDialect(): ChineseDialect {
  return activeDialect;
}

export function isNonChineseLocale(): boolean {
  return activeLocale !== "zh-CN";
}

export function listSeparator(): string {
  return listSeparatorFor(activeLocale);
}

export function listSeparatorFor(
  locale: AppLocale = activeLocale
): string {
  return locale === "zh-CN" ? "、" : ", ";
}

export function tr(
  source: string,
  values?: Record<string, string | number>
): string {
  let output = source;
  if (activeLocale !== "zh-CN") {
    const entry = translations[source];
    output =
      (activeLocale === "en-US" ? entry?.en : entry?.ko) ||
      source;
  }
  if (values) {
    for (const [key, value] of Object.entries(values)) {
      output = output.replaceAll(`{${key}}`, String(value));
    }
  }
  return output;
}

export function translateDynamicText(source: string): string {
  if (activeLocale === "zh-CN") return source;
  const direct = translatedValue(source);
  if (direct) return direct.trim();
  const text = source.trim();
  const localizeEmbeddedName = (value: string) =>
    localizeDrugNameFromDictionary(value, activeLocale) ||
    localizePersonNameFromDictionary(value, activeLocale) ||
    localizeMedicationValueFromDictionary(value, activeLocale) ||
    value;
  const roleTemplate = (role: string) => tr(role);
  let match = text.match(/^注册并登录(.+端)账号$/u);
  if (match) {
    return tr("注册并登录{role}账号", {
      role: roleTemplate(match[1])
    });
  }
  match = text.match(/^新增(老人档案|家属账号)：(.+)$/u);
  if (match) {
    return tr("新增{type}：{name}", {
      type: tr(match[1]),
      name: localizeEmbeddedName(match[2])
    });
  }
  match = text.match(/^登录(.+端)账号$/u);
  if (match) {
    return tr("登录{role}账号", {
      role: roleTemplate(match[1])
    });
  }
  match = text.match(/^切换为(.+)的(.+端)$/u);
  if (match) {
    return tr("切换为{name}的{role}", {
      name: localizeEmbeddedName(match[1]),
      role: tr(match[2])
    });
  }
  match = text.match(/^删除(老人|家属)账号：(.+)$/u);
  if (match) {
    return tr("删除{type}账号：{name}", {
      type: tr(match[1]),
      name: localizeEmbeddedName(match[2])
    });
  }
  match = text.match(/^切换正在查看的老人档案：(.+)$/u);
  if (match) {
    return tr("切换正在查看的老人档案：{code}", {
      code: match[1]
    });
  }
  match = text.match(/^注销账号并删除家庭 (.+)$/u);
  if (match) {
    return tr("注销账号并删除家庭 {code}", {
      code: match[1]
    });
  }
  match = text.match(/^恢复(.+端)登录身份$/u);
  if (match) {
    return tr("恢复{role}登录身份", {
      role: roleTemplate(match[1])
    });
  }
  match = text.match(/^新增药物并完成风险核查：(.+)$/u);
  if (match) {
    return tr("新增药物并完成风险核查：{name}", {
      name: localizeEmbeddedName(match[1])
    });
  }
  match = text.match(/^修改药物信息：(.+)$/u);
  if (match) {
    return tr("修改药物信息：{name}", {
      name: localizeEmbeddedName(match[1])
    });
  }
  match = text.match(/^删除药物：(.+)$/u);
  if (match) {
    return tr("删除药物：{name}", {
      name: localizeEmbeddedName(match[1])
    });
  }
  if (/^完成风险核查：/u.test(text)) {
    return tr("完成风险核查");
  }
  match = text.match(/^更新服药状态：(.+)$/u);
  if (match) {
    const statusLabels: Record<string, string> = {
      taken: "已服用",
      later: "稍后提醒",
      skipped: "没有服用",
      unsure: "不确定",
      pending: "尚未确认"
    };
    const statusLabel = statusLabels[match[1]] || match[1];
    return tr("更新服药状态：{status}", {
      status: tr(statusLabel)
    });
  }
  return source;
}

export function getSpeechLanguageTag(): string {
  if (activeLocale === "en-US") return "en-US";
  if (activeLocale === "ko-KR") return "ko-KR";
  return getActiveDialectDefinition().bcp47;
}

export function getBrowserSpeechLanguageTag(): string {
  if (activeLocale === "en-US") return "en-US";
  if (activeLocale === "ko-KR") return "ko-KR";
  if (activeDialect === "cantonese") return "zh-HK";
  if (activeDialect === "taiwan") return "zh-TW";
  return "zh-CN";
}

export function getSpeechRecognitionLanguageTag(): string {
  return getBrowserSpeechLanguageTag();
}

export function getSpeechScenarioLabel(): string {
  if (activeLocale === "en-US") return "English";
  if (activeLocale === "ko-KR") return "한국어";
  if (activeLearnedDialectName) return activeLearnedDialectName;
  return getActiveDialectDefinition().displayLabel;
}

export function languageScenarioInstruction(): string {
  if (activeLocale === "en-US") {
    return "Respond in clear, plain English.";
  }
  if (activeLocale === "ko-KR") {
    return "Respond in clear, plain Korean.";
  }
  const dialect = getSpeechScenarioLabel();
  return `请使用${dialect}的口语风格和自然表达回答，保持安全结论、剂量边界和数字不变。`;
}

export function languageScenarioPromptLabel(): string {
  if (activeLocale === "en-US") return "English";
  if (activeLocale === "ko-KR") return "Korean";
  const definition = getActiveDialectDefinition();
  if (
    definition.id === "custom" &&
    (activeLearnedDialectName || activeCustomDialectName)
  ) {
    return activeLearnedDialectName || activeCustomDialectName;
  }
  return definition.serverHint;
}

export function getDialectDefinition(
  id: ChineseDialect
): DialectDefinition {
  return (
    CHINESE_DIALECTS.find((dialect) => dialect.id === id) ||
    CHINESE_DIALECTS[0]
  );
}

export function getActiveDialectDefinition(): DialectDefinition & {
  displayLabel: string;
} {
  const definition = getDialectDefinition(activeDialect);
  const customName = activeCustomDialectName;
  const displayLabel =
    activeLearnedDialectName
      ? activeLearnedDialectName
      : definition.id === "custom" && customName
      ? customName
      : activeLocale === "en-US"
        ? definition.labelEn
        : activeLocale === "ko-KR"
          ? definition.labelKo
          : definition.labelZh;
  return {
    ...definition,
    keywords:
      definition.id === "custom" && customName
        ? [...definition.keywords, customName]
        : definition.keywords,
    serverHint:
      definition.id === "custom" && customName
        ? activeLearnedDialectName || customName
        : definition.serverHint,
    displayLabel
  };
}

export function getCustomDialectName(): string {
  return activeDialect === "custom" && activeLearnedDialectName
    ? activeLearnedDialectName
    : activeCustomDialectName;
}

export function dialectDisplayLabel(
  definition: DialectDefinition
): string {
  if (activeLocale === "en-US") return definition.labelEn;
  if (activeLocale === "ko-KR") return definition.labelKo;
  return definition.labelZh;
}
