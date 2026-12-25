import type {
  DoseEvent,
  EmergencyContact,
  Medication
} from "../types";
import {
  getAppLocale,
  translateStaticText,
  type AppLocale
} from "./i18n";
import { isInstructionalQuestion } from "./commandIntent";
import { localizeDrugNameFromDictionary } from "./nameDictionaries";
import { getNextDose } from "./time";

export type HighRiskElderAction =
  | {
      type: "confirm-dose";
      medicationId: string;
      medicationName: string;
      doseId: string;
      scheduledAt: string;
    }
  | {
      type: "stop-medication";
      medicationId: string;
      medicationName: string;
    }
  | {
      type: "change-dose";
      medicationId: string;
      medicationName: string;
      dosage: string;
    }
  | {
      type: "delete-medication";
      medicationId: string;
      medicationName: string;
    }
  | {
      type: "update-supply";
      medicationId: string;
      medicationName: string;
      remainingDoses: number;
    }
  | {
      type: "call-contact";
      contactId: string;
      contactName: string;
      phone: string;
    };

export type HighRiskCommandParseResult =
  | {
      kind: "action";
      action: HighRiskElderAction;
    }
  | {
      kind: "clarify";
      responseKey: string;
    }
  | undefined;

export interface HighRiskCommandContext {
  medications: Medication[];
  doseEvents: DoseEvent[];
  contacts: EmergencyContact[];
  now?: Date;
  timeZone?: string;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。,.!?！？、：:；;"'“”‘’]/g, "");
}

function findMedication(
  text: string,
  medications: Medication[]
): Medication | undefined {
  return medications.find((medication) => {
    const candidates = [
      medication.name,
      medication.genericName,
      ...medication.ingredients
    ]
      .map(normalize)
      .filter(Boolean);
    return candidates.some(
      (candidate) =>
        candidate.length >= 2 && text.includes(candidate)
    );
  });
}

function parseChineseOrdinal(value: string): number | undefined {
  if (/^\d+$/.test(value)) {
    const parsed = Number(value);
    return parsed > 0 ? parsed : undefined;
  }
  const numbers: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10
  };
  return numbers[value];
}

function findOrdinalMedication(
  text: string,
  medications: Medication[]
): Medication | undefined {
  if (!medications.length) return undefined;
  if (/(最后|末尾|最末)(?:一|1)?(?:个|种|项|盒)?/.test(text)) {
    return medications[medications.length - 1];
  }
  const match = text.match(
    /第([0-9一二两三四五六七八九十]+)(?:个|种|项|盒)?/
  );
  const ordinal = match
    ? parseChineseOrdinal(match[1])
    : undefined;
  return ordinal && ordinal <= medications.length
    ? medications[ordinal - 1]
    : undefined;
}

function normalizeChineseNumber(value: string): string {
  const numbers: Record<string, string> = {
    半: "0.5",
    一: "1",
    二: "2",
    两: "2",
    三: "3",
    四: "4",
    五: "5",
    六: "6",
    七: "7",
    八: "8",
    九: "9",
    十: "10"
  };
  return value.replace(/[半一二两三四五六七八九十]/, (match) =>
    numbers[match] || match
  );
}

function extractDosage(text: string): string | undefined {
  const match = text.match(
    /(?:改成|改为|调成|调整为|每次吃|每次服用|每次用)([0-9一二两三四五六七八九十半.]+(?:片|粒|袋|毫升|ml|毫克|mg|克|g))/i
  );
  return match
    ? normalizeChineseNumber(match[1]).replace(/\s+/g, "")
    : undefined;
}

function extractRemainingDoses(text: string): number | undefined {
  const match = text.match(
    /(?:还剩|只剩|还有|剩下|剩|余量是?)([0-9一二两三四五六七八九十]+)(?:片|粒|袋|次)/
  );
  if (!match) return undefined;
  const normalized = normalizeChineseNumber(match[1]);
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount >= 0
    ? Math.floor(amount)
    : undefined;
}

function isAdviceQuestion(text: string): boolean {
  return /(可以|能不能|要不要|是否|应不应该).*(吗|么|呢)$/.test(
    text
  );
}

