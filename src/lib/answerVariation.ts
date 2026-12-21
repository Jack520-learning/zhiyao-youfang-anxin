type AnswerMode = "quick" | "safety" | "detailed";
type Variant = 1 | 2 | 3;
type VariantTriple = [string, string, string];

function stripMetaOpening(text: string): string {
  return text
    .trim()
    .replace(
      /^(?:结论|直接回答|直接说重点|直说重点|直接讲重点|简短说明|可以这样理解|从目前情况看|从目前来看|最要紧的是|简单来说)：?[\s，,、]*/,
      ""
    );
}

interface PhraseRule {
  pattern: RegExp;
  normal: VariantTriple;
  companion?: VariantTriple;
}

const PHRASE_RULES: PhraseRule[] = [
  {
    pattern: /请不要自行/g,
    normal: ["先别自行", "别自行", "尽量不要自己"],
    companion: ["先别自己", "别急着自己", "咱们先别自己"]
  },
  {
    pattern: /不要自行/g,
    normal: ["先别自行", "别自行", "尽量不要自己"],
    companion: ["先别自己", "别急着自己", "咱们先别自己"]
  },
  {
    pattern: /不能自行/g,
    normal: ["先不要自己", "别自己", "不能自己随便"],
    companion: ["先别自己", "别急着自己", "咱们先别自己"]
  },
  {
    pattern: /可不可以/g,
    normal: ["能不能", "行不行", "是否可以"]
  },
  {
    pattern: /能不能/g,
    normal: ["可不可以", "能否", "可不可以"]
  },
  {
    pattern: /要不要/g,
    normal: ["需不需要", "用不用", "该不该"]
  },
  {
    pattern: /需要时间/g,
    normal: ["要花点时间", "得花些时间", "得花点时间"]
  },
  {
    pattern: /没有需要/g,
    normal: ["没有要", "不需要", "不用"]
  },
  {
    pattern: /需要时/g,
    normal: ["有需要时", "要用的时候", "必要的时候"]
  },
  {
    pattern: /需要帮助/g,
    normal: ["需要帮忙", "要人帮忙", "需要搭把手"]
  },
  {
    pattern: /服用方法/g,
    normal: ["吃法", "服用方法", "用法"]
  },
  {
    pattern: /注意事项/g,
    normal: ["注意事项", "注意事项", "注意事项"]
  },
  {
    pattern: /非处方建议/g,
    normal: ["非处方建议", "非处方建议", "非处方建议"]
  },
  {
    pattern: /请勿|切勿/g,
    normal: ["请不要", "别", "尽量不要"]
  },
  {
    pattern: /谨遵医嘱/g,
    normal: ["照医生说的", "按医生交代", "遵医嘱"]
  },
  {
    pattern: /需要特别注意/g,
    normal: ["要特别留意", "得特别留心", "需要格外当心"]
  },
  {
    pattern: /需要注意/g,
    normal: ["要留意", "得留心", "要当心"]
  },
  {
    pattern: /不可避免/g,
    normal: ["没法避免", "无法避免", "难以避免"]
  },
  {
    pattern: /不能准确/g,
    normal: ["没法准确", "无法准确", "很难准确"]
  },
  {
    pattern: /不能判断/g,
    normal: ["没法判断", "无法判断", "很难判断"]
  },
  {
    pattern: /不能替代/g,
    normal: ["没法替代", "不能替代", "无法替代"]
  },
  {
    pattern: /不能确定/g,
    normal: ["没法确定", "无法确定", "很难确定"]
  },
  {
    pattern: /规律服药/g,
    normal: ["按时吃药", "规律用药", "按时间服药"]
  },
  {
    pattern: /规律用药/g,
    normal: ["按时吃药", "规律用药", "按时间服药"]
  },
  {
    pattern: /联系医生或药师/g,
    normal: ["问问医生或药师", "找医生或药师问一下", "跟医生或药师联系"],
    companion: ["问问医生或药师", "找医生或药师聊聊", "跟医生或药师说说"]
  },
  {
    pattern: /咨询医生或药师/g,
    normal: ["问问医生或药师", "找医生或药师确认", "向医生或药师请教"],
    companion: ["问问医生或药师", "找医生或药师聊聊", "跟医生或药师说说"]
  },
  {
    pattern: /联系医生/g,
    normal: ["问问医生", "找医生问一下", "跟医生联系"],
    companion: ["问问医生", "找医生聊聊", "跟医生说说"]
  },
  {
    pattern: /联系药师/g,
    normal: ["问问药师", "找药师问一下", "跟药师联系"],
    companion: ["问问药师", "找药师聊聊", "跟药师说说"]
  },
  {
    pattern: /咨询医生/g,
    normal: ["问问医生", "找医生确认", "向医生请教"],
    companion: ["问问医生", "找医生聊聊", "跟医生说说"]
  },
  {
    pattern: /咨询药师/g,
    normal: ["问问药师", "找药师确认", "向药师请教"]
  },
  {
    pattern: /医生或药师/g,
    normal: ["医生或药师", "医生、药师", "药师或医生"]
  },
  {
    pattern: /尽量避免/g,
    normal: ["尽量不要", "最好别", "尽量别"]
  },
  {
    pattern: /注意观察/g,
    normal: ["多留意", "留心观察", "重点留意"],
    companion: ["多留意", "留心观察", "重点留意"]
  },
  {
    pattern: /注意休息/g,
    normal: ["多休息", "注意休息", "好好休息"]
  },
  {
    pattern: /早饭后/g,
    normal: ["早饭以后", "早饭过后", "早饭之后"]
  },
  {
    pattern: /午饭后/g,
    normal: ["午饭以后", "午饭过后", "午饭之后"]
  },
  {
    pattern: /晚饭后/g,
    normal: ["晚饭以后", "晚饭过后", "晚饭之后"]
  },
  {
    pattern: /吃饭后/g,
    normal: ["吃完饭以后", "吃饭以后", "吃完饭之后"]
  },
  {
    pattern: /饭后/g,
    normal: ["吃完饭以后", "饭后", "吃完饭之后"]
  },
  {
    pattern: /吃饭前/g,
    normal: ["吃饭之前", "开饭前", "吃饭以前"]
  },
  {
    pattern: /饭前/g,
    normal: ["吃饭前", "饭前", "开饭前"]
  },
  {
    pattern: /临睡前/g,
    normal: ["睡觉前", "睡前", "晚上睡觉前"]
  },
  {
    pattern: /睡前/g,
    normal: ["睡觉前", "临睡前", "晚上睡觉前"]
  },
  {
    pattern: /空腹/g,
    normal: ["空着肚子", "空腹", "没吃饭时"]
  },
  {
    pattern: /测量血压/g,
    normal: ["量血压", "测血压", "测量一下血压"]
  },
  {
    pattern: /测量血糖/g,
    normal: ["量血糖", "测血糖", "测量一下血糖"]
  },
  {
    pattern: /记录结果/g,
    normal: ["把结果记下来", "记好结果", "把数值记录下来"]
  },
  {
    pattern: /记录血压/g,
    normal: ["把血压记下来", "记好血压", "记录一下血压"]
  },
  {
    pattern: /按医嘱/g,
    normal: ["照医生说的", "按医生交代", "遵医嘱"]
  },
  {
    pattern: /遵医嘱/g,
    normal: ["照医生说的", "按医生交代", "遵医嘱"]
  },
  {
    pattern: /按处方/g,
    normal: ["按医生开的处方", "按处方", "照着处方"]
  },
  {
    pattern: /建议您/g,
    normal: ["您最好", "您可以考虑", "您不妨"],
    companion: ["您不妨", "您最好", "您可以"]
  },
  {
    pattern: /如果出现/g,
    normal: ["要是出现", "万一出现", "一旦出现"]
  },
  {
    pattern: /如果发生/g,
    normal: ["要是发生", "万一发生", "一旦发生"]
  },
  {
    pattern: /如果有/g,
    normal: ["要是有", "万一是", "一旦有"]
  },
  {
    pattern: /如果是/g,
    normal: ["要是", "假如是", "如果是"]
  },
  {
    pattern: /如果需要/g,
    normal: ["要是需要", "假如需要", "如果需要"]
  },
  {
    pattern: /如果必须/g,
    normal: ["如果一定要", "假如需要", "如果必须"]
  },
  {
    pattern: /如果可能/g,
    normal: ["要是能", "假如能够", "如果可能"]
  },
  {
    pattern: /如果/g,
    normal: ["要是", "假如", "如果"],
    companion: ["要是", "如果", "假如"]
  },
  {
    pattern: /立即/g,
    normal: ["马上", "立刻", "赶紧"],
    companion: ["赶紧", "这就", "马上"]
  },
  {
    pattern: /尽快/g,
    normal: ["早点", "尽早", "抓紧"],
    companion: ["早点", "抽空", "抓紧"]
  },
  {
    pattern: /及时/g,
    normal: ["尽早", "及时", "尽快"]
  },
  {
    pattern: /请不要/g,
    normal: ["先别", "别", "尽量不要"],
    companion: ["先别", "别急着", "咱们先别"]
  },
  {
    pattern: /不要/g,
    normal: ["先别", "别", "尽量不要"],
    companion: ["先别", "别急着", "咱们先别"]
  },
  {
    pattern: /(?<!能)不能/g,
    normal: ["先不要", "不宜", "最好不要"],
    companion: ["先别", "最好别", "咱们先别"]
  },
  {
    pattern: /不可/g,
    normal: ["不能", "不宜", "不要"]
  },
  {
    pattern: /必须/g,
    normal: ["一定要", "需要", "必须"],
    companion: ["最好", "要", "必须"]
  },
  {
    pattern: /应该可以/g,
    normal: ["应该能", "应该可以", "应该能够"]
  },
  {
    pattern: /应该不会/g,
    normal: ["多半不会", "应该不会", "一般不会"]
  },
  {
    pattern: /应该是/g,
    normal: ["大概是", "多半是", "应当是"]
  },
  {
    pattern: /应该/g,
    normal: ["最好", "要", "应当"]
  },
  {
    pattern: /需要(?!时|帮助)/g,
    normal: ["要", "得", "需要"],
    companion: ["要", "最好", "得"]
  },
  {
    pattern: /也可以/g,
    normal: ["也能", "还可以", "也能"]
  },
  {
    pattern: /可以/g,
    normal: ["能", "可以", "能够"],
    companion: ["能", "也可以", "还能"]
  },
  {
    pattern: /可能/g,
    normal: ["也许", "或许", "可能"]
  },
  {
    pattern: /目前/g,
    normal: ["现在", "眼下", "当前"],
    companion: ["眼下", "现在", "当前"]
  },
  {
    pattern: /当前/g,
    normal: ["现在", "眼下", "目前"],
    companion: ["眼下", "现在", "目前"]
  },
  {
    pattern: /固定时间/g,
    normal: ["固定时间", "尽量固定在同一时间", "定时"]
  },
  {
    pattern: /每天/g,
    normal: ["每天", "每日", "一天"]
  },
  {
    pattern: /每次/g,
    normal: ["每次", "每回", "每次"]
  },
  {
    pattern: /服用/g,
    normal: ["吃", "服用", "吃"]
  },
  {
    pattern: /服药/g,
    normal: ["吃药", "用药", "吃药"]
  },
  {
    pattern: /按照/g,
    normal: ["按", "依照", "照着"]
  },
  {
    pattern: /查看/g,
    normal: ["看看", "核对一下", "先看看"],
    companion: ["看看", "核对一下", "翻看一下"]
  },
  {
    pattern: /注意(?!事项|力)/g,
    normal: ["留意", "留心", "当心"],
    companion: ["多留意", "留心", "多当心"]
  },
  {
    pattern: /避免/g,
    normal: ["尽量不要", "避免", "尽量别"]
  },
  {
    pattern: /继续观察/g,
    normal: ["接着观察", "多观察", "继续留意"]
  },
  {
    pattern: /就医/g,
    normal: ["看医生", "就诊", "去医院看"]
  },
  {
    pattern: /多喝水/g,
    normal: ["多喝点水", "多喝水", "适当喝水"]
  },
  {
    pattern: /饮食清淡/g,
    normal: ["吃得清淡些", "饮食清淡", "清淡饮食"]
  },
  {
    pattern: /规律作息/g,
    normal: ["作息规律", "按时作息", "规律作息"]
  },
  {
    pattern: /这是/g,
    normal: ["这属于", "这是", "这算是"]
  },
  {
    pattern: /正常现象/g,
    normal: ["正常情况", "正常现象", "正常表现"]
  },
  {
    pattern: /自行/g,
    normal: ["自己", "自行", "自己"]
  },
  {
    pattern: /以及/g,
    normal: ["和", "以及", "和"]
  },
  {
    pattern: /是否/g,
    normal: ["有没有", "是不是", "有没有"]
  },
  {
    pattern: /副作用/g,
    normal: ["不良反应", "副作用", "不良反应"]
  },
  {
    pattern: /不良反应/g,
    normal: ["不良反应", "副作用", "不良反应"]
  },
  {
    pattern: /通常/g,
    normal: ["一般", "多数情况下", "平常"]
  },
  {
    pattern: /一般/g,
    normal: ["通常", "大多", "一般"]
  },
  {
    pattern: /不太舒服/g,
    normal: ["有点难受", "不太舒服", "有点不舒服"]
  },
  {
    pattern: /不舒服/g,
    normal: ["难受", "不舒服", "不太舒服"],
    companion: ["难受", "不舒服", "有点难受"]
  },
  {
    pattern: /难受/g,
    normal: ["不舒服", "难受", "不太好受"],
    companion: ["不舒服", "难受", "有点难受"]
  },
  {
    pattern: /不适合/g,
    normal: ["不适合", "不宜", "不太合适"]
  },
  {
    pattern: /别忘了/g,
    normal: ["记得", "别忘了", "要记得"]
  },
  {
    pattern: /记得/g,
    normal: ["记着", "别忘了", "要记得"]
  },
  {
    pattern: /我在帮您/g,
    normal: ["我正帮您", "我现在帮您", "我在帮您"]
  },
  {
    pattern: /直接说就行/g,
    normal: ["直接跟我说就行", "直接讲就好", "直接告诉我就可以"]
  },
  {
    pattern: /可以继续问我/g,
    normal: ["还能继续问我", "随时可以来问我", "也可以接着问我"]
  },
  {
    pattern: /继续问我/g,
    normal: ["接着问我", "随时来问我", "继续跟我说"]
  },
  {
    pattern: /或者我的专属音色/g,
    normal: ["也可以选我的专属音色", "或者用我的专属音色", "还可以选我的专属音色"]
  },
  {
    pattern: /直接说/g,
    normal: ["直接讲", "直接说出来", "直接告诉我"]
  },
  {
    pattern: /不客气/g,
    normal: ["不用客气", "别客气", "不客气"]
  },
  {
    pattern: /没关系/g,
    normal: ["不要紧", "没事", "没事的"],
    companion: ["不要紧", "没事", "别着急"]
  },
  {
    pattern: /慢慢说/g,
    normal: ["慢慢讲", "慢慢说", "慢慢跟我说"]
  },
  {
    pattern: /不着急/g,
    normal: ["别着急", "不用急", "慢慢来"]
  },
  {
    pattern: /我听着/g,
    normal: ["我在听", "我一直听着", "我认真听着"]
  },
  {
    pattern: /我在听/g,
    normal: ["我听着呢", "我在认真听", "我一直听着"]
  },
  {
    pattern: /我也跟着高兴/g,
    normal: ["我也替您高兴", "我也很开心", "我也跟着开心"]
  },
  {
    pattern: /我也很高兴/g,
    normal: ["我也替您高兴", "我也很开心", "我也跟着开心"]
  },
  {
    pattern: /听起来/g,
    normal: ["听您说", "听您这么说", "听起来"]
  },
  {
    pattern: /心里很不好受/g,
    normal: ["心里很难受", "心里很不舒服", "心里挺难受"]
  },
  {
    pattern: /确实/g,
    normal: ["的确", "真的", "确实"]
  },
  {
    pattern: /愿意说说/g,
    normal: ["愿意讲讲", "想说说", "愿意聊聊"]
  },
  {
    pattern: /心里发闷/g,
    normal: ["心里堵得慌", "心里不舒服", "心里闷闷的"]
  },
  {
    pattern: /半夜容易醒/g,
    normal: ["半夜总醒", "半夜容易醒", "夜里容易醒"]
  },
  {
    pattern: /连续好几天/g,
    normal: ["连着好几天", "接连几天", "连续几天"]
  },
  {
    pattern: /让家人陪您/g,
    normal: ["请家人陪您", "让家里人陪您", "让家人陪着您"]
  },
  {
    pattern: /问问医生/g,
    normal: ["找医生问问", "问问医生", "跟医生说说"]
  },
  {
    pattern: /问问药师/g,
    normal: ["找药师问问", "问问药师", "跟药师说说"]
  },
  {
    pattern: /情况/g,
    normal: ["情况", "状况", "状态"]
  },
  {
    pattern: /平时/g,
    normal: ["平常", "平时", "日常"]
  },
  {
    pattern: /别勉强/g,
    normal: ["别硬撑", "别勉强", "别勉强自己"]
  },
  {
    pattern: /清淡顺口/g,
    normal: ["清淡可口", "清淡顺口", "清淡好消化"]
  },
  {
    pattern: /手头的药/g,
    normal: ["现在吃的药", "手头的药", "正在吃的药"]
  }
];

