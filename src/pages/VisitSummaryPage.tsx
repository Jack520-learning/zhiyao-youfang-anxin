import {
  AlertTriangle,
  ArrowLeft,
  FileHeart,
  History,
  Pill,
  Printer,
  Stethoscope
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { buildAdherenceReport } from "../lib/adherence";
import { discomfortSymptomLabel } from "../lib/discomfort";
import {
  getAppLocale,
  listSeparator,
  tr
} from "../lib/i18n";
import { localizeRiskCheckForScenario } from "../lib/localizedFallback";
import {
  medicationChangeSummary
} from "../lib/medicationChanges";
import { missedDoseReasonLabel } from "../lib/missedDose";
import {
  localizeMedicationValue,
  useLocalizedDrugNames
} from "../lib/nameLocalization";
import {
  trackableRiskChecks,
  uniqueRiskChecksForSummary
} from "../lib/riskTracking";
import { useAppStore } from "../store/useAppStore";

export function VisitSummaryPage() {
  const navigate = useNavigate();
  const role = useAppStore((state) => state.role);
  const profile = useAppStore((state) => state.profile);
  const medications = useAppStore((state) => state.medications);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const riskChecks = useAppStore((state) => state.riskChecks);
  const discomfortRecords = useAppStore(
    (state) => state.discomfortRecords ?? []
  );
  const medicationChanges = useAppStore(
    (state) => state.medicationChanges ?? []
  );
  const currentMedications = medications.filter(
    (medication) => medication.status === "active"
  );
  const medicationNames = Array.from(
    new Set([
      ...currentMedications.map((medication) => medication.name),
      ...medicationChanges.map((change) => change.medicationName)
    ])
  );
  const localizedNames = useLocalizedDrugNames(medicationNames);
  const nameMap = new Map(
    medicationNames.map((name, index) => [
      name,
      localizedNames.values[index] || name
    ])
  );
  const displayName = (name: string) =>
    getAppLocale() === "zh-CN" ? name : nameMap.get(name) || "…";
  const adherence = buildAdherenceReport(
    medications,
    doseEvents,
    {
      days: 7,
      now: new Date(),
      timeZone: profile.timeZone
    }
  );
  const recentDiscomfort = discomfortRecords.slice(0, 6);
  const recentChanges = medicationChanges.slice(0, 8);
  const recentRisks = uniqueRiskChecksForSummary(
    trackableRiskChecks(riskChecks)
  ).slice(0, 5);
  const generatedAt = new Date().toLocaleString(getAppLocale(), {
    timeZone: profile.timeZone
  });

  function printSummary() {
    document.body.classList.add("printing-visit-summary");
    window.print();
    window.setTimeout(
      () => document.body.classList.remove("printing-visit-summary"),
      500
    );
  }

  return (
    <div className="page visit-summary-page">
      <button
        type="button"
        className="btn btn-ghost page-back"
        onClick={() =>
          navigate(role === "family" ? "/family" : "/today")
        }
      >
        <ArrowLeft size={19} aria-hidden="true" />
        {role === "family" ? tr("返回家人概览") : tr("返回今日")}
      </button>
      <header className="page-header">
        <div>
          <p className="eyebrow">{tr("复诊沟通 · 可打印")}</p>
          <h1 className="page-title">{tr("复诊摘要")}</h1>
          <p className="page-description">
            {tr(
              "汇总真实记录的用药、确认情况和身体不适，供复诊沟通使用，不替代医生诊断。"
            )}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-large"
          onClick={printSummary}
        >
          <Printer size={21} aria-hidden="true" />
          {tr("打印或保存为 PDF")}
        </button>
      </header>

      <article className="visit-summary-sheet">
        <header className="visit-summary-head">
          <div>
            <p>{tr("智药有方 · 安心药伴")}</p>
            <h2>
              {profile.name || tr("老人")} · {tr("复诊摘要")}
            </h2>
          </div>
          <span>
            {tr("生成时间：")}
            {generatedAt}
          </span>
        </header>

        <section className="visit-summary-section">
          <h3>
            <FileHeart size={20} aria-hidden="true" />
            {tr("健康资料")}
          </h3>
          <div className="visit-summary-grid">
            <span>
              <strong>{tr("年龄")}</strong>
              {profile.age || tr("未填写")}
            </span>
            <span>
              <strong>{tr("主要疾病")}</strong>
              {profile.conditions.join(listSeparator()) ||
                tr("未填写")}
            </span>
            <span>
              <strong>{tr("过敏史")}</strong>
              {profile.allergies.join(listSeparator()) ||
                tr("未填写")}
            </span>
            <span>
              <strong>{tr("近 7 天按时率")}</strong>
              {adherence.onTimeRate === null
                ? tr("暂无足够记录")
                : `${adherence.onTimeRate}%`}
            </span>
          </div>
          {profile.medicalRecordSummary ? (
            <div className="visit-summary-note">
              <strong>{tr("病例摘要（老人核对保存）")}</strong>
              <p>{profile.medicalRecordSummary}</p>
            </div>
          ) : null}
        </section>

        <section className="visit-summary-section">
          <h3>
            <Pill size={20} aria-hidden="true" />
            {tr("当前用药")}
          </h3>
          {currentMedications.length ? (
            <div className="visit-summary-table">
              {currentMedications.map((medication) => (
                <div key={medication.id}>
                  <strong>{displayName(medication.name)}</strong>
                  <span>
                    {localizeMedicationValue(medication.dosage)} ·{" "}
                    {medication.times.join(listSeparator())} ·{" "}
                    {tr(medication.relation)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p>{tr("当前没有登记在用药物。")}</p>
          )}
        </section>

        <section className="visit-summary-section">
          <h3>
            <History size={20} aria-hidden="true" />
            {tr("近期服药情况")}
          </h3>
          <p>
            {tr(
              "近 7 天应服 {due} 次，已服 {taken} 次，按时 {onTime} 次，明确未服 {missed} 次，尚未确认 {pending} 次。",
              {
                due: adherence.dueDoses,
                taken: adherence.taken,
                onTime: adherence.onTime,
                missed: adherence.missed,
                pending: adherence.unconfirmed
              }
            )}
          </p>
          {adherence.missedRecords.slice(0, 6).map((record) => {
            const event = doseEvents.find(
              (item) => item.id === record.doseId
            );
            return (
              <div className="visit-summary-event" key={record.doseId}>
                <strong>{displayName(record.medicationName)}</strong>
                <span>
                  {new Date(record.scheduledAt).toLocaleString(
                    getAppLocale(),
                    { timeZone: profile.timeZone }
                  )}
                  {event?.reason
                    ? ` · ${missedDoseReasonLabel(event.reason)}`
                    : ""}
                  {event?.reasonNote
                    ? ` · ${event.reasonNote}`
                    : ""}
                </span>
              </div>
            );
          })}
          {recentChanges.length ? (
            <div className="visit-summary-note">
              <strong>{tr("近期用药清单变化")}</strong>
              {recentChanges.map((change) => (
                <p key={change.id}>
                  {displayName(change.medicationName)} ·{" "}
                  {medicationChangeSummary(change)} ·{" "}
                  {new Date(change.createdAt).toLocaleDateString(
                    getAppLocale()
                  )}
                </p>
              ))}
            </div>
          ) : null}
        </section>

        <section className="visit-summary-section">
          <h3>
            <Stethoscope size={20} aria-hidden="true" />
            {tr("服药后不适记录")}
          </h3>
          {recentDiscomfort.length ? (
            recentDiscomfort.map((record) => (
              <div className="visit-summary-event" key={record.id}>
                <strong>
                  {record.symptoms
                    .map(discomfortSymptomLabel)
                    .join(listSeparator()) || tr("其他")}
                </strong>
                <span>
                  {new Date(record.createdAt).toLocaleString(
                    getAppLocale(),
                    { timeZone: profile.timeZone }
                  )}
                  {record.note ? ` · ${record.note}` : ""}
                </span>
              </div>
            ))
          ) : (
            <p>{tr("暂无服药后不适记录。")}</p>
          )}
        </section>

        <section className="visit-summary-section">
          <h3>
            <AlertTriangle size={20} aria-hidden="true" />
            {tr("需要医生或药师关注的事项")}
          </h3>
          {recentRisks.length ? (
            recentRisks.map((riskCheck) => {
              const risk = localizeRiskCheckForScenario(
                riskCheck,
                medications
              );
              return (
                <div className="visit-summary-event" key={risk.id}>
                  <strong>{risk.title}</strong>
                  <span>
                    {risk.summary}
                    {risk.nextStep ? ` · ${risk.nextStep}` : ""}
                  </span>
                </div>
              );
            })
          ) : (
            <p>{tr("暂无已记录的风险核查事项。")}</p>
          )}
        </section>

        <footer className="visit-summary-foot">
          {tr(
            "本摘要只整理已知记录，不构成诊断或处方建议。药物调整、停药、补服和剂量变化请由医生或药师确认。"
          )}
        </footer>
      </article>
    </div>
  );
}
