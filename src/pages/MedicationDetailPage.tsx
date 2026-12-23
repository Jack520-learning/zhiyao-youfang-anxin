import {
  ArrowLeft,
  BellRing,
  Camera,
  CircleCheck,
  Clock3,
  FileCheck2,
  LoaderCircle,
  PackageOpen,
  Pill,
  ShieldCheck,
  Trash2
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams
} from "react-router-dom";
import { CameraCaptureModal } from "../components/CameraCaptureModal";
import { DosageFormSafetyNotice } from "../components/DosageFormSafetyNotice";
import { RiskBadge } from "../components/RiskBadge";
import { SourcesBlock } from "../components/SourcesBlock";
import { medicines } from "../catalog/medicines";
import { answerWithRules } from "../lib/riskEngine";
import {
  applyFrequencySelection,
  frequencyOptions,
  isAsNeededFrequency,
  validateDosageText,
  validateTimes
} from "../lib/dosage";
import { humanizeRelation, nowIso } from "../lib/time";
import {
  DEFAULT_REFILL_REMINDER_DAYS,
  getMedicationSupplyStatus
} from "../lib/medicationSupply";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, listSeparator, tr } from "../lib/i18n";
import { localizeRiskCheckForScenario } from "../lib/localizedFallback";
import {
  localizeMedicationValueToChinese
} from "../lib/nameDictionaries";
import {
  localizeDrugName,
  localizeMedicationValue,
  useLocalizedDrugNames
} from "../lib/nameLocalization";
import { healthProfileSignature } from "../lib/healthProfileContext";
import {
  applyMedicationSourcePhoto,
  resolveMedicationSourceImage
} from "../lib/medicationImages";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";

const doseStatusLabels = {
  taken: "已服用",
  later: "稍后提醒",
  skipped: "没有服用",
  unsure: "不确定",
  pending: "尚未确认"
} as const;

