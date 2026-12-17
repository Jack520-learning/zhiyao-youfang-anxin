import type { ChatMessage } from "../types";
import { translateStaticText, type AppLocale } from "./i18n";

function normalizeQuestion(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s，。！？、,.!?；;：:（）()]/g, "");
}

export interface WelcomeRecommendationInput {
  activeMedicationNames: string[];
  lowSupplyMedicationName?: string;
  unconfirmedMedicationName?: string;
  conditions?: string[];
  allergies?: string[];
  history?: ChatMessage[];
  locale?: AppLocale;
}

export function buildWelcomeRecommendations(
  input: WelcomeRecommendationInput
): string[] {
  const t = (
    source: string,
    values?: Record<string, string | number>
  ) => translateStaticText(source, input.locale, values);
  const medications = input.activeMedicationNames
    .map((name) => name.trim())
    .filter(Boolean);
  const firstMedication = medications[0] || "";
  const secondMedication = medications[1] || "";
  const condition = input.conditions?.[0]?.trim() || "";
  const allergy = input.allergies?.[0]?.trim() || "";
  const questions: string[] = [];

  if (input.lowSupplyMedicationName) {
    questions.push(
      t("{name}快吃完了，什么时候去开药？", {
        name: input.lowSupplyMedicationName
      })
    );
  }
  if (input.unconfirmedMedicationName) {
    questions.push(
      t("今天{name}还没确认，现在该怎么处理？", {
        name: input.unconfirmedMedicationName
      })
    );
  }
  if (firstMedication) {
    questions.push(
      t("{name}怎么吃？今天要注意什么？", {
        name: firstMedication
      })
    );
  }
  if (firstMedication && secondMedication) {
    questions.push(
      t("{first}和{second}能一起吃吗？", {
        first: firstMedication,
        second: secondMedication
      })
    );
  }
  if (allergy) {
    questions.push(
      t("我对{name}过敏，现在用药要注意什么？", {
        name: allergy
      })
    );
  }
  if (condition) {
    questions.push(
      t("有{name}时，现在这些药要注意什么？", {
        name: condition
      })
    );
  }
  if (firstMedication && medications.length === 1) {
    questions.push(
      t("{name}忘了吃，现在能补吗？", {
        name: firstMedication
      })
    );
  }
  if (medications.length) {
    questions.push(t("今天这些药要怎么吃？"));
  } else {
    questions.push(
      t("拍一张药盒照片，帮我录入正在吃的药"),
      t("怎么录入我现在正在吃的药？")
    );
  }
  questions.push(t("出现哪些不舒服需要马上停药并就医？"));

  const asked = new Set(
    (input.history || [])
      .filter((message) => message.role === "user")
      .map((message) =>
        normalizeQuestion(
          message.voiceTranscript || message.content
        )
      )
  );
  const seen = new Set<string>();
  return questions
    .map((question) => question.trim())
    .filter((question) => {
      const key = normalizeQuestion(question);
      if (!key || seen.has(key) || asked.has(key)) return false;
      seen.add(key);
      return true;
    });
}
