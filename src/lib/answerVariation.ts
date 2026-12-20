type AnswerMode = "quick" | "safety" | "detailed";

function stripMetaOpening(text: string): string {
  return text
    .trim()
    .replace(
      /^(?:结论|直接回答|直接说重点|直说重点|直接讲重点|简短说明|可以这样理解|从目前情况看|从目前来看|最要紧的是|简单来说)：?[\s，,、]*/,
      ""
    );
}

const PARAPHRASE_RULES: Array<
  Array<[RegExp, string]>
> = [
  [],
  [
    [/请及时/g, "请尽快"],
    [/请不要/g, "先别"],
    [/不要/g, "先别"],
    [/不能/g, "先不要"],
    [/必须/g, "一定要"],
    [/应该/g, "最好"],
    [/可能/g, "也许"],
    [/目前没有发现/g, "现在暂时没发现"],
    [/没有发现/g, "暂时没发现"],
    [/需要时间/g, "要花点时间"],
    [/需要联系/g, "可以先联系"],
    [/需要查看/g, "可以先看看"],
    [/需要注意/g, "要多留意"],
    [/需要咨询/g, "可以问问"],
    [/需要核对/g, "可以先核对"],
    [/需要/g, "要"],
    [/建议/g, "最好"],
    [/查看/g, "看看"],
    [/联系医生或药师/g, "问问医生或药师"],
    [/联系医生/g, "问问医生"],
    [/联系药师/g, "问问药师"],
    [/立即/g, "马上"],
    [/尽快/g, "早点"],
    [/注意/g, "留意"],
    [/出现/g, "要是出现"],
    [/如果/g, "要是"],
    [/但是/g, "不过"],
    [/目前/g, "现在"],
    [/可以/g, "能"],
    [/帮您/g, "陪您"],
    [/以及/g, "和"],
    [/是否/g, "有没有"],
    [/每次/g, "一次"],
    [/每天/g, "一天"],
    [/服用/g, "吃"],
    [/使用/g, "用"],
    [/^请(?!您|你)/, "请您"]
  ],
  [
    [/请及时/g, "请尽早"],
    [/请不要/g, "别"],
    [/不要/g, "别"],
    [/不能/g, "不宜"],
    [/必须/g, "一定要"],
    [/应该/g, "该"],
    [/可能/g, "或许"],
    [/目前没有发现/g, "眼下暂时没发现"],
    [/没有发现/g, "暂时没发现"],
    [/需要时间/g, "得花些时间"],
    [/需要联系/g, "记得联系"],
    [/需要查看/g, "先看看"],
    [/需要注意/g, "要留心"],
    [/需要咨询/g, "可以咨询"],
    [/需要核对/g, "先核对一下"],
    [/需要/g, "要"],
    [/建议/g, "不妨"],
    [/查看/g, "核对一下"],
    [/联系医生或药师/g, "找医生或药师问一下"],
    [/联系医生/g, "找医生问一下"],
    [/联系药师/g, "找药师问一下"],
    [/立即/g, "立刻"],
    [/尽快/g, "抓紧"],
    [/注意/g, "留心"],
    [/出现/g, "有"],
    [/如果/g, "要是"],
    [/但是/g, "不过"],
    [/目前/g, "眼下"],
    [/已经/g, "都"],
    [/可以/g, "能"],
    [/帮您/g, "陪您"],
    [/以及/g, "和"],
    [/或者/g, "还是"],
    [/是否/g, "是不是"],
    [/怎么/g, "怎样"],
    [/每次/g, "每回"],
    [/使用/g, "用"]
  ],
  [
    [/请及时/g, "赶紧"],
    [/请不要/g, "咱们先别"],
    [/不要/g, "咱们先别"],
    [/不能/g, "不适合"],
    [/必须/g, "得"],
    [/应该/g, "要"],
    [/可能/g, "容易"],
    [/目前没有发现/g, "现在还没发现"],
    [/没有发现/g, "还没发现"],
    [/需要时间/g, "得花点时间"],
    [/需要联系/g, "记得问问"],
    [/需要查看/g, "记得看看"],
    [/需要注意/g, "要多当心"],
    [/需要咨询/g, "问问"],
    [/需要核对/g, "记得核对"],
    [/需要/g, "要"],
    [/建议/g, "您可以"],
    [/查看/g, "看清楚"],
    [/联系医生或药师/g, "向医生或药师问清楚"],
    [/联系医生/g, "向医生问清楚"],
    [/联系药师/g, "向药师问清楚"],
    [/立即/g, "赶紧"],
    [/尽快/g, "尽早"],
    [/注意/g, "当心"],
    [/出现/g, "一旦出现"],
    [/如果/g, "要是"],
    [/但是/g, "不过"],
    [/目前/g, "到现在"],
    [/可以/g, "能"],
    [/陪您/g, "陪着您"],
    [/以及/g, "和"],
    [/是否/g, "有没有"],
    [/每次/g, "每一回"],
    [/每天/g, "每日"],
    [/服用/g, "吃药"],
    [/使用/g, "用"],
    [/^请(?!您|你)/, "麻烦您"]
  ]
];

