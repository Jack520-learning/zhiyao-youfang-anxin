import type { ChatMessage } from "../types";
import { findHerbsInText } from "../catalog/herbs";
import { translateStaticText, type AppLocale } from "./i18n";
import { localizeQueryForRuleAnalysis } from "./queryLanguage";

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

function uniqueQuestions(questions: string[], history: ChatMessage[]): string[] {
  const asked = new Set(
    history
      .filter((message) => message.role === "user")
      .map((message) => normalize(message.content))
  );
  const seen = new Set<string>();
  return questions
    .map((question) => question.trim())
    .filter((question) => {
      const key = normalize(question);
      if (!key || seen.has(key) || asked.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3);
}

export function buildFollowUpQuestions(input: {
  query: string;
  answer: string;
  history?: ChatMessage[];
  medicineName?: string;
  currentMedicationNames?: string[];
  hasCurrentMedications?: boolean;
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
  const questions: string[] = [];
  const normalizedCombined = normalize(combined);

  if (input.followUpContext === "guided-operation") {
    if (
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
    return uniqueQuestions(questions, input.history || []);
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
    return uniqueQuestions(questions, input.history || []);
  }

  if (
    input.followUpContext === "daily" ||
    /聊天模式|慢慢聊|陪我聊|聊聊天|说说话/.test(normalizedCombined)
  ) {
    if (/睡不着|失眠|睡得不好|半夜醒/.test(normalizedCombined)) {
      questions.push(
        t("昨晚大概几点醒的？"),
        t("白天有没有觉得没精神？"),
        t("想聊聊最近担心的事吗？")
      );
    } else if (/孩子|孙子|孙女|老伴|家人|女儿|儿子/.test(normalizedCombined)) {
      questions.push(
        t("最近和他们相处得怎么样？"),
        t("您最想聊聊哪位家人？"),
        t("想说说以前家里的事吗？")
      );
    } else if (/难过|不高兴|心情|烦|委屈|孤单|孤独|无聊|心里/.test(normalizedCombined)) {
      questions.push(
        t("愿意再说说是什么事吗？"),
        t("想让我陪您安静聊一会儿吗？"),
        t("要不要聊聊今天发生的小事？")
      );
    } else if (/天气|下雨|太阳|冷不冷|热不热/.test(normalizedCombined)) {
      questions.push(
        t("今天打算怎么安排？"),
        t("外面现在冷不冷？"),
        t("今天有没有出门走走？")
      );
    } else if (/开心|高兴|不错|很好|花都开了|公园/.test(normalizedCombined)) {
      questions.push(
        t("这件事里最让您开心的是什么？"),
        t("还想再讲讲今天看到的景象吗？"),
        t("今天还发生了什么有趣的事？")
      );
    } else if (/以前|年轻|当年|过去|小时候/.test(normalizedCombined)) {
      questions.push(
        t("那时候最难忘的是哪件事？"),
        t("后来发生了什么？"),
        t("那时候的生活和现在有什么不同？")
      );
    } else {
      questions.push(
        t("我想说说今天发生的事"),
        t("我想聊聊家里的人"),
        t("我想说说以前的事情")
      );
    }
    return uniqueQuestions(questions, input.history || []);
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
    return uniqueQuestions(questions, input.history || []);
  }

  if (/你是谁|你叫什么|你能做什么|你能干什么|你会做什么|你有什么功能|你会哪些功能/.test(query)) {
    questions.push(
      t("帮我识别药盒照片"),
      t("怎么核对我现在吃的药？"),
      t("怎么判断药物之间有没有冲突？")
    );
  } else if (/(药盒照片|拍了.*药|图片分析|图像识别|识别到.*药)/.test(combined)) {
    if (herb) {
      questions.push(
        t("{name}的传统功用和性味归经是什么？", { name: herb.name }),
        t("{name}怎么辨识？", { name: herb.name }),
        t("这种中药材和我现在吃的西药有冲突吗？")
      );
    } else if (medicineName) {
      questions.push(
        t("{name}每天怎么吃？", { name: medicineName }),
        t("{name}漏服了怎么办？", { name: medicineName }),
        input.hasCurrentMedications
          ? t("{name}和我现在吃的药有冲突吗？", { name: medicineName })
          : t("{name}有哪些需要当心的副作用？", { name: medicineName })
      );
    } else {
      questions.push(
        t("这张照片里每一种药分别怎么吃？"),
        t("照片里这些药会不会重复或冲突？"),
        t("怎样补拍说明书确认剂量？")
      );
    }
  } else if (/(心脏|心口|胸口|胸前|胸部).*(不舒服|难受|不适|疼|痛|闷|心慌|悸)/.test(query)) {
    questions.push(
      t("出现哪些心脏不适需要马上拨打 120？"),
      t("这次心脏不适该怎么记录给医生看？"),
      input.hasCurrentMedications
        ? t("我现在的药里有没有可能引起心慌或心脏不适？")
        : t("心脏不舒服时现在能活动吗？")
    );
  } else if (/头晕|头昏|眩晕/.test(query)) {
    questions.push(
      t("头晕时哪些伴随症状需要马上就医？"),
      t("怎样记录头晕和最近一次服药？"),
      input.hasCurrentMedications
        ? t("我现在的药里哪些可能引起头晕？")
        : t("头晕时先坐下还是躺下更安全？")
    );
  } else if (/漏服|忘了吃|忘记吃|补服/.test(combined)) {
    if (focusedCurrentMedication) {
      questions.push(
        t("{name}这次漏服后要不要联系医生？", {
          name: focusedCurrentMedication
        }),
        t("{name}下一次服药提醒怎么设置？", {
          name: focusedCurrentMedication
        }),
        t("{name}属于需要谨慎处理漏服的药物吗？", {
          name: focusedCurrentMedication
        })
      );
    } else {
      questions.push(
        t("如果漏服时间比较久，应该联系谁？"),
        t("下一次服药提醒怎么设置？"),
        input.hasCurrentMedications
          ? t("我现在吃的药里有高危漏服药物吗？")
          : t("查看漏服相关的安全规则")
      );
    }
  } else if (/头孢|阿莫西林|抗生素/.test(combined) && /酒|饮酒|喝酒/.test(combined)) {
    questions.push(
      t("停药后多久才能考虑饮酒？"),
      t("现在出现心慌、脸红或呼吸困难该怎么办？"),
      t("查看这几种药的相互作用")
    );
  } else if (herb) {
    questions.push(
      t("{name}的传统功用是什么？", { name: herb.name }),
      t("{name}使用前要注意哪些安全事项？", { name: herb.name }),
      t("这种中药材和我现在吃的西药有冲突吗？")
    );
  } else if (medicineName) {
    questions.push(
      t("{name}每次应该吃多少？", { name: medicineName }),
      t("{name}漏服了怎么办？", { name: medicineName }),
      input.hasCurrentMedications
        ? t("{name}和我现在吃的药有冲突吗？", { name: medicineName })
        : t("{name}饭前还是饭后吃？", { name: medicineName })
    );
  } else if (focusedCurrentMedication) {
    questions.push(
      t("{name}漏服了怎么办？", { name: focusedCurrentMedication }),
      t("{name}和我现在吃的其他药有冲突吗？", {
        name: focusedCurrentMedication
      }),
      t("{name}有哪些常见不良反应？", {
        name: focusedCurrentMedication
      })
    );
  } else if (input.hasCurrentMedications) {
    questions.push(
      t("核对我现在吃的药有没有重复成分或相互作用"),
      t("今天这些药具体怎么安排？"),
      t("出现不舒服时，怎样判断是不是药物引起的？")
    );
  } else {
    questions.push(
      t("帮我识别药盒照片"),
      t("我该怎么录入当前正在吃的药？"),
      t("哪些情况属于需要立即就医的用药危险信号？")
    );
  }

  if (/资料不足|无法判断|无法准确|说明书写|未写明|需人工核实/.test(answer)) {
    questions.unshift(
      t("怎样补拍说明书或药盒来补充缺失信息？")
    );
  }

  return uniqueQuestions(questions, input.history || []);
}