export function MedicationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const role = useAppStore((state) => state.role);
  const readOnly = role === "family";
  const medications = useAppStore((state) => state.medications);
  const profile = useAppStore((state) => state.profile);
  const riskChecks = useAppStore((state) => state.riskChecks);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const conversations = useAppStore((state) => state.conversations);
  const intakeDraft = useAppStore((state) => state.intakeDraft);
  const addRiskCheck = useAppStore((state) => state.addRiskCheck);
  const updateMedication = useAppStore((state) => state.updateMedication);
  const deleteMedication = useAppStore((state) => state.deleteMedication);
  const medication = medications.find((item) => item.id === id);
  const localizedMedicationNames = useLocalizedDrugNames(
    medication
      ? [medication.name, medication.genericName]
      : []
  );
  const displayMedicationName =
    getAppLocale() === "zh-CN"
      ? medication?.name || ""
      : localizedMedicationNames.values[0] || "…";
  const displayGenericName =
    getAppLocale() === "zh-CN"
      ? medication?.genericName || ""
      : localizedMedicationNames.values[1] || "…";
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(medication?.name ?? "");
  const [dosage, setDosage] = useState(medication?.dosage ?? "");
  const [strength, setStrength] = useState(medication?.strength ?? "");
  const [packageSpec, setPackageSpec] = useState(
    medication?.packageSpec ?? ""
  );
  const [remainingDoses, setRemainingDoses] = useState(
    medication?.remainingDoses !== undefined
      ? String(medication.remainingDoses)
      : ""
  );
  const [refillReminderDays, setRefillReminderDays] = useState(
    String(
      medication?.refillReminderDays ?? DEFAULT_REFILL_REMINDER_DAYS
    )
  );
  const [relation, setRelation] = useState(medication?.relation ?? "");
  const [frequency, setFrequency] = useState(medication?.frequency ?? "每日 1 次");
  const [times, setTimes] = useState(
    isAsNeededFrequency(medication?.frequency ?? "")
      ? []
      : medication?.times ?? ["08:00"]
  );
  const [doseError, setDoseError] = useState("");
  const [supplyNotice, setSupplyNotice, clearSupplyNotice] =
    useAutoDismissValue("", (value) => !value.trim());
  const [checkingRisk, setCheckingRisk] = useState(false);
  const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
  const [photoNotice, setPhotoNotice, clearPhotoNotice] =
    useAutoDismissValue("", (value) => !value.trim());
  const [checkedRisk, setCheckedRisk] = useState<
    ReturnType<typeof answerWithRules>["riskCheck"]
  >();
  const riskResultRef = useRef<HTMLElement>(null);
  const profileSignature = healthProfileSignature(profile);
  const previousProfileSignatureRef = useRef(
    profileSignature
  );
  const medicationSourceImage = medication
    ? resolveMedicationSourceImage(medication, {
        intakeDraft,
        conversations
      })
    : undefined;

  useEffect(() => {
    if (location.hash !== "#update-supply") return;
    const timer = window.setTimeout(() => {
      document
        .getElementById("update-supply")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [location.hash, medication?.id]);

  useEffect(() => {
    if (
      previousProfileSignatureRef.current ===
      profileSignature
    ) {
      return;
    }
    previousProfileSignatureRef.current =
      profileSignature;
    if (!medication) return;
    if (checkedRisk) {
      runSafetyCheck();
    }
  }, [profileSignature, medication?.id]);

  useEffect(() => {
    if (
      !medication ||
      medication.source.imageDataUrl ||
      !medicationSourceImage
    ) {
      return;
    }
    updateMedication(medication.id, {
      source: {
        ...medication.source,
        imageDataUrl: medicationSourceImage
      }
    });
  }, [
    medication?.id,
    medication?.source.imageDataUrl,
    medicationSourceImage,
    updateMedication
  ]);

  if (!medication) {
    return (
      <div className="page">
        <div className="card card-pad">
          <h1 className="page-title">没有找到这个药</h1>
          <button className="btn btn-primary" onClick={() => navigate("/medications")}>
            返回用药清单
          </button>
        </div>
      </div>
    );
  }

  const latestRisk = checkedRisk ?? riskChecks.find((riskCheck) =>
    riskCheck.involvedMedicationIds.includes(medication.id)
  );
  const displayLatestRisk = latestRisk
    ? localizeRiskCheckForScenario(latestRisk, medications)
    : undefined;
  const displayCheckedRisk = checkedRisk
    ? localizeRiskCheckForScenario(checkedRisk, medications)
    : undefined;
  const supplyStatus = getMedicationSupplyStatus(medication);
  const asNeededSupply = isAsNeededFrequency(
    medication.frequency
  );
  const dailySupplyUnits = asNeededSupply
    ? null
    : Math.max(1, medication.times.length || 1);
  const quickSupplyChoices = [
    {
      key: "empty",
      label: tr("已经没有了"),
      detail: tr("余量改为 0 次"),
      remainingDoses: 0
    },
    {
      key: "three-days",
      label: asNeededSupply
        ? tr("只剩 3 次")
        : tr("大约够 3 天"),
      detail: asNeededSupply
        ? tr("按次数估算")
        : tr("按当前计划约 {count} 次", {
            count: dailySupplyUnits! * 3
          }),
      remainingDoses: (dailySupplyUnits || 1) * 3
    },
    {
      key: "one-week",
      label: asNeededSupply
        ? tr("还剩 7 次")
        : tr("大约够 1 周"),
      detail: asNeededSupply
        ? tr("按次数估算")
        : tr("按当前计划约 {count} 次", {
            count: dailySupplyUnits! * 7
          }),
      remainingDoses: (dailySupplyUnits || 1) * 7
    },
    {
      key: "two-weeks",
      label: asNeededSupply
        ? tr("还剩 14 次")
        : tr("大约够 2 周"),
      detail: asNeededSupply
        ? tr("按次数估算")
        : tr("按当前计划约 {count} 次", {
            count: dailySupplyUnits! * 14
          }),
      remainingDoses: (dailySupplyUnits || 1) * 14
    }
  ];

  function quickUpdateSupply(remaining: number) {
    const currentMedication = medication;
    if (!currentMedication) return;
    updateMedication(currentMedication.id, {
      remainingDoses: remaining,
      refillReminderDays:
        currentMedication.refillReminderDays ??
        DEFAULT_REFILL_REMINDER_DAYS
    });
    setRemainingDoses(String(remaining));
    setSupplyNotice(
      tr("余量已更新为 {count} 次，现在已经生效。", {
        count: remaining
      })
    );
  }

  function openPreciseSupplyEdit() {
    setEditing(true);
    clearSupplyNotice();
    window.setTimeout(() => {
      document
        .getElementById("medication-remaining-input")
        ?.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
    }, 80);
  }

  function runSafetyCheck() {
    const currentMedication = medication;
    if (!currentMedication) return;
    setCheckingRisk(true);
    const result = answerWithRules(
      `${currentMedication.name} 和当前这些药一起用要注意什么`,
      medications.filter(
        (item) =>
          item.status === "active" || item.id === currentMedication.id
      ),
      profile
    );
    addRiskCheck(result.riskCheck);
    setCheckedRisk(result.riskCheck);
    setCheckingRisk(false);
    window.setTimeout(() => {
      riskResultRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }, 80);
  }

  function saveSourcePhoto(imageDataUrl: string) {
    if (!medication) return;
    const updated = applyMedicationSourcePhoto(
      medication,
      imageDataUrl,
      nowIso()
    );
    updateMedication(medication.id, {
      source: updated.source
    });
    setPhotoEditorOpen(false);
    setPhotoNotice(tr("原图已保存到当前药物。"));
  }

  function saveCorrection() {
    if (!medication) return;
    const activeLocale = getAppLocale();
    const canonicalName =
      activeLocale === "zh-CN" || name === medication.name
        ? name
        : medicines.find(
            (item) =>
              item.displayName === name ||
              localizeDrugName(item.displayName) === name
          )?.displayName || name;
    const canonicalDosage =
      activeLocale === "zh-CN"
        ? dosage
        : localizeMedicationValueToChinese(dosage);
    const canonicalStrength =
      activeLocale === "zh-CN"
        ? strength
        : localizeMedicationValueToChinese(strength);
    const canonicalPackageSpec =
      activeLocale === "zh-CN"
        ? packageSpec
        : localizeMedicationValueToChinese(packageSpec);
    const dosageValidation = validateDosageText(canonicalDosage);
    if (!dosageValidation.valid) {
      setDoseError(tr(dosageValidation.message ?? "剂量填写不正确"));
      return;
    }
    const asNeeded = isAsNeededFrequency(frequency);
    if (!asNeeded) {
      const timeValidation = validateTimes(times);
      if (!timeValidation.valid) {
        setDoseError(tr(timeValidation.message ?? "用药时间填写不正确"));
        return;
      }
    }
    const parsedRemaining = remainingDoses.trim()
      ? Number(remainingDoses)
      : undefined;
    if (
      parsedRemaining !== undefined &&
      (!Number.isFinite(parsedRemaining) ||
        parsedRemaining < 0 ||
        !Number.isInteger(parsedRemaining) ||
        parsedRemaining > 9999)
    ) {
      setDoseError(
        tr("剩余可服次数需要填写 0 到 9999 之间的整数")
      );
      return;
    }
    const parsedReminderDays = Number(refillReminderDays);
    if (
      !Number.isFinite(parsedReminderDays) ||
      parsedReminderDays < 1 ||
      parsedReminderDays > 30 ||
      !Number.isInteger(parsedReminderDays)
    ) {
      setDoseError(
        tr("开药提醒天数需要填写 1 到 30 之间的整数")
      );
      return;
    }
    updateMedication(medication.id, {
      name: canonicalName,
      dosage: canonicalDosage,
      strength: canonicalStrength,
      packageSpec: canonicalPackageSpec,
      relation,
      frequency,
      times: asNeeded ? [] : times,
      remainingDoses: parsedRemaining,
      refillReminderDays: parsedReminderDays,
      reminderEnabled: asNeeded ? false : medication.reminderEnabled
    });
    setDoseError("");
    setEditing(false);
  }

  function deleteCurrentMedication() {
    if (!medication) return;
    if (
      window.confirm(
        tr(
          "确定删除“{name}”吗？对应的提醒和服药记录也会被删除。",
          { name: displayMedicationName }
        )
      )
    ) {
      deleteMedication(medication.id);
      navigate("/medications");
    }
  }

  return (
    <div className="page">
      <button type="button" className="btn btn-ghost" onClick={() => navigate("/medications")}>
        <ArrowLeft size={19} aria-hidden="true" />
        {tr("返回用药清单")}
      </button>
      <header className="page-header" style={{ marginTop: 16 }}>
        <div>
          <p className="eyebrow">
            {tr("药物详情")} · {tr(medication.source.title)}
          </p>
          <h1 className="page-title">{displayMedicationName}</h1>
          <p className="page-description">
            {medication.genericName
              ? `${tr("通用名：")}${displayGenericName} · `
              : ""}
            {medication.status === "active"
              ? tr("已加入当前用药")
              : medication.status === "pending"
                ? tr("待人工核对")
                : tr("已停用")}
          </p>
        </div>
        {latestRisk ? <RiskBadge level={latestRisk.level} /> : null}
      </header>

      <div className="intake-layout">
        <aside className="card card-pad progress-panel">
          <div className="medication-photo-block">
            {medicationSourceImage ? (
              <img
                className="medication-source-photo"
                src={medicationSourceImage}
                alt={tr("拍照加药时保存的药品原图")}
              />
            ) : (
              <span
                className="medication-icon"
                style={{ width: 80, height: 80 }}
              >
                <Pill size={36} aria-hidden="true" />
              </span>
            )}
            {!readOnly ? (
              <div className="medication-photo-actions">
                {!medicationSourceImage ? (
                  <p className="field-hint">
                    {medication.source.type === "medicine-label"
                      ? tr("这张旧记录的原图已在同步时丢失，请重新补拍。")
                      : tr("还没保存药品原图，可以拍照或从相册补充。")}
                  </p>
                ) : null}
                <button
                  type="button"
                  className={
                    medicationSourceImage
                      ? "btn medication-photo-button"
                      : "btn btn-primary medication-photo-button"
                  }
                  onClick={() => {
                    clearPhotoNotice();
                    setPhotoEditorOpen(true);
                  }}
                >
                  <Camera size={18} aria-hidden="true" />
                  {medicationSourceImage
                    ? tr("更换原图")
                    : tr("补拍原图")}
                </button>
                {photoNotice ? (
                  <p className="field-hint" role="status">
                    {photoNotice}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
          <h2 style={{ marginTop: 18, fontSize: 24 }}>
            {humanizeRelation(medication.relation, medication.instructions)}
          </h2>
          <p style={{ marginTop: 9, color: "var(--muted)", lineHeight: 1.7 }}>
            {localizeMedicationValue(medication.dosage)}
            <br />
            {medication.strength
              ? `${tr("规格：")}${localizeMedicationValue(
                  medication.strength
                )}`
              : ""}
            {medication.strength ? <br /> : null}
            {medication.packageSpec
              ? `${tr("包装：")}${localizeMedicationValue(
                  medication.packageSpec
                )}`
              : ""}
            {medication.packageSpec ? <br /> : null}
            {supplyStatus.remainingDoses !== undefined
              ? `${tr("剩余可服：{count} 次", {
                  count: supplyStatus.remainingDoses
                })}${
                  supplyStatus.daysRemaining !== null
                    ? tr("（约 {days} 天）", {
                        days: Math.ceil(supplyStatus.daysRemaining)
                      })
                    : ""
                }`
              : tr("剩余可服：未设置")}
            <br />
            {tr(medication.frequency)}
            <br />
            {isAsNeededFrequency(medication.frequency)
              ? tr("用药时间：不固定时间服用")
              : `${tr("提醒时间：")}${medication.times.join(
                  listSeparator()
                )}`}
            <br />
            {tr("参考价格：")}
            {medication.price || tr("暂无可靠价格")}
          </p>
          <div className="chip-row" style={{ marginTop: 16 }}>
            <span className="chip">
              <FileCheck2 size={14} aria-hidden="true" />
              {tr("来源已确认")}
            </span>
            <span className="chip">
              <Clock3 size={14} aria-hidden="true" />
              {isAsNeededFrequency(medication.frequency)
                ? tr("按需服用，不设固定提醒")
                : medication.reminderEnabled === false
                  ? tr("提醒已关闭")
                  : tr("提醒已开启")}
            </span>
            {supplyStatus.level === "soon" ||
            supplyStatus.level === "urgent" ? (
              <span
                className={`chip ${
                  supplyStatus.level === "urgent"
                    ? "risk-high"
                    : "risk-medium"
                }`}
              >
                {supplyStatus.level === "urgent"
                  ? tr("药快吃完了，尽快开药")
                  : tr("准备开药")}
              </span>
            ) : null}
          </div>
          <div className="settings-row" style={{ marginTop: 14 }}>
            <div className="settings-copy">
              <strong>{tr("吃药提醒")}</strong>
              <span>
                {isAsNeededFrequency(medication.frequency)
                  ? tr("按需服用不设置固定时间提醒")
                  : medication.reminderEnabled === false
                    ? tr("当前不会提醒")
                    : tr("按设置时间提醒")}
              </span>
            </div>
            <label className="switch">
              <span className="sr-only">{tr("吃药提醒")}</span>
              <input
                type="checkbox"
                checked={
                  !isAsNeededFrequency(medication.frequency) &&
                  medication.reminderEnabled !== false
                }
                disabled={
                  role !== "elder" ||
                  isAsNeededFrequency(medication.frequency)
                }
                onChange={(event) =>
                  updateMedication(medication.id, {
                    reminderEnabled: event.target.checked
                  })
                }
              />
              <span aria-hidden="true" />
            </label>
          </div>
        </aside>

        <div style={{ display: "grid", gap: 18 }}>
          {role === "elder" ? (
            <section
              id="update-supply"
              className="card card-pad supply-quick-update-card"
            >
              <div className="section-heading">
                <div>
                  <h2>{tr("更新余量")}</h2>
                  <p>
                    {tr(
                      "点一个最接近的情况就能立即更新，不需要修改整个药物。"
                    )}
                  </p>
                </div>
                <PackageOpen
                  size={24}
                  color="var(--primary)"
                  aria-hidden="true"
                />
              </div>
              <div
                className="supply-quick-current"
                aria-live="polite"
              >
                {supplyStatus.remainingDoses !== undefined
                  ? `${tr("当前余量：{count} 次", {
                      count: supplyStatus.remainingDoses
                    })}${
                      supplyStatus.daysRemaining !== null
                        ? tr("（约 {days} 天）", {
                            days: Math.ceil(
                              supplyStatus.daysRemaining
                            )
                          })
                        : ""
                    }`
                  : tr("尚未设置余量")}
              </div>
              <div
                className="supply-quick-options"
                role="group"
                aria-label={tr("快速更新剩余药量")}
              >
                {quickSupplyChoices.map((option) => {
                  const active =
                    supplyStatus.remainingDoses ===
                    option.remainingDoses;
                  return (
                    <button
                      type="button"
                      key={option.key}
                      className={active ? "active" : ""}
                      aria-pressed={active}
                      onClick={() =>
                        quickUpdateSupply(
                          option.remainingDoses
                        )
                      }
                    >
                      <strong>{option.label}</strong>
                      <small>{option.detail}</small>
                    </button>
                  );
                })}
              </div>
              {supplyNotice ? (
                <div className="notice" role="status">
                  <CircleCheck size={19} aria-hidden="true" />
                  {supplyNotice}
                </div>
              ) : null}
              <button
                type="button"
                className="btn"
                onClick={openPreciseSupplyEdit}
              >
                {tr("手动填写次数")}
              </button>
            </section>
          ) : null}
          <section className="card card-pad">
            <div className="section-heading">
              <div>
                <h2>{tr("这盒药怎么吃")}</h2>
                <p>{tr("把专业说法转成日常生活里的时间。")}</p>
              </div>
              <ShieldCheck size={24} color="var(--primary)" aria-hidden="true" />
            </div>
            {editing && role === "elder" ? (
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">{tr("药名")}</span>
                  <input
                    className="input"
                    value={
                      name === medication.name
                        ? displayMedicationName
                        : localizeDrugName(name)
                    }
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">{tr("每次实际服用剂量")}</span>
                  <input
                    className="input"
                    value={localizeMedicationValue(dosage)}
                    onChange={(event) => setDosage(event.target.value)}
                  />
                  <span className="field-hint">
                    {tr("只填写一次实际服用量，例如 1片、0.5mg 或 10ml。")}
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">单片/单粒规格</span>
                  <input
                    className="input"
                    value={localizeMedicationValue(strength)}
                    placeholder={tr("例如：0.5mg/片")}
                    onChange={(event) => setStrength(event.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">包装数量</span>
                  <input
                    className="input"
                    value={localizeMedicationValue(packageSpec)}
                    placeholder={tr("例如：100片/盒")}
                    onChange={(event) => setPackageSpec(event.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="field-label">剩余可服次数（选填）</span>
                  <input
                    id="medication-remaining-input"
                    className="input"
                    type="number"
                    min="0"
                    max="9999"
                    step="1"
                    value={remainingDoses}
                    placeholder={tr("例如：10")}
                    onChange={(event) =>
                      setRemainingDoses(event.target.value)
                    }
                  />
                  <span className="field-hint">
                    {tr("填写当前还能按计划服用多少次；确认已服或撤销时会自动增减。")}
                  </span>
                </label>
                <label className="field">
                  <span className="field-label">{tr("提前几天提醒开药")}</span>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    max="30"
                    step="1"
                    value={refillReminderDays}
                    onChange={(event) =>
                      setRefillReminderDays(event.target.value)
                    }
                  />
                </label>
                <label className="field">
                  <span className="field-label">{tr("饭前饭后")}</span>
                  <select className="select" value={relation} onChange={(event) => setRelation(event.target.value)}>
                    <option value="饭前">{tr("饭前")}</option>
                    <option value="饭后">{tr("饭后")}</option>
                    <option value="随餐">{tr("随餐")}</option>
                    <option value="睡前">{tr("睡前")}</option>
                    <option value="按需">{tr("按需")}</option>
                    <option value="按说明书">{tr("说明书未注明")}</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">{tr("每日次数")}</span>
                  <select
                    className="select"
                    value={frequency}
                    onChange={(event) => {
                      const selection = applyFrequencySelection(
                        times,
                        event.target.value
                      );
                      setFrequency(selection.frequency);
                      setTimes(selection.times);
                    }}
                  >
                    {frequencyOptions.map((option) => (
                      <option value={option.value} key={option.value}>
                        {tr(option.label)}
                      </option>
                    ))}
                  </select>
                </label>
                {isAsNeededFrequency(frequency) ? (
                  <div className="field full">
                    <span className="field-label">{tr("用药时间")}</span>
                    <div className="notice">
                      <Clock3 size={20} aria-hidden="true" />
                      {tr("不固定时间服用：仅在需要时按处方或说明书使用，不设置每日固定提醒。")}
                    </div>
                  </div>
                ) : (
                  <div className="field full">
                    <span className="field-label">{tr("第几次用药的时间")}</span>
                    <div className="time-slot-grid">
                      {times.map((time, index) => (
                        <label className="time-slot" key={`${index}-${time}`}>
                          <span>
                            {tr("第 {index} 次", { index: index + 1 })}
                          </span>
                          <input
                            className="input"
                            type="time"
                            value={time}
                            onChange={(event) => {
                              const nextTimes = [...times];
                              nextTimes[index] = event.target.value;
                              setTimes(nextTimes);
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <div className="field" style={{ alignSelf: "end" }}>
                  <button className="btn btn-primary" type="button" onClick={saveCorrection}>
                    {tr("保存纠正")}
                  </button>
                </div>
                {doseError ? (
                  <p className="field-error full" role="alert">{doseError}</p>
                ) : null}
              </div>
            ) : (
              <>
                <div className="notice">
                  <Clock3 size={20} aria-hidden="true" />
                  {tr("{relation}，{dosage}。具体用法以已确认的处方或说明书为准。", {
                    relation: humanizeRelation(medication.relation),
                    dosage: localizeMedicationValue(medication.dosage)
                  })}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
                  <button
                    className="btn btn-primary"
                    type="button"
                    disabled={checkingRisk}
                    onClick={() => runSafetyCheck()}
                  >
                    {checkingRisk ? (
                      <LoaderCircle
                        size={19}
                        className="spin"
                        aria-hidden="true"
                      />
                    ) : checkedRisk ? (
                      <CircleCheck size={19} aria-hidden="true" />
                    ) : (
                      <ShieldCheck size={19} aria-hidden="true" />
                    )}
                    {checkingRisk
                      ? tr("正在检查")
                      : checkedRisk
                        ? tr("重新检查风险")
                        : tr("检查当前用药风险")}
                  </button>
                  {role === "elder" ? (
                    <>
                      <button
                        className="btn"
                        type="button"
                        onClick={() => setEditing(true)}
                      >
                        <PackageOpen size={19} aria-hidden="true" />
                        {tr("更新剩余药量")}
                      </button>
                      <button className="btn" type="button" onClick={() => setEditing(true)}>
                        {tr("说错了，我来改")}
                      </button>
                      <button className="btn btn-danger" type="button" onClick={deleteCurrentMedication}>
                        <Trash2 size={19} aria-hidden="true" />
                        {tr("删除这个药")}
                      </button>
                    </>
                  ) : null}
                </div>
                {checkedRisk ? (
                  <div
                    className={`risk-check-feedback ${checkedRisk.level}`}
                    aria-live="polite"
                  >
                    <RiskBadge level={checkedRisk.level} />
                    <div>
                      <strong>
                        {tr("检查完成：{title}", {
                          title:
                            displayCheckedRisk?.title || checkedRisk.title
                        })}
                      </strong>
                      <p>
                        {displayCheckedRisk?.summary ||
                          checkedRisk.summary}
                      </p>
                      <span>
                        {displayCheckedRisk?.nextStep ||
                          checkedRisk.nextStep}
                      </span>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </section>

          <DosageFormSafetyNotice
            medicationName={medication.name}
            instructions={medication.instructions}
          />

          <section className="card card-pad">
            <div className="section-heading">
              <div>
                <h2>{tr("服药记录时间")}</h2>
                <p>{tr("显示计划时间和实际点击记录的时间。")}</p>
              </div>
              <BellRing size={22} color="var(--primary)" aria-hidden="true" />
            </div>
            <div className="source-list">
              {doseEvents.filter((event) => event.medicationId === medication.id).length ? (
                doseEvents
                  .filter((event) => event.medicationId === medication.id)
                  .slice(0, 8)
                  .map((event) => (
                    <div className="source-item" key={event.id}>
                      <strong>
                        {tr("计划")}{" "}
                        {new Date(event.scheduledAt).toLocaleString(getAppLocale(), {
                          timeZone: profile.timeZone
                        })}
                      </strong>
                      <span>
                        {tr("记录时间")}{" "}
                        {new Date(event.updatedAt).toLocaleString(getAppLocale(), {
                          timeZone: profile.timeZone
                        })}{" "}
                        ·
                        {tr("状态：")}
                        {tr(doseStatusLabels[event.status] || event.status)}
                      </span>
                    </div>
                  ))
              ) : (
                <p className="field-hint">{tr("还没有服药操作记录。")}</p>
              )}
            </div>
          </section>

          <section
            className="card card-pad risk-result-card"
            ref={riskResultRef}
          >
            <div className="section-heading">
              <div>
                <h2>{tr("最近一次风险核查")}</h2>
                <p>{tr("系统会核对当前全部在用药物和过敏史。")}</p>
              </div>
              {latestRisk ? <RiskBadge level={latestRisk.level} /> : null}
            </div>
            {latestRisk ? (
              <>
                <div className={`risk-card ${displayLatestRisk?.level || latestRisk.level}`}>
                  <h3>{displayLatestRisk?.title || latestRisk.title}</h3>
                  <p>{displayLatestRisk?.summary || latestRisk.summary}</p>
                  <p>{displayLatestRisk?.nextStep || latestRisk.nextStep}</p>
                </div>
                <div style={{ marginTop: 14 }}>
                  <strong style={{ fontSize: 15 }}>{tr("依据")}</strong>
                  <SourcesBlock sourceIds={latestRisk.sourceIds} />
                </div>
              </>
            ) : (
              <div className="notice warm">
                <Camera size={20} aria-hidden="true" />
                {tr("还没有核查记录。点击“检查当前用药风险”开始。")}
              </div>
            )}
          </section>
        </div>
      </div>

      <CameraCaptureModal
        open={photoEditorOpen}
        onClose={() => setPhotoEditorOpen(false)}
        onCapture={saveSourcePhoto}
        eyebrow="药品原图"
        title="拍清药盒或说明书上的药名和规格"
        subjectLabel="药品原图"
        captureLabel="拍摄原图"
      />
    </div>
  );
}
