import type {
  Conversation,
  IntakeDraft,
  Medication
} from "../types";

function normalizedIdentity(value: string | undefined): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[\s，。,.、:：;；()（）/\\-]/g, "");
}

function draftMatchScore(
  draft: IntakeDraft | undefined,
  medication: Pick<Medication, "name" | "genericName">
): number {
  if (!draft) return 0;
  const medicationName = normalizedIdentity(medication.name);
  const medicationGeneric = normalizedIdentity(medication.genericName);
  const draftName = normalizedIdentity(draft.name);
  const draftGeneric = normalizedIdentity(draft.genericName);
  if (medicationName && draftName === medicationName) return 4;
  if (
    medicationName &&
    draftName &&
    Math.min(medicationName.length, draftName.length) >= 4 &&
    (draftName.includes(medicationName) ||
      medicationName.includes(draftName))
  ) {
    return 3;
  }
  if (medicationGeneric && draftGeneric === medicationGeneric) return 2;
  return 0;
}

/**
 * 药物详情优先使用保存时的原图。旧数据在同步时可能丢失了 source.imageDataUrl，
 * 这里还能从同一台设备保留的加药草稿或对话上下文里找回真实照片。
 */
export function resolveMedicationSourceImage(
  medication: Medication,
  options: {
    intakeDraft?: IntakeDraft;
    conversations?: Conversation[];
  } = {}
): string | undefined {
  if (medication.source.imageDataUrl) {
    return medication.source.imageDataUrl;
  }
  if (
    options.intakeDraft?.imageDataUrl &&
    draftMatchScore(options.intakeDraft, medication) > 0
  ) {
    return options.intakeDraft.imageDataUrl;
  }
  const conversations = [...(options.conversations || [])]
    .map((conversation) => ({
      conversation,
      score: draftMatchScore(
        conversation.medicineContext,
        medication
      )
    }))
    .filter((item) => item.score > 0)
    .sort(
      (left, right) =>
        right.score - left.score ||
        Date.parse(right.conversation.updatedAt) -
          Date.parse(left.conversation.updatedAt)
    );
  for (const { conversation } of conversations) {
    if (conversation.medicineContext?.imageDataUrl) {
      return conversation.medicineContext.imageDataUrl;
    }
    const latestPhoto = [...conversation.messages]
      .reverse()
      .find((message) => message.imageDataUrls?.length)
      ?.imageDataUrls?.at(-1);
    if (latestPhoto) return latestPhoto;
  }
  return undefined;
}

export function applyMedicationSourcePhoto(
  medication: Medication,
  imageDataUrl: string,
  capturedAt: string
): Medication {
  return {
    ...medication,
    source: {
      ...medication.source,
      type: "medicine-label",
      title:
        medication.source.type === "medicine-label"
          ? medication.source.title
          : "用户拍摄并确认的药品或中药材",
      capturedAt,
      imageDataUrl,
      confirmed: true
    },
    updatedAt: capturedAt
  };
}

/**
 * 云同步会刻意不传图片以减小数据量。老人本机合并远端摘要时，
 * 需要按药物 ID 把原本地照片保留下来，避免详情页退回通用药片图标。
 */
export function preserveLocalMedicationImages(
  remoteMedications: Medication[] | undefined,
  localMedications: Medication[],
  options: {
    intakeDraft?: IntakeDraft;
    conversations?: Conversation[];
  } = {}
): Medication[] | undefined {
  if (!remoteMedications) return undefined;
  const localById = new Map(
    localMedications.map((medication) => [
      medication.id,
      medication
    ])
  );
  return remoteMedications.map((remoteMedication) => {
    if (remoteMedication.source.imageDataUrl) {
      return remoteMedication;
    }
    const localMedication = localById.get(remoteMedication.id);
    const imageDataUrl =
      (localMedication
        ? resolveMedicationSourceImage(localMedication, options)
        : undefined) ||
      resolveMedicationSourceImage(remoteMedication, options);
    return imageDataUrl
      ? {
          ...remoteMedication,
          source: {
            ...remoteMedication.source,
            imageDataUrl
          }
        }
      : remoteMedication;
  });
}
