import {
  ArrowLeft,
  Check,
  CircleHelp,
  Clock3,
  LoaderCircle,
  Mic,
  PackageOpen,
  PhoneCall,
  ShieldAlert,
  Square,
  Stethoscope
} from "lucide-react";
import { useState } from "react";
import {
  useNavigate,
  useParams,
  useSearchParams
} from "react-router-dom";
import { RiskBadge } from "../components/RiskBadge";
import { SourcesBlock } from "../components/SourcesBlock";
import { handleMissedDose } from "../lib/riskEngine";
import {
  MISSED_DOSE_REASON_OPTIONS
} from "../lib/missedDose";
import {
  formatTime,
  getTodayDoses,
  humanizeRelation
} from "../lib/time";
import { getMedicationSupplyStatus } from "../lib/medicationSupply";
import {
  createRefillAlert,
  findPendingRefillAlert
} from "../lib/refill";
import { sendFamilyAlert } from "../lib/cloud";
import { createId } from "../lib/ids";
import { useQwenSpeechRecognition } from "../lib/qwenSpeech";
import { useAppStore } from "../store/useAppStore";
import type {
  MissedDoseReason,
  RiskCheck
} from "../types";
import { getAppLocale, tr } from "../lib/i18n";
import { localizeRiskCheckForScenario } from "../lib/localizedFallback";
import { chatPathForGroup } from "../lib/conversationGroups";
import {
  localizeMedicationValue,
  useLocalizedDrugNames,
  useLocalizedPersonNames
} from "../lib/nameLocalization";