const DIALOGUE_TEMPLATES: Array<{
  pattern: RegExp;
  variants: VariantTriple;
}> = [
  {
    pattern: /^我在[。，,]\s*您想聊点什么[？?]?$/,
    variants: [
      "我在呢，您想聊些什么？",
      "我在这儿，您慢慢说，想聊什么都可以。",
      "我在，您想说什么都行，我听着呢。"
    ]
  },
  {
    pattern: /^嗯，我在。您想继续问药，还是需要我帮您做什么，直接说就行。?$/,
    variants: [
      "嗯，我在呢。您想继续问药，还是要我帮您做点什么，直接跟我说就行。",
      "我在这儿。要继续问药，或者需要我帮忙，您直接讲就好。",
      "我在，您接着说。想问药还是需要我搭把手，直接告诉我就行。"
    ]
  },
  {
    pattern: /^不客气。有用药或服药提醒方面的问题，可以继续问我。?$/,
    variants: [
      "不用客气。有用药或服药提醒方面的问题，还可以继续问我。",
      "别客气。用药、吃药提醒上有疑问，随时来问我。",
      "没什么。关于用药或服药提醒的事，您接着问就行。"
    ]
  },
  {
    pattern: /^我在，您慢慢说，不着急。有什么需要我帮忙的，直接说就行。?$/,
    variants: [
      "我在呢，您慢慢讲，别着急。有什么要我帮忙的，直接跟我说就行。",
      "我在这儿，您不用急，慢慢说。需要我做什么，直接告诉我就好。",
      "我在，您慢慢来。要我帮什么忙，直接说一声吧。"
    ]
  },
  {
    pattern: /^看您笑得这么开心，我也跟着高兴。有用药或服药提醒问题，随时可以问我。?$/,
    variants: [
      "看您笑得这么开心，我也替您高兴。用药或服药提醒上有问题，随时问我。",
      "您笑得这么开心，我也很开心。有用药或服药提醒的事，随时来问我。",
      "看您这么高兴，我也跟着开心。用药或服药提醒上的问题，随时跟我说。"
    ]
  },
  {
    pattern: /^我在帮您核对用药和服药提醒。您有事可以直接说，比如问药怎么吃，或者让我帮您做什么。?$/,
    variants: [
      "我正帮您核对用药和服药提醒。您有事直接跟我说就行，比如问药怎么吃，或者让我帮您做什么。",
      "我现在帮您核对用药和服药提醒。有需要直接讲出来，比如问药怎么吃，或者要我做什么。",
      "我在帮您看着用药和服药提醒。您有事直接告诉我，比如药怎么吃，或者要我搭把手。"
    ]
  },
  {
    pattern: /^不客气，能帮到您就好。还有想聊的或想核对的，都可以继续说。?$/,
    variants: [
      "不用客气，能帮到您就好。还有想聊的或想核对的事，都可以接着跟我说。",
      "别客气，帮上您就好。还有想聊或想核对的内容，随时继续讲。",
      "没什么，能帮到您我就放心了。想继续聊或核对什么，都可以接着说。"
    ]
  }
];

