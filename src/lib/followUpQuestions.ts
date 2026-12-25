import type { ChatMessage } from "../types";
import { findHerbsInText } from "../catalog/herbs";
import { translateStaticText, type AppLocale } from "./i18n";
import { localizeQueryForRuleAnalysis } from "./queryLanguage";
import type { VoiceMode } from "./speech";
import { isCasualNonMedicalQuery } from "./dailyConversation";

const VOICE_OPTIONS: Array<{
  mode: VoiceMode;
  label: string;
}> = [
  { mode: "warm", label: "温和女声" },
  { mode: "clear", label: "明亮女声" },
  { mode: "male", label: "清晰男声" },
  { mode: "calm", label: "沉稳男声" }
];

function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s，。！？、,.!?；;：:（）()]/g, "");
}

const CONTEXT_CONTROL_QUESTION =
  /^(?:确认|确定|确认执行|确认发送|取消|算了|不用|不用了|不是|不对|错了|重新说|修改内容|confirm|confirmexecute|finalconfirm|yes|ok|cancel|no|not|wrong|revise|edit|확인|최종확인|예|취소|아니|아니요|틀렸|다시)$/;

function medicationMentionedInText(
  medicationName: string,
  text: string
): boolean {
  const normalizedName = normalize(medicationName);
  const normalizedText = normalize(text);
  if (!normalizedName || !normalizedText) return false;
  if (normalizedText.includes(normalizedName)) return true;
  if (normalizedName.length < 4) return false;
  for (let index = 0; index <= normalizedName.length - 4; index += 1) {
    if (
      normalizedText.includes(
        normalizedName.slice(index, index + 4)
      )
    ) {
      return true;
    }
  }
  return false;
}

function compactMedicineName(value: string): string {
  return normalize(value).replace(
    /(片|胶囊|颗粒|口服液|肠溶片|缓释片|控释片|缓释胶囊|散|丸|注射剂|软膏|滴眼液)$/u,
    ""
  );
}

function sameMedicationName(left: string, right: string): boolean {
  const leftName = compactMedicineName(left);
  const rightName = compactMedicineName(right);
  if (!leftName || !rightName) return false;
  return (
    leftName === rightName ||
    (leftName.length >= 4 &&
      rightName.length >= 4 &&
      (leftName.includes(rightName) ||
        rightName.includes(leftName)))
  );
}

function isInteractionQuestion(value: string): boolean {
  return /冲突|相互作用|一起吃|合用|重复成分|重复用药|同服/.test(
    normalize(value)
  );
}

function isSpecificInteractionFollowUp(
  value: string
): boolean {
  return /一起吃要注意什么|间隔多久|需要错开多久/.test(
    normalize(value)
  );
}

function isSideEffectsOverviewQuestion(value: string): boolean {
  const text = normalize(value);
  return (
    /副作用|不良反应/.test(text) &&
    /有哪些|有什么|会不会有|常见|可能有哪些|会出现|大吗|严重吗|要紧吗/.test(
      text
    )
  );
}

function isDosageOverviewQuestion(value: string): boolean {
  const text = normalize(value);
  return (
    /怎么吃|怎么服用|怎么用药|吃多少|一次吃多少|每次(?:应该|需要)?吃多少|每天怎么吃|每次吃多少|吃几片|吃几粒|一天吃几次|每天吃几次|每日吃几次|(?:剂量|用量)(?:是多少|多少|多大|怎么|如何|要多少)/.test(
      text
    ) && !/饭前|饭后|空腹|随餐|睡前|什么时候吃|几点吃/.test(text)
  );
}

function isTimingQuestion(value: string): boolean {
  return /饭前|饭后|空腹|随餐|睡前|什么时候吃|几点吃|服药时间|用药时间/.test(
    normalize(value)
  );
}

function isMissedDoseQuestion(value: string): boolean {
  return /漏服|漏吃|忘了吃|忘记吃|忘了服药|忘记服药|补服/.test(
    normalize(value)
  );
}

const SIDE_EFFECT_TERMS = [
  "面部潮红",
  "踝部水肿",
  "下肢水肿",
  "水肿",
  "浮肿",
  "头痛",
  "头晕",
  "心慌",
  "心悸",
  "恶心",
  "呕吐",
  "腹泻",
  "便秘",
  "胃部不适",
  "胃痛",
  "腹痛",
  "干咳",
  "咳嗽",
  "皮疹",
  "瘙痒",
  "乏力",
  "失眠",
  "口干",
  "黑便",
  "出血",
  "肝损伤",
  "肾损伤",
  "低血压",
  "低血糖",
  "体重增加",
  "食欲不振",
  "味觉异常",
  "肌肉酸痛",
  "关节痛"
];

function parseDoseCount(value: string): number | undefined {
  if (/^\d+$/.test(value)) return Number(value);
  const digits: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9
  };
  if (value === "十") return 10;
  if (/^十[一二三四五六七八九]$/.test(value)) {
    return 10 + digits[value[1]];
  }
  if (/^[一二三四五六七八九]十$/.test(value)) {
    return digits[value[0]] * 10;
  }
  if (/^[一二三四五六七八九]十[一二三四五六七八九]$/.test(value)) {
    return digits[value[0]] * 10 + digits[value[2]];
  }
  return digits[value];
}