export function parseHighRiskCommand(
  input: string,
  context: HighRiskCommandContext
): HighRiskCommandParseResult {
  const text = normalize(input);
  if (
    !text ||
    isInstructionalQuestion(text) ||
    isAdviceQuestion(text)
  ) {
    return undefined;
  }

  const activeMedications = context.medications.filter(
    (medication) => medication.status === "active"
  );

  if (
    /(确认.*(吃药|服药)|帮我记.*(吃|服)|记一下.*(吃|服)|我已经吃了|我吃了|itookmymedicine|mark.*taken|복용확인|먹었어요)/.test(
      text
    )
  ) {
    const nextDose = getNextDose(
      context.medications,
      context.doseEvents,
      context.now ?? new Date(),
      context.timeZone || "Asia/Shanghai"
    );
    if (!nextDose) {
      return {
        kind: "clarify",
        responseKey: "今天没有待确认的用药，不需要记录确认服药。"
      };
    }
    return {
      kind: "action",
      action: {
        type: "confirm-dose",
        medicationId: nextDose.medication.id,
        medicationName: nextDose.medication.name,
        doseId: nextDose.doseId,
        scheduledAt: nextDose.scheduledAt
      }
    };
  }

  const medication =
    findMedication(text, context.medications) ??
    findOrdinalMedication(text, context.medications);

  const remainingDoses = extractRemainingDoses(text);
  if (remainingDoses !== undefined) {
    if (!medication) {
      return {
        kind: "clarify",
        responseKey: "没有找到要更新余量的药物，请说出完整药名。"
      };
    }
    return {
      kind: "action",
      action: {
        type: "update-supply",
        medicationId: medication.id,
        medicationName: medication.name,
        remainingDoses
      }
    };
  }

  if (/(删除|删掉|移除|remove|delete|삭제|지워)/.test(text)) {
    if (!medication) {
      return {
        kind: "clarify",
        responseKey: "没有找到要删除的药物，请说出完整药名。"
      };
    }
    return {
      kind: "action",
      action: {
        type: "delete-medication",
        medicationId: medication.id,
        medicationName: medication.name
      }
    };
  }

  const dosage = extractDosage(text);
  if (dosage) {
    if (!medication) {
      return {
        kind: "clarify",
        responseKey: "没有找到要修改剂量的药物，请说出完整药名。"
      };
    }
    return {
      kind: "action",
      action: {
        type: "change-dose",
        medicationId: medication.id,
        medicationName: medication.name,
        dosage
      }
    };
  }

  if (
    /(停用|停止吃|停止服用|暂停用药|停掉|别再吃|stopmedication|pauseMedication|중단|복용중지)/.test(
      text
    )
  ) {
    if (!medication) {
      return {
        kind: "clarify",
        responseKey: "没有找到要停用的药物，请说出完整药名。"
      };
    }
    return {
      kind: "action",
      action: {
        type: "stop-medication",
        medicationId: medication.id,
        medicationName: medication.name
      }
    };
  }

  if (
    /(打电话|打个电话|拨打电话|电话联系|call|전화|연락해)/.test(text)
  ) {
    const contact = context.contacts.find((item) => {
      const values = [item.name, item.relation]
        .map(normalize)
        .filter(Boolean);
      return values.some(
        (value) => value.length >= 1 && text.includes(value)
      );
    });
    if (!contact) {
      return {
        kind: "clarify",
        responseKey: "没有找到要联系的人，请先说清楚姓名或称谓，例如“女儿”。"
      };
    }
    return {
      kind: "action",
      action: {
        type: "call-contact",
        contactId: contact.id,
        contactName: contact.name,
        phone: contact.phone
      }
    };
  }

  if (
    activeMedications.length &&
    /(改成|改为|调成|调整为|改剂量|修改剂量|change.?dose|용량변경)/.test(
      text
    )
  ) {
    return {
      kind: "clarify",
      responseKey: "请说明要改成多少，例如“半片”或“1片”。"
    };
  }

  return undefined;
}

export type ConfirmationReply =
  | "confirm"
  | "final-confirm"
  | "cancel";

export function parseConfirmationReply(
  input: string
): ConfirmationReply | undefined {
  const text = normalize(input);
  if (
    /^(?:(?:取消|算了|不要了|不执行|停止|不联系了|不用|不用了|不要|不|不做|不用做|不确认|别执行|别做|不是|不是的|不对|不对的|错了|不行|不好|cancel|no|cancelit|취소|아니|아니요))+$/.test(
      text
    )
  ) {
    return "cancel";
  }
  if (
    /^(?:(?:确认执行|我确定执行|确定执行|再次确认|我确认执行|最终确认|执行|confirmexecute|finalconfirm|최종확인|실행))+$/.test(
      text
    )
  ) {
    return "final-confirm";
  }
  if (
    /^(?:(?:确认|确定|是的|是|对|好的|可以|继续|没错|没问题|confirm|yes|ok|확인|예))+$/.test(
      text
    )
  ) {
    return "confirm";
  }
  return undefined;
}

export function describeHighRiskAction(
  action: HighRiskElderAction,
  locale: AppLocale = getAppLocale()
): string {
  const medicationName =
    "medicationName" in action
      ? localizeDrugNameFromDictionary(
          action.medicationName,
          locale
        ) || action.medicationName
      : "";
  if (action.type === "confirm-dose") {
    return translateStaticText(
      "记录本次服用{name}",
      locale,
      { name: medicationName }
    );
  }
  if (action.type === "stop-medication") {
    return translateStaticText(
      "将{name}标记为停用",
      locale,
      { name: medicationName }
    );
  }
  if (action.type === "change-dose") {
    return translateStaticText(
      "将{name}的每次剂量改为{dose}",
      locale,
      { name: medicationName, dose: action.dosage }
    );
  }
  if (action.type === "delete-medication") {
    return translateStaticText(
      "删除{name}及其相关服药记录",
      locale,
      { name: medicationName }
    );
  }
  if (action.type === "update-supply") {
    return translateStaticText(
      "将{name}的剩余药量更新为{count}次",
      locale,
      {
        name: medicationName,
        count: action.remainingDoses
      }
    );
  }
  return translateStaticText(
    "拨打{name}的电话",
    locale,
    { name: action.contactName }
  );
}