function identityParaphrase(
  query: string,
  answer: string,
  variant: number,
  companionTone: boolean
): string | undefined {
  const normalized = query.replace(/\s+/g, "");
  if (
    !/(你是谁|你叫什么|你是什么|你是做什么|你能做什么|你能干什么|有什么功能)/.test(
      normalized
    )
  ) {
    return undefined;
  }
  const salutation =
    answer.match(/^([^，,。！？\n]{1,10})[，,]/)?.[1] || "";
  const prefix = salutation ? `${salutation}，` : "";
  if (companionTone) {
    if (
      /(能做什么|能干什么|有什么功能)/.test(normalized)
    ) {
      if (variant === 1) {
        return `${prefix}我是小智。用药上的事我能陪您一起核对，平时想聊聊、说说心里话也可以，您想先从哪件事说起？`;
      }
      return variant === 2
        ? `${prefix}我是小智，可以陪您说说心里话，也能帮您核对用药、记好提醒。您想先聊哪一件？`
        : `${prefix}我是小智，在这儿陪您。用药核对、记提醒可以找我，想聊几句也随时说，您先想从哪一件开始？`;
    }
    if (variant === 1) {
      return `${prefix}我是小智，智药有方·安心药伴的用药助手。用药上我会陪您一起核对、记好提醒，平时也可以听您慢慢说。`;
    }
    return variant === 2
      ? `${prefix}我在呢，我是小智。用药上有疑问可以慢慢问我，平时想聊天我也会认真听着。`
      : `${prefix}我是小智，会陪您一起看好用药、记好提醒；您想说说话，我也愿意慢慢听。`;
  }
  if (
    /(能做什么|能干什么|有什么功能)/.test(normalized)
  ) {
    if (variant === 1) {
      return `${prefix}我是小智，可以帮您核对用药安全、识别药品、记录服药提醒，也可以说明不同药物能否一起服用。`;
    }
    return variant === 2
      ? `${prefix}我是小智，拍照识药、用药核对、联合用药检查和服药提醒都可以由我协助完成。`
      : `${prefix}我是小智，可以陪您看药盒、核对当前用药和相互作用，也能帮您把服药提醒记好。`;
  }
  if (variant === 1) {
    return `${prefix}我是小智，智药有方·安心药伴的用药助手，主要为您提供用药安全、识药和服药提醒帮助。`;
  }
  return variant === 2
    ? `${prefix}我是小智，智药有方·安心药伴的用药助手。用药核对、药品识别和服药提醒问题都可以问我。`
    : `${prefix}我是小智，平时帮您核对药、认药盒，也会提醒您按时服药。`;
}

