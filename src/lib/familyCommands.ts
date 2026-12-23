import type {
  EmergencyContact
} from "../types";
import { isInstructionalQuestion } from "./commandIntent";
import { normalizeDialogueInput } from "./dialogueNormalization";
import type { GuidedOperation } from "./guidedOperations";

export type FamilyMessageOperation = Extract<
  GuidedOperation,
  { type: "send-family-message" }
>;

export type FamilyCommandParseResult =
  | {
      kind: "operation";
      operation: FamilyMessageOperation;
    }
  | {
      kind: "clarify";
      responseKey: string;
    }
  | undefined;

const RELATION_ALIASES: Record<string, string[]> = {
  女儿: ["女儿", "闺女", "daughter", "딸"],
  儿子: ["儿子", "son", "아들"],
  妻子: ["妻子", "爱人", "老伴", "太太", "wife", "아내"],
  丈夫: ["丈夫", "爱人", "老伴", "先生", "husband", "남편"],
  母亲: ["母亲", "妈妈", "妈", "mother", "mom", "mum", "어머니", "엄마"],
  父亲: ["父亲", "爸爸", "爸", "father", "dad", "아버지", "아빠"],
  孙子: ["孙子", "grandson", "손자"],
  孙女: ["孙女", "granddaughter", "손녀"],
  家属: ["家人", "家属", "family", "가족"]
};

function compact(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[，。,.!?！？、：:；;"'“”‘’]/g, "");
}

function relationAliases(relation: string): string[] {
  const direct = RELATION_ALIASES[relation];
  if (direct) return direct;
  const entry = Object.entries(RELATION_ALIASES).find(
    ([, aliases]) =>
      aliases.some((alias) =>
        compact(relation).includes(compact(alias))
      )
  );
  return entry?.[1] || [relation];
}

function findContact(
  recipientText: string,
  contacts: EmergencyContact[]
): EmergencyContact | undefined {
  const text = compact(recipientText);
  if (!text) return undefined;
  const exact = contacts.find((contact) => {
    const tokens = [
      contact.name,
      contact.relation,
      ...relationAliases(contact.relation)
    ]
      .map(compact)
      .filter(Boolean);
    return tokens.some(
      (token) =>
        token.length >= 1 &&
        (text.includes(token) || token.includes(text))
    );
  });
  if (exact) return exact;
  if (/(家人|家属|family|가족)/.test(text)) {
    return (
      contacts.find((contact) => contact.kind === "family") ||
      contacts[0]
    );
  }
  return undefined;
}

function messageOperation(
  contact: EmergencyContact,
  message: string,
  kind: FamilyMessageOperation["kind"],
  stage: FamilyMessageOperation["stage"] = "confirm"
): FamilyMessageOperation {
  return {
    type: "send-family-message",
    recipientName: contact.name,
    recipientLabel:
      contact.relation || contact.name,
    ...(contact.linkedAccountId
      ? { recipientAccountId: contact.linkedAccountId }
      : {}),
    message,
    kind,
    stage
  };
}

function extractRecipientAndMessage(
  input: string
): { recipient: string; message: string } | undefined {
  const messagePatterns = [
    /(?:给|向)\s*([^，。,.!?！？]{1,16}?)\s*(?:发|留)\s*(?:个|一条|条)?\s*(?:消息|信息|留言)\s*(?:[，,：:\s]+)?(?:说|告诉(?:她|他|他们)?)?\s*(.*)$/,
    /^(?:请|帮我|麻烦)?告诉\s*([^，。,.!?！？：:]{1,16}?)\s*(?:说|：|:)\s*(.+)$/,
    /(?:send|leave)\s+(?:a\s+)?message\s+to\s+(.{1,24}?)(?:[,:]|\s+saying\s+|\s+that\s+)(.+)$/i,
    /tell\s+(.{1,24}?)\s+(?:that\s+|to\s+)?(.+)$/i,
    /(.{1,16}?)(?:에게|한테)\s*(?:메시지|문자|쪽지).*?(?:보내|전해).*?(?:라고|：|:)?\s*(.*)$/
  ];
  for (const pattern of messagePatterns) {
    const match = input.match(pattern);
    if (match) {
      return {
        recipient: match[1].trim(),
        message: (match[2] || "").trim()
      };
    }
  }
  return undefined;
}

function callbackRecipient(input: string): string | undefined {
  const patterns = [
    /(?:让|叫|请)\s*([^，。,.!?！？]{1,16}?)\s*(?:尽快|马上|方便时)?给我回(?:个)?电话/,
    /([^，。,.!?！？]{1,16}?)\s*给我回(?:个)?电话/,
    /(?:ask|tell|let)\s+(.{1,24}?)\s+(?:to\s+)?call\s+me(?:\s+back)?/i,
    /(.{1,24}?)\s+(?:should|can)\s+call\s+me\s+back/i,
    /(.{1,16}?)(?:에게|한테)\s*(?:전화|연락)(?:해|해\s*줘|해\s*주세요|주세요)/
  ];
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return undefined;
}

function refillRecipient(input: string): string | undefined {
  const patterns = [
    /(?:让|请|叫)\s*([^，。,.!?！？]{1,16}?)\s*(?:帮|替)?(?:我)?(?:去)?(?:开药|买药|取药|拿药)/,
    /(?:ask|tell)\s+(.{1,24}?)\s+to\s+(?:buy|collect|refill|pick\s+up)\s+.*(?:medicine|medication|drug)/i,
    /(.{1,16}?)(?:에게|한테)\s*약(?:을)?\s*(?:사|받|타)/
  ];
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return undefined;
}

export function parseFamilyMessageOperation(
  input: string,
  contacts: EmergencyContact[]
): FamilyCommandParseResult {
  const source = normalizeDialogueInput(input);
  if (!source) return undefined;
  if (isInstructionalQuestion(source)) return undefined;

  const callbackTarget = callbackRecipient(source);
  if (callbackTarget) {
    const contact = findContact(callbackTarget, contacts);
    if (!contact) {
      return {
        kind: "clarify",
        responseKey:
          "没有找到要联系的人，请先说清楚姓名或称谓，例如“女儿”。"
      };
    }
    return {
      kind: "operation",
      operation: messageOperation(
        contact,
        "请尽快给我回个电话。",
        "callback"
      )
    };
  }

  const refillTarget = refillRecipient(source);
  if (refillTarget) {
    const contact = findContact(refillTarget, contacts);
    if (!contact) {
      return {
        kind: "clarify",
        responseKey:
          "没有找到要请托的家人，请先说清楚姓名或称谓，例如“女儿”。"
      };
    }
    return {
      kind: "operation",
      operation: messageOperation(
        contact,
        "方便时请帮我开药或取药，谢谢。",
        "refill-request"
      )
    };
  }

  const messageParts = extractRecipientAndMessage(source);
  if (!messageParts) return undefined;
  const contact = findContact(
    messageParts.recipient,
    contacts
  );
  if (!contact) {
    return {
      kind: "clarify",
      responseKey:
        "没有找到这位家人，请确认姓名或称谓。可以这样说：“给女儿发消息，说我下午去复诊。”"
    };
  }
  const message = messageParts.message.trim().slice(0, 500);
  if (!message) {
    return {
      kind: "operation",
      operation: messageOperation(
        contact,
        "",
        "message",
        "await-message"
      )
    };
  }
  return {
    kind: "operation",
    operation: messageOperation(
      contact,
      message,
      "message"
    )
  };
}
