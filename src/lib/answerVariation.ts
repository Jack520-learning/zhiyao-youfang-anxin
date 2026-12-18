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
    [/请不要/g, "请勿"],
    [/不要/g, "请勿"],
    [/不能/g, "不可"],
    [/必须/g, "务必"],
    [/应该/g, "应当"],
    [/可能/g, "也许"],
    [/没有/g, "未"],
    [/需要联系/g, "应联系"],
    [/需要查看/g, "应查看"],
    [/需要注意/g, "应注意"],
    [/需要咨询/g, "应咨询"],
    [/需要核对/g, "应核对"],
    [/建议/g, "最好"],
    [/查看/g, "核对"],
    [/联系医生或药师/g, "向医生或药师咨询"],
    [/联系医生/g, "向医生咨询"],
    [/联系药师/g, "向药师咨询"],
    [/立即/g, "马上"],
    [/尽快/g, "尽早"],
    [/注意/g, "留意"],
    [/出现/g, "发生"],
    [/如果/g, "若"],
    [/但是/g, "不过"],
    [/目前/g, "现在"],
    [/已经/g, "已"],
    [/可以/g, "能够"],
    [/帮您/g, "为您"],
    [/陪着您/g, "和您一起"],
    [/以及/g, "和"],
    [/或者/g, "或"],
    [/是否/g, "能否"],
    [/怎么/g, "如何"],
    [/^请(?!您|你|勿)/, "请您"]
  ],
  [
    [/请及时/g, "请尽早"],
    [/请不要/g, "别"],
    [/不要/g, "别"],
    [/不能/g, "不宜"],
    [/必须/g, "一定要"],
    [/应该/g, "应"],
    [/可能/g, "或许"],
    [/没有/g, "尚未"],
    [/需要联系/g, "应联系"],
    [/需要查看/g, "应查阅"],
    [/需要注意/g, "应注意"],
    [/需要咨询/g, "应咨询"],
    [/需要核对/g, "应核对"],
    [/建议/g, "宜"],
    [/查看/g, "查阅"],
    [/联系医生或药师/g, "咨询医生或药师"],
    [/联系医生/g, "向医生咨询"],
    [/联系药师/g, "向药师咨询"],
    [/立即/g, "立刻"],
    [/尽快/g, "抓紧"],
    [/注意/g, "留心"],
    [/出现/g, "发生"],
    [/如果/g, "要是"],
    [/但是/g, "但"],
    [/目前/g, "当前"],
    [/已经/g, "都已"],
    [/可以/g, "可"],
    [/帮您/g, "协助您"],
    [/陪着您/g, "陪伴您"],
    [/以及/g, "及"],
    [/或者/g, "还是"],
    [/是否/g, "是不是"],
    [/怎么/g, "怎样"],
    [/^请(?!您|你|务必)/, "请务必"]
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
      return variant === 1
        ? `${prefix}我在呢。用药上的事我能陪您一起核对，平时想聊聊、说说心里话也可以，您想先从哪件事说起？`
        : `${prefix}我可以陪您说说心里话，也能帮您核对用药、记好提醒。您想先聊哪一件？`;
    }
    return variant === 1
      ? `${prefix}我是智药有方·安心药伴。用药上我会陪您一起核对、记好提醒，平时也可以听您慢慢说。`
      : `${prefix}我在呢，我是智药有方·安心药伴。用药上有疑问可以慢慢问我，平时想聊天我也会认真听着。`;
  }
  if (
    /(能做什么|能干什么|有什么功能)/.test(normalized)
  ) {
    return variant === 1
      ? `${prefix}我可以帮您核对用药安全、识别药品、记录服药提醒，也可以说明不同药物能否一起服用。`
      : `${prefix}拍照识药、用药核对、联合用药检查和服药提醒，都可以由我协助完成。`;
  }
  return variant === 1
    ? `${prefix}我是智药有方·安心药伴，主要为您提供家庭用药协助，包括用药安全、识药和服药提醒。`
    : `${prefix}这里是智药有方·安心药伴，您的家庭用药助手。用药核对、药品识别和服药提醒问题都可以问我。`;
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

export function varyRegeneratedAnswer(
  answer: string,
  _mode: AnswerMode,
  query: string,
  seed: number,
  options: { companionTone?: boolean } = {}
): string {
  const text = answer.trim();
  const variant = Math.abs(Math.floor(seed)) % 3;
  if (variant === 0) return stripMetaOpening(text);
  const companionTone = options.companionTone === true;
  const identity = identityParaphrase(
    query,
    text,
    variant,
    companionTone
  );
  if (identity) return identity;
  return text
    .split("\n")
    .map((line) =>
      paraphraseLine(line, variant, companionTone)
    )
    .join("\n")
    .trim();
}
