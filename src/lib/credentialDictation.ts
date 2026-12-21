export type SpokenCredentialKind =
  | "account"
  | "password"
  | "familyCode";

export interface NormalizeSpokenCredentialOptions {
  kind: SpokenCredentialKind;
}

type CaseMode = "upper" | "lower";

interface RawToken {
  type: "latin" | "digits" | "han" | "symbol";
  value: string;
  separated: boolean;
}

type HanSpellingPart =
  | { kind: "case"; mode: CaseMode }
  | { kind: "letter"; value: string }
  | { kind: "digit"; value: string }
  | { kind: "underscore" };

const CHINESE_DIGIT_VALUES: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  壹: 1,
  幺: 1,
  二: 2,
  贰: 2,
  两: 2,
  俩: 2,
  三: 3,
  叁: 3,
  四: 4,
  肆: 4,
  五: 5,
  伍: 5,
  六: 6,
  陆: 6,
  七: 7,
  柒: 7,
  拐: 7,
  八: 8,
  捌: 8,
  九: 9,
  玖: 9,
  勾: 9
};

const CHINESE_DIGITS: Record<string, string> = {
  零: "0",
  〇: "0",
  洞: "0",
  一: "1",
  壹: "1",
  幺: "1",
  二: "2",
  贰: "2",
  两: "2",
  俩: "2",
  三: "3",
  叁: "3",
  四: "4",
  肆: "4",
  五: "5",
  伍: "5",
  六: "6",
  陆: "6",
  七: "7",
  柒: "7",
  拐: "7",
  八: "8",
  捌: "8",
  九: "9",
  玖: "9",
  勾: "9"
};

const ENGLISH_DIGITS: Record<string, string> = {
  zero: "0",
  oh: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9"
};

const NATO_LETTERS: Record<string, string> = {
  alpha: "A",
  alfa: "A",
  bravo: "B",
  charlie: "C",
  delta: "D",
  echo: "E",
  foxtrot: "F",
  golf: "G",
  hotel: "H",
  india: "I",
  juliett: "J",
  juliet: "J",
  kilo: "K",
  lima: "L",
  mike: "M",
  november: "N",
  oscar: "O",
  papa: "P",
  quebec: "Q",
  romeo: "R",
  sierra: "S",
  tango: "T",
  uniform: "U",
  victor: "V",
  whiskey: "W",
  whisky: "W",
  xray: "X",
  yankee: "Y",
  zulu: "Z"
};

const CHINESE_LETTER_PHRASES: Record<string, string | "_"> = {
  艾克斯: "X",
  爱克斯: "X",
  埃克斯: "X",
  艾克思: "X",
  艾可斯: "X",
  达布留: "W",
  达不溜: "W",
  达布溜: "W",
  达伯留: "W",
  大不留: "W",
  大不溜: "W",
  打不溜: "W",
  艾弗: "F",
  艾夫: "F",
  爱弗: "F",
  爱夫: "F",
  埃弗: "F",
  埃夫: "F",
  诶弗: "F",
  诶夫: "F",
  艾尺: "H",
  爱尺: "H",
  埃尺: "H",
  诶尺: "H",
  艾奇: "H",
  爱奇: "H",
  艾勒: "L",
  爱勒: "L",
  艾尔: "L",
  埃尔: "L",
  诶勒: "L",
  诶尔: "L",
  艾姆: "M",
  爱姆: "M",
  艾木: "M",
  爱木: "M",
  埃姆: "M",
  诶姆: "M",
  艾斯: "S",
  爱斯: "S",
  埃斯: "S",
  艾丝: "S",
  爱丝: "S",
  阿尔: "R",
  啊儿: "R",
  啊尔: "R",
  下划线: "_",
  下横线: "_",
  底线: "_"
};

const CHINESE_LETTER_CHARS: Record<string, string> = {
  诶: "A",
  欸: "A",
  埃: "A",
  挨: "A",
  比: "B",
  必: "B",
  币: "B",
  毕: "B",
  西: "C",
  希: "C",
  溪: "C",
  迪: "D",
  帝: "D",
  蒂: "D",
  伊: "E",
  衣: "E",
  依: "E",
  医: "E",
  吉: "G",
  机: "G",
  基: "G",
  杰: "J",
  开: "K",
  凯: "K",
  艾: "I",
  爱: "I",
  哎: "I",
  恩: "N",
  嗯: "N",
  欧: "O",
  哦: "O",
  噢: "O",
  批: "P",
  匹: "P",
  皮: "P",
  丘: "Q",
  秋: "Q",
  扣: "Q",
  提: "T",
  梯: "T",
  踢: "T",
  优: "U",
  悠: "U",
  尤: "U",
  维: "V",
  微: "V",
  薇: "V",
  威: "V",
  歪: "Y",
  贼: "Z",
  泽: "Z"
};

