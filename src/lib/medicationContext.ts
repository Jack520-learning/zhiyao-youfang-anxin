import type {
  Medication,
  MedicationChange
} from "../types";

export function normalizeMedicationReference(
  value: string
): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[\s，。,.、:：;；()（）/?？!！\-_]/g, "");
}

function medicationTerms(medication: Medication): string[] {
  return [
    medication.name,
    medication.genericName,
    ...(medication.ingredients || [])
  ]
    .map((value) => value.trim())
    .filter((value) => value.length >= 2);
}

function referencesOverlap(left: string, right: string): boolean {
  const a = normalizeMedicationReference(left);
  const b = normalizeMedicationReference(right);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

/**
 * 已知但已不在当前有效用药清单中的药名。仍处于 active 的药物优先，
 * 避免“删除后又重新添加同一种药”时把当前药名误删。
 */
export function inactiveMedicationReferences(
  medications: Medication[],
  changes: MedicationChange[] = []
): string[] {
  const activeTerms = medications
    .filter((medication) => medication.status === "active")
    .flatMap(medicationTerms);
  const candidates = [
    ...medications
      .filter((medication) => medication.status !== "active")
      .flatMap(medicationTerms),
    ...changes
      .filter((change) => change.action === "deleted")
      .map((change) => change.medicationName)
  ]
    .map((value) => value.trim())
    .filter((value) => value.length >= 2);

  return Array.from(
    new Map(
      candidates
        .filter(
          (candidate) =>
            !activeTerms.some((active) =>
              referencesOverlap(active, candidate)
            )
        )
        .map((candidate) => [
          normalizeMedicationReference(candidate),
          candidate
        ])
    ).values()
  );
}

export function isInactiveMedicationReference(
  value: string,
  inactiveReferences: string[]
): boolean {
  return inactiveReferences.some((reference) =>
    referencesOverlap(value, reference)
  );
}

export function textMentionsInactiveMedication(
  text: string,
  inactiveReferences: string[]
): boolean {
  const normalized = normalizeMedicationReference(text);
  if (!normalized) return false;
  return inactiveReferences.some((reference) => {
    const normalizedReference =
      normalizeMedicationReference(reference);
    return (
      normalizedReference.length >= 2 &&
      normalized.includes(normalizedReference)
    );
  });
}

export function queryMentionsInactiveMedication(
  query: string,
  inactiveReferences: string[]
): string[] {
  const normalized = normalizeMedicationReference(query);
  return inactiveReferences.filter((reference) => {
    const normalizedReference =
      normalizeMedicationReference(reference);
    return (
      normalizedReference.length >= 2 &&
      normalized.includes(normalizedReference)
    );
  });
}

export function isCurrentMedicationListQuestion(
  query: string
): boolean {
  const normalized = String(query || "")
    .toLowerCase()
    .replace(/\s+/g, "");
  return (
    /(现有用药|目前用药|现在用药|当前用药|正在用的药|正在吃的药|在用的药|在吃的药)/.test(
      normalized
    ) ||
    /(今天|今日).{0,8}(这些药|哪些药|吃什么药|用什么药)/.test(
      normalized
    ) ||
    /(这些药|这几种药|我的药|当前.{0,3}药).{0,8}(一起|同服|冲突|相互作用|怎么吃|能不能吃)/.test(
      normalized
    ) ||
    /(currentmedications?|mycurrentmedicines|medicinesitakenow|existingmedications?)/.test(
      normalized
    ) ||
    /(현재복용약|지금먹는약|이약들|기존복용약)/.test(
      normalized
    )
  );
}
