import {
  ArrowLeft,
  Camera,
  Check,
  Clock3,
  FileImage,
  ImagePlus,
  LoaderCircle,
  Save,
  ShieldAlert,
  Sparkles
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { RiskBadge } from "../components/RiskBadge";
import { SourcesBlock } from "../components/SourcesBlock";
import { CameraCaptureModal } from "../components/CameraCaptureModal";
import { DosageFormSafetyNotice } from "../components/DosageFormSafetyNotice";
import {
  createManualDraft,
  hasMedicineTextEvidence,
  recognizeMedicineImage
} from "../lib/ocr";
import { fileToCompressedDataUrl } from "../lib/image";
import { createId } from "../lib/ids";
import { requestDoseSuggestion } from "../lib/doseAutofill";
import { mergeMedicationEvidence } from "../lib/evidence";
import { checkNewMedication } from "../lib/riskEngine";
import {
  DEFAULT_REFILL_REMINDER_DAYS,
  findMatchingActiveMedication
} from "../lib/medicationSupply";
import {
  frequencyOptions,
  applyFrequencySelection,
  isAsNeededFrequency,
  normalizeDosageNumerals,
  splitDosageText,
  validateDosageText,
  validateTimes
} from "../lib/dosage";
import { dateKey, nowIso } from "../lib/time";
import {
  buildDraftsFromVision,
  getVisionMedicineNames,
  hasMedicineEvidence,
  requestVisionIdentification,
  type VisionIdentification
} from "../lib/vision";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, listSeparator, tr } from "../lib/i18n";
import { useLocalizedTexts } from "../lib/contentTranslation";
import { localizeRiskCheckForScenario } from "../lib/localizedFallback";
import { chatPathForGroup } from "../lib/conversationGroups";
import { localizeMedicationValueToChinese } from "../lib/nameDictionaries";
import { toChineseErrorMessage } from "../lib/userMessage";
import {
  localizeDrugName,
  localizeMedicationValue,
  useLocalizedDrugNames
} from "../lib/nameLocalization";
import type { IntakeDraft, Medication, RiskCheck } from "../types";

type Phase = "upload" | "recognizing" | "unrecognized" | "review" | "result";

const MAIN_VISION_TIMEOUT_MS = 28_000;
const RECOGNITION_PROGRESS_CAP = 0.985;

interface AddMedicationPageProps {
  embedded?: boolean;
  captureOnOpen?: boolean;
  manualOnOpen?: boolean;
  onExit?: () => void;
}

export function resolveIntakeEntryPhase({
  manualMode,
  captureMode,
  reviewMode,
  hasDraft
}: {
  manualMode: boolean;
  captureMode: boolean;
  reviewMode: boolean;
  hasDraft: boolean;
}): Phase {
  if (manualMode) return "review";
  if (captureMode) return "upload";
  if (reviewMode || hasDraft) return "review";
  return "upload";
}

export function getInsufficientMedicationFields(
  draft: IntakeDraft
): string[] {
  const labels: Record<string, string> = {
    name: "药名",
    genericName: "通用名",
    ingredientsText: "有效成分",
    dosage: "每次服用剂量",
    strength: "单片规格",
    packageSpec: "包装数量",
    frequency: "服用频次",
    relation: "饭前饭后",
    instructions: "说明书用法"
  };
  const missing = [
    !draft.name.trim() ? "药名" : "",
    !draft.dosage.trim() ? "每次服用剂量" : "",
    !draft.strength?.trim() ? "单片规格" : "",
    !draft.packageSpec?.trim() ? "包装数量" : "",
    !draft.frequency.trim() ? "服用频次" : "",
    !draft.relation.trim() ? "饭前饭后" : "",
    !draft.instructions.trim() ? "说明书用法" : ""
  ].filter(Boolean);
  const lowConfidence = draft.lowConfidenceFields
    .map((field) => labels[field])
    .filter(Boolean);
  return Array.from(new Set([...missing, ...lowConfidence]));
}