function applyPhraseRules(
  text: string,
  variant: Variant,
  companionTone: boolean
): string {
  let output = text;
  const saved: string[] = [];
  for (const rule of PHRASE_RULES) {
    const flags = rule.pattern.flags.includes("g")
      ? rule.pattern.flags
      : `${rule.pattern.flags}g`;
    const pattern = new RegExp(rule.pattern.source, flags);
    const replacements =
      companionTone && rule.companion
        ? rule.companion
        : rule.normal;
    output = output.replace(pattern, () => {
      const token = `\uE000${saved.length}\uE001`;
      saved.push(replacements[variant - 1]);
      return token;
    });
  }
  return output.replace(
    /\uE000(\d+)\uE001/g,
    (_, index: string) => saved[Number(index)]
  );
}

function splitSentenceUnits(text: string): string[] {
  return (
    text.match(/[^。！？!?]+[。！？!?]?/gu) || []
  ).filter(Boolean);
}

function rewriteConditionalSentence(
  sentence: string,
  variant: Variant
): string {
  if (/[？?]$/.test(sentence)) return sentence;
  const match = sentence.match(
    /^(?:如果|要是|一旦|万一)(.+?)[，,](请|需要|应|要|及时|尽快|立即|马上)([^。！？!?]+)([。！？!?]?)$/u
  );
  if (!match) return sentence;
  const condition = match[1].trim();
  const lead = match[2];
  const rest = match[3].trim();
  const punct = match[4] || "";
  if (!condition || !rest || /[？?]/.test(rest)) {
    return sentence;
  }
  let action: string;
  if (lead === "请") {
    action = `请${rest}`;
  } else if (
    ["及时", "尽快", "立即", "马上"].includes(lead)
  ) {
    action = `请${lead}${rest}`;
  } else {
    action = `${lead}${rest}`;
  }
  if (variant === 1) {
    return `要是${condition}，${action}${punct}`;
  }
  if (variant === 2) {
    return `${condition}时，${action}${punct}`;
  }
  return `${condition}的时候，${action}${punct}`;
}

