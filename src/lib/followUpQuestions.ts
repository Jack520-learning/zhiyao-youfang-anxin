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
    /怎么吃|怎么服用|怎么用药|吃多少|一次吃多少|每次应该吃多少|每天怎么吃|每次吃多少|吃几片|一天吃几次|剂量|用量/.test(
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
      if (!key || seen.has(key) || asked.has(key)) return false;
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
      if (isInteraction && currentIsInteraction) {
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
  const finalize = (
    candidates: string[],
    fallback: string[]
  ) =>
    finalizeQuestions(
      hasAnswerInfoGap
        ? [gapPrompt, ...candidates]
        : candidates,
      input.history || [],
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
      /聊天模式|陪我聊|聊聊天|说说话|想聊|心情|情绪|心里|担心|焦虑|害怕|不安|天气|孤独|孤单|寂寞|无聊|睡觉|睡不好/.test(
        query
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
      /天气|下雨|太阳|冷|热/.test(query)
    ) {
      questions.push(
        t("怎么开启聊天模式？"),
        t("今天这些药怎么安排？"),
        t("你能帮我做什么？")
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
      /拍照加药/.test(answer) &&
      /手动加药|输入药名/.test(answer)
    ) {
      questions.push(
        t("拍照加药"),
        t("输入药名加药"),
        t("先不加了")
      );
    } else if (/确认后/.test(answer)) {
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
    if (answer.includes("确认执行")) {
      questions.push(t("确认执行"), t("取消"));
    } else if (answer.includes("请说“确认”") || answer.includes("说“确认”")) {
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
    if (/字体|特大字|大字|标准大小/.test(combined)) {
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
      ];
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
      ];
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
      ];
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
        })
      ];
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
        })
      ];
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
      const dosagePrompts: string[] = [];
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
    if (!answerMentionsTiming) {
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
    ];
    questions.push(...focusedPrompts);
    return finalize(
      questions,
      focusedPrompts.slice(0, 3)
    );
  } else if (input.hasCurrentMedications) {
    if (activeMedicationNames.length === 1) {
      const onlyMedication = activeMedicationNames[0];
      const singlePrompts = [
        t("{name}有哪些常见不良反应？", {
          name: onlyMedication
        }),
        t("{name}漏服了怎么办？", {
          name: onlyMedication
        }),
        t("{name}每次应该吃多少？", {
          name: onlyMedication
        })
      ];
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