const COMPANION_PARAPHRASE_RULES: Array<
  Array<[RegExp, string]>
> = [
  [],
  [
    [/请不要/g, "先别"],
    [/不要/g, "先别"],
    [/建议/g, "不妨"],
    [/(^|[^也])可以/g, "$1也可以"],
    [/需要联系/g, "可以联系"],
    [/需要查看/g, "可以先看看"],
    [/需要注意/g, "要多留心"],
    [/需要咨询/g, "可以咨询"],
    [/需要核对/g, "可以核对"],
    [/查看/g, "看看"],
    [/联系/g, "找"],
    [/立即/g, "这就"],
    [/尽快/g, "早点"],
    [/注意/g, "留心"],
    [/如果/g, "要是"],
    [/目前/g, "眼下"],
    [/但是/g, "不过"]
  ],
  [
    [/请不要/g, "不用急着"],
    [/不要/g, "别着急"],
    [/建议/g, "最好"],
    [/(^|[^还])可以/g, "$1还能"],
    [/需要联系/g, "最好联系"],
    [/需要查看/g, "最好先核对"],
    [/需要注意/g, "最好多留意"],
    [/需要咨询/g, "可以咨询"],
    [/需要核对/g, "最好先核对"],
    [/查看/g, "核对一下"],
    [/联系/g, "问问"],
    [/立即/g, "赶紧"],
    [/尽快/g, "抽空"],
    [/注意/g, "多留意"],
    [/如果/g, "要是"],
    [/目前/g, "现在"],
    [/但是/g, "不过"]
  ],
  [
    [/请不要/g, "咱们先别"],
    [/不要/g, "咱们先别"],
    [/建议/g, "您也可以"],
    [/(^|[^也])可以/g, "$1也能"],
    [/需要联系/g, "记得联系"],
    [/需要查看/g, "记得看看"],
    [/需要注意/g, "多留心"],
    [/需要咨询/g, "问问"],
    [/需要核对/g, "核对一下"],
    [/查看/g, "看看"],
    [/联系/g, "问问"],
    [/立即/g, "这就去"],
    [/尽快/g, "早点"],
    [/注意/g, "留心"],
    [/如果/g, "要是"],
    [/目前/g, "现在"],
    [/但是/g, "不过"]
  ]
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

function paraphraseLine(
  line: string,
  variant: number,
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
  let body = stripMetaOpening(line.slice(prefix.length));
  const rules = companionTone
    ? COMPANION_PARAPHRASE_RULES
    : PARAPHRASE_RULES;
  for (const [pattern, replacement] of rules[variant] || []) {
    body = body.replace(pattern, replacement);
  }
  return `${prefix}${body}`;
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
  if (numericSeed === 0) return stripMetaOpening(text);
  const preferredVariant = 1 + ((numericSeed - 1) % 3);
  const variants = [
    preferredVariant,
    (preferredVariant % 3) + 1,
    ((preferredVariant + 1) % 3) + 1
  ];
  const companionTone = options.companionTone === true;
  let fallback = stripMetaOpening(text);

  for (const variant of variants) {
    const identity = identityParaphrase(
      query,
      text,
      variant,
      companionTone
    );
    const candidate =
      identity ||
      text
        .split("\n")
        .map((line) =>
          paraphraseLine(line, variant, companionTone)
        )
        .join("\n")
        .trim();
    fallback = candidate;
    if (
      options.previousAnswer
        ? hasMeaningfulAnswerVariation(
            options.previousAnswer,
            candidate
          )
        : normalizedComparableText(candidate) !==
          normalizedComparableText(text)
    ) {
      return candidate;
    }
  }

  return fallback;
}