function rewriteSequenceSentence(
  sentence: string,
  variant: Variant
): string {
  if (/[？?]$/.test(sentence)) return sentence;
  const match = sentence.match(
    /^(先.+?)[，,]?再(.+?)([。！？!?]?)$/u
  );
  if (!match) return sentence;
  const first = match[1].trim();
  const rest = match[2].trim();
  const punct = match[3] || "";
  if (!first || !rest) return sentence;
  if (variant === 1) return `${first}，再${rest}${punct}`;
  if (variant === 2) return `${first}，然后${rest}${punct}`;
  return `${first}，接着${rest}${punct}`;
}

function rewriteConjunctionSentence(
  sentence: string,
  variant: Variant
): string {
  if (/[？?]$/.test(sentence)) return sentence;
  const match = sentence.match(
    /^(.+?)[，,]\s*并(.+?)([。！？!?]?)$/u
  );
  if (!match) return sentence;
  const first = match[1].trim();
  const second = match[2].trim();
  const punct = match[3] || "";
  if (!first || !second) return sentence;
  if (variant === 1) return `${first}，并且${second}${punct}`;
  if (variant === 2) return `${first}，同时${second}${punct}`;
  return `${first}，还要${second}${punct}`;
}

function rewriteImperativeOrder(
  sentence: string,
  variant: Variant
): string {
  if (variant === 1 || /[？?]$/.test(sentence)) {
    return sentence;
  }
  const match = sentence.match(
    /^(请|建议您|建议|需要|要|记得)([^，,。！？!?]+)[，,](不要|先别|别|不能|避免|注意)([^，,。！？!?]+)([。！？!?]?)$/u
  );
  if (!match) return sentence;
  const lead = match[1];
  const first = match[2].trim();
  const neg = match[3];
  const second = match[4].trim();
  const punct = match[5] || "";
  const unsafe =
    /如果|要是|一旦|万一|先|首先|因为|所以|但是|不过|否则|以免|然后|接着/;
  if (
    !first ||
    !second ||
    unsafe.test(first) ||
    unsafe.test(second)
  ) {
    return sentence;
  }
  if (variant === 2) {
    return `${neg}${second}，${lead}${first}${punct}`;
  }
  return `${lead}${first}，同时${neg}${second}${punct}`;
}

