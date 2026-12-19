import type { AppLocale } from "./i18n";
import type {
  AssistantMemoryItem,
  AssistantMemoryKind
} from "../types";

export type LongTermMemoryKind = AssistantMemoryKind;
export type LongTermMemoryItem = AssistantMemoryItem;

export interface LongTermMemoryReply {
  message: string;
  changed?: boolean;
  items?: LongTermMemoryItem[];
  removedIds?: string[];
}

export const LONG_TERM_MEMORY_LIMIT = 30;
const LEGACY_STORAGE_PREFIX = "zhiyao-long-term-memory-v1";
const SENSITIVE_PATTERN =
  /密码|验证码|支付码|银行卡|卡号|身份证号|社保卡号|登录口令|安全答案|password|passcode|verification\s*code|bank\s*card|id\s*number|비밀번호|인증\s*번호|은행\s*카드|주민\s*번호/i;
const HEALTH_FACT_PATTERN =
  /过敏|诊断|确诊|血压|血糖|肝肾功能|心衰|房颤|肾病|肝病|手术|住院|检查结果|正在吃|吃药|服药|用药|药物|药名|药片|胶囊|药量|剂量|allerg|diagnos|blood\s*pressure|blood\s*sugar|kidney|liver|surgery|hospital|medication|medicine|dose|prescription|알레르기|진단|혈압|혈당|신장|간질환|수술|입원|복용|복약|처방|용량|약(?:을|를|물|이름|종류|복용|먹)/i;
const QUESTION_PATTERN =
  /什么|谁|哪|吗|呢|多少|是否|如何|怎么|为什么|[?？]|what|which|who|how|why|when|\?|무엇|누구|어떻게|왜|언제|무슨|나요|[?？]/i;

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

function isMemoryKind(value: unknown): value is AssistantMemoryKind {
  return ["identity", "preference", "routine", "family", "note"].includes(
    String(value)
  );
}

function isLocale(value: unknown): value is AppLocale {
  return value === "zh-CN" || value === "en-US" || value === "ko-KR";
}