const CHINESE_LETTER_PHRASE_KEYS = Object.keys(
  CHINESE_LETTER_PHRASES
).sort((left, right) => right.length - left.length);

const ENGLISH_CASE_MARKERS: Record<string, CaseMode> = {
  capital: "upper",
  uppercase: "upper",
  upper: "upper",
  big: "upper",
  lowercase: "lower",
  lower: "lower",
  small: "lower"
};

const CREDENTIAL_SYMBOLS = new Set([
  "_",
  "-",
  "@",
  "#",
  "$",
  "%",
  "&",
  "*",
  "+",
  "=",
  "/"
]);

const CHINESE_LABEL_PATTERNS: Record<
  SpokenCredentialKind,
  RegExp
> = {
  account:
    /^(?:请?(?:帮我)?(?:输入|填写|注册|记录)?(?:一下)?(?:我的)?(?:登录)?(?:账号|帐号|账户|帐户|用户名))\s*(?:是|叫|为)?[\s：:,，]*/u,
  password:
    /^(?:请?(?:帮我)?(?:输入|填写|记录)?(?:一下)?(?:我的)?(?:登录)?(?:密码|口令))\s*(?:是|为)?[\s：:,，]*/u,
  familyCode:
    /^(?:请?(?:帮我)?(?:输入|填写|记录)?(?:一下)?(?:我的)?(?:家庭\s*)?(?:连接码|链接码|邀请码|家庭码))\s*(?:是|为)?[\s：:,，]*/u
};

const ENGLISH_LABEL_PATTERNS: Record<
  SpokenCredentialKind,
  RegExp
> = {
  account:
    /^(?:(?:my|the)\s+)?(?:login\s+)?(?:account(?:\s+name)?|username)(?:\s+is)?[\s:：,，-]*/iu,
  password:
    /^(?:(?:my|the)\s+)?password(?:\s+is)?[\s:：,，-]*/iu,
  familyCode:
    /^(?:(?:my|the)\s+)?(?:family\s+)?(?:connection\s+)?(?:code)(?:\s+is)?[\s:：,，-]*/iu
};

