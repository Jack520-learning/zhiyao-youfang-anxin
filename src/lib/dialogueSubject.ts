import { normalizeDialogueInput } from "./dialogueNormalization";

export interface DialogueSubjectContext {
  kind: "self" | "other" | "mixed" | "unknown";
  label?: string;
  hasSelfReference: boolean;
  hasOtherReference: boolean;
}

const RELATION_LABELS: Array<[RegExp, string]> = [
  [/\b(?:my\s+)?wife\b/i, "wife"],
  [/\b(?:my\s+)?husband\b/i, "husband"],
  [/\b(?:my\s+)?daughter\b/i, "daughter"],
  [/\b(?:my\s+)?son\b/i, "son"],
  [/\b(?:my\s+)?(?:mother|mum|mom)\b/i, "mother"],
  [/\b(?:my\s+)?(?:father|dad)\b/i, "father"],
  [/\b(?:my\s+)?(?:grandchild|grandson|granddaughter)\b/i, "grandchild"],
  [/\b(?:my\s+)?family\s+member\b/i, "family member"],
  [/\b(?:my\s+)?partner\b/i, "partner"],
  [/(?:제|우리)\s*아내|아내(?:가|는|의)?/, "아내"],
  [/(?:제|우리)\s*남편|남편(?:이|은|의)?/, "남편"],
  [/(?:제|우리)\s*딸|딸(?:이|은|의)?/, "딸"],
  [/(?:제|우리)\s*아들|아들(?:이|은|의)?/, "아들"],
  [/(?:제|우리)\s*(?:어머니|엄마)|(?:어머니|엄마)(?:가|는|의)?/, "어머니"],
  [/(?:제|우리)\s*(?:아버지|아빠)|(?:아버지|아빠)(?:가|는|의)?/, "아버지"],
  [/(?:제|우리)\s*(?:손자|손녀)|(?:손자|손녀)(?:가|는|의)?/, "손주"],
  [/(?:제|우리)\s*가족|가족(?:이|은|의)?/, "가족"],
  [/(?:我(?:的)?)?老伴(?:儿)?/, "老伴"],
  [/(?:我(?:的)?)?爱人/, "爱人"],
  [/(?:我(?:的)?)?丈夫/, "丈夫"],
  [/(?:我(?:的)?)?妻子/, "妻子"],
  [/(?:我(?:的)?)?女儿/, "女儿"],
  [/(?:我(?:的)?)?儿子/, "儿子"],
  [/(?:我(?:的)?)?孙子/, "孙子"],
  [/(?:我(?:的)?)?孙女/, "孙女"],
  [/(?:我(?:的)?)?爸爸/, "爸爸"],
  [/(?:我(?:的)?)?妈妈/, "妈妈"],
  [/(?:我(?:的)?)?父亲/, "父亲"],
  [/(?:我(?:的)?)?母亲/, "母亲"],
  [/(?:我(?:的)?)?家人/, "家人"],
  [/(?:我(?:的)?)?亲戚/, "亲戚"],
  [/(?:我(?:的)?)?朋友/, "朋友"]
];

const SELF_REFERENCE =
  /(?:我自己|本人|我现在|我目前|我也在|我的药|我的用药|给我自己|我自己的|我平时吃|我正在吃|我当前|\bI\s+(?:am\s+currently|currently|take|also\s+take|usually\s+take|myself)\b|\bmy\s+(?:own|medicine|medication)\b|(?:저는|제가|내가)\s*(?:현재|지금|복용|먹)|제\s*약)/i;

function hasOtherPronoun(text: string): boolean {
  return (
    /(?:^|[，,。！？\s])(?:他|她)(?:现在|最近|今天|平时|目前|吃|在吃|能不能|可以|有|的|身体|怎么|能|该|是|也|还|需要)/.test(
      text
    ) ||
    /\b(?:he|she)\s+(?:is|has|takes|can|could|should|usually|currently|also|needs|wants|feels)\b/i.test(
      text
    ) ||
    /(?:그|그녀|그분|그\s*사람)(?:가|는|이|은|도)?\s*(?:지금|현재|먹|복용|마실|할|있|없|어떻)/.test(
      text
    )
  );
}

/**
 * 医疗安全回答必须知道问题是在问老人本人，还是在问家人。
 * 仅凭句子里出现“我”不能认定是本人，例如“我老伴能喝酒吗”。
 */
export function detectDialogueSubject(
  input: string
): DialogueSubjectContext {
  const text = normalizeDialogueInput(input);
  if (!text) {
    return {
      kind: "unknown",
      hasSelfReference: false,
      hasOtherReference: false
    };
  }

  const relation = RELATION_LABELS.find(([pattern]) =>
    pattern.test(text)
  );
  const hasOtherReference =
    Boolean(relation) || hasOtherPronoun(text);
  const hasSelfReference = SELF_REFERENCE.test(text);

  if (hasOtherReference && hasSelfReference) {
    return {
      kind: "mixed",
      label: relation?.[1] || "其他人",
      hasSelfReference,
      hasOtherReference
    };
  }
  if (hasOtherReference) {
    return {
      kind: "other",
      label: relation?.[1] || "其他人",
      hasSelfReference: false,
      hasOtherReference: true
    };
  }
  if (
    hasSelfReference ||
    /(?:^|[，,。！？\s])我/.test(text) ||
    /^(?:i|i'm|i am)\b/i.test(text)
  ) {
    return {
      kind: "self",
      hasSelfReference: true,
      hasOtherReference: false
    };
  }
  return {
    kind: "unknown",
    hasSelfReference: false,
    hasOtherReference: false
  };
}

export function subjectAwareProfile<T extends {
  name: string;
  age: number;
  conditions: string[];
  allergies: string[];
  sex?: string;
  heightCm?: number;
  weightKg?: number;
  kidneyFunction?: string;
  liverFunction?: string;
  swallowingDifficulty?: boolean;
  alcoholUse?: string;
  medicalRecordSummary?: string;
}>(
  profile: T,
  subject: DialogueSubjectContext
): T {
  if (subject.kind !== "other") return profile;
  return {
    ...profile,
    name: "",
    age: 0,
    conditions: [],
    allergies: [],
    sex: undefined,
    heightCm: undefined,
    weightKg: undefined,
    kidneyFunction: undefined,
    liverFunction: undefined,
    swallowingDifficulty: undefined,
    alcoholUse: undefined,
    medicalRecordSummary: ""
  };
}