function extractDailyFrequency(
  text: string
): number | undefined {
  const match =
    text.match(
      /(?:每日|每天|一天|一日|每\s*日)\s*(?:服用|吃|用药|口服|使用)?\s*(\d+|[一二两三四五六七八九十]+)\s*次/u
    ) ||
    text.match(
      /(\d+|[一二两三四五六七八九十]+)\s*次\s*[/／]\s*(?:日|天)/u
    );
  if (!match) return undefined;
  return parseDoseCount(match[1]);
}

function hasExplicitSchedule(text: string): boolean {
  return /(?:[0-2]?\d[:：][0-5]\d|\d+\s*点|早上|早晨|上午|中午|下午|傍晚|晚上|睡前|临睡|晨起|早[、,，]?晚|每\s*\d+\s*小时)/.test(
    text
  );
}

function extractMentionedSideEffects(
  text: string
): string[] {
  const found: string[] = [];
  for (const term of SIDE_EFFECT_TERMS) {
    if (!text.includes(term)) continue;
    if (
      found.some((existing) => existing.includes(term))
    ) {
      continue;
    }
    found.push(term);
    if (found.length >= 2) break;
  }
  return found;
}

function extractDosageForm(name: string): string {
  return (
    name.match(
      /分散片|缓释片|控释片|肠溶片|泡腾片|咀嚼片|含片|滴丸|口服液|糖浆|混悬液|喷雾剂|乳膏|软膏|贴剂|注射剂|胶囊|颗粒/
    )?.[0] || ""
  );
}

function isCrushRelevantDosageForm(form: string): boolean {
  return /分散片|缓释片|控释片|肠溶片|泡腾片|咀嚼片/.test(
    form
  );
}

function mentionsDoseDiscrepancy(text: string): boolean {
  return (
    /说明书|药盒/.test(text) &&
    /不同|不一致|不一样|为准|特别调整/.test(text) &&
    /档案|医嘱|医生|说明书|药盒/.test(text)
  );
}

function otherMedicationsMentionedInAnswer(
  answer: string,
  activeMedicationNames: string[],
  targetMedication: string
): string[] {
  if (!targetMedication) return [];
  return activeMedicationNames
    .filter(
      (name) =>
        Boolean(name) &&
        !sameMedicationName(name, targetMedication) &&
        medicationMentionedInText(name, answer)
    )
    .slice(0, 2);
}

function mentionedMedicines(
  text: string,
  medicineNames: string[]
): string[] {
  return medicineNames.filter((name) =>
    medicationMentionedInText(name, text)
  );
}