const EDGE_PUNCTUATION =
  /^[\s，。,.!?！？;；:：、~～"'“”‘’（）()【】[\]{}《》「」『』]+|[\s，。,.!?！？;；:：、~～"'“”‘’（）()【】[\]{}《》「」『』]+$/g;

function isHanChar(char: string): boolean {
  return /[\u3007\u3400-\u9fff]/u.test(char);
}

function isLatinChar(char: string): boolean {
  return /[A-Za-z]/.test(char);
}

function stripCredentialLabel(
  input: string,
  kind: SpokenCredentialKind
): string {
  const text = input.trim();
  const chineseMatch = text.match(CHINESE_LABEL_PATTERNS[kind]);
  if (chineseMatch?.[0]) {
    return text.slice(chineseMatch[0].length);
  }
  const englishMatch = text.match(ENGLISH_LABEL_PATTERNS[kind]);
  if (englishMatch?.[0]) {
    return text.slice(englishMatch[0].length);
  }
  return text;
}

function tokenizeSpokenCredential(value: string): RawToken[] {
  const tokens: RawToken[] = [];
  let index = 0;
  let separated = false;
  while (index < value.length) {
    const char = value[index];
    if (isLatinChar(char)) {
      let end = index + 1;
      while (end < value.length && isLatinChar(value[end])) end += 1;
      tokens.push({
        type: "latin",
        value: value.slice(index, end),
        separated
      });
      separated = false;
      index = end;
      continue;
    }
    if (/[0-9]/.test(char)) {
      let end = index + 1;
      while (end < value.length && /[0-9]/.test(value[end])) end += 1;
      tokens.push({
        type: "digits",
        value: value.slice(index, end),
        separated
      });
      separated = false;
      index = end;
      continue;
    }
    if (isHanChar(char)) {
      let end = index + 1;
      while (end < value.length && isHanChar(value[end])) end += 1;
      tokens.push({
        type: "han",
        value: value.slice(index, end),
        separated
      });
      separated = false;
      index = end;
      continue;
    }
    if (CREDENTIAL_SYMBOLS.has(char)) {
      tokens.push({
        type: "symbol",
        value: char,
        separated
      });
      separated = false;
      index += 1;
      continue;
    }
    separated = true;
    index += 1;
  }
  return tokens;
}

function parseChineseNumberExpression(
  value: string
): string | null {
  if (!/[十百千万]/.test(value)) return null;
  if (!/^[零〇一二贰两俩三叁四肆五伍六陆七柒八捌九玖十百千万]+$/u.test(value)) {
    return null;
  }
  let total = 0;
  let section = 0;
  let current = 0;
  for (const char of value) {
    const digit = CHINESE_DIGIT_VALUES[char];
    if (digit !== undefined) {
      current = digit;
      continue;
    }
    if (char === "十") {
      section += (current || 1) * 10;
      current = 0;
      continue;
    }
    if (char === "百") {
      section += (current || 1) * 100;
      current = 0;
      continue;
    }
    if (char === "千") {
      section += (current || 1) * 1000;
      current = 0;
      continue;
    }
    if (char === "万") {
      total += (section + current) * 10000;
      section = 0;
      current = 0;
    }
  }
  return String(total + section + current);
}

function matchChineseLetterPhrase(
  value: string
): { value: string; length: number } | null {
  for (const key of CHINESE_LETTER_PHRASE_KEYS) {
    if (value.startsWith(key)) {
      return {
        value: CHINESE_LETTER_PHRASES[key],
        length: key.length
      };
    }
  }
  return null;
}

function parseHanSpellingRun(value: string): {
  consumedAll: boolean;
  hasLetter: boolean;
  emittedCount: number;
  parts: HanSpellingPart[];
} {
  const numericExpression = parseChineseNumberExpression(value);
  if (numericExpression !== null) {
    return {
      consumedAll: true,
      hasLetter: false,
      emittedCount: numericExpression.length,
      parts: [{ kind: "digit", value: numericExpression }]
    };
  }
  const parts: HanSpellingPart[] = [];
  let hasLetter = false;
  let emittedCount = 0;
  let index = 0;
  while (index < value.length) {
    const rest = value.slice(index);
    const caseMatch = rest.match(
      /^(?:大写(?:的)?(?:英文)?(?:字母)?|小写(?:的)?(?:英文)?(?:字母)?)/u
    );
    if (caseMatch?.[0]) {
      parts.push({
        kind: "case",
        mode: caseMatch[0].startsWith("大") ? "upper" : "lower"
      });
      index += caseMatch[0].length;
      continue;
    }
    const letterWordMatch = rest.match(/^(?:英文)?字母/u);
    if (letterWordMatch?.[0]) {
      index += letterWordMatch[0].length;
      continue;
    }
    const phrase = matchChineseLetterPhrase(rest);
    if (phrase) {
      if (phrase.value === "_") {
        parts.push({ kind: "underscore" });
        emittedCount += 1;
      } else {
        parts.push({ kind: "letter", value: phrase.value });
        hasLetter = true;
        emittedCount += 1;
      }
      index += phrase.length;
      continue;
    }
    const digit = CHINESE_DIGITS[value[index]];
    if (digit !== undefined) {
      let digits = digit;
      let end = index + 1;
      while (
        end < value.length &&
        CHINESE_DIGITS[value[end]] !== undefined
      ) {
        digits += CHINESE_DIGITS[value[end]];
        end += 1;
      }
      parts.push({ kind: "digit", value: digits });
      emittedCount += digits.length;
      index = end;
      continue;
    }
    const letter = CHINESE_LETTER_CHARS[value[index]];
    if (letter) {
      parts.push({ kind: "letter", value: letter });
      hasLetter = true;
      emittedCount += 1;
      index += 1;
      continue;
    }
    return {
      consumedAll: false,
      hasLetter,
      emittedCount,
      parts: []
    };
  }
  return {
    consumedAll: true,
    hasLetter,
    emittedCount,
    parts
  };
}

function convertHanDigitsInsideLiteral(
  value: string,
  kind: SpokenCredentialKind,
  hasOtherCredentialChars: boolean
): string {
  let result = "";
  let index = 0;
  while (index < value.length) {
    if (CHINESE_DIGITS[value[index]] === undefined) {
      result += value[index];
      index += 1;
      continue;
    }
    let digits = "";
    let end = index;
    while (
      end < value.length &&
      CHINESE_DIGITS[value[end]] !== undefined
    ) {
      digits += CHINESE_DIGITS[value[end]];
      end += 1;
    }
    const shouldConvert =
      kind !== "password" ||
      digits.length >= 2 ||
      hasOtherCredentialChars;
    result += shouldConvert ? digits : value.slice(index, end);
    index = end;
  }
  return result;
}

function applyCase(value: string, mode?: CaseMode): string {
  if (mode === "upper") return value.toUpperCase();
  if (mode === "lower") return value.toLowerCase();
  return value;
}

function tokenCanCarryLetterCase(
  token: RawToken | undefined
): boolean {
  if (!token) return false;
  if (token.type === "latin") {
    const lower = token.value.toLowerCase();
    return (
      ENGLISH_CASE_MARKERS[lower] === undefined &&
      ENGLISH_DIGITS[lower] === undefined
    );
  }
  if (token.type === "han") {
    return parseHanSpellingRun(token.value).hasLetter;
  }
  return false;
}

export function normalizeSpokenCredential(
  input: string,
  options: NormalizeSpokenCredentialOptions
): string {
  const kind = options.kind;
  let text = stripCredentialLabel(String(input || ""), kind)
    .replace(EDGE_PUNCTUATION, "")
    .trim();
  if (!text) return "";
  text = text
    .replace(/\bupper\s+case\b/giu, " uppercase ")
    .replace(/\blower\s+case\b/giu, " lowercase ")
    .replace(
      /\b(?:capital|uppercase|upper|big)\s+letter\b/giu,
      " uppercase "
    )
    .replace(
      /\b(?:lowercase|lower|small)\s+letter\b/giu,
      " lowercase "
    );

  const tokens = tokenizeSpokenCredential(text);
  if (!tokens.length) return "";

  const lowerLatinTokens = tokens
    .filter((token) => token.type === "latin")
    .map((token) => token.value.toLowerCase());
  const natoTokenCount = lowerLatinTokens.filter(
    (token) => NATO_LETTERS[token] !== undefined
  ).length;
  const hasLongLiteralLatinWord = lowerLatinTokens.some(
    (token) =>
      token.length > 1 &&
      NATO_LETTERS[token] === undefined &&
      ENGLISH_DIGITS[token] === undefined
  );
  const hasSpokenNumberWord = lowerLatinTokens.some(
    (token) => ENGLISH_DIGITS[token] !== undefined
  );
  const hasOtherCredentialChars = tokens.some(
    (token) =>
      token.type === "latin" ||
      token.type === "digits" ||
      token.type === "symbol" ||
      (token.type === "han" &&
        parseHanSpellingRun(token.value).consumedAll)
  );

  let activeCase: CaseMode | undefined;
  let result = "";
  for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex += 1) {
    const token = tokens[tokenIndex];
    if (token.type === "digits" || token.type === "symbol") {
      result += token.value;
      continue;
    }
    if (token.type === "latin") {
      const lower = token.value.toLowerCase();
      const caseMarker = ENGLISH_CASE_MARKERS[lower];
      if (
        caseMarker &&
        tokenCanCarryLetterCase(tokens[tokenIndex + 1])
      ) {
        activeCase = caseMarker;
        continue;
      }
      const natoLetter = NATO_LETTERS[lower];
      if (natoLetter) {
        const shouldConvertNato =
          natoTokenCount >= 2 ||
          activeCase !== undefined ||
          (hasSpokenNumberWord && !hasLongLiteralLatinWord);
        if (shouldConvertNato) {
          result += applyCase(natoLetter, activeCase);
          continue;
        }
      }
      const englishDigit = ENGLISH_DIGITS[lower];
      if (englishDigit !== undefined) {
        result += englishDigit;
        continue;
      }
      result += applyCase(token.value, activeCase);
      continue;
    }

    const parsed = parseHanSpellingRun(token.value);
    const canUseSpelling =
      parsed.consumedAll &&
      (!parsed.hasLetter ||
        token.separated ||
        parsed.emittedCount >= 3 ||
        tokens.length >= 2 ||
        activeCase !== undefined);
    if (!canUseSpelling) {
      result += convertHanDigitsInsideLiteral(
        token.value,
        kind,
        hasOtherCredentialChars
      );
      continue;
    }
    for (const part of parsed.parts) {
      if (part.kind === "case") {
        activeCase = part.mode;
        continue;
      }
      if (part.kind === "letter") {
        result += applyCase(part.value, activeCase ?? "upper");
        continue;
      }
      if (part.kind === "digit") {
        result += part.value;
        continue;
      }
      result += "_";
    }
  }

  result = result.replace(EDGE_PUNCTUATION, "");
  if (kind === "account" || kind === "familyCode") {
    result = result.replace(/[吧呢啊呀]+$/u, "");
  } else {
    result = result.replace(/(?<=[A-Za-z0-9_@#$%&*+=/-])[吧呢啊呀]+$/u, "");
  }
  if (kind === "account") {
    return result.toLowerCase();
  }
  if (kind === "familyCode") {
    return result.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }
  return result;
}
