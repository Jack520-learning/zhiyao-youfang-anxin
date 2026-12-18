export type LongTermMemoryKind =
  | "identity"
  | "preference"
  | "routine"
  | "family"
  | "note";

export interface LongTermMemoryItem {
  id: string;
  kind: LongTermMemoryKind;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface LongTermMemoryReply {
  message: string;
  changed?: boolean;
}

export const LONG_TERM_MEMORY_LIMIT = 30;
const STORAGE_PREFIX = "zhiyao-long-term-memory-v1";
const SENSITIVE_PATTERN =
  /密码|验证码|支付码|银行卡|卡号|身份证号|社保卡号|登录口令|安全答案/;
const HEALTH_FACT_PATTERN =
  /过敏|诊断|确诊|血压|血糖|肝肾功能|心衰|房颤|肾病|肝病|手术|住院|检查结果|正在吃|吃药|服药|用药|药物|药名|药片|胶囊|药量|剂量/;
const QUESTION_PATTERN = /什么|谁|哪|吗|呢|多少|是否|如何|怎么|为什么|[?？]/;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’（）()]/g, "");
}

function cleanContent(value: string): string {
  return value
    .replace(/\s+/g, " ")
    .replace(/^[\s，,。.!！?？：:；;、]+|[\s，,。.!！?？：:；;、]+$/g, "")
    .trim()
    .slice(0, 120);
}

function storageKey(scope: string): string {
  const cleanScope = scope.trim() || "local";
  return `${STORAGE_PREFIX}:${encodeURIComponent(cleanScope)}`;
}

function getStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function isLongTermMemoryItem(
  value: unknown
): value is LongTermMemoryItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LongTermMemoryItem>;
  return (
    typeof item.id === "string" &&
    typeof item.content === "string" &&
    typeof item.createdAt === "string" &&
    typeof item.updatedAt === "string" &&
    ["identity", "preference", "routine", "family", "note"].includes(
      String(item.kind)
    )
  );
}

export function loadLongTermMemories(
  scope: string
): LongTermMemoryItem[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const parsed = JSON.parse(
      storage.getItem(storageKey(scope)) || "[]"
    ) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isLongTermMemoryItem)
      .slice(0, LONG_TERM_MEMORY_LIMIT);
  } catch {
    return [];
  }
}

function writeLongTermMemories(
  scope: string,
  items: LongTermMemoryItem[]
): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      storageKey(scope),
      JSON.stringify(items.slice(0, LONG_TERM_MEMORY_LIMIT))
    );
  } catch {
    // Storage may be unavailable in private browsing or when the quota is full.
  }
}

function classifyMemory(content: string): LongTermMemoryKind {
  if (
    /(叫我|称呼我|我叫|名字|称呼)/.test(content)
  ) {
    return "identity";
  }
  if (
    /(女儿|儿子|老伴|爱人|丈夫|妻子|孙子|孙女|家人|亲戚|孩子)/.test(
      content
    )
  ) {
    return "family";
  }
  if (
    /(喜欢|爱吃|爱听|爱看|爱去|不喜欢|讨厌|爱好)/.test(content)
  ) {
    return "preference";
  }
  if (
    /(每天|平时|通常|一般|习惯|早上|晚上|饭后|睡前)/.test(content)
  ) {
    return "routine";
  }
  return "note";
}

export function extractLongTermMemories(
  input: string
): Array<{ kind: LongTermMemoryKind; content: string }> {
  const source = cleanContent(input);
  if (!source) return [];
  const explicit = source.match(
    /^(?:请|麻烦)?(?:你)?(?:帮我)?(?:记住|记一下|记着|别忘了)[：:，,\s]*(.+)$/
  );
  if (explicit) {
    const content = cleanContent(explicit[1]);
    return content
      ? [{ kind: classifyMemory(content), content }]
      : [];
  }
  if (QUESTION_PATTERN.test(source)) return [];

  const values: Array<{
    kind: LongTermMemoryKind;
    content: string;
  }> = [];
  const patterns: Array<{
    pattern: RegExp;
    kind: LongTermMemoryKind;
  }> = [
    {
      pattern: /(?:以后|平时|以后就)?(?:叫我|称呼我)[\u4e00-\u9fa5A-Za-z0-9]{1,12}/,
      kind: "identity"
    },
    {
      pattern: /我叫[\u4e00-\u9fa5]{2,4}/,
      kind: "identity"
    },
    {
      pattern: /我(?:最)?(?:喜欢|爱吃|爱听|爱看|爱去)[^，。！？；,.!?]{2,40}/,
      kind: "preference"
    },
    {
      pattern: /我(?:每天|平时|通常|一般|习惯)[^，。！？；,.!?]{2,40}/,
      kind: "routine"
    },
    {
      pattern:
        /我(?:女儿|儿子|老伴|爱人|丈夫|妻子|孙子|孙女)[^，。！？；,.!?]{0,36}/,
      kind: "family"
    }
  ];
  for (const entry of patterns) {
    const match = source.match(entry.pattern)?.[0];
    if (match) {
      values.push({
        kind: classifyMemory(match),
        content: cleanContent(match)
      });
    }
  }
  return Array.from(
    new Map(
      values
        .filter((item) => item.content)
        .map((item) => [
          `${item.kind}:${normalize(item.content)}`,
          item
        ])
    ).values()
  );
}