export function ReminderPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const medications = useAppStore((state) => state.medications);
  const profile = useAppStore((state) => state.profile);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const contacts = useAppStore((state) => state.emergencyContacts);
  const updateDose = useAppStore((state) => state.updateDose);
  const addRiskCheck = useAppStore((state) => state.addRiskCheck);
  const familyCode = useAppStore((state) => state.familyCode);
  const familyAlerts = useAppStore((state) => state.familyAlerts);
  const addFamilyAlert = useAppStore(
    (state) => state.addFamilyAlert
  );
  const medication = medications.find((item) => item.id === id);
  const [riskCheck, setRiskCheck] = useState<RiskCheck>();
  const [recorded, setRecorded] = useState(false);
  const [selectedReason, setSelectedReason] = useState<
    MissedDoseReason | ""
  >("");
  const [reasonNote, setReasonNote] = useState("");
  const [refillStatus, setRefillStatus] = useState<
    "idle" | "sending" | "sent" | "queued"
  >("idle");
  const reasonSpeech = useQwenSpeechRecognition((transcript) => {
    if (!transcript.trim()) return;
    setReasonNote((current) =>
      [current.trim(), transcript.trim()].filter(Boolean).join(" ")
    );
  });
  const localizedMedicationNames = useLocalizedDrugNames(
    medication ? [medication.name] : []
  );
  const localizedContactNames = useLocalizedPersonNames(
    contacts[0] ? [contacts[0].name] : []
  );

  if (!medication) {
    return (
      <div className="page">
        <div className="card card-pad">
          <h1 className="page-title">{tr("没有找到这次提醒")}</h1>
          <button className="btn btn-primary" type="button" onClick={() => navigate("/today")}>
            {tr("返回首页")}
          </button>
        </div>
      </div>
    );
  }

  const medicationDoses = getTodayDoses(
    medications,
    doseEvents,
    new Date(),
    profile.timeZone
  ).filter(
    (item) => item.medication.id === medication.id
  );
  const requestedDoseId = searchParams.get("dose") || "";
  const dose =
    medicationDoses.find(
      (item) => item.doseId === requestedDoseId
    ) ||
    medicationDoses.find(
      (item) =>
        item.status !== "taken" &&
        item.status !== "skipped"
    ) ||
    medicationDoses[0];
  const displayRiskCheck = riskCheck
    ? localizeRiskCheckForScenario(riskCheck, medications)
    : undefined;
  const displayMedicationName =
    getAppLocale() === "zh-CN"
      ? medication.name
      : localizedMedicationNames.values[0] || "…";
  const displayContactName =
    getAppLocale() === "zh-CN"
      ? contacts[0]?.name || ""
      : localizedContactNames.values[0] || "…";

  function recordMissedDose() {
    if (!selectedReason) return;
    const check = handleMissedDose(medication!, medications);
    setRiskCheck(check);
    addRiskCheck(check);
    if (dose) {
      updateDose(
        medication!.id,
        dose.scheduledAt,
        "skipped",
        dose.doseId,
        {
          reason: selectedReason,
          reasonNote: reasonNote.trim() || undefined
        }
      );
    }
    setRecorded(true);
  }

  async function requestRefill() {
    if (!medication) return;
    if (findPendingRefillAlert(familyAlerts, medication.id)) {
      setRefillStatus("sent");
      return;
    }
    setRefillStatus("sending");
    const alert = createRefillAlert({
      id: createId("refill"),
      supply: getMedicationSupplyStatus(medication)
    });
    addFamilyAlert(alert);
    try {
      const syncedAlert = await sendFamilyAlert({
        familyCode,
        elderName: profile.name,
        alert,
        token: useAppStore
          .getState()
          .accounts.find(
            (account) =>
              account.id ===
              useAppStore.getState().sessionAccountId
          )?.sessionToken
      });
      addFamilyAlert(syncedAlert);
      setRefillStatus("sent");
    } catch {
      setRefillStatus("queued");
    }
  }

  return (
    <div className="page">
      <button className="btn btn-ghost" type="button" onClick={() => navigate("/today")}>
        <ArrowLeft size={19} aria-hidden="true" />
        {tr("返回今日")}
      </button>
      <header className="page-header" style={{ marginTop: 16 }}>
        <div>
          <p className="eyebrow">{tr("漏服处理 · 不自动猜测")}</p>
          <h1 className="page-title">{tr("先确认这次真的没有服用")}</h1>
          <p className="page-description">
            {tr("只有明确选择“没有服用”，才会进入漏服处理。忘记点击不等于漏服。")}
          </p>
        </div>
        <Clock3 size={32} color="var(--primary)" aria-hidden="true" />
      </header>

      <div className="intake-layout missed-dose-layout">
        <section className="card card-pad progress-panel">
          <div className="notice warm">
            <ShieldAlert size={22} aria-hidden="true" />
            {tr("{relation}，{name}，{dosage}。", {
              relation: humanizeRelation(medication.relation),
              name: displayMedicationName,
              dosage: localizeMedicationValue(medication.dosage)
            })}
            {dose
              ? ` · ${formatTime(
                  new Date(dose.scheduledAt),
                  profile.timeZone
                )}`
              : ""}
          </div>
          <p style={{ marginTop: 16, color: "var(--muted)", lineHeight: 1.7 }}>
            {tr("如果您已经服用，请返回记录为“已服用”。系统不会因为提醒超时自动认定漏服。")}
          </p>
          <div className="missed-reason-block">
            <h2>{tr("这次为什么没有服用？")}</h2>
            <div
              className="missed-reason-grid"
              role="group"
              aria-label={tr("选择没有服用的原因")}
            >
              {MISSED_DOSE_REASON_OPTIONS.map((option) => (
                <button
                  type="button"
                  className={
                    selectedReason === option.value ? "active" : ""
                  }
                  aria-pressed={selectedReason === option.value}
                  disabled={recorded}
                  key={option.value}
                  onClick={() => setSelectedReason(option.value)}
                >
                  {tr(option.label)}
                </button>
              ))}
            </div>
            <label className="field" style={{ marginTop: 12 }}>
              <span className="field-label">
                {tr("补充说明（可选）")}
              </span>
              <textarea
                className="input"
                rows={2}
                maxLength={500}
                value={reasonNote}
                disabled={recorded}
                placeholder={tr("可以补充原因，例如药盒已经空了")}
                onChange={(event) =>
                  setReasonNote(event.target.value)
                }
              />
            </label>
            <button
              type="button"
              className={`btn missed-reason-voice ${
                reasonSpeech.listening ? "listening" : ""
              }`}
              disabled={
                !reasonSpeech.supported ||
                reasonSpeech.processing ||
                recorded
              }
              onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => {
                if (
                  event.button !== 0 ||
                  reasonSpeech.listening ||
                  reasonSpeech.processing
                ) {
                  return;
                }
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                void reasonSpeech.start();
              }}
              onPointerUp={reasonSpeech.stop}
              onPointerCancel={reasonSpeech.stop}
            >
              {reasonSpeech.processing ? (
                <LoaderCircle
                  size={18}
                  className="spin"
                  aria-hidden="true"
                />
              ) : reasonSpeech.listening ? (
                <Square size={17} aria-hidden="true" />
              ) : (
                <Mic size={19} aria-hidden="true" />
              )}
              {reasonSpeech.processing
                ? tr("正在识别…")
                : reasonSpeech.listening
                  ? tr("松开结束")
                  : tr("按住语音补充原因")}
            </button>
            {reasonSpeech.interim ? (
              <p className="field-hint">
                {tr("正在听：{text}", {
                  text: reasonSpeech.interim
                })}
              </p>
            ) : null}
            {reasonSpeech.error ? (
              <div className="notice warm" role="alert">
                {reasonSpeech.error}
              </div>
            ) : null}
          </div>
          <button
            className="btn btn-primary btn-large"
            type="button"
            style={{ width: "100%", marginTop: 20 }}
            disabled={recorded || !selectedReason}
            onClick={recordMissedDose}
          >
            <Check size={21} aria-hidden="true" />
            {recorded
              ? tr("已记录为没有服用")
              : tr("我确定这次没有服用")}
          </button>
          {recorded && selectedReason === "ran_out" ? (
            <button
              type="button"
              className="btn btn-large"
              style={{ width: "100%", marginTop: 10 }}
              disabled={refillStatus === "sending"}
              onClick={() => void requestRefill()}
            >
              {refillStatus === "sending" ? (
                <LoaderCircle
                  size={19}
                  className="spin"
                  aria-hidden="true"
                />
              ) : (
                <PackageOpen size={19} aria-hidden="true" />
              )}
              {refillStatus === "sent"
                ? tr("已提醒家人")
                : refillStatus === "queued"
                  ? tr("已保存，等待同步")
                  : tr("请家人开药")}
            </button>
          ) : null}
          {recorded && selectedReason === "side_effect" ? (
            <button
              type="button"
              className="btn btn-large"
              style={{ width: "100%", marginTop: 10 }}
              onClick={() => navigate("/profile#discomfort-record")}
            >
              <Stethoscope size={19} aria-hidden="true" />
              {tr("去记录哪里不舒服")}
            </button>
          ) : null}
          <button
            className="btn btn-large"
            type="button"
            style={{ width: "100%", marginTop: 10 }}
            onClick={() => navigate("/today")}
          >
            <CircleHelp size={21} aria-hidden="true" />
            {tr("我不确定，先返回")}
          </button>
        </section>

        <section className="card card-pad">
          {!riskCheck || !displayRiskCheck ? (
            <>
              <h2 style={{ fontSize: 24 }}>{tr("处理规则")}</h2>
              <div className="notice" style={{ marginTop: 14 }}>
                <ShieldAlert size={21} aria-hidden="true" />
                {tr("系统会先检查这是不是华法林、胰岛素等需要谨慎处理的药物。高风险时不会给出具体补服时间或剂量。")}
              </div>
            </>
          ) : (
            <>
              <div className="message-risk-top">
                <h2 style={{ fontSize: 25 }}>{displayRiskCheck.title}</h2>
                <RiskBadge level={displayRiskCheck.level} />
              </div>
              <p style={{ marginTop: 12, color: "var(--muted)", fontSize: 17, lineHeight: 1.7 }}>
                {displayRiskCheck.summary}
              </p>
              <div className={`risk-card ${displayRiskCheck.level}`} style={{ marginTop: 16 }}>
                <h3>{tr("现在怎么做")}</h3>
                <p>{displayRiskCheck.nextStep}</p>
              </div>
              <SourcesBlock sourceIds={displayRiskCheck.sourceIds} />
              <div className="header-actions" style={{ marginTop: 18 }}>
                {contacts[0] ? (
                  <a className="btn btn-primary btn-large" href={`tel:${contacts[0].phone}`}>
                    <PhoneCall size={21} aria-hidden="true" />
                    {tr("联系 {name}", { name: displayContactName })}
                  </a>
                ) : null}
                <button
                  className="btn btn-large"
                  type="button"
                  onClick={() =>
                    navigate(chatPathForGroup("medications"))
                  }
                >
                  {tr("继续问药")}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