function rewriteDosageDetails(
  sentence: string,
  variant: Variant
): string {
  if (variant === 1 || /[？?]$/.test(sentence)) {
    return sentence;
  }
  const punctMatch = sentence.match(/([。！？!?]?)$/u);
  const punct = punctMatch?.[1] || "";
  const body = punct ? sentence.slice(0, -1) : sentence;
  const clauses = body
    .split(/[，,]/u)
    .map((clause) => clause.trim())
    .filter(Boolean);
  if (clauses.length < 2) return sentence;
  const first = clauses[0];
  const details = clauses.slice(1);
  if (
    !first ||
    details.length > 3 ||
    !details.every(
      (detail) =>
        detail.length <= 16 &&
        /^(每次|每日|每天|一天|一次|早|午|晚|饭前|饭后|睡前|空腹|随餐|通常|一般|按医嘱|遵医嘱|固定|时间)/.test(
          detail
        )
    )
  ) {
    return sentence;
  }
  if (
    !/^(请|按|服|吃|用|建议|需要|要)/.test(first) &&
    !/(?:片|胶囊|颗粒|丸|口服液|注射剂|软膏|药)/.test(first)
  ) {
    return sentence;
  }
  if (details.length === 1) {
    return variant === 2
      ? `${details[0]}，${first}${punct}`
      : `${first}，具体是${details[0]}${punct}`;
  }
  if (details.length === 2) {
    return variant === 2
      ? `${first}，${details[1]}，${details[0]}${punct}`
      : `${first}，具体是${details[0]}，${details[1]}${punct}`;
  }
  return variant === 2
    ? `${first}，${[...details].reverse().join("，")}${punct}`
    : `${first}，具体是${details.join("，")}${punct}`;
}