export function normalizeLongTermMemories(
  value: unknown
): LongTermMemoryItem[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const items: LongTermMemoryItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<LongTermMemoryItem>;
    const content = cleanContent(String(item.content || ""));
    if (
      !content ||
      !isMemoryKind(item.kind) ||
      typeof item.id !== "string" ||
      !item.id.trim()
    ) {
      continue;
    }
    const dedupeKey = `${item.kind}:${normalize(content)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const now = new Date().toISOString();
    items.push({
      id: item.id.slice(0, 80),
      kind: item.kind,
      content,
      ...(isLocale(item.language)
        ? { language: item.language }
        : {}),
      createdAt:
        typeof item.createdAt === "string" &&
        Number.isFinite(Date.parse(item.createdAt))
          ? item.createdAt
          : now,
      updatedAt:
        typeof item.updatedAt === "string" &&
        Number.isFinite(Date.parse(item.updatedAt))
          ? item.updatedAt
          : now
    });
    if (items.length >= LONG_TERM_MEMORY_LIMIT) break;
  }
  return items;
}

export function normalizeLongTermMemoryTombstones(
  value: unknown
): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const entries = Object.entries(
    value as Record<string, unknown>
  )
    .filter(
      (entry): entry is [string, string] =>
        Boolean(entry[0]) &&
        typeof entry[1] === "string" &&
        Number.isFinite(Date.parse(entry[1]))
    )
    .sort(
      (left, right) =>
        Date.parse(right[1]) - Date.parse(left[1])
    )
    .slice(0, 120);
  return Object.fromEntries(entries);
}

export function filterDeletedLongTermMemories(
  items: LongTermMemoryItem[],
  tombstones: Record<string, string>
): LongTermMemoryItem[] {
  return normalizeLongTermMemories(items).filter((item) => {
    const deletedAt = Date.parse(tombstones[item.id] || "");
    return (
      !Number.isFinite(deletedAt) ||
      deletedAt < Date.parse(item.updatedAt)
    );
  });
}

export function mergeLongTermMemoryState(input: {
  localItems: LongTermMemoryItem[];
  localTombstones?: Record<string, string>;
  remoteItems: LongTermMemoryItem[];
  remoteTombstones?: Record<string, string>;
}): {
  items: LongTermMemoryItem[];
  tombstones: Record<string, string>;
} {
  const tombstones = {
    ...normalizeLongTermMemoryTombstones(
      input.remoteTombstones
    )
  };
  for (const [id, timestamp] of Object.entries(
    normalizeLongTermMemoryTombstones(
      input.localTombstones
    )
  )) {
    if (
      !tombstones[id] ||
      Date.parse(timestamp) > Date.parse(tombstones[id])
    ) {
      tombstones[id] = timestamp;
    }
  }

  const byId = new Map<string, LongTermMemoryItem>();
  for (const item of normalizeLongTermMemories(
    input.remoteItems
  )) {
    byId.set(item.id, item);
  }
  for (const item of normalizeLongTermMemories(
    input.localItems
  )) {
    const remote = byId.get(item.id);
    if (
      !remote ||
      Date.parse(item.updatedAt) >=
        Date.parse(remote.updatedAt)
    ) {
      byId.set(item.id, item);
    }
  }

  const items = Array.from(byId.values())
    .filter((item) => {
      const deletedAt = Date.parse(
        tombstones[item.id] || ""
      );
      return (
        !Number.isFinite(deletedAt) ||
        deletedAt < Date.parse(item.updatedAt)
      );
    })
    .sort(
      (left, right) =>
        Date.parse(right.updatedAt) -
        Date.parse(left.updatedAt)
    )
    .slice(0, LONG_TERM_MEMORY_LIMIT);
  return {
    items,
    tombstones: normalizeLongTermMemoryTombstones(
      tombstones
    )
  };
}

function classifyMemory(content: string): LongTermMemoryKind {
  if (
    /(叫我|称呼我|我叫|名字|称呼)|call\s+me|my\s+name\s+is|불러|제\s*이름/i.test(
      content
    )
  ) {
    return "identity";
  }
  if (
    /(女儿|儿子|老伴|爱人|丈夫|妻子|孙子|孙女|家人|亲戚|孩子)|daughter|son|husband|wife|grandchild|family|딸|아들|남편|아내|손자|손녀|가족/i.test(
      content
    )
  ) {
    return "family";
  }
  if (
    /(喜欢|爱吃|爱听|爱看|爱去|不喜欢|讨厌|爱好)|i\s+(?:like|love|enjoy|prefer)|i\s+do\s+not\s+like|좋아|싫어|취미/i.test(
      content
    )
  ) {
    return "preference";
  }
  if (
    /(每天|平时|通常|一般|习惯|早上|晚上|饭后|睡前)|every\s+day|usually|normally|routine|habit|매일|보통|평소|습관/i.test(
      content
    )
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
  const explicitPatterns = [
    /^(?:请|麻烦)?(?:你)?(?:帮我)?(?:记住|记一下|记着|别忘了)[：:，,\s.。]*(.+)$/,
    /^(?:please\s+)?(?:remember|keep\s+in\s+mind)(?:\s+that)?[\s:：,，.。]*(.+)$/i,
    /^(?:기억해\s*주세요|기억해|잊지\s*마세요)[\s:：,，.。]*(.+)$/i
  ];
  for (const pattern of explicitPatterns) {
    const explicit = source.match(pattern);
    if (explicit?.[1]) {
      const content = cleanContent(explicit[1]);
      return content
        ? [{ kind: classifyMemory(content), content }]
        : [];
    }
  }
  if (QUESTION_PATTERN.test(source)) return [];

  const values: Array<{
    kind: LongTermMemoryKind;
    content: string;
  }> = [];
  const patterns: RegExp[] = [
    /(?:以后|平时|以后就)?(?:叫我|称呼我)[\u4e00-\u9fa5A-Za-z0-9]{1,12}/,
    /我叫[\u4e00-\u9fa5]{2,8}/,
    /(?:please\s+)?call\s+me\s+[A-Za-z\u4e00-\u9fa5]{1,24}/i,
    /(?:my\s+name\s+is\s+)[A-Za-z\u4e00-\u9fa5]{1,24}/i,
    /[A-Za-z\u4e00-\u9fa5]{1,24}(?:라고|이라고)\s*불러(?:주세요|줘요)?/,
    /我(?:最)?(?:喜欢|爱吃|爱听|爱看|爱去)[^，。！？；,.!?]{2,40}/,
    /I\s+(?:like|love|enjoy|prefer|do\s+not\s+like)\s+[^.!?。！？]{2,60}/i,
    /저는?\s*[^.!?。！？]{1,40}(?:좋아해요|좋아합니다|싫어해요|좋아해)/,
    /我(?:每天|平时|通常|一般|习惯)[^，。！？；,.!?]{2,40}/,
    /I\s+(?:every\s+day|usually|normally|always)\s+[^.!?。！？]{2,60}/i,
    /저는?\s*(?:매일|보통|평소)[^.!?。！？]{1,40}/,
    /我(?:女儿|儿子|老伴|爱人|丈夫|妻子|孙子|孙女)[^，。！？；,.!?]{0,36}/,
    /(?:my\s+(?:daughter|son|husband|wife|grandchild|family))\s+[^.!?。！？]{0,60}/i,
    /(?:우리\s*)?(?:딸|아들|남편|아내|손자|손녀|가족)[^.!?。！？]{0,40}/
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern)?.[0];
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
  content: string,
  language: AppLocale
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
        language,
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
    language,
    createdAt: now,
    updatedAt: now
  };
  return [next, ...items].slice(0, LONG_TERM_MEMORY_LIMIT);
}

function addMemorySafely(
  items: LongTermMemoryItem[],
  kind: LongTermMemoryKind,
  content: string,
  language: AppLocale
): { items: LongTermMemoryItem[]; item?: LongTermMemoryItem } {
  const clean = cleanContent(content);
  if (
    !clean ||
    SENSITIVE_PATTERN.test(clean) ||
    HEALTH_FACT_PATTERN.test(clean)
  ) {
    return { items };
  }
  const next = upsertMemory(items, kind, clean, language);
  return { items: next, item: next[0] };
}

export function captureLongTermMemories(
  currentItems: LongTermMemoryItem[],
  input: string,
  language: AppLocale = "zh-CN"
): {
  items: LongTermMemoryItem[];
  added: LongTermMemoryItem[];
} {
  let items = normalizeLongTermMemories(currentItems);
  const added: LongTermMemoryItem[] = [];
  for (const candidate of extractLongTermMemories(input)) {
    if (
      SENSITIVE_PATTERN.test(candidate.content) ||
      HEALTH_FACT_PATTERN.test(candidate.content)
    ) {
      continue;
    }
    const result = addMemorySafely(
      items,
      candidate.kind,
      candidate.content,
      language
    );
    items = result.items;
    if (result.item) added.push(result.item);
  }
  return { items, added };
}

export function getLongTermMemoryPromptLines(
  items: LongTermMemoryItem[]
): string[] {
  return normalizeLongTermMemories(items)
    .slice(0, 12)
    .map((item) => item.content);
}

export function nextLongTermMemoryTimestamp(
  previous?: string
): string {
  const now = Date.now();
  const old = previous ? Date.parse(previous) : NaN;
  return new Date(
    Number.isFinite(old) ? Math.max(now, old + 1) : now
  ).toISOString();
}

export function addLongTermMemoryItem(
  currentItems: LongTermMemoryItem[],
  content: string,
  language: AppLocale = "zh-CN"
): { items: LongTermMemoryItem[]; item?: LongTermMemoryItem } {
  const clean = cleanContent(content);
  return addMemorySafely(
    normalizeLongTermMemories(currentItems),
    classifyMemory(clean),
    clean,
    language
  );
}

export function updateLongTermMemoryItem(
  currentItems: LongTermMemoryItem[],
  id: string,
  content: string,
  language?: AppLocale
): LongTermMemoryItem[] {
  const clean = cleanContent(content);
  if (
    !clean ||
    SENSITIVE_PATTERN.test(clean) ||
    HEALTH_FACT_PATTERN.test(clean)
  ) {
    return normalizeLongTermMemories(currentItems);
  }
  return normalizeLongTermMemories(currentItems).map((item) =>
    item.id === id
      ? {
          ...item,
          content: clean,
          kind: classifyMemory(clean),
          ...(language ? { language } : {}),
          updatedAt: new Date().toISOString()
        }
      : item
  );
}

export function removeLongTermMemoryItem(
  currentItems: LongTermMemoryItem[],
  id: string
): LongTermMemoryItem[] {
  return normalizeLongTermMemories(currentItems).filter(
    (item) => item.id !== id
  );
}

function memoryListText(
  items: LongTermMemoryItem[],
  locale: AppLocale
): string {
  const values = items
    .slice(0, 5)
    .map((item) => `“${item.content}”`)
    .join(locale === "zh-CN" ? "、" : ", ");
  return values;
}

function recallReply(
  items: LongTermMemoryItem[],
  query: string,
  profileName: string,
  locale: AppLocale
): LongTermMemoryReply | undefined {
  const normalized = normalize(query);
  const englishCompact = query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  const english = locale === "en-US";
  const korean = locale === "ko-KR";
  const localizedItems = items.filter(
    (item) =>
      !item.language ||
      item.language === locale
  );
  const firstName = profileName.trim();

  if (
    /(清除|清空|删除|忘掉).*(全部|所有|记忆|记住)|(?:全部|所有).*(清除|清空|忘掉)|모든.*기억.*(?:삭제|지워|잊어)|기억.*전부.*(?:삭제|지워)/.test(
      normalized
    ) ||
    /clearall.*(?:memor|saved)|forgeteverything|deleteall.*memory/.test(
      englishCompact
    )
  ) {
    return {
      message: english
        ? "Okay, I cleared all long-term memories."
        : korean
          ? "좋아요. 장기 기억을 모두 지웠습니다."
          : "好的，我已经清空了长期记住的内容。",
      changed: true,
      items: [],
      removedIds: items.map((item) => item.id)
    };
  }

  if (
    /(能记住什么|会记住什么|能记什么|记忆功能|长记忆|有长记忆|会记多久)|기억.*(?:무엇|뭐|어떻게|기능)/.test(
      normalized
    ) ||
    /whatcanyouremember|howlong.*remember/.test(
      englishCompact
    )
  ) {
    return {
      message: english
        ? "I remember only things you explicitly ask me to keep, such as preferred name, likes, routines, and family terms. I do not save passwords, verification codes, or allergy and medication details; those belong in the Health Profile."
        : korean
          ? "이름, 좋아하는 것, 생활 습관, 가족 호칭처럼 직접 기억해 달라고 한 내용만 기억합니다. 비밀번호, 인증 번호, 알레르기와 복약 정보는 저장하지 않고 건강 정보에 기록하도록 안내합니다."
          : "我会记住您明确让我记的称呼、喜好、日常习惯和家人称呼，换一个对话或换设备后仍可参考。密码、验证码等不会记，过敏和用药信息请写在健康资料里。"
    };
  }

  const forgetMatch = normalized.match(
    /(?:忘掉|忘记|别记|不要记)|(?:forget|stop\s+remembering)|(?:잊어|기억하지\s*마)[:\s,，]*(.+)?/i
  );
  if (forgetMatch) {
    const keyword = cleanContent(
      query.replace(
        /^.*?(?:忘掉|忘记|别记|不要记|forget|stop\s+remembering|잊어|기억하지\s*마)[：:，,\s]*/i,
        ""
      )
    );
    const normalizedKeyword = normalize(keyword);
    if (!normalizedKeyword) {
      return {
        message: english
          ? "Tell me which memory to forget, for example: “Forget that I like morning walks.”"
          : korean
            ? "어떤 기억을 지울지 말씀해 주세요. 예: ‘아침 산책을 좋아한다는 기억을 잊어.’"
            : "请告诉我要忘掉哪一件事，例如“忘掉我喜欢散步”。"
      };
    }
    const remaining = items.filter(
      (item) =>
        !normalize(item.content).includes(normalizedKeyword) &&
        !normalizedKeyword.includes(normalize(item.content))
    );
    if (remaining.length === items.length) {
      return {
        message: english
          ? "I could not find that saved memory."
          : korean
            ? "저장된 기억에서 그 내용을 찾지 못했습니다."
            : "我没有找到要忘掉的这条内容。您可以说“你记住了什么”来查看。"
      };
    }
    return {
      message: english
        ? "Okay, I forgot that item and will not use it again."
        : korean
          ? "좋아요. 그 기억은 지웠고 앞으로 사용하지 않겠습니다."
          : "好的，已经忘掉这条内容，以后不会再拿它回答您。",
      changed: true,
      items: remaining,
      removedIds: items
        .filter(
          (item) =>
            !remaining.some(
              (kept) => kept.id === item.id
            )
        )
        .map((item) => item.id)
    };
  }

  if (
    /(我叫什么|我是谁|怎么称呼我|记得.*名字|还记得我(?:吗|么|是谁))|제\s*이름|저를\s*기억|어떻게\s*불러/.test(
      normalized
    ) ||
    /whatsmyname|whatismyname|doyourememberme|howshouldyoucallme/.test(
      englishCompact
    )
  ) {
    const identity = localizedItems.find(
      (item) => item.kind === "identity"
    );
    if (identity) {
      return {
        message: english
          ? `Yes. You asked me to remember: “${identity.content}”.`
          : korean
            ? `기억하고 있어요. 저장한 내용은 “${identity.content}”입니다.`
            : `记得。您让我记住的是“${identity.content}”。`
      };
    }
    if (english) {
      return {
        message: firstName
          ? `Your Health Profile name is ${firstName}. I have not saved another preferred form of address yet.`
          : "I have not saved a preferred form of address yet. You can say: “Remember to call me Li.”"
      };
    }
    if (korean) {
      return {
        message: "아직 별도로 저장한 호칭이 없습니다. ‘저를 이모라고 불러 주세요’처럼 말씀해 주세요."
      };
    }
    return {
      message: firstName
        ? `健康资料里的称呼是${firstName}。我还没有额外记下别的称呼，您可以说“请记住，叫我……”`
        : "我还没有记住您的称呼。您可以说“请记住，叫我李阿姨”。"
    };
  }

  if (
    /(我喜欢什么|我平时喜欢|记得我喜欢|我爱吃什么|我的爱好)|제가\s*좋아하는|제\s*취미/.test(
      normalized
    ) ||
    /whatdoilike|whataremyhobbies|whatdoyourememberilik/.test(
      englishCompact
    )
  ) {
    const preference = localizedItems.find(
      (item) => item.kind === "preference"
    );
    if (preference) {
      return {
        message: english
          ? `I remember you told me: “${preference.content}”.`
          : korean
            ? `말씀하신 내용을 기억하고 있어요: “${preference.content}”.`
            : `我记得您说过：${preference.content}。`
      };
    }
    return {
      message: english
        ? "I have not saved your preferences yet. You can say: “Remember that I like morning walks.”"
        : korean
          ? "아직 좋아하는 내용을 저장하지 않았어요. ‘아침 산책을 좋아한다고 기억해 줘’라고 말씀해 주세요."
          : "我还没有记下您的喜好。您可以说“请记住，我喜欢早上散步”。"
    };
  }

  if (
    /(我平时|我通常|我一般|我的习惯|我喜欢什么时候)|제\s*평소|제\s*습관/.test(
      normalized
    ) ||
    /whatismyroutine|myusualhabit/.test(englishCompact)
  ) {
    const routine = localizedItems.find(
      (item) => item.kind === "routine"
    );
    if (routine) {
      return {
        message: english
          ? `I remember you told me: “${routine.content}”.`
          : korean
            ? `말씀하신 내용을 기억하고 있어요: “${routine.content}”.`
            : `我记得您说过：${routine.content}。`
      };
    }
    return {
      message: english
        ? "I have not saved your usual routine yet."
        : korean
          ? "아직 평소 생활 습관을 저장하지 않았어요."
          : "我还没有记下您的日常习惯。您可以说“请记住，我每天早上去散步”。"
    };
  }

  if (
    /(你记得什么|记住了什么|有哪些记忆|记得哪些|你还记得我吗)|기억.*(?:뭐|무엇|목록|있어)|무엇을\s*기억/.test(
      normalized
    ) ||
    /whatdoyouremember|whathaveyouremembered|listyourmemories/.test(
      englishCompact
    )
  ) {
    if (!localizedItems.length) {
      if (items.length) {
        return {
          message: english
            ? "I have saved memories in another language, so I will not mix languages here. You can save them again in English, or say “clear all memories”."
            : korean
              ? "다른 언어로 저장된 기억이 있어 이 답변에는 섞지 않겠습니다. 한국어로 다시 저장하거나 ‘모든 기억을 지워’라고 말씀해 주세요."
              : "我暂时还没有记下需要长期记住的事。"
        };
      }
      return {
        message: english
          ? "I have not saved any long-term memories yet."
          : korean
            ? "아직 장기적으로 저장한 기억이 없습니다."
            : firstName
              ? `记得您在健康资料里的称呼是${firstName}。其他事情暂时还没有记下，您可以直接说“请记住……”`
              : "我暂时还没有记下需要长期记住的事，您可以直接说“请记住……”。"
      };
    }
    return {
      message: english
        ? `I remember: ${memoryListText(localizedItems, locale)}.`
        : korean
          ? `기억하고 있는 내용은 ${memoryListText(localizedItems, locale)}입니다.`
          : `${
              firstName ? `${firstName}，` : ""
            }我记得这些：${memoryListText(localizedItems, locale)}。`
    };
  }
  return undefined;
}

export function handleLongTermMemoryRequest(
  currentItems: LongTermMemoryItem[],
  input: string,
  profileName = "",
  locale: AppLocale = "zh-CN"
): LongTermMemoryReply | undefined {
  const source = cleanContent(input);
  if (!source) return undefined;
  const items = normalizeLongTermMemories(currentItems);
  const explicitPatterns = [
    /^(?:请|麻烦)?(?:你)?(?:帮我)?(?:记住|记一下|记着|别忘了)[：:，,\s.。]*(.+)$/,
    /^(?:please\s+)?(?:remember|keep\s+in\s+mind)(?:\s+that)?[\s:：,，.。]*(.+)$/i,
    /^(?:기억해\s*주세요|기억해|잊지\s*마세요)[\s:：,，.。]*(.+)$/i
  ];
  for (const pattern of explicitPatterns) {
    const explicit = source.match(pattern);
    if (!explicit) continue;
    const content = cleanContent(explicit[1]);
    const english = locale === "en-US";
    const korean = locale === "ko-KR";
    if (!content) {
      return {
        message: english
          ? "Please say what you want me to remember."
          : korean
            ? "기억할 내용을 함께 말씀해 주세요."
            : "请把要记住的事一起说出来，例如“请记住，我喜欢早上散步”。"
      };
    }
    if (SENSITIVE_PATTERN.test(content)) {
      return {
        message: english
          ? "Passwords, verification codes, and bank card details cannot be saved in long-term memory."
          : korean
            ? "비밀번호, 인증 번호, 은행 카드 정보는 장기 기억에 저장할 수 없습니다."
            : "密码、验证码和银行卡信息不能长期记住，请由您自己在安全页面输入。"
      };
    }
    if (HEALTH_FACT_PATTERN.test(content)) {
      return {
        message: english
          ? "Allergies, conditions, and medication details must be saved in Health Profile so they can be used safely. Say “Open Health Profile”."
          : korean
            ? "알레르기, 질병, 복약 정보는 안전하게 사용하기 위해 건강 정보에 기록해야 합니다. ‘건강 정보를 열어 줘’라고 말씀해 주세요."
            : "过敏、疾病和用药信息关系到安全，不能只放在聊天记忆里。请说“打开健康资料”，把它们写进健康资料后我会持续参考。"
      };
    }
    const saved = addLongTermMemoryItem(
      items,
      content,
      locale
    );
    if (!saved.item) {
      return {
        message: english
          ? "This item is not suitable for long-term storage."
          : korean
            ? "이 내용은 장기 기억으로 저장하기에 적합하지 않습니다."
            : "这条内容不适合长期保存，请换一种不包含隐私信息的说法。"
      };
    }
    return {
      message: english
        ? `Okay, I will remember: “${saved.item.content}”.`
        : korean
          ? `좋아요. “${saved.item.content}”라고 기억하겠습니다.`
          : `好的，我记住了：“${saved.item.content}”。以后换对话也会留意。`,
      changed: true,
      items: saved.items
    };
  }
  return recallReply(items, source, profileName, locale);
}

export function loadLegacyLongTermMemories(
  scope: string
): LongTermMemoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const key = `${LEGACY_STORAGE_PREFIX}:${encodeURIComponent(
      scope.trim() || "local"
    )}`;
    const parsed = JSON.parse(
      window.localStorage.getItem(key) || "[]"
    ) as unknown;
    return normalizeLongTermMemories(parsed).map((item) => ({
      ...item,
      language: item.language || "zh-CN"
    }));
  } catch {
    return [];
  }
}

export function clearLegacyLongTermMemories(scope: string): void {
  if (typeof window === "undefined") return;
  try {
    const key = `${LEGACY_STORAGE_PREFIX}:${encodeURIComponent(
      scope.trim() || "local"
    )}`;
    window.localStorage.removeItem(key);
  } catch {
    // Older storage may be unavailable in private browsing.
  }
}