function splitIngredients(value: string): string[] {
  return value
    .split(/[、,，/\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildMedicationCandidate(
  draft: IntakeDraft,
  createdAt: string,
  timeZone: string,
  id: string
): Medication {
  const canonicalDosage = normalizeDosageNumerals(
    localizeMedicationValueToChinese(draft.dosage)
  );
  const canonicalStrength = draft.strength?.trim()
    ? localizeMedicationValueToChinese(draft.strength)
    : undefined;
  const canonicalPackageSpec = draft.packageSpec?.trim()
    ? localizeMedicationValueToChinese(draft.packageSpec)
    : undefined;
  const reminderEnabled = !isAsNeededFrequency(
    draft.frequency
  );
  return {
    id,
    name: draft.name.trim(),
    genericName: draft.genericName.trim(),
    ingredients: splitIngredients(
      draft.ingredientsText ||
        draft.genericName ||
        draft.name
    ),
    dosage: canonicalDosage,
    strength: canonicalStrength,
    packageSpec: canonicalPackageSpec,
    dosageSource: draft.dosageSource,
    dosageBasis: draft.dosageBasis,
    frequency: draft.frequency.trim(),
    times: isAsNeededFrequency(draft.frequency)
      ? []
      : draft.times.length
        ? draft.times
        : ["08:00"],
    relation: draft.relation.trim(),
    instructions: draft.instructions.trim(),
    price: draft.price?.trim(),
    remainingDoses: draft.remainingDoses,
    refillReminderDays: draft.refillReminderDays,
    stockUpdatedAt:
      draft.remainingDoses !== undefined
        ? createdAt
        : undefined,
    startDate: dateKey(new Date(), timeZone),
    status: "pending",
    reminderEnabled,
    reminderScheduleUpdatedAt:
      reminderEnabled ? createdAt : undefined,
    source: {
      type: draft.imageDataUrl
        ? "medicine-label"
        : "professional-note",
      title: draft.imageDataUrl
        ? "用户拍摄并确认的药品或中药材"
        : "用户手动录入",
      capturedAt: createdAt,
      imageDataUrl: draft.imageDataUrl,
      confirmed: true
    },
    confidence: Math.max(draft.confidence, 0.8),
    createdAt,
    updatedAt: createdAt
  };
}

export function AddMedicationPage({
  embedded = false,
  captureOnOpen = false,
  manualOnOpen = false,
  onExit
}: AddMedicationPageProps = {}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const manualMode = manualOnOpen || searchParams.get("mode") === "manual";
  const captureMode =
    captureOnOpen || searchParams.get("capture") === "1";
  const reviewMode = searchParams.get("review") === "1";
  const origin = searchParams.get("from");
  const backPath = origin === "chat" ? "/chat" : origin === "today" ? "/today" : "/medications";
  const backLabel = tr(
    origin === "chat"
      ? "返回问药识药"
      : origin === "today"
        ? "返回今日"
        : "返回用药清单"
  );
  const exitPage = () => {
    if (onExit) onExit();
    else navigate(backPath);
  };
  const existingDraft = useAppStore((state) => state.intakeDraft);
  const profile = useAppStore((state) => state.profile);
  const medications = useAppStore((state) => state.medications);
  const saveIntakeDraft = useAppStore((state) => state.saveIntakeDraft);
  const clearIntakeDraft = useAppStore((state) => state.clearIntakeDraft);
  const addMedication = useAppStore((state) => state.addMedication);
  const updateMedication = useAppStore((state) => state.updateMedication);
  const addRiskCheck = useAppStore((state) => state.addRiskCheck);
  const initialDraft: IntakeDraft | undefined =
    manualMode
      ? createManualDraft()
      : captureMode
        ? undefined
        : existingDraft ?? (reviewMode ? createManualDraft() : undefined);
  const [phase, setPhase] = useState<Phase>(() =>
    resolveIntakeEntryPhase({
      manualMode,
      captureMode,
      reviewMode,
      hasDraft: Boolean(initialDraft)
    })
  );
  const [draft, setDraft] = useState<IntakeDraft | undefined>(initialDraft);
  const [detectedDrafts, setDetectedDrafts] = useState<IntakeDraft[]>(
    initialDraft ? [initialDraft] : []
  );
  const [activeDraftIndex, setActiveDraftIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [formErrorField, setFormErrorField] = useState("");
  const [simpleMode, setSimpleMode] = useState(true);
  const [autoFillStatus, setAutoFillStatus] = useState("");
  const [riskCheck, setRiskCheck] = useState<RiskCheck>();
  const [candidateMedication, setCandidateMedication] = useState<Medication>();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [evidenceCameraOpen, setEvidenceCameraOpen] = useState(false);
  const [evidenceProcessing, setEvidenceProcessing] = useState(false);
  const [evidenceStatus, setEvidenceStatus] = useState("");
  const [evidenceImages, setEvidenceImages] = useState<string[]>([]);
  const initialCameraOpened = useRef(false);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  const evidenceLibraryInputRef = useRef<HTMLInputElement>(null);
  const progressTickerRef = useRef<number | undefined>(undefined);
  const recognitionRunRef = useRef(0);
  const evidenceProcessingRef = useRef(false);
  const saveLockRef = useRef(false);
  const latestDraftRef = useRef<IntakeDraft | undefined>(initialDraft);
  const detectedNameCount = detectedDrafts.length;
  const localizedDraftNames = useLocalizedDrugNames([
    ...detectedDrafts.map((item) => item.name),
    draft?.name || "",
    draft?.genericName || ""
  ]);
  const localizedDraftContent = useLocalizedTexts(
    [
      draft?.ingredientsText || "",
      draft?.instructions || "",
      draft?.dosageBasis || ""
    ],
    getAppLocale(),
    "content"
  );
  const displayDraftName =
    getAppLocale() === "zh-CN"
      ? draft?.name || ""
      : draft?.name
        ? localizedDraftNames.values[detectedNameCount] || "…"
        : "";
  const displayDraftGenericName =
    getAppLocale() === "zh-CN"
      ? draft?.genericName || ""
      : draft?.genericName
        ? localizedDraftNames.values[detectedNameCount + 1] || "…"
        : "";
  const displayDraftIngredients =
    getAppLocale() === "zh-CN"
      ? draft?.ingredientsText || ""
      : localizedDraftContent.values[0] ||
        draft?.ingredientsText ||
        "";
  const displayDraftInstructions =
    getAppLocale() === "zh-CN"
      ? draft?.instructions || ""
      : localizedDraftContent.values[1] ||
        draft?.instructions ||
        "";
  const displayDraftDosageBasis =
    getAppLocale() === "zh-CN"
      ? draft?.dosageBasis || ""
      : localizedDraftContent.values[2] ||
        draft?.dosageBasis ||
        "";

  useEffect(() => {
    if (!captureMode || initialCameraOpened.current) return;
    initialCameraOpened.current = true;
    setCameraOpen(true);
  }, [captureMode]);

  useEffect(() => {
    if (!draft || phase !== "review") return;
    const timer = window.setTimeout(() => saveIntakeDraft(draft), 250);
    return () => window.clearTimeout(timer);
  }, [draft, phase, saveIntakeDraft]);

  useEffect(() => {
    latestDraftRef.current = draft;
  }, [draft]);

  useEffect(
    () => () => {
      if (progressTickerRef.current) {
        window.clearInterval(progressTickerRef.current);
      }
    },
    []
  );

  async function autoFillMissingDoses(drafts: IntakeDraft[]) {
    const candidates = drafts
      .filter((item) => !item.dosage.trim())
      .slice(0, 3);
    if (!candidates.length) {
      setAutoFillStatus("");
      return;
    }
    setAutoFillStatus("正在自动补充每次实际服用剂量…");
    let filledCount = 0;
    await Promise.all(
      candidates.map(async (item) => {
        try {
          const suggestion = await requestDoseSuggestion({
            name: item.name,
            instructionText: `${item.rawText}\n${item.instructions}`,
            strength: item.strength || "",
            packageSpec: item.packageSpec || ""
          });
          if (!suggestion) return;
          const patch: Partial<IntakeDraft> = {
            dosage: suggestion.dosage,
            strength: item.strength || suggestion.strength,
            packageSpec: item.packageSpec || suggestion.packageSpec,
            dosageSource: "ai",
            dosageBasis: suggestion.basis,
            confidence: Math.max(item.confidence, suggestion.confidence)
          };
          filledCount += 1;
          setDetectedDrafts((current) =>
            current.map((entry) =>
              entry.name === item.name && !entry.dosage.trim()
                ? { ...entry, ...patch }
                : entry
            )
          );
          setDraft((current) =>
            current?.name === item.name && !current.dosage.trim()
              ? { ...current, ...patch }
              : current
          );
          setError(
            tr(
              "已自动补充“{name}”的每次实际服用剂量，请核对后再保存。",
              { name: localizeDrugName(item.name) }
            )
          );
        } catch {
          // Keep the field editable when automatic completion is unavailable.
        }
      })
    );
    setAutoFillStatus(
      filledCount
        ? tr("已自动补充 {count} 项剂量，请逐项核对。", {
            count: filledCount
          })
        : tr(
            "暂未找到可靠的自动剂量，请根据处方或说明书手动填写。"
          )
    );
  }

  async function processImage(dataUrl: string) {
    const runId = recognitionRunRef.current + 1;
    recognitionRunRef.current = runId;
    const isCurrent = () =>
      recognitionRunRef.current === runId;
    setPhase("recognizing");
    setEvidenceStatus("");
    setEvidenceImages([]);
    setProgress(0.03);
    setProgressLabel("正在保存原图");
    setError("");
    if (progressTickerRef.current) {
      window.clearInterval(progressTickerRef.current);
    }
    const progressTimer = window.setInterval(() => {
      if (!isCurrent()) return;
      setProgress((current) => {
        const remaining =
          RECOGNITION_PROGRESS_CAP - current;
        if (remaining <= 0) {
          return RECOGNITION_PROGRESS_CAP;
        }
        return Math.min(
          RECOGNITION_PROGRESS_CAP,
          current +
            Math.max(0.0008, remaining * 0.035)
        );
      });
    }, 120);
    progressTickerRef.current = progressTimer;
    let visionError = "";
    try {
      const visionPromise = requestVisionIdentification(
        dataUrl,
        "auto",
        MAIN_VISION_TIMEOUT_MS
      ).catch((error) => {
        visionError = toChineseErrorMessage(
          error,
          "智能识图暂不可用"
        );
        return null;
      });

      let recognized: IntakeDraft;
      try {
        recognized = await recognizeMedicineImage(
          dataUrl,
          (value, label) => {
            if (!isCurrent()) return;
            setProgress((current) =>
              Math.max(current, Math.min(0.55, value * 0.55))
            );
            setProgressLabel(label);
          }
        );
      } catch {
        recognized = createManualDraft(dataUrl);
      }
      if (!isCurrent()) return;
      setProgress((current) => Math.max(current, 0.58));
      setProgressLabel(
        "正在交叉核对图片药名、规格、单次剂量和包装信息"
      );
      const slowVisionTimer = window.setTimeout(() => {
        if (isCurrent()) {
          setProgressLabel(
            "智能图像分析较慢，正在用本地文字识别结果继续核对"
          );
        }
      }, 6500);
      let vision: VisionIdentification | null;
      try {
        vision = await visionPromise;
      } finally {
        window.clearTimeout(slowVisionTimer);
      }
      if (!isCurrent()) return;
      setProgress((current) =>
        Math.max(current, 0.96)
      );
      setProgressLabel("正在整理识别结果与安全信息");
      const visionMedicineNames = getVisionMedicineNames(vision);
      const medicalText = `${recognized.rawText} ${
        vision?.summary || ""
      } ${visionMedicineNames.join(" ")}`;
      const hasMedicineSignal =
        hasMedicineEvidence(vision, recognized.rawText) ||
        hasMedicineTextEvidence(`${medicalText} ${recognized.name}`);
      if (!hasMedicineSignal) {
        const unrecognized = createManualDraft(dataUrl);
        setDraft(unrecognized);
        setDetectedDrafts([unrecognized]);
        setActiveDraftIndex(0);
        saveIntakeDraft(unrecognized);
        setError(
          vision?.rejectionReason ||
            visionError ||
            tr(
              "未识别到药品或中药材。请重新拍照，或从相册选择清晰的药品包装、药材、说明书或处方单。"
            )
        );
        await showCompletedRecognitionProgress(
          tr("识别与核对已完成，请查看结果")
        );
        if (!isCurrent()) return;
        setPhase("unrecognized");
        return;
      }
      const nextDrafts = buildDraftsFromVision(
        dataUrl,
        recognized,
        vision
      );
      setDetectedDrafts(nextDrafts);
      setActiveDraftIndex(0);
      setDraft(nextDrafts[0]);
      saveIntakeDraft(nextDrafts[0]);
      await showCompletedRecognitionProgress(
        tr("识别完成，共找到 {count} 种药物，请逐项核对", {
          count: nextDrafts.length
        })
      );
      if (!isCurrent()) return;
      if (vision?.summary || vision?.cautions?.length || visionError) {
        setError(
          [
            vision?.summary,
            ...(vision?.cautions || []).map((item) => `注意：${item}`),
            visionError
              ? `智能识图补充信息暂未返回，已使用本地文字识别和药品目录交叉纠正：${visionError}`
              : ""
          ]
            .filter(Boolean)
            .join("；")
        );
      }
      setPhase("review");
      void autoFillMissingDoses(nextDrafts);
    } catch (recognitionError) {
      if (!isCurrent()) return;
      console.error(recognitionError);
      const manual = createManualDraft(dataUrl);
      setDraft(manual);
      setDetectedDrafts([manual]);
      setActiveDraftIndex(0);
      saveIntakeDraft(manual);
      setError(
        tr(
          "识别暂时没有完成。原图已经保存，请直接核对并填写药名、剂量和用法。"
        )
      );
      await showCompletedRecognitionProgress(
        tr("识别与核对已完成，请核对并补充信息")
      );
      if (!isCurrent()) return;
      setPhase("review");
    } finally {
      if (progressTickerRef.current === progressTimer) {
        window.clearInterval(progressTimer);
        progressTickerRef.current = undefined;
      }
    }
  }

  async function showCompletedRecognitionProgress(label: string) {
    if (progressTickerRef.current) {
      window.clearInterval(progressTickerRef.current);
      progressTickerRef.current = undefined;
    }
    setProgress(1);
    setProgressLabel(label);
    // Allow the completed state to paint before switching to the review
    // screen, so users can actually see 100% instead of stopping at 99%.
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 220);
    });
  }

  async function onFileChange(file: File | undefined) {
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      await processImage(dataUrl);
    } catch {
      setError("图片读取失败，请重新拍照或换一张清楚的照片。");
      setPhase("upload");
    }
  }

  async function supplementDraftWithImage(imageDataUrl: string) {
    if (
      !latestDraftRef.current ||
      evidenceProcessingRef.current
    ) {
      return;
    }
    evidenceProcessingRef.current = true;
    setEvidenceProcessing(true);
    setEvidenceStatus("正在读取补充照片中的药名、用法和规格…");
    setEvidenceImages((current) => [...current, imageDataUrl].slice(-3));
    try {
      const visionPromise = requestVisionIdentification(
        imageDataUrl,
        "auto",
        50000
      ).catch(() => null);
      let recognized: IntakeDraft;
      try {
        recognized = await recognizeMedicineImage(
          imageDataUrl,
          (_value, label) => {
            setEvidenceStatus(label || "正在识别补充照片");
          }
        );
      } catch {
        recognized = createManualDraft(imageDataUrl);
      }
      setEvidenceStatus("正在核对补充照片是否属于当前药物…");
      const vision = await visionPromise;
      const evidenceDrafts = buildDraftsFromVision(
        imageDataUrl,
        recognized,
        vision
      );
      const currentDraft = latestDraftRef.current;
      if (!currentDraft) return;
      const merges = evidenceDrafts.map((evidenceDraft) =>
        mergeMedicationEvidence(currentDraft, evidenceDraft)
      );
      const successful = merges
        .filter((result) => !result.rejectedReason)
        .sort(
          (left, right) =>
            right.mergedFields.length - left.mergedFields.length
        );
      const best = successful[0];
      if (!best) {
        setEvidenceStatus(
          merges[0]?.rejectedReason ||
            "没有从补充照片中读取到可合并的药品信息。"
        );
        return;
      }
      if (!best.mergedFields.length) {
        setEvidenceStatus(
          "补充照片已读取，但没有发现比当前字段更明确的新信息。请补拍说明书中的“用法用量”。"
        );
        return;
      }
      setDraft(best.draft);
      setDetectedDrafts((current) =>
        current.length
          ? current.map((item, index) =>
              index === activeDraftIndex ? best.draft : item
            )
          : [best.draft]
      );
      saveIntakeDraft(best.draft);
      setError("");
      setFormError("");
      setFormErrorField("");
      setEvidenceStatus(
        `已补充并合并：${best.mergedFields
          .map((field) => {
            const labels: Record<string, string> = {
              name: "药名",
              genericName: "通用名",
              ingredientsText: "有效成分",
              dosage: "每次剂量",
              strength: "单片规格",
              packageSpec: "包装数量",
              frequency: "服用频次",
              relation: "饭前饭后",
              instructions: "说明书用法",
              price: "参考价格"
            };
            return labels[field] || field;
          })
          .join("、")}。请再次核对。`
      );
    } catch {
      setEvidenceStatus(
        "补充照片识别暂未完成，请确认照片清晰后重试。"
      );
    } finally {
      evidenceProcessingRef.current = false;
      setEvidenceProcessing(false);
    }
  }

  async function onEvidenceFileChange(file: File | undefined) {
    if (!file) return;
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      await supplementDraftWithImage(dataUrl);
    } catch {
      setEvidenceStatus("补充照片读取失败，请换一张清晰照片。");
    }
  }

  function updateField<K extends keyof IntakeDraft>(field: K, value: IntakeDraft[K]) {
    if (!draft) return;
    const nextDraft = {
      ...draft,
      [field]: value,
      ...(field === "dosage"
        ? { dosageSource: undefined, dosageBasis: undefined }
        : {}),
      lowConfidenceFields: draft.lowConfidenceFields.filter(
        (item) => item !== String(field)
      )
    };
    setDraft(nextDraft);
    setFormError("");
    setFormErrorField("");
    setDetectedDrafts((current) =>
      current.length
        ? current.map((item, index) =>
            index === activeDraftIndex ? nextDraft : item
          )
        : [nextDraft]
    );
  }

  function updateFields(fields: Partial<IntakeDraft>) {
    if (!draft) return;
    const changedFieldNames = new Set(Object.keys(fields));
    const nextDraft = {
      ...draft,
      ...fields,
      ...("dosage" in fields
        ? { dosageSource: undefined, dosageBasis: undefined }
        : {}),
      lowConfidenceFields: draft.lowConfidenceFields.filter(
        (item) => !changedFieldNames.has(item)
      )
    };
    setDraft(nextDraft);
    setFormError("");
    setFormErrorField("");
    setDetectedDrafts((current) =>
      current.length
        ? current.map((item, index) =>
            index === activeDraftIndex ? nextDraft : item
          )
        : [nextDraft]
    );
  }

  function selectDetectedDraft(index: number) {
    const selected = detectedDrafts[index];
    if (!selected) return;
    setActiveDraftIndex(index);
    setDraft(selected);
    saveIntakeDraft(selected);
    setRiskCheck(undefined);
    setCandidateMedication(undefined);
    setEvidenceStatus("");
    setEvidenceImages([]);
    setFormError("");
    setFormErrorField("");
    setPhase("review");
  }

  function startManualEntry() {
    const manual = createManualDraft();
    setDraft(manual);
    setDetectedDrafts([manual]);
    setActiveDraftIndex(0);
    setError("");
    setEvidenceStatus("");
    setEvidenceImages([]);
    setFormError("");
    setFormErrorField("");
    setPhase("review");
  }

  function failFormValidation(
    message: string,
    fieldId?: string
  ) {
    setFormError(message);
    setFormErrorField(fieldId || "");
    if (!fieldId) return;
    window.setTimeout(() => {
      const field = document.getElementById(fieldId);
      const details = field?.closest("details");
      if (details) details.open = true;
      field?.scrollIntoView?.({
        behavior: "smooth",
        block: "center"
      });
      field?.focus();
    }, 60);
  }

  function confirmRecognition() {
    if (!draft) return;
    if (!draft.name.trim()) {
      failFormValidation(
        "请先填写药名",
        "medication-name-input"
      );
      return;
    }
    if (!draft.dosage.trim()) {
      failFormValidation(
        "请填写每次实际服用剂量，例如 1片、0.5mg、18μg 或 10ml；包装数量不能代替单次剂量",
        "medication-dosage-input"
      );
      return;
    }
    const canonicalDosage = normalizeDosageNumerals(
      localizeMedicationValueToChinese(draft.dosage)
    );
    const dosageValidation = validateDosageText(canonicalDosage);
    if (!dosageValidation.valid) {
      failFormValidation(
        dosageValidation.message || "剂量填写不正确",
        "medication-dosage-input"
      );
      return;
    }
    if (!draft.frequency.trim()) {
      failFormValidation(
        "请选择每天服用次数",
        "medication-frequency-select"
      );
      return;
    }
    if (!draft.relation.trim()) {
      failFormValidation(
        "请选择饭前、饭后，或“说明书未注明”",
        "medication-relation-select"
      );
      return;
    }
    if (
      draft.remainingDoses !== undefined &&
      (!Number.isInteger(draft.remainingDoses) ||
        draft.remainingDoses < 0 ||
        draft.remainingDoses > 9999)
    ) {
      failFormValidation(
        "剩余可服次数需要填写 0 到 9999 之间的整数",
        "medication-remaining-input-add"
      );
      return;
    }
    if (
      draft.refillReminderDays !== undefined &&
      (!Number.isInteger(draft.refillReminderDays) ||
        draft.refillReminderDays < 1 ||
        draft.refillReminderDays > 30)
    ) {
      failFormValidation(
        "开药提醒天数需要填写 1 到 30 之间的整数",
        "medication-reminder-days-input"
      );
      return;
    }
    const asNeeded = isAsNeededFrequency(draft.frequency);
    if (!asNeeded) {
      const timeValidation = validateTimes(draft.times);
      if (!timeValidation.valid) {
        failFormValidation(
          timeValidation.message || "请检查每天用药时间",
          "medication-times-section"
        );
        return;
      }
    }
    setFormError("");
    setFormErrorField("");
    const createdAt = nowIso();
    const candidate = buildMedicationCandidate(
      draft,
      createdAt,
      profile.timeZone,
      createId("med")
    );
    const matchingActiveMedication =
      draft.remainingDoses !== undefined
        ? findMatchingActiveMedication(
            medications,
            candidate
          )
        : undefined;
    if (matchingActiveMedication) {
      candidate.id = matchingActiveMedication.id;
    }
    saveLockRef.current = false;
    setCandidateMedication(candidate);
    setRiskCheck(checkNewMedication(candidate, medications, profile));
    setDraft((current) =>
      current
        ? {
            ...current,
            rawText: `${current.rawText}\n\n人工确认时间：${createdAt}`
          }
        : current
    );
    setPhase("result");
  }

  function saveToMedicationList(destination: "detail" | "chat" = "detail") {
    if (!draft) {
      setError("用药资料已失效，请重新核对后再保存。");
      setPhase("upload");
      return;
    }
    if (saveLockRef.current) return;
    saveLockRef.current = true;
    const createdAt = nowIso();
    const medication = buildMedicationCandidate(
      draft,
      createdAt,
      profile.timeZone,
      candidateMedication?.id ?? createId("med")
    );
    const resolvedRiskCheck =
      riskCheck ??
      checkNewMedication(
        medication,
        medications,
        profile
      );
    medication.status =
      resolvedRiskCheck.level === "high" ||
      resolvedRiskCheck.level === "emergency"
        ? "pending"
        : "active";
    const matchingActiveMedication =
      medications.find(
        (item) =>
          item.id === medication.id &&
          item.status === "active"
      );
    let savedMedicationId = medication.id;
    if (matchingActiveMedication) {
      updateMedication(matchingActiveMedication.id, {
        name: medication.name,
        genericName: medication.genericName,
        ingredients: medication.ingredients,
        dosage: medication.dosage,
        strength: medication.strength,
        packageSpec: medication.packageSpec,
        dosageSource: medication.dosageSource,
        dosageBasis: medication.dosageBasis,
        frequency: medication.frequency,
        times: medication.times,
        relation: medication.relation,
        instructions: medication.instructions,
        price: medication.price,
        remainingDoses: medication.remainingDoses,
        ...(medication.refillReminderDays !== undefined
          ? {
              refillReminderDays:
                medication.refillReminderDays
            }
          : {}),
        stockUpdatedAt: medication.stockUpdatedAt,
        reminderEnabled: medication.reminderEnabled,
        source: medication.source
      });
      addRiskCheck(resolvedRiskCheck);
      clearIntakeDraft();
      savedMedicationId = matchingActiveMedication.id;
    } else {
      addMedication(medication, resolvedRiskCheck);
    }
    if (detectedDrafts.length > 1) {
      const remainingDrafts = detectedDrafts.filter(
        (_item, index) => index !== activeDraftIndex
      );
      if (remainingDrafts.length) {
        setDetectedDrafts(remainingDrafts);
        setActiveDraftIndex(0);
        setDraft(remainingDrafts[0]);
        saveIntakeDraft(remainingDrafts[0]);
        setRiskCheck(undefined);
        setCandidateMedication(undefined);
        saveLockRef.current = false;
        setError(
          tr(
            "“{name}”已加入用药清单。还有 {count} 种药物需要核对。",
            {
              name: localizeDrugName(draft.name),
              count: remainingDrafts.length
            }
          )
        );
        setPhase("review");
        return;
      }
    }
    if (destination === "chat") {
      const localizedMedicineName = localizeDrugName(draft.name);
      const prompt =
        getAppLocale() === "en-US"
          ? `How should I take ${localizedMedicineName}, and what interactions should I watch for with my current medicines?`
          : getAppLocale() === "ko-KR"
            ? `${localizedMedicineName}은(는) 어떻게 먹으며, 현재 약과 함께 복용할 때 무엇을 주의해야 하나요?`
            : `${draft.name}怎么吃，和现在的药一起用要注意什么`;
      navigate(chatPathForGroup("medications", { query: prompt }));
    } else if (embedded) {
      onExit?.();
    } else {
      navigate(`/medications/${savedMedicationId}`);
    }
  }

  const insufficientFields = draft
    ? getInsufficientMedicationFields(draft)
    : [];
  const displayRiskCheck = riskCheck
    ? localizeRiskCheckForScenario(riskCheck, medications)
    : undefined;
  const willUpdateExistingMedication = Boolean(
    candidateMedication &&
      medications.some(
        (medication) =>
          medication.id ===
            candidateMedication.id &&
          medication.status === "active"
      )
  );
  const dailyDoseUnits =
    draft && !isAsNeededFrequency(draft.frequency)
      ? Math.max(1, draft.times.length || 1)
      : 1;
  const quickSupplyOptions = [
    {
      key: "empty",
      label: tr("已经没有了"),
      detail: tr("当前余量为 0 次"),
      remainingDoses: 0
    },
    {
      key: "soon",
      label: tr("快吃完了"),
      detail: isAsNeededFrequency(draft?.frequency || "")
        ? tr("大约还剩 3 次")
        : tr("大约够 3 天"),
      remainingDoses: dailyDoseUnits * 3
    },
    {
      key: "week",
      label: tr("还有约一周"),
      detail: isAsNeededFrequency(draft?.frequency || "")
        ? tr("大约还剩 7 次")
        : tr("大约够 7 天"),
      remainingDoses: dailyDoseUnits * 7
    },
    {
      key: "unset",
      label: tr("先不设置"),
      detail: tr("以后仍可补充"),
      remainingDoses: undefined
    }
  ] as const;

  return (
    <div className={embedded ? "embedded-add-medication" : "page"}>
      <button
        type="button"
        className="btn btn-ghost intake-back-button"
        onClick={exitPage}
      >
        <ArrowLeft size={19} aria-hidden="true" />
        {backLabel}
      </button>
      <header className="page-header" style={{ marginTop: 16 }}>
        <div>
          <p className="eyebrow">
            {manualMode ? tr("输入药名加药") : tr("拍照加药")} ·{" "}
            {tr("先核对再入档")}
          </p>
          <h1 className="page-title">
            {phase === "upload"
              ? tr("把药品或中药材拍给我看")
              : phase === "recognizing"
                  ? tr("正在识别药品或中药材，请稍等")
                  : phase === "unrecognized"
                    ? tr("没有识别到药物")
                : phase === "review"
                  ? tr("请您核对这几项")
                  : tr("这次安全核查结果")}
          </h1>
          <p className="page-description">
            {phase === "upload"
              ? tr("拍药品包装、中药材、说明书或处方单都可以。看不清的地方，我会请您重新确认。")
              : phase === "recognizing"
                ? tr("图片已经保存在本机。识别完成后，原图和字段都会保留。")
                  : phase === "unrecognized"
                    ? tr("这张照片不是药品，或药名没有拍清楚。")
                : phase === "review"
                  ? tr("低置信或空白的字段会标出来。确认前不会加入当前用药。")
                  : tr("系统已经对当前用药、过敏史和安全规则完成交叉核对。")}
          </p>
        </div>
      </header>

      {phase === "upload" ? (
        <section className="upload-zone">
          <div className="upload-content">
            <span className="upload-icon">
              <ImagePlus size={38} aria-hidden="true" />
            </span>
            <h2>{tr("拍清楚名称、规格和用法")}</h2>
            <p>{tr("照片只用于本地识别和您的家庭档案。无法识别时，可以进入手动填写。")}</p>
            <div className="header-actions" style={{ justifyContent: "center" }}>
              <button
                type="button"
                className="btn btn-primary btn-large"
                onClick={() => setCameraOpen(true)}
              >
                <Camera size={21} aria-hidden="true" />
                {tr("打开相机拍照")}
              </button>
              <button
                type="button"
                className="btn btn-large"
                onClick={() => libraryInputRef.current?.click()}
              >
                <FileImage size={21} aria-hidden="true" />
                {tr("从相册选图")}
              </button>
              <button
                type="button"
                className="btn btn-large"
                onClick={startManualEntry}
              >
                {tr("手动输入药名")}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {phase === "recognizing" ? (
        <section className="card card-pad" style={{ display: "grid", gap: 20 }}>
          <div className="notice">
            <LoaderCircle size={22} className="spin" aria-hidden="true" />
            {tr("正在同时进行文字识别和药物图像分析，请稍等。")}
          </div>
          <div>
            <div className="section-heading">
              <h2>{tr(progressLabel || "准备识别")}</h2>
              <span>{Math.round(progress * 100)}%</span>
            </div>
            <div className="confidence-bar">
              <span style={{ width: `${Math.max(5, progress * 100)}%` }} />
            </div>
          </div>
          {draft?.imageDataUrl ? (
            <img className="preview-image" src={draft.imageDataUrl} alt={tr("已保存的药品或中药材原图")} />
          ) : null}
        </section>
      ) : null}

      {phase === "unrecognized" ? (
        <section className="card card-pad unrecognized-medication">
          <span className="upload-icon">
            <ShieldAlert size={34} aria-hidden="true" />
          </span>
          <h2>{tr("未识别到药物")}</h2>
          <p>
            {tr(
              error ||
                "请重新拍摄药品包装、中药材、说明书或处方单，确保名称、规格和用法清晰可见。"
            )}
          </p>
          <div className="header-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setCameraOpen(true)}
            >
              <Camera size={20} aria-hidden="true" />
              {tr("重新拍照识别")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => libraryInputRef.current?.click()}
            >
              <FileImage size={20} aria-hidden="true" />
              {tr("从相册重新选择")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={startManualEntry}
            >
              {tr("手动输入药名")}
            </button>
          </div>
        </section>
      ) : null}

      {phase === "review" && draft ? (
        <div className="intake-layout">
          <aside className="card card-pad progress-panel">
            {draft.imageDataUrl ? (
              <img className="preview-image" src={draft.imageDataUrl} alt={tr("药品、中药材或说明书原图")} />
            ) : (
              <div className="upload-icon" style={{ margin: "0 auto" }}>
                <FileImage size={34} aria-hidden="true" />
              </div>
            )}
            <div className="section-heading" style={{ marginTop: 18 }}>
              <div>
                <h2 style={{ fontSize: 18 }}>{tr("识别可信度")}</h2>
                <p>{tr("仍需人工确认")}</p>
              </div>
              <strong>{Math.round(draft.confidence * 100)}%</strong>
            </div>
            <div className="confidence-bar">
              <span style={{ width: `${Math.max(5, draft.confidence * 100)}%` }} />
            </div>
            <p className="field-hint" style={{ marginTop: 12 }}>
              {tr("原图和修改记录会保存在本地。刷新或重新打开后可以从这里继续。")}
            </p>
          </aside>
          <section className="card card-pad">
            {detectedDrafts.length > 1 ? (
              <div className="multi-recognition-picker">
                <div className="section-heading">
                  <div>
                    <h2>
                      {tr("识别到 {count} 种药物", {
                        count: detectedDrafts.length
                      })}
                    </h2>
                    <p>{tr("请逐个核对，已核对的药物会依次加入用药清单。")}</p>
                  </div>
                  <span className="chip">{activeDraftIndex + 1} / {detectedDrafts.length}</span>
                </div>
                <div className="multi-recognition-list">
                  {detectedDrafts.map((item, index) => (
                    <button
                      type="button"
                      className={index === activeDraftIndex ? "active" : ""}
                      key={`${item.name}-${index}`}
                      onClick={() => selectDetectedDraft(index)}
                    >
                      <span>{index + 1}</span>
                      <strong>
                        {item.name
                          ? localizedDraftNames.values[index] || "…"
                          : tr("待填写药名")}
                      </strong>
                      <small>{Math.round(item.confidence * 100)}%</small>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {error ? (
              <div className="notice warm" style={{ marginBottom: 18 }}>
                <ShieldAlert size={21} aria-hidden="true" />
                {tr(error)}
              </div>
            ) : null}
            {autoFillStatus ? (
              <div className="notice" style={{ marginBottom: 18 }}>
                <Sparkles size={20} aria-hidden="true" />
                {tr(autoFillStatus)}
              </div>
            ) : null}
            {insufficientFields.length ||
            evidenceStatus ||
            evidenceProcessing ? (
              <div
                className="notice warm"
                style={{ marginBottom: 18, alignItems: "flex-start" }}
                role="status"
              >
                <FileImage size={21} aria-hidden="true" />
                <div style={{ display: "grid", gap: 8 }}>
                  <strong>
                    {insufficientFields.length
                      ? tr("药物信息不足，可补拍说明书或另一面包装")
                      : tr("补充佐证核对结果")}
                  </strong>
                  {insufficientFields.length ? (
                    <span>
                      {tr("当前还缺少或需复核：")}
                      {insufficientFields
                        .map((field) => tr(field))
                        .join(listSeparator())}
                      {tr("。补拍内容只会合并到当前药物；药名不一致时不会自动覆盖。")}
                    </span>
                  ) : null}
                  <div className="header-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={evidenceProcessing}
                      onClick={() => setEvidenceCameraOpen(true)}
                    >
                      {evidenceProcessing ? (
                        <LoaderCircle
                          size={18}
                          className="spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Camera size={18} aria-hidden="true" />
                      )}
                      {tr("拍说明书补充")}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={evidenceProcessing}
                      onClick={() => evidenceLibraryInputRef.current?.click()}
                    >
                      <FileImage size={18} aria-hidden="true" />
                      {tr("从相册添加佐证")}
                    </button>
                  </div>
                  {evidenceStatus ? (
                    <span className="field-hint">{tr(evidenceStatus)}</span>
                  ) : null}
                  {evidenceImages.length ? (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(110px, 1fr))",
                        gap: 8
                      }}
                    >
                      {evidenceImages.map((image, index) => (
                        <img
                          key={`${image.slice(-20)}-${index}`}
                          src={image}
                          alt={tr("补充佐证照片 {index}", {
                            index: index + 1
                          })}
                          style={{
                            width: "100%",
                            maxHeight: 150,
                            objectFit: "contain",
                            border: "1px solid var(--line)",
                            borderRadius: 12,
                            background: "var(--surface)"
                          }}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {draft.dosageSource ? (
              <div className="notice warm" style={{ marginBottom: 18 }}>
                <ShieldAlert size={20} aria-hidden="true" />
                {tr("当前单次剂量为自动填写：")}
                {draft.dosageSource === "catalog"
                  ? tr("来自药品目录参考信息")
                  : draft.dosageSource === "ai"
                    ? tr("来自智能标签分析")
                    : tr("来自包装或说明书文字")}
                {tr("。")}
                {tr(
                  displayDraftDosageBasis ||
                    "请核对处方或说明书。"
                )}
              </div>
            ) : null}
            <DosageFormSafetyNotice
              medicationName={draft.name}
              instructions={`${draft.instructions} ${draft.dosage} ${draft.strength ?? ""} ${draft.packageSpec ?? ""}`}
              compact
            />
            <div className="add-medication-simple-guide">
              <div>
                <strong>{tr("按顺序核对就能完成")}</strong>
                <span>
                  {tr(
                    "先核对药名和每次剂量，再确认频次和时间，最后点一下还剩多少药。其他附加信息不知道可以不填。"
                  )}
                </span>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setSimpleMode((current) => !current)
                }
              >
                {simpleMode
                  ? tr("显示更多信息")
                  : tr("收起更多信息")}
              </button>
            </div>
            <div
              className={`form-grid ${
                simpleMode ? "is-simple" : ""
              }`}
            >
              <label className={`field full ${draft.lowConfidenceFields.includes("name") ? "low-confidence" : ""}`}>
                <span className="field-label">{tr("药名 *")}</span>
                <input
                  id="medication-name-input"
                  className={`input ${
                    formErrorField === "medication-name-input"
                      ? "is-invalid"
                      : ""
                  }`}
                  aria-invalid={
                    formErrorField === "medication-name-input"
                  }
                  value={displayDraftName}
                  onChange={(event) =>
                    updateField("name", event.target.value)
                  }
                />
                {draft.lowConfidenceFields.includes("name") ? (
                  <span className="field-hint">这一项需要您核对，可能没有看清。</span>
                ) : null}
              </label>
              <label className="field optional-field">
                <span className="field-label">{tr("通用名")}</span>
                <input
                  className="input"
                  value={displayDraftGenericName}
                  onChange={(event) =>
                    updateField("genericName", event.target.value)
                  }
                />
              </label>
              <label className="field optional-field">
                <span className="field-label">{tr("有效成分")}</span>
                <input
                  className="input"
                  value={displayDraftIngredients}
                  placeholder={tr("例如：华法林")}
                  onChange={(event) => updateField("ingredientsText", event.target.value)}
                />
              </label>
              <label className="field optional-field">
                <span className="field-label">{tr("参考价格")}</span>
                <input
                  className="input"
                  value={draft.price ?? ""}
                  placeholder={tr("例如：¥28.50，没有可靠价格可留空")}
                  onChange={(event) => updateField("price", event.target.value)}
                />
                <span className="field-hint">{tr("价格仅来自包装、购买记录或可靠数据源，不自动猜测。")}</span>
              </label>
              <label className={`field ${draft.lowConfidenceFields.includes("dosage") ? "low-confidence" : ""}`}>
                <span className="field-label">{tr("每次实际服用剂量 *")}</span>
                <input
                  id="medication-dosage-input"
                  className={`input ${
                    formErrorField === "medication-dosage-input"
                      ? "is-invalid"
                      : ""
                  }`}
                  aria-invalid={
                    formErrorField === "medication-dosage-input"
                  }
                  value={localizeMedicationValue(draft.dosage)}
                  placeholder={tr("例如：每次 1 片、0.5mg 或 10ml")}
                  onChange={(event) => updateField("dosage", event.target.value)}
                  onBlur={() => {
                    const split = splitDosageText(
                      localizeMedicationValueToChinese(draft.dosage)
                    );
                    if (split.strength || split.packageSpec) {
                      updateFields({
                        dosage: split.dosage,
                        strength: draft.strength || split.strength,
                        packageSpec: draft.packageSpec || split.packageSpec
                      });
                    }
                  }}
                />
                <span className="field-hint">
                  {tr("这里只填一次实际服用量。包装数量，例如“100片/盒”，不能填在这里。")}
                </span>
                {!draft.dosage.trim() ||
                draft.lowConfidenceFields.includes("dosage") ||
                formErrorField === "medication-dosage-input" ? (
                  <button
                    type="button"
                    className="text-link field-inline-action"
                    onClick={() =>
                      setEvidenceCameraOpen(true)
                    }
                  >
                    <Camera size={16} aria-hidden="true" />
                    {tr("看不清剂量时，拍照添加说明书")}
                  </button>
                ) : null}
                {draft.dosageBasis ? (
                  <span className="field-hint">
                    {tr("自动填写依据：")}
                    {displayDraftDosageBasis}
                  </span>
                ) : null}
              </label>
              <label className="field optional-field">
                <span className="field-label">{tr("单片/单粒规格")}</span>
                <input
                  className="input"
                  value={localizeMedicationValue(draft.strength ?? "")}
                  placeholder={tr("例如：0.5mg/片")}
                  onChange={(event) => updateField("strength", event.target.value)}
                />
              </label>
              <label className="field optional-field">
                <span className="field-label">{tr("包装数量")}</span>
                <input
                  className="input"
                  value={localizeMedicationValue(draft.packageSpec ?? "")}
                  placeholder={tr("例如：100片/盒")}
                  onChange={(event) => updateField("packageSpec", event.target.value)}
                />
              </label>
              <div className="field full supply-quick-panel">
                <span className="field-label">
                  {tr("余量提醒（可选，不知道怎么填就点一项）")}
                </span>
                <p className="supply-quick-intro">
                  {tr(
                    "这是新药的话会保存余量；如果是同一种药补货，会直接更新原药物，不会重复添加。"
                  )}
                </p>
                <div
                  className="supply-quick-options"
                  role="group"
                  aria-label={tr("选择当前大约还剩多少药")}
                >
                  {quickSupplyOptions.map((option) => {
                    const active =
                      option.remainingDoses === undefined
                        ? draft.remainingDoses === undefined
                        : draft.remainingDoses ===
                          option.remainingDoses;
                    return (
                      <button
                        type="button"
                        key={option.key}
                        className={
                          active ? "active" : ""
                        }
                        aria-pressed={active}
                        onClick={() =>
                          updateFields({
                            remainingDoses:
                              option.remainingDoses,
                            refillReminderDays:
                              option.remainingDoses === undefined
                                ? undefined
                                : DEFAULT_REFILL_REMINDER_DAYS
                          })
                        }
                      >
                        <strong>{option.label}</strong>
                        <small>{option.detail}</small>
                      </button>
                    );
                  })}
                </div>
                <div
                  className="supply-quick-current"
                  aria-live="polite"
                >
                  {draft.remainingDoses === undefined
                    ? tr("暂不设置余量提醒")
                    : quickSupplyOptions.some(
                          (option) =>
                            option.remainingDoses ===
                            draft.remainingDoses
                        )
                      ? tr(
                          "按您的选择，预计还剩 {count} 次可服",
                          {
                            count: draft.remainingDoses
                          }
                        )
                      : tr(
                          "当前已精确设置为 {count} 次",
                          {
                            count: draft.remainingDoses
                          }
                        )}
                </div>
                <details className="supply-manual">
                  <summary>
                    {tr("我知道具体次数，手动填写")}
                  </summary>
                  <div className="form-grid supply-manual-fields">
                    <label className="field">
                      <span className="field-label">
                        {tr("剩余可服次数（选填）")}
                      </span>
                      <input
                        id="medication-remaining-input-add"
                        className={`input ${
                          formErrorField ===
                          "medication-remaining-input-add"
                            ? "is-invalid"
                            : ""
                        }`}
                        aria-invalid={
                          formErrorField ===
                          "medication-remaining-input-add"
                        }
                        type="number"
                        min="0"
                        max="9999"
                        step="1"
                        value={
                          draft.remainingDoses === undefined
                            ? ""
                            : String(draft.remainingDoses)
                        }
                        placeholder={tr("例如：10")}
                        onChange={(event) => {
                          const raw = event.target.value.trim();
                          if (!raw) {
                            updateField(
                              "remainingDoses",
                              undefined
                            );
                            return;
                          }
                          const parsed = Number(raw);
                          if (!Number.isFinite(parsed)) return;
                          updateField(
                            "remainingDoses",
                            Math.min(
                              9999,
                              Math.max(0, Math.trunc(parsed))
                            )
                          );
                        }}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">
                        {tr("提前几天提醒开药")}
                      </span>
                      <input
                        id="medication-reminder-days-input"
                        className={`input ${
                          formErrorField ===
                          "medication-reminder-days-input"
                            ? "is-invalid"
                            : ""
                        }`}
                        aria-invalid={
                          formErrorField ===
                          "medication-reminder-days-input"
                        }
                        type="number"
                        min="1"
                        max="30"
                        step="1"
                        value={
                          draft.refillReminderDays === undefined
                            ? ""
                            : String(draft.refillReminderDays)
                        }
                        placeholder="7"
                        onChange={(event) => {
                          const raw = event.target.value.trim();
                          if (!raw) {
                            updateField(
                              "refillReminderDays",
                              undefined
                            );
                            return;
                          }
                          const parsed = Number(raw);
                          if (!Number.isFinite(parsed)) return;
                          updateField(
                            "refillReminderDays",
                            Math.min(
                              30,
                              Math.max(1, Math.trunc(parsed))
                            )
                          );
                        }}
                      />
                    </label>
                  </div>
                </details>
              </div>
              <label className={`field ${draft.lowConfidenceFields.includes("frequency") ? "low-confidence" : ""}`}>
                <span className="field-label">{tr("频次 *")}</span>
                <select
                  id="medication-frequency-select"
                  className={`select ${
                    formErrorField ===
                    "medication-frequency-select"
                      ? "is-invalid"
                      : ""
                  }`}
                  aria-invalid={
                    formErrorField ===
                    "medication-frequency-select"
                  }
                  value={
                    frequencyOptions.some((item) => item.value === draft.frequency)
                      ? draft.frequency
                      : "每日 1 次"
                  }
                  onChange={(event) => {
                    const selection = applyFrequencySelection(
                      draft.times,
                      event.target.value
                    );
                    updateFields(selection);
                  }}
                >
                  {frequencyOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {tr(option.label)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`field ${draft.lowConfidenceFields.includes("relation") ? "low-confidence" : ""}`}>
                <span className="field-label">{tr("饭前还是饭后 *")}</span>
                <select
                  id="medication-relation-select"
                  className={`select ${
                    formErrorField ===
                    "medication-relation-select"
                      ? "is-invalid"
                      : ""
                  }`}
                  aria-invalid={
                    formErrorField ===
                    "medication-relation-select"
                  }
                  value={draft.relation}
                  onChange={(event) =>
                    updateField("relation", event.target.value)
                  }
                >
                  <option value="">{tr("请选择")}</option>
                  <option value="饭前">{tr("饭前")}</option>
                  <option value="饭后">{tr("饭后")}</option>
                  <option value="随餐">{tr("随餐")}</option>
                  <option value="睡前">{tr("睡前")}</option>
                  <option value="按需">{tr("按需")}</option>
                  <option value="按说明书">{tr("说明书未注明")}</option>
                </select>
              </label>
              {isAsNeededFrequency(draft.frequency) ? (
                <div className="field full">
                  <span className="field-label">{tr("用药时间")}</span>
                  <div className="notice">
                    <Clock3 size={20} aria-hidden="true" />
                    {tr("不固定时间服用：仅在需要时按处方或说明书使用，不设置每日固定提醒。")}
                  </div>
                </div>
              ) : (
                <div
                  id="medication-times-section"
                  className="field full"
                  tabIndex={-1}
                >
                  <span className="field-label">{tr("每天用药时间")}</span>
                  <div className="time-slot-grid">
                    {draft.times.map((time, index) => (
                      <label
                        className="time-slot"
                        key={`${index}-${time}`}
                        onClick={(event) => {
                          const input =
                            event.currentTarget.querySelector<HTMLInputElement>(
                              'input[type="time"]'
                            );
                          if (!input) return;
                          input.focus();
                          try {
                            input.showPicker?.();
                          } catch {}
                        }}
                      >
                        <span>{tr("第 {index} 次", { index: index + 1 })}</span>
                        <input
                          className="input"
                          type="time"
                          value={time}
                          onChange={(event) => {
                            const nextTimes = [...draft.times];
                            nextTimes[index] = event.target.value;
                            updateField("times", nextTimes);
                          }}
                        />
                      </label>
                    ))}
                  </div>
                  <span className="field-hint">
                    {tr("修改每日次数后，会同步增减对应的时间选择框。")}
                  </span>
                </div>
              )}
              <label className="field full optional-field">
                <span className="field-label">{tr("识别到的说明文字")}</span>
                <textarea
                  className="textarea"
                  value={displayDraftInstructions}
                  onChange={(event) =>
                    updateField("instructions", event.target.value)
                  }
                />
              </label>
            </div>
            <div className="header-actions" style={{ marginTop: 20 }}>
              <button
                type="button"
                className="btn btn-primary btn-large"
                onClick={confirmRecognition}
              >
                <Check size={21} aria-hidden="true" />
                {tr("我已核对，开始安全核查")}
              </button>
              <button type="button" className="btn btn-large" onClick={() => setPhase("upload")}>
                {tr("重新拍照")}
              </button>
            </div>
            {formError ? (
              <p className="field-error" role="alert">
                {tr(formError)}
              </p>
            ) : !validateDosageText(draft.dosage).valid ? (
              <p className="field-error" role="alert">
                {tr(validateDosageText(draft.dosage).message || "")}
              </p>
            ) : null}
            {!isAsNeededFrequency(draft.frequency) &&
            !validateTimes(draft.times).valid ? (
              <p className="field-error" role="alert">
                {tr(validateTimes(draft.times).message || "")}
              </p>
            ) : null}
          </section>
        </div>
      ) : null}

      {phase === "result" && riskCheck && displayRiskCheck ? (
        <div className="intake-layout">
          <aside className="card card-pad progress-panel">
            <RiskBadge level={displayRiskCheck.level} />
            <h2 style={{ marginTop: 18, fontSize: 26, lineHeight: 1.35 }}>
              {displayRiskCheck.title}
            </h2>
            <p style={{ marginTop: 12, color: "var(--muted)", lineHeight: 1.7 }}>
              {displayRiskCheck.summary}
            </p>
            <div className="notice warm" style={{ marginTop: 18 }}>
              <ShieldAlert size={21} aria-hidden="true" />
              {displayRiskCheck.nextStep}
            </div>
          </aside>
          <section className="card card-pad">
            <div className="section-heading">
              <div>
                <h2>{tr("为什么这样判断")}</h2>
                <p>{tr("依据与核查范围都可追溯。")}</p>
              </div>
            </div>
            <div className="source-list">
              {displayRiskCheck.reasons.map((reason) => (
                <div className="source-item" key={reason}>
                  <strong>{reason}</strong>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 18 }}>
              <SourcesBlock sourceIds={riskCheck.sourceIds} />
            </div>
            <div className="notice" style={{ marginTop: 18 }}>
              <FileImage size={21} aria-hidden="true" />
              {tr(
                "本次核查使用当前 {count} 种在用药物，并保留药物清单快照。",
                {
                  count: medications.filter(
                    (medication) => medication.status === "active"
                  ).length
                }
              )}
            </div>
            <div className="header-actions" style={{ marginTop: 22 }}>
              <button className="btn btn-primary btn-large" type="button" onClick={() => saveToMedicationList("detail")}>
                <Save size={21} aria-hidden="true" />
                {willUpdateExistingMedication
                  ? tr("确认更新当前用药")
                  : displayRiskCheck.level === "high" ||
                displayRiskCheck.level === "emergency"
                    ? tr("只保存到待核对清单")
                    : tr("确认加入当前用药")}
              </button>
              <button className="btn btn-large" type="button" onClick={() => saveToMedicationList("chat")}>
                <Sparkles size={20} aria-hidden="true" />
                {tr("让智能助手解释这盒药")}
              </button>
            </div>
          </section>
        </div>
      ) : null}
      <input
        ref={libraryInputRef}
        className="visually-hidden-file"
        type="file"
        accept="image/*"
        aria-label={tr("从相册选择药品或中药材图片")}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void onFileChange(file);
        }}
      />
      <input
        ref={evidenceLibraryInputRef}
        className="visually-hidden-file"
        type="file"
        accept="image/*"
        aria-label={tr("从相册选择说明书或包装佐证照片")}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void onEvidenceFileChange(file);
        }}
      />
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => {
          setCameraOpen(false);
          if (embedded && phase === "upload") onExit?.();
        }}
        onCapture={(imageDataUrl) => {
          setCameraOpen(false);
          void processImage(imageDataUrl);
        }}
      />
      <CameraCaptureModal
        open={evidenceCameraOpen}
        onClose={() => setEvidenceCameraOpen(false)}
        onCapture={(imageDataUrl) => {
          setEvidenceCameraOpen(false);
          void supplementDraftWithImage(imageDataUrl);
        }}
        eyebrow="补充佐证"
        title="拍清说明书中的药名和用法用量"
      />
    </div>
  );
}