function uniqueQuestions(
  questions: string[],
  history: ChatMessage[],
  options: {
    currentQuery?: string;
    medicineNames?: string[];
  } = {}
): string[] {
  const userHistory = history.filter(
    (message) => message.role === "user"
  );
  const asked = new Set(
    userHistory.map((message) =>
      normalize(message.voiceTranscript || message.content)
    )
  );
  const medicineNames = options.medicineNames || [];
  const currentQuery = options.currentQuery || "";
  const currentIsInteraction =
    isInteractionQuestion(currentQuery);
  const currentIsSideEffects =
    isSideEffectsOverviewQuestion(currentQuery);
  const currentIsDosage =
    isDosageOverviewQuestion(currentQuery);
  const currentIsTiming =
    isTimingQuestion(currentQuery);
  if (currentQuery.trim()) {
    asked.add(normalize(currentQuery));
  }
  const currentMedicines = mentionedMedicines(
    currentQuery,
    medicineNames
  );
  const historyQuestions = userHistory.map((message) => {
    const text = message.voiceTranscript || message.content;
    return {
      isInteraction: isInteractionQuestion(text),
      medicines: mentionedMedicines(text, medicineNames)
    };
  });
  const seen = new Set<string>();
  return questions
    .map((question) => question.trim())
    .filter((question) => {
      const key = normalize(question);
      const preserveContextControl =
        CONTEXT_CONTROL_QUESTION.test(key);
      if (
        !key ||
        seen.has(key) ||
        (asked.has(key) &&
          !preserveContextControl)
      ) {
        return false;
      }
      const isInteraction = isInteractionQuestion(question);
      if (
        (currentIsSideEffects &&
          isSideEffectsOverviewQuestion(question)) ||
        (currentIsDosage &&
          isDosageOverviewQuestion(question)) ||
        (currentIsTiming && isTimingQuestion(question))
      ) {
        return false;
      }
      const candidateMedicines = mentionedMedicines(
        question,
        medicineNames
      );
      if (
        isInteraction &&
        currentIsInteraction &&
        !isSpecificInteractionFollowUp(question)
      ) {
        const sameMedicine =
          currentMedicines.length === 0 ||
          candidateMedicines.some((candidate) =>
            currentMedicines.some((current) =>
              sameMedicationName(current, candidate)
            )
          );
        if (sameMedicine) return false;
      }
      if (
        isInteraction &&
        !isSpecificInteractionFollowUp(question) &&
        candidateMedicines.length &&
        historyQuestions.some(
          (askedQuestion) =>
            askedQuestion.isInteraction &&
            askedQuestion.medicines.some((prior) =>
              candidateMedicines.some((candidate) =>
                sameMedicationName(prior, candidate)
              )
            )
        )
      ) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .slice(0, 3);
}

function finalizeQuestions(
  questions: string[],
  history: ChatMessage[],
  fallback: string[],
  options: {
    currentQuery?: string;
    medicineNames?: string[];
  } = {}
): string[] {
  const unique = uniqueQuestions(questions, history, options);
  if (unique.length) return unique;
  return uniqueQuestions(fallback, [], options).slice(0, 3);
}

export function buildFollowUpQuestions(input: {
  query: string;
  answer: string;
  history?: ChatMessage[];
  medicineName?: string;
  currentMedicationNames?: string[];
  hasCurrentMedications?: boolean;
  currentVoiceMode?: VoiceMode;
  followUpContext?: ChatMessage["followUpContext"];
  locale?: AppLocale;
}): string[] {
  const t = (
    source: string,
    values?: Record<string, string | number>
  ) => translateStaticText(source, input.locale, values);
  const query = localizeQueryForRuleAnalysis(
    input.query.trim(),
    input.locale
  );
  const answer = input.answer.trim();
  const combined = `${query}\n${answer}`;
  const medicineName = input.medicineName?.trim() || "";
  const herb = medicineName ? findHerbsInText(medicineName)[0] : undefined;
  const focusedCurrentMedication =
    input.currentMedicationNames?.find((name) =>
      medicationMentionedInText(name, combined)
    );
  const activeMedicationNames = Array.from(
    new Set(
      (input.currentMedicationNames || [])
        .map((name) => name.trim())
        .filter(Boolean)
    )
  );
  const hasKnownCurrentMedicationList =
    activeMedicationNames.length > 0;
  const isKnownCurrentMedicine = (name: string) =>
    activeMedicationNames.some((candidate) =>
      sameMedicationName(candidate, name)
    );
  const hasOtherCurrentMedication = (name: string) => {
    if (!hasKnownCurrentMedicationList) {
      return input.hasCurrentMedications === true;
    }
    return activeMedicationNames.some(
      (candidate) => !sameMedicationName(candidate, name)
    );
  };
  const hasOnlySingleCurrentMedication = (name: string) =>
    hasKnownCurrentMedicationList &&
    isKnownCurrentMedicine(name) &&
    !hasOtherCurrentMedication(name);
  const targetMedication =
    medicineName ||
    focusedCurrentMedication ||
    (activeMedicationNames.length === 1
      ? activeMedicationNames[0]
      : "");
  const queryIsSideEffects =
    isSideEffectsOverviewQuestion(query);
  const queryIsInteraction =
    isInteractionQuestion(query);
  const queryIsDosage = isDosageOverviewQuestion(query);
  const queryIsTiming = isTimingQuestion(query);
  const queryIsMissedDose =
    isMissedDoseQuestion(query);
  const queryIsReminder = /提醒|闹钟/.test(query);
  const answerMentionsTiming =
    /饭前|饭后|空腹|随餐|睡前|固定时间/.test(answer);
  const answerMentionsDose =
    /(?:每次|每天|每日|一次).{0,8}(?:\d|一|半|片|粒|次)|剂量|用量/.test(
      answer
    );
  const answerMentionsSideEffects =
    /副作用|不良反应|水肿|潮红|头痛|心慌|恶心|腹泻|便秘/.test(
      answer
    );
  const dailyFrequency = extractDailyFrequency(answer);
  const hasSchedule =
    answerMentionsTiming || hasExplicitSchedule(answer);
  const mentionedSideEffects =
    extractMentionedSideEffects(answer);
  const dosageForm = extractDosageForm(targetMedication);
  const hasDoseDiscrepancy =
    mentionsDoseDiscrepancy(answer);
  const mentionsArchive = /档案|健康资料/.test(answer);
  const mentionedOtherMedications =
    otherMedicationsMentionedInAnswer(
      answer,
      activeMedicationNames,
      targetMedication
    );
  const frequencyPrompt =
    targetMedication && dailyFrequency && !hasSchedule
      ? dailyFrequency >= 2
        ? t("{name}每天{count}次分别在什么时间吃？", {
            name: targetMedication,
            count: dailyFrequency
          })
        : t("{name}每天固定几点吃比较合适？", {
            name: targetMedication
          })
      : "";
  const discrepancyPrompt =
    targetMedication && hasDoseDiscrepancy
      ? mentionsArchive
        ? t(
            "如果药盒说明书和档案剂量不一样，以哪个为准？"
          )
        : t(
            "如果药盒说明书和医生交代的剂量不一样，以哪个为准？"
          )
      : "";
  const archivePrompt =
    targetMedication &&
    mentionsArchive &&
    !hasDoseDiscrepancy
      ? t("怎么修改档案里的用药信息？")
      : "";
  const dosageFormPrompt =
    targetMedication &&
    (isCrushRelevantDosageForm(dosageForm) ||
      /掰开|嚼碎|碾碎|整片|吞服|分散|温水/.test(
        answer
      ))
      ? t("{name}可以掰开或嚼碎吗？", {
          name: targetMedication
        })
      : "";
  const mentionsDuration =
    /长期|疗程|吃多久|用多久|服多久|维持|几天|几周|几个月|停药/.test(
      answer
    );
  const durationPrompt =
    targetMedication &&
    (queryIsDosage || answerMentionsDose) &&
    !mentionsDuration
      ? t("{name}需要长期吃吗？", {
          name: targetMedication
        })
      : "";
  const specificSideEffectPrompt =
    targetMedication && mentionedSideEffects.length
      ? t("{name}出现{symptom}时该怎么办？", {
          name: targetMedication,
          symptom: mentionedSideEffects[0]
        })
      : "";
  const otherMedicationPrompt =
    targetMedication && mentionedOtherMedications.length
      ? t("{name}和{other}一起吃要注意什么？", {
          name: targetMedication,
          other: mentionedOtherMedications[0]
        })
      : "";
  const spacingPrompt =
    targetMedication && /间隔|错开/.test(answer)
      ? t("{name}和其他药需要间隔多久吃？", {
          name: targetMedication
        })
      : "";
  const dynamicMedicationPrompts = [
    frequencyPrompt,
    discrepancyPrompt,
    archivePrompt,
    dosageFormPrompt,
    durationPrompt,
    specificSideEffectPrompt,
    otherMedicationPrompt,
    spacingPrompt
  ].filter(Boolean);
  const medicineNames = Array.from(
    new Set(
      [
        medicineName,
        focusedCurrentMedication || "",
        herb?.name || "",
        ...activeMedicationNames
      ].filter(Boolean)
    )
  );
  const hasAnswerInfoGap =
    /资料不足|无法判断|无法准确|说明书写|未写明|需人工核实/.test(
      answer
    );
  const gapPrompt = t(
    "怎样补拍说明书或药盒来补充缺失信息？"
  );
  const historyForDedupe =
    input.followUpContext === "guided-operation" ||
    input.followUpContext === "confirmation"
      ? []
      : input.history || [];
  const finalize = (
    candidates: string[],
    fallback: string[]
  ) =>
    finalizeQuestions(
      hasAnswerInfoGap
        ? [gapPrompt, ...candidates]
        : candidates,
      historyForDedupe,
      hasAnswerInfoGap
        ? [gapPrompt, ...fallback]
        : fallback,
      {
        currentQuery: query,
        medicineNames
      }
    );
  const questions: string[] = [];
  const normalizedCombined = normalize(combined);

  if (input.followUpContext === "none") {
    return [];
  }
  if (
    (input.followUpContext === "standard" ||
      input.followUpContext === "daily") &&
    isCasualNonMedicalQuery(query)
  ) {
    return [];
  }
  if (
    /^(?:正在打开|已打开|已停止生成|回答没有完成|上一次回答没有完成)/.test(
      answer
    )
  ) {
    return [];
  }

  // 普通助手回答提供老人可主动提出的用药或功能问题。
  if (input.followUpContext === "standard") {
    if (
      /你是谁|你叫什么|你能做什么|你能干什么|你会做什么|你有什么功能|你会哪些功能/.test(
        query
      )
    ) {
      questions.push(
        t("帮我识别药盒照片"),
        t("怎么核对我现在吃的药？"),
        t("怎么判断药物之间有没有冲突？")
      );
    } else if (
      /睡不着|失眠|睡得不好|半夜醒|睡不好/.test(
        normalizedCombined
      )
    ) {
      questions.push(
        t("我最近总睡不着怎么办？"),
        t("睡不好会影响血压吗？"),
        t("怎么开启聊天模式？")
      );
    } else if (
      /孩子|孙子|孙女|老伴|家人|女儿|儿子/.test(
        normalizedCombined
      )
    ) {
      questions.push(
        t("我该怎么和家人说自己的担心？"),
        t("我想聊聊以前家里的事"),
        t("怎么开启聊天模式？")
      );
    } else if (
      /难过|不高兴|心情|烦|委屈|孤单|孤独|无聊|心里|担心|焦虑|害怕|不安/.test(
        normalizedCombined
      )
    ) {
      questions.push(
        t("我心里烦闷时能怎么缓解？"),
        t("我总担心自己的健康怎么办？"),
        t("怎么开启聊天模式？")
      );
    } else if (
      /天气|下雨|太阳|冷|热/.test(normalizedCombined)
    ) {
      questions.push(
        t("今天这种天气适合出门散步吗？"),
        t("天冷时我该怎么注意保暖？"),
        t("怎么开启聊天模式？")
      );
    } else if (
      /开心|高兴|花都开了|公园/.test(normalizedCombined)
    ) {
      questions.push(
        t("开心的事怎么和家人分享？"),
        t("公园散步要注意什么？"),
        t("怎么开启聊天模式？")
      );
    } else if (
      /聊天模式|陪我聊|聊聊天|说说话|想聊/.test(
        normalizedCombined
      )
    ) {
      questions.push(
        t("怎么开启聊天模式？"),
        t("你能帮我做什么？"),
        t("今天这些药怎么安排？")
      );
    } else if (/谢谢|感谢/.test(query)) {
      questions.push(
        t("怎么开启聊天模式？"),
        t("你能帮我做什么？"),
        t("今天这些药怎么安排？")
      );
    } else if (
      input.hasCurrentMedications
    ) {
      questions.push(
        t("今天这些药怎么安排？"),
        t("你能帮我做什么？"),
        t("怎么核对我现在吃的药？")
      );
    } else {
      questions.push(
        t("怎么录入正在吃的药？"),
        t("你能帮我做什么？"),
        t("今天这些药怎么安排？")
      );
    }
    return finalize(
      questions,
      input.hasCurrentMedications
        ? [
            t("今天这些药怎么安排？"),
            t("你能帮我做什么？"),
            t("怎么核对我现在吃的药？")
          ]
        : [
            t("怎么录入正在吃的药？"),
            t("你能帮我做什么？"),
            t("今天这些药怎么安排？")
          ]
    );
  }

  if (input.followUpContext === "guided-operation") {
    if (
      /哪一种音色|哪种音色|换成什么音色|which voice|어떤 목소리|어떤 음성/i.test(
        answer
      )
    ) {
      questions.push(
        ...VOICE_OPTIONS.filter(
          (option) => option.mode !== input.currentVoiceMode
        )
          .slice(0, 3)
          .map((option) => t(option.label))
      );
    } else if (
      ((/拍照加药/.test(answer) &&
        /手动加药|输入药名/.test(answer)) ||
        /add a medicine by photo.*manually|by photo.*enter.*name/i.test(
          answer
        ) ||
        /사진으로 약을 추가.*직접 입력|사진.*직접 입력/i.test(
          answer
        ))
    ) {
      questions.push(
        t("拍照加药"),
        t("输入药名加药"),
        t("先不加了")
      );
    } else if (
      /请直接说出消息内容/.test(answer) ||
      (/发消息/.test(answer) && /直接说/.test(answer)) ||
      /请重新告诉我.*内容|真正要发给.*内容/.test(
        answer
      ) ||
      /please tell me the message|tell me (?:again )?what you (?:really )?want to send/i.test(
        answer
      ) ||
      /보낼 내용을.*말씀|전할 내용을.*말씀|실제로 전할 내용.*다시/i.test(
        answer
      )
    ) {
      questions.push(
        t("我下午去复诊"),
        t("请尽快给我回个电话"),
        t("取消")
      );
    } else if (
      /确认后/.test(answer) ||
      /(?:only )?after (?:you )?confirm|after confirmation/i.test(
        answer
      ) ||
      /확인(?:을 받은)? 뒤|확인 후에만|확인한 뒤/i.test(
        answer
      )
    ) {
      questions.push(t("确认"), t("取消"));
    }
    if (!questions.length && /正在打开|已打开|已完成/.test(answer)) {
      return [];
    }
    return finalize(questions, [
      t("拍照加药"),
      t("打开用药清单"),
      t("取消")
    ]);
  }

  if (input.followUpContext === "confirmation") {
    if (
      answer.includes("确认执行") ||
      /confirm (?:the )?execution|confirm execute|final confirm/i.test(
        answer
      ) ||
      /최종 확인|실행.*말씀/i.test(answer)
    ) {
      questions.push(t("确认执行"), t("取消"));
    } else if (
      answer.includes("请说“确认”") ||
      answer.includes("说“确认”") ||
      /say [“"]?confirm|reply [“"]?confirm/i.test(
        answer
      ) ||
      /확인.*말씀해|확인이라고 말씀/i.test(
        answer
      )
    ) {
      questions.push(t("确认"), t("取消"));
    } else if (/已经处理好了|已删除|标记为停用|记录本次服用|正在拨打/.test(answer)) {
      questions.push(
        t("打开用药清单"),
        t("打开复诊摘要")
      );
    }
    if (/已停止生成|没有完成/.test(answer)) return [];
    return finalize(questions, [
      t("打开今日"),
      t("打开用药清单"),
      t("取消")
    ]);
  }

  if (
    input.followUpContext === "daily" ||
    /聊天模式|慢慢聊|陪我聊|聊聊天|说说话/.test(normalizedCombined)
  ) {
    if (/睡不着|失眠|睡得不好|半夜醒/.test(normalizedCombined)) {
      questions.push(
        t("我最近总睡不着怎么办？"),
        t("白天没精神要检查什么？"),
        t("睡不好会影响血压吗？")
      );
    } else if (/孩子|孙子|孙女|老伴|家人|女儿|儿子/.test(normalizedCombined)) {
      questions.push(
        t("我该怎么和家人说自己的担心？"),
        t("和家人沟通时怎么表达更好？"),
        t("我想聊聊以前家里的事")
      );
    } else if (/难过|不高兴|心情|烦|委屈|孤单|孤独|无聊|心里/.test(normalizedCombined)) {
      questions.push(
        t("我心里烦闷时能怎么缓解？"),
        t("我感到孤独时能找谁帮忙？"),
        t("心情不好会影响吃药吗？")
      );
    } else if (/天气|下雨|太阳|冷不冷|热不热/.test(normalizedCombined)) {
      questions.push(
        t("今天这种天气适合出门散步吗？"),
        t("天冷时我该怎么注意保暖？"),
        t("外面天气不好时我在家能做什么？")
      );
    } else if (/开心|高兴|不错|很好|花都开了|公园/.test(normalizedCombined)) {
      questions.push(
        t("开心的事怎么和家人分享？"),
        t("公园散步要注意什么？"),
        t("今天适合安排什么活动？")
      );
    } else if (/以前|年轻|当年|过去|小时候/.test(normalizedCombined)) {
      questions.push(
        t("我想说说年轻时的经历"),
        t("我该怎么把这些事讲给家人听？"),
        t("总爱回忆过去怎么办？")
      );
    } else {
      questions.push(
        t("我最近睡眠不太好怎么办？"),
        t("我总担心自己的健康怎么办？"),
        t("我心里烦闷时能怎么调节？")
      );
    }
    return finalize(questions, [
      t("我最近睡眠不太好怎么办？"),
      t("我总担心自己的健康怎么办？"),
      t("我心里烦闷时能怎么调节？")
    ]);
  }

  if (input.followUpContext === "page-command") {
    const switchedAnswerMode =
      answer.match(
        /已切换为(快速回答|安全问药|详细解释)/
      )?.[1] || "";
    const switchedSkill =
      answer.match(
        /已切换(?:到|回)(药品百科|识中药材|智能问药)/
      )?.[1] || "";
    if (
      /快速回答|安全问药|详细解释|回答方式/.test(
        combined
      )
    ) {
      const modePrompts = [
        {
          label: "安全问药",
          prompt: t("用安全问药回答")
        },
        {
          label: "快速回答",
          prompt: t("换成快速回答")
        },
        {
          label: "详细解释",
          prompt: t("用详细解释回答")
        }
      ]
        .filter((item) => item.label !== switchedAnswerMode)
        .map((item) => item.prompt);
      questions.push(...modePrompts);
    } else if (
      /智能问药|药品百科|识中药材|技能选择器|技能菜单|查中药/.test(
        combined
      )
    ) {
      const skillPrompts = [
        {
          label: "药品百科",
          prompt: t("切换到药品百科技能")
        },
        {
          label: "识中药材",
          prompt: t("用识中药材模式回答")
        },
        {
          label: "智能问药",
          prompt: t("切换为智能问药模式")
        }
      ]
        .filter((item) => item.label !== switchedSkill)
        .map((item) => item.prompt);
      questions.push(...skillPrompts);
    } else if (
      /(?:修改|编辑).{0,12}(?:用药信息|用药资料|药物信息|药物资料|药品信息|药品资料|服药信息|健康资料|健康档案)/.test(
        normalizedCombined
      )
    ) {
      questions.push(
        t("打开用药清单"),
        t("打开健康资料")
      );
    } else if (/字体|特大字|大字|标准大小/.test(combined)) {
      if (/最大/.test(answer)) {
        questions.push(
          t("把字体调小一点"),
          t("恢复默认字体")
        );
      } else if (/特大字|大字/.test(answer)) {
        questions.push(
          t("再调大一点"),
          t("恢复默认字体")
        );
      } else {
        questions.push(
          t("把字体调大一点"),
          t("开启高对比模式")
        );
      }
    } else if (/高对比/.test(combined)) {
      questions.push(
        t("把字体调大一点"),
        t("打开复诊摘要")
      );
    } else if (!/正在打开/.test(answer)) {
      questions.push(
        t("打开今日"),
        t("打开用药清单")
      );
    }
    if (/正在打开|已打开/.test(answer)) return [];
    return finalize(questions, [
      t("打开今日"),
      t("打开用药清单"),
      t("你能帮我做什么？")
    ]);
  }

  if (/你是谁|你叫什么|你能做什么|你能干什么|你会做什么|你有什么功能|你会哪些功能/.test(query)) {
    const capabilityPrompts = [
      t("帮我识别药盒照片"),
      t("怎么核对我现在吃的药？"),
      t("怎么判断药物之间有没有冲突？")
    ];
    questions.push(...capabilityPrompts);
    return finalize(questions, capabilityPrompts);
  } else if (/(药盒照片|拍了.*药|图片分析|图像识别|识别到.*药)/.test(combined)) {
    if (herb) {
      const herbPhotoPrompts = [
        t("{name}的传统功用和性味归经是什么？", { name: herb.name }),
        t("{name}怎么辨识？", { name: herb.name }),
        t("这种中药材和我现在吃的西药有冲突吗？")
      ];
      questions.push(...herbPhotoPrompts);
      return finalize(questions, herbPhotoPrompts);
    } else if (medicineName) {
      const interactionQuestion =
        isKnownCurrentMedicine(medicineName)
          ? "{name}和我现在吃的其他药有冲突吗？"
          : "{name}和我现在吃的药有冲突吗？";
      const photoMedicinePrompts = [
        ...dynamicMedicationPrompts,
        t("{name}每天怎么吃？", { name: medicineName }),
        t("{name}漏服了怎么办？", { name: medicineName }),
        hasOnlySingleCurrentMedication(medicineName)
          ? t("{name}有哪些需要当心的副作用？", {
              name: medicineName
            })
          : input.hasCurrentMedications ||
              hasKnownCurrentMedicationList
            ? t(interactionQuestion, { name: medicineName })
            : t("{name}有哪些需要当心的副作用？", {
                name: medicineName
              })
      ].filter(Boolean);
      questions.push(...photoMedicinePrompts);
      return finalize(
        questions,
        photoMedicinePrompts
      );
    } else {
      const photoPrompts = [
        t("这张照片里每一种药分别怎么吃？"),
        t("照片里这些药会不会重复或冲突？"),
        t("怎样补拍说明书确认剂量？")
      ];
      questions.push(...photoPrompts);
      return finalize(questions, photoPrompts);
    }
  } else if (/(心脏|心口|胸口|胸前|胸部).*(不舒服|难受|不适|疼|痛|闷|心慌|悸)/.test(query)) {
    const heartPrompts = [
      t("出现哪些心脏不适需要马上拨打 120？"),
      t("这次心脏不适该怎么记录给医生看？"),
      input.hasCurrentMedications
        ? t("我现在的药里有没有可能引起心慌或心脏不适？")
        : t("心脏不舒服时现在能活动吗？")
    ];
    questions.push(...heartPrompts);
    return finalize(questions, heartPrompts);
  } else if (/头晕|头昏|眩晕/.test(query)) {
    const dizzinessPrompts = [
      t("头晕时哪些伴随症状需要马上就医？"),
      t("怎样记录头晕和最近一次服药？"),
      input.hasCurrentMedications
        ? t("我现在的药里哪些可能引起头晕？")
        : t("头晕时先坐下还是躺下更安全？")
    ];
    questions.push(...dizzinessPrompts);
    return finalize(questions, dizzinessPrompts);
  } else if (
    queryIsSideEffects ||
    (answerMentionsSideEffects &&
      !queryIsMissedDose &&
      !queryIsInteraction &&
      !queryIsTiming &&
      !queryIsDosage &&
      !queryIsReminder &&
      Boolean(targetMedication))
  ) {
    if (targetMedication) {
      const otherMedication =
        hasOtherCurrentMedication(targetMedication);
      const sideEffectPrompts = [
        specificSideEffectPrompt,
        ...dynamicMedicationPrompts.filter(
          (item) => item !== specificSideEffectPrompt
        ),
        t("{name}出现这些不良反应时该怎么处理？", {
          name: targetMedication
        }),
        t("{name}哪些不良反应需要马上联系医生？", {
          name: targetMedication
        }),
        otherMedication
          ? t("{name}和我现在吃的其他药有冲突吗？", {
              name: targetMedication
            })
          : t("{name}漏服了怎么办？", {
              name: targetMedication
            }),
        t("{name}饭前还是饭后吃？", {
          name: targetMedication
        })
      ].filter(Boolean);
      questions.push(...sideEffectPrompts);
      return finalize(
        questions,
        sideEffectPrompts.slice(0, 3)
      );
    }
    const genericSideEffectPrompts = [
      t("出现这些不良反应时该怎么处理？"),
      t("哪些不良反应需要马上联系医生？"),
      t(
        "出现不舒服时，怎样判断是不是药物引起的？"
      )
    ];
    questions.push(...genericSideEffectPrompts);
    return finalize(
      questions,
      genericSideEffectPrompts
    );
  } else if (queryIsInteraction) {
    if (targetMedication) {
      const interactionFollowUps = [
        otherMedicationPrompt,
        spacingPrompt,
        ...dynamicMedicationPrompts.filter(
          (item) =>
            item !== otherMedicationPrompt &&
            item !== spacingPrompt
        ),
        t("{name}漏服了怎么办？", {
          name: targetMedication
        }),
        t("{name}有哪些常见不良反应？", {
          name: targetMedication
        }),
        t("{name}饭前还是饭后吃？", {
          name: targetMedication
        }),
        t("{name}每次应该吃多少？", {
          name: targetMedication
        })
      ].filter(Boolean);
      questions.push(...interactionFollowUps);
      return finalize(
        questions,
        interactionFollowUps.slice(0, 3)
      );
    }
    const genericInteractionFollowUps = [
      t("今天这些药怎么安排？"),
      t(
        "出现不舒服时，怎样判断是不是药物引起的？"
      ),
      t("帮我识别药盒照片")
    ];
    questions.push(...genericInteractionFollowUps);
    return finalize(
      questions,
      genericInteractionFollowUps
    );
  } else if (
    queryIsMissedDose ||
    (!queryIsReminder &&
      isMissedDoseQuestion(combined))
  ) {
    if (targetMedication) {
      const missedDosePrompts = [
        t("{name}这次漏服后要不要联系医生？", {
          name: targetMedication
        }),
        t("{name}下一次服药提醒怎么设置？", {
          name: targetMedication
        }),
        t("{name}属于需要谨慎处理漏服的药物吗？", {
          name: targetMedication
        }),
        ...dynamicMedicationPrompts
      ].filter(Boolean);
      questions.push(...missedDosePrompts);
      return finalize(questions, missedDosePrompts);
    } else {
      const genericMissedDosePrompts = [
        t("如果漏服时间比较久，应该联系谁？"),
        t("下一次服药提醒怎么设置？"),
        input.hasCurrentMedications
          ? t("我现在吃的药里有高危漏服药物吗？")
          : t("查看漏服相关的安全规则")
      ];
      questions.push(...genericMissedDosePrompts);
      return finalize(questions, genericMissedDosePrompts);
    }
  } else if (queryIsReminder) {
    if (targetMedication) {
      const reminderPrompts = [
        t("{name}下一次服药提醒怎么设置？", {
          name: targetMedication
        }),
        t("{name}漏服了怎么办？", {
          name: targetMedication
        }),
        t("{name}有哪些常见不良反应？", {
          name: targetMedication
        }),
        ...dynamicMedicationPrompts
      ].filter(Boolean);
      questions.push(...reminderPrompts);
      return finalize(questions, reminderPrompts);
    }
    const genericReminderPrompts = [
      t("下一次服药提醒怎么设置？"),
      t("今天这些药具体怎么安排？"),
      t("如果漏服时间比较久，应该联系谁？")
    ];
    questions.push(...genericReminderPrompts);
    return finalize(questions, genericReminderPrompts);
  } else if (queryIsDosage || queryIsTiming) {
    if (targetMedication) {
      const timingCovered =
        queryIsTiming || answerMentionsTiming;
      const otherMedication =
        hasOtherCurrentMedication(targetMedication);
      const dosagePrompts: string[] = [
        ...dynamicMedicationPrompts
      ];
      if (!timingCovered) {
        dosagePrompts.push(
          t("{name}饭前还是饭后吃？", {
            name: targetMedication
          })
        );
      }
      if (otherMedication) {
        dosagePrompts.push(
          t("{name}和我现在吃的其他药有冲突吗？", {
            name: targetMedication
          })
        );
      }
      dosagePrompts.push(
        t("{name}漏服了怎么办？", {
          name: targetMedication
        }),
        t("{name}有哪些常见不良反应？", {
          name: targetMedication
        })
      );
      if (!queryIsDosage || !answerMentionsDose) {
        dosagePrompts.push(
          t("{name}每次应该吃多少？", {
            name: targetMedication
          })
        );
      }
      questions.push(...dosagePrompts);
      return finalize(
        questions,
        dosagePrompts.slice(0, 3)
      );
    }
    const genericDosagePrompts = [
      t("今天这些药具体怎么安排？"),
      t("核对我现在吃的药有没有重复成分或相互作用"),
      t(
        "出现不舒服时，怎样判断是不是药物引起的？"
      )
    ];
    questions.push(...genericDosagePrompts);
    return finalize(questions, genericDosagePrompts);
  } else if (/头孢|阿莫西林|抗生素/.test(combined) && /酒|饮酒|喝酒/.test(combined)) {
    const alcoholPrompts = [
      t("停药后多久才能考虑饮酒？"),
      t("现在出现心慌、脸红或呼吸困难该怎么办？"),
      t("查看这几种药的相互作用")
    ];
    questions.push(...alcoholPrompts);
    return finalize(questions, alcoholPrompts);
  } else if (herb) {
    const herbPrompts = [
      t("{name}的传统功用是什么？", { name: herb.name }),
      t("{name}使用前要注意哪些安全事项？", { name: herb.name }),
      t("这种中药材和我现在吃的西药有冲突吗？")
    ];
    questions.push(...herbPrompts);
    return finalize(questions, herbPrompts);
  } else if (medicineName) {
    const interactionQuestion =
      isKnownCurrentMedicine(medicineName)
        ? "{name}和我现在吃的其他药有冲突吗？"
        : "{name}和我现在吃的药有冲突吗？";
    const medicinePrompts: string[] = [];
    medicinePrompts.push(...dynamicMedicationPrompts);
    if (!hasSchedule) {
      medicinePrompts.push(
        t("{name}饭前还是饭后吃？", {
          name: medicineName
        })
      );
    }
    medicinePrompts.push(
      t("{name}漏服了怎么办？", { name: medicineName })
    );
    if (
      input.hasCurrentMedications ||
      hasKnownCurrentMedicationList
    ) {
      medicinePrompts.push(
        t(interactionQuestion, { name: medicineName })
      );
    }
    medicinePrompts.push(
      t("{name}有哪些常见不良反应？", {
        name: medicineName
      })
    );
    if (!answerMentionsDose) {
      medicinePrompts.push(
        t("{name}每次应该吃多少？", {
          name: medicineName
        })
      );
    }
    questions.push(...medicinePrompts);
    return finalize(
      questions,
      medicinePrompts.slice(0, 3)
    );
  } else if (focusedCurrentMedication) {
    const otherMedication = hasOtherCurrentMedication(
      focusedCurrentMedication
    );
    const focusedPrompts = [
      ...dynamicMedicationPrompts,
      t("{name}漏服了怎么办？", { name: focusedCurrentMedication }),
      otherMedication
        ? t("{name}和我现在吃的其他药有冲突吗？", {
            name: focusedCurrentMedication
          })
        : answerMentionsTiming
          ? t("{name}每次应该吃多少？", {
              name: focusedCurrentMedication
            })
          : t("{name}饭前还是饭后吃？", {
              name: focusedCurrentMedication
            }),
      t("{name}有哪些常见不良反应？", {
        name: focusedCurrentMedication
      }),
      t("{name}饭前还是饭后吃？", {
        name: focusedCurrentMedication
      })
    ].filter(Boolean);
    questions.push(...focusedPrompts);
    return finalize(
      questions,
      focusedPrompts.slice(0, 3)
    );
  } else if (input.hasCurrentMedications) {
    if (activeMedicationNames.length === 1) {
      const onlyMedication = activeMedicationNames[0];
      const singlePrompts = [
        ...dynamicMedicationPrompts,
        t("{name}有哪些常见不良反应？", {
          name: onlyMedication
        }),
        t("{name}漏服了怎么办？", {
          name: onlyMedication
        }),
        t("{name}每次应该吃多少？", {
          name: onlyMedication
        })
      ].filter(Boolean);
      questions.push(...singlePrompts);
      return finalize(questions, singlePrompts);
    } else {
      const multiMedicationPrompts = [
        t("核对我现在吃的药有没有重复成分或相互作用"),
        t("今天这些药具体怎么安排？"),
        t("出现不舒服时，怎样判断是不是药物引起的？")
      ];
      questions.push(...multiMedicationPrompts);
      return finalize(
        questions,
        multiMedicationPrompts
      );
    }
  } else {
    const noMedicationPrompts = [
      t("帮我识别药盒照片"),
      t("我该怎么录入当前正在吃的药？"),
      t("哪些情况属于需要立即就医的用药危险信号？")
    ];
    questions.push(...noMedicationPrompts);
    return finalize(questions, noMedicationPrompts);
  }
}