function upsertMemory(
  items: LongTermMemoryItem[],
  kind: LongTermMemoryKind,
  content: string
): LongTermMemoryItem[] {
  const now = new Date().toISOString();
  const normalized = normalize(content);
  const existing = items.find(
    (item) =>
      item.kind === kind &&
      normalize(item.content) === normalized
  );
  if (existing) {
    return [
      {
        ...existing,
        content,
        updatedAt: now
      },
      ...items.filter((item) => item.id !== existing.id)
    ].slice(0, LONG_TERM_MEMORY_LIMIT);
  }
  if (kind === "identity") {
    items = items.filter((item) => item.kind !== "identity");
  }
  const next: LongTermMemoryItem = {
    id: `memory-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2, 8)}`,
    kind,
    content,
    createdAt: now,
    updatedAt: now
  };
  return [next, ...items].slice(0, LONG_TERM_MEMORY_LIMIT);
}

function addMemorySafely(
  scope: string,
  kind: LongTermMemoryKind,
  content: string
): LongTermMemoryItem | undefined {
  const clean = cleanContent(content);
  if (
    !clean ||
    SENSITIVE_PATTERN.test(clean) ||
    HEALTH_FACT_PATTERN.test(clean)
  ) {
    return undefined;
  }
  const items = loadLongTermMemories(scope);
  const next = upsertMemory(items, kind, clean);
  writeLongTermMemories(scope, next);
  return next[0];
}

export function captureLongTermMemories(
  scope: string,
  input: string
): LongTermMemoryItem[] {
  const added: LongTermMemoryItem[] = [];
  for (const candidate of extractLongTermMemories(input)) {
    if (
      SENSITIVE_PATTERN.test(candidate.content) ||
      HEALTH_FACT_PATTERN.test(candidate.content)
    ) {
      continue;
    }
    const saved = addMemorySafely(
      scope,
      candidate.kind,
      candidate.content
    );
    if (saved) added.push(saved);
  }
  return added;
}

export function getLongTermMemoryPromptLines(
  scope: string
): string[] {
  return loadLongTermMemories(scope)
    .slice(0, 12)
    .map((item) => item.content);
}

export function clearLongTermMemories(scope: string): void {
  writeLongTermMemories(scope, []);
}

function memoryListText(items: LongTermMemoryItem[]): string {
  return items
    .slice(0, 5)
    .map((item) => `“${item.content}”`)
    .join("、");
}

