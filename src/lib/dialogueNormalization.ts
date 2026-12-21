const LEADING_REPEATABLE_PHRASES = [
  "现在",
  "今日",
  "今天",
  "那个",
  "这个",
  "就是",
  "请问",
  "麻烦",
  "帮我",
  "我想",
  "我要",
  "你好",
  "谢谢",
  "吃药",
  "服药",
  "用药"
];

const INLINE_REPEATABLE_PHRASES = [
  "现在",
  "那个",
  "这个",
  "就是"
];

const STUTTERABLE_LEADING_CHARACTERS =
  /^([我你他她它这那能可要就是有在还])(?:[\s，,、]*)\1+/u;
const STUTTERABLE_INLINE_SINGLE_CHARACTERS =
  /([我你他她它这那能可要就是有在还])(?:[\s，,、]*)\1+/gu;
// Three identical action words in a row are much more likely to be an ASR
// stutter than normal speech, while “吃吃看”“去去就来” must stay intact.
const STUTTERED_REPEATED_ACTION =
  /([吃去来喝看走说想问])[，,、\s]*\1[，,、\s]*\1+/gu;
const PROTECTED_REPEATED_EXPRESSIONS = [
  "的的确确",
  "是是非非",
  "一点儿一点儿",
  "吃吃看",
  "去去就来"
];
const NON_SEMANTIC_INTERJECTION =
  /^(?:(?:唉|哎|哎呀|哎哟|唉哟|唉声叹气|呃|额|唔)[\s，,、。.!！?？…~～-]*)+$/u;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 语音识别常把句首词重复转写。这里只清理高确定性的口头重复，
 * 不处理正常叠词，避免把“一步一步走”错误缩成“一步走”。
 */
export function normalizeDialogueInput(value: string): string {
  let text = String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
  if (!text) return "";
  const protectedTokens = PROTECTED_REPEATED_EXPRESSIONS.map(
    (expression, index) => ({
      expression,
      token: `\uE000${index}\uE001`
    })
  );
  for (const entry of protectedTokens) {
    text = text.replaceAll(entry.token, "");
    text = text.replaceAll(
      entry.expression,
      entry.token
    );
  }

  for (const phrase of LEADING_REPEATABLE_PHRASES) {
    const escaped = escapeRegExp(phrase);
    text = text.replace(
      new RegExp(
        `^(${escaped})(?:[\\s，,、]*\\1)+`,
        "iu"
      ),
      "$1"
    );
  }

  // 较长词连续重复两次，或任意两字词连续重复三次以上，基本可确认
  // 属于口吃/识别重复；两字词只重复两次时保留，保护“一步一步”等表达。
  text = text.replace(
    /^([\u4e00-\u9fa5A-Za-z]{3,8})(?:[\s，,、]*)\1+/u,
    "$1"
  );
  text = text.replace(
    /^([\u4e00-\u9fa5A-Za-z]{2,8}?)(?:[\s，,、]*)\1{2,}/u,
    "$1"
  );

  for (const phrase of INLINE_REPEATABLE_PHRASES) {
    const escaped = escapeRegExp(phrase);
    text = text.replace(
      new RegExp(`(${escaped})(?:[\\s，,、]*\\1)+`, "giu"),
      "$1"
    );
  }

  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(
      STUTTERABLE_LEADING_CHARACTERS,
      "$1"
    );
    text = text.replace(
      STUTTERABLE_INLINE_SINGLE_CHARACTERS,
      "$1"
    );
    text = text.replace(
      STUTTERED_REPEATED_ACTION,
      "$1"
    );
  }
  for (const entry of protectedTokens) {
    text = text.replaceAll(entry.token, entry.expression);
  }

  return text
    .replace(/\s+/g, " ")
    .replace(/\s+([，。！？；：,.!?;:])/g, "$1")
    .replace(/([，。！？；：,.!?;:])\1+/g, "$1")
    .trim();
}

/**
 * 只拦住叹气、迟疑或纯标点，不拦截“药”“疼”“嗯”等可能是有效回答的内容。
 */
export function isNonSemanticDialogueInput(
  value: string
): boolean {
  const normalized = normalizeDialogueInput(value);
  if (!normalized) return true;
  const withoutPunctuation = normalized.replace(
    /[\s，,、。.!！?？…~～-]/g,
    ""
  );
  return (
    !withoutPunctuation ||
    NON_SEMANTIC_INTERJECTION.test(normalized)
  );
}