function rewriteRelationSentence(
  sentence: string,
  variant: Variant
): string {
  if (/[？?]$/.test(sentence)) return sentence;
  const match = sentence.match(
    /^(.+?)与(.+?)(有关|有关系|相关)([。！？!?]?)$/u
  );
  if (!match) return sentence;
  const left = match[1].trim();
  const right = match[2].trim();
  const tail = match[3];
  const punct = match[4] || "";
  if (!left || !right) return sentence;
  if (tail === "有关") {
    if (variant === 1) return `${left}和${right}有关${punct}`;
    if (variant === 2) return `${left}跟${right}有关系${punct}`;
    return `${left}和${right}存在关联${punct}`;
  }
  if (tail === "有关系") {
    if (variant === 1) return `${left}和${right}有关${punct}`;
    if (variant === 2) return `${left}跟${right}有关系${punct}`;
    return `${left}同${right}有关系${punct}`;
  }
  if (variant === 1) return `${left}和${right}相关${punct}`;
  if (variant === 2) return `${left}跟${right}相关${punct}`;
  return `${left}与${right}有一定关联${punct}`;
}

function rewriteSentence(
  sentence: string,
  variant: Variant,
  companionTone: boolean
): string {
  let result = sentence;
  result = rewriteConditionalSentence(result, variant);
  result = rewriteSequenceSentence(result, variant);
  result = rewriteConjunctionSentence(result, variant);
  result = rewriteImperativeOrder(result, variant);
  result = rewriteDosageDetails(result, variant);
  result = rewriteRelationSentence(result, variant);
  result = applyPhraseRules(result, variant, companionTone);
  if (variant === 3) {
    if (result.startsWith("请问")) {
      return result;
    }
    if (result.startsWith("请您")) {
      return `记得${result.slice(2)}`;
    }
    if (result.startsWith("请")) {
      return `记得${result.slice(1)}`;
    }
  }
  return result;
}

function isSafeAdviceSentence(sentence: string): boolean {
  if (/[？?]$/.test(sentence)) return false;
  if (!/[。！!]$/.test(sentence)) return false;
  if (
    /^(?:如果|要是|一旦|万一|因为|由于|所以|因此|但是|不过|但|同时|另外|还有|然后|接着|最后|总之)/.test(
      sentence
    )
  ) {
    return false;
  }
  if (
    /120|急救|急诊|立即|马上|赶紧|尽快|突然|严重|危险/.test(
      sentence
    )
  ) {
    return false;
  }
  if (
    /这(?:种|些|个)|那(?:种|些|个)|上述|该药|它|其/.test(
      sentence
    )
  ) {
    return false;
  }
  return /请|不要|先别|别|注意|建议|尽量|避免|每天|每日|服用|服药|吃|测量|记录|联系|咨询|查看|核对|观察|药名|剂量|医生|药师/.test(
    sentence
  );
}

function rewriteSentenceOrder(
  units: string[],
  variant: Variant
): string[] {
  if (units.length !== 2) return units;
  if (!units.every(isSafeAdviceSentence)) return units;
  if (
    variant === 2 &&
    /^(?:不要|不能|别|先别|避免)/.test(units[0])
  ) {
    return units;
  }
  if (variant === 2) {
    return [units[1], units[0]];
  }
  if (variant === 3) {
    if (
      units[0].length < 8 ||
      /^(?:另外|同时|还有|此外)/.test(units[1]) ||
      /同时/.test(units[1])
    ) {
      return units;
    }
    return [units[0], `另外，${units[1]}`];
  }
  return units;
}

