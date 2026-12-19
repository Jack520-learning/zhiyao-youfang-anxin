import {
  AlertTriangle,
  ChartPie,
  ChevronDown,
  ChevronUp
} from "lucide-react";
import { useState } from "react";
import type { AdherenceReport } from "../lib/adherence";
import { getAppLocale, tr } from "../lib/i18n";
import {
  localizeMedicationValue,
  useLocalizedDrugNames
} from "../lib/nameLocalization";

export function MedicationAdherenceCard({
  report,
  timeZone,
  title = "近 7 天按时服药",
  weeklySentence = false,
  onOpenMedication,
  showMissedRecords = true,
  recordOnly = false,
  actionLabel,
  onAction
}: {
  report: AdherenceReport;
  timeZone: string;
  title?: string;
  weeklySentence?: boolean;
  onOpenMedication?: (medicationId: string) => void;
  showMissedRecords?: boolean;
  recordOnly?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const [expandedMissedRecords, setExpandedMissedRecords] =
    useState(false);
  const missedNames = report.missedRecords.map(
    (record) => record.medicationName
  );
  const localizedMissedNames = useLocalizedDrugNames(missedNames);
  const displayMissedName = (name: string, index: number) =>
    getAppLocale() === "zh-CN"
      ? name
      : localizedMissedNames.values[index] || "…";
  const visibleMissedRecords = expandedMissedRecords
    ? report.missedRecords
    : report.missedRecords.slice(0, 3);
  const hiddenMissedCount = Math.max(
    0,
    report.missedRecords.length - 3
  );

  return (
    <section
      className={`card card-pad adherence-card ${
        recordOnly ? "is-record-only" : ""
      }`}
    >
      <div className="section-heading">
        <div>
          <h2>{tr(title)}</h2>
          <p>
            {recordOnly
              ? tr(
                  "这里只显示近 7 天明确记录为“没有服用”的漏服记录。"
                )
              : tr(
                  "按时指在计划时间前后 30 分钟内确认服用；未点击不会被直接算作漏服。"
                )}
          </p>
        </div>
        {!recordOnly ? (
          <div className="adherence-rate" aria-label="按时服药比例">
            <strong>
              {report.onTimeRate === null
                ? "—"
                : `${report.onTimeRate}%`}
            </strong>
            <span>{tr("按时率")}</span>
          </div>
        ) : null}
      </div>
      {weeklySentence && !recordOnly ? (
        <p className="weekly-summary-sentence">{report.weeklySentence}</p>
      ) : null}
      {!recordOnly ? (
        <>
          <div className="adherence-stats">
            <span>
              {tr("该吃")} <strong>{report.dueDoses}</strong>{" "}
              {tr("次")}
            </span>
            <span>
              {tr("吃了")} <strong>{report.taken}</strong>{" "}
              {tr("次")}
            </span>
            <span>
              {tr("按时")} <strong>{report.onTime}</strong>{" "}
              {tr("次")}
            </span>
            <span>
              {tr("明确漏服")} <strong>{report.missed}</strong>{" "}
              {tr("次")}
            </span>
            <span>
              {tr("尚未确认")} <strong>{report.unconfirmed}</strong>{" "}
              {tr("次")}
            </span>
          </div>
          {report.late || report.early ? (
            <p className="field-hint">
              {tr(
                "已服药但未落在按时窗口内：偏晚 {late} 次，偏早 {early} 次。",
                { late: report.late, early: report.early }
              )}
            </p>
          ) : null}
        </>
      ) : null}
      {showMissedRecords && report.missedRecords.length ? (
        <div className="missed-dose-records">
          <div className="missed-dose-title">
            <AlertTriangle size={18} aria-hidden="true" />
            <strong>{tr("漏服记录")}</strong>
          </div>
          <div className="missed-dose-list">
            {visibleMissedRecords.map((record, index) => {
              const content = (
                <>
                  <span>
                    <strong>
                      {displayMissedName(record.medicationName, index)}
                    </strong>
                    <small>
                      {new Date(record.scheduledAt).toLocaleString(getAppLocale(), {
                        timeZone,
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                      · {localizeMedicationValue(record.dosage)}
                    </small>
                  </span>
                  <span className="chip risk-high">{tr("没有服用")}</span>
                </>
              );
              return onOpenMedication ? (
                <button
                  type="button"
                  key={record.doseId}
                  onClick={() => onOpenMedication(record.medicationId)}
                >
                  {content}
                </button>
              ) : (
                <div key={record.doseId}>{content}</div>
              );
            })}
          </div>
          {hiddenMissedCount > 0 ? (
            <button
              type="button"
              className="btn medication-list-toggle"
              aria-expanded={expandedMissedRecords}
              onClick={() =>
                setExpandedMissedRecords((current) => !current)
              }
            >
              {expandedMissedRecords ? (
                <ChevronUp size={18} aria-hidden="true" />
              ) : (
                <ChevronDown size={18} aria-hidden="true" />
              )}
              {expandedMissedRecords
                ? tr("收起记录")
                : tr("展开其余 {count} 条记录", {
                    count: hiddenMissedCount
                  })}
            </button>
          ) : null}
        </div>
      ) : showMissedRecords ? (
        <div className="notice adherence-empty">
          <ChartPie size={19} aria-hidden="true" />
          {tr("近 7 天没有明确记录为“没有服用”的漏服记录。")}
        </div>
      ) : null}
      {onAction && actionLabel ? (
        <button
          type="button"
          className="btn medication-list-toggle"
          onClick={onAction}
        >
          {tr(actionLabel)}
        </button>
      ) : null}
    </section>
  );
}