function recallReply(
  scope: string,
  query: string,
  profileName: string
): LongTermMemoryReply | undefined {
  const normalized = normalize(query);
  const items = loadLongTermMemories(scope);
  if (
    /(清除|清空|删除|忘掉).*(全部|所有|记忆|记住)|(?:全部|所有).*(清除|清空|忘掉)/.test(
      normalized
    )
  ) {
    clearLongTermMemories(scope);
    return {
      message: "好的，我已经清空了长期记住的内容。",
      changed: true
    };
  }
  if (
    /(能记住什么|会记住什么|能记什么|记忆功能|长记忆|有长记忆|会记多久)/.test(
      normalized
    )
  ) {
    return {
      message:
        "我会记住您明确让我记的称呼、喜好、日常习惯和家人称呼，换一个对话或重新打开后仍可参考。密码、验证码等不会记，过敏和用药信息请写在健康资料里。"
    };
  }
  if (
    /(忘掉|忘记|别记|不要记).+/.test(normalized) &&
    !/(忘了我吗|忘记我了吗|你还记得)/.test(normalized)
  ) {
    const keyword = cleanContent(
      query.replace(/^.*?(?:忘掉|忘记|别记|不要记)[：:，,\s]*/, "")
    );
    if (!keyword) {
      return {
        message: "请告诉我要忘掉哪一件事，例如“忘掉我喜欢散步”。"
      };
    }
    const normalizedKeyword = normalize(keyword);
    const remaining = items.filter(
      (item) =>
        !normalize(item.content).includes(normalizedKeyword) &&
        !normalizedKeyword.includes(normalize(item.content))
    );
    if (remaining.length === items.length) {
      return {
        message: "我没有找到要忘掉的这条内容。您可以说“你记住了什么”来查看。"
      };
    }
    writeLongTermMemories(scope, remaining);
    return {
      message: "好的，已经忘掉这条内容，以后不会再拿它回答您。",
      changed: true
    };
  }
  if (
    /(我叫什么|我是谁|怎么称呼我|记得.*名字|还记得我(?:吗|么|是谁))/.test(
      normalized
    )
  ) {
    const identity = items.find(
      (item) => item.kind === "identity"
    );
    if (identity) {
      return {
        message: `记得。您让我记住的是“${identity.content}”。`
      };
    }
    return {
      message: profileName.trim()
        ? `健康资料里的称呼是${profileName.trim()}。我还没有额外记下别的称呼，您可以说“请记住，叫我……”`
        : "我还没有记住您的称呼。您可以说“请记住，叫我李阿姨”。"
    };
  }
  if (
    /(我喜欢什么|我平时喜欢|记得我喜欢|我爱吃什么|我的爱好)/.test(
      normalized
    )
  ) {
    const preference = items.find(
      (item) => item.kind === "preference"
    );
    return preference
      ? { message: `我记得您说过：${preference.content}。` }
      : {
          message:
            "我还没有记下您的喜好。您可以说“请记住，我喜欢早上散步”。"
        };
  }
  if (
    /(我平时|我通常|我一般|我的习惯|我喜欢什么时候)/.test(
      normalized
    )
  ) {
    const routine = items.find(
      (item) => item.kind === "routine"
    );
    return routine
      ? { message: `我记得您说过：${routine.content}。` }
      : {
          message:
            "我还没有记下您的日常习惯。您可以说“请记住，我每天早上去散步”。"
        };
  }
  if (
    /(你记得什么|记住了什么|有哪些记忆|记得哪些|你还记得我吗)/.test(
      normalized
    )
  ) {
    if (!items.length) {
      return {
        message: profileName.trim()
          ? `记得您在健康资料里的称呼是${profileName.trim()}。其他事情暂时还没有记下，您可以直接说“请记住……”`
          : "我暂时还没有记下需要长期记住的事，您可以直接说“请记住……”。"
      };
    }
    return {
      message: `${
        profileName.trim() ? `${profileName.trim()}，` : ""
      }我记得这些：${memoryListText(items)}。`
    };
  }
  return undefined;
}

export function handleLongTermMemoryRequest(
  scope: string,
  input: string,
  profileName = ""
): LongTermMemoryReply | undefined {
  const source = cleanContent(input);
  if (!source) return undefined;
  const explicit = source.match(
    /^(?:请|麻烦)?(?:你)?(?:帮我)?(?:记住|记一下|记着|别忘了)[：:，,\s]*(.+)$/
  );
  if (explicit) {
    const content = cleanContent(explicit[1]);
    if (!content) {
      return {
        message: "请把要记住的事一起说出来，例如“请记住，我喜欢早上散步”。"
      };
    }
    if (SENSITIVE_PATTERN.test(content)) {
      return {
        message:
          "密码、验证码和银行卡信息不能长期记住，请由您自己在安全页面输入。"
      };
    }
    if (HEALTH_FACT_PATTERN.test(content)) {
      return {
        message:
          "过敏、疾病和用药信息关系到安全，不能只放在聊天记忆里。请说“打开健康资料”，把它们写进健康资料后我会持续参考。"
      };
    }
    const kind = classifyMemory(content);
    const saved = addMemorySafely(scope, kind, content);
    return saved
      ? {
          message: `好的，我记住了：“${saved.content}”。以后换对话也会留意。`,
          changed: true
        }
      : {
          message: "这条内容不适合长期保存，请换一种不包含隐私信息的说法。"
        };
  }
  return recallReply(scope, source, profileName);
}