function cleanupText(text: string): string {
  return text
    .replace(/，{2,}/g, "，")
    .replace(/。{2,}/g, "。")
    .replace(/，。/g, "。")
    .replace(/，([！？])/g, "$1")
    .replace(/。，/g, "。")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function rewriteProse(
  body: string,
  variant: Variant,
  companionTone: boolean
): string {
  const trimmed = body.trim();
  const template = DIALOGUE_TEMPLATES.find((item) =>
    item.pattern.test(trimmed)
  );
  if (template) return template.variants[variant - 1];
  const units = splitSentenceUnits(body);
  if (!units.length) return body;
  const rewritten = units.map((unit) => {
    return rewriteSentence(unit, variant, companionTone);
  });
  return cleanupText(
    rewriteSentenceOrder(rewritten, variant).join("")
  );
}

function paraphraseLine(
  line: string,
  variant: Variant,
  companionTone: boolean
): string {
  if (!line.trim()) return line;
  if (
    /^\s*\|/.test(line) ||
    /^\s*[\-*_]{3,}\s*$/.test(line)
  ) {
    return line;
  }
  const prefix =
    line.match(
      /^(\s*(?:#{1,6}\s+|[-*]\s+|\d+\.\s+|>\s*)?)/
    )?.[1] || "";
  if (/^#{1,6}\s+/.test(prefix)) {
    return line;
  }
  const originalBody = line.slice(prefix.length);
  const body = stripMetaOpening(originalBody).trim();
  if (!body) return line;
  return `${prefix}${rewriteProse(
    body,
    variant,
    companionTone
  )}`;
}

function paraphraseText(
  text: string,
  variant: Variant,
  companionTone: boolean
): string {
  return text
    .split("\n")
    .map((line) =>
      paraphraseLine(line, variant, companionTone)
    )
    .join("\n")
    .trim();
}

function normalizedComparableText(value: string): string {
  return stripMetaOpening(value)
    .replace(/^[#>*\-\d\s.、|_]+/gm, "")
    .replace(/[*_`#|>\-]/g, "")
    .replace(/[\s，。！？.!?；;：:、（）()]/g, "")
    .toLowerCase();
}

function characterPairs(value: string): string[] {
  if (value.length < 2) return value ? [value] : [];
  return Array.from(
    { length: value.length - 1 },
    (_, index) => value.slice(index, index + 2)
  );
}

function answerSimilarity(
  previous: string,
  candidate: string
): number {
  const left = normalizedComparableText(previous);
  const right = normalizedComparableText(candidate);
  if (!left && !right) return 1;
  if (!left || !right) return 0;
  if (left === right) return 1;
  const leftPairs = characterPairs(left);
  const rightPairs = characterPairs(right);
  if (!leftPairs.length || !rightPairs.length) {
    return Math.abs(left.length - right.length) >= 2
      ? 0
      : 1;
  }
  const counts = new Map<string, number>();
  for (const pair of leftPairs) {
    counts.set(pair, (counts.get(pair) || 0) + 1);
  }
  let common = 0;
  for (const pair of rightPairs) {
    const count = counts.get(pair) || 0;
    if (count > 0) {
      common += 1;
      counts.set(pair, count - 1);
    }
  }
  return (2 * common) / (leftPairs.length + rightPairs.length);
}

/**
 * 只改标点、换行或 Markdown 形式不算真正重新表达。
 * 用相邻两字片段估算语句相似度，差异太小则继续换一种自然说法。
 */
export function hasMeaningfulAnswerVariation(
  previous: string,
  candidate: string
): boolean {
  const left = normalizedComparableText(previous);
  const right = normalizedComparableText(candidate);
  if (!left || !right || left === right) return false;
  const leftPairs = characterPairs(left);
  const rightPairs = characterPairs(right);
  if (!leftPairs.length || !rightPairs.length) {
    return Math.abs(left.length - right.length) >= 2;
  }
  const counts = new Map<string, number>();
  for (const pair of leftPairs) {
    counts.set(pair, (counts.get(pair) || 0) + 1);
  }
  let common = 0;
  for (const pair of rightPairs) {
    const count = counts.get(pair) || 0;
    if (count > 0) {
      common += 1;
      counts.set(pair, count - 1);
    }
  }
  const similarity =
    (2 * common) / (leftPairs.length + rightPairs.length);
  return similarity < 0.96 || Math.abs(left.length - right.length) >= 4;
}

export function varyRegeneratedAnswer(
  answer: string,
  _mode: AnswerMode,
  query: string,
  seed: number,
  options: {
    companionTone?: boolean;
    previousAnswer?: string;
  } = {}
): string {
  const text = answer.trim();
  const numericSeed = Math.abs(Math.floor(seed));
  const cleaned = stripMetaOpening(text);
  if (numericSeed === 0) return cleaned;
  const preferredVariant = (1 +
    ((numericSeed - 1) % 3)) as Variant;
  const variants: Variant[] = [
    preferredVariant,
    ((preferredVariant % 3) + 1) as Variant,
    (((preferredVariant + 1) % 3) + 1) as Variant
  ];
  const companionTone = options.companionTone === true;
  const previousAnswer =
    options.previousAnswer?.trim() || cleaned;
  let best = cleaned;
  let bestSimilarity = answerSimilarity(previousAnswer, best);
  let bestChanged = false;

  for (const variant of variants) {
    const identity = identityParaphrase(
      query,
      text,
      variant,
      companionTone
    );
    const candidate = (
      identity || paraphraseText(text, variant, companionTone)
    ).trim();
    if (!candidate) continue;
    const changed =
      normalizedComparableText(candidate) !==
      normalizedComparableText(text);
    if (changed) {
      if (
        hasMeaningfulAnswerVariation(
          previousAnswer,
          candidate
        ) ||
        (!bestChanged &&
          answerSimilarity(previousAnswer, candidate) <
            0.985)
      ) {
        return candidate;
      }
    }
    const similarity = answerSimilarity(
      previousAnswer,
      candidate
    );
    if (
      (changed && !bestChanged) ||
      (changed === bestChanged && similarity < bestSimilarity)
    ) {
      best = candidate;
      bestSimilarity = similarity;
      bestChanged = changed;
    }
  }

  return best;
}
