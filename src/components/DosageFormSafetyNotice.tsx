import { CircleAlert, ShieldCheck } from "lucide-react";
import { getDosageFormSafety } from "../lib/dosageFormSafety";
import { tr } from "../lib/i18n";

interface DosageFormSafetyNoticeProps {
  medicationName: string;
  instructions?: string;
  compact?: boolean;
}

export function DosageFormSafetyNotice({
  medicationName,
  instructions = "",
  compact = false
}: DosageFormSafetyNoticeProps) {
  const safety = getDosageFormSafety(medicationName, instructions);

  if (compact) {
    return (
      <div className="dosage-safety-inline">
        <CircleAlert size={17} aria-hidden="true" />
        <strong>{tr(safety.formLabel)}</strong>
        <span>
          {tr("掰开：")}
          {tr(safety.split)} · {tr("碾碎：")}
          {tr(safety.crush)} · {tr("嚼碎：")}
          {tr(safety.chew)}
        </span>
      </div>
    );
  }

  return (
    <section className="card card-pad dosage-safety-card">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{tr("剂型安全提醒")}</p>
          <h2>{tr(safety.headline)}</h2>
          <p>
            {tr(safety.formLabel)} ·{" "}
            {tr("是否掰开、碾碎、嚼碎要以手中说明书为准。")}
          </p>
        </div>
        <ShieldCheck size={26} color="var(--primary)" aria-hidden="true" />
      </div>
      <div className="dosage-safety-grid">
        <div>
          <span>{tr("能不能掰开")}</span>
          <strong>{tr(safety.split)}</strong>
        </div>
        <div>
          <span>{tr("能不能碾碎")}</span>
          <strong>{tr(safety.crush)}</strong>
        </div>
        <div>
          <span>{tr("能不能嚼碎")}</span>
          <strong>{tr(safety.chew)}</strong>
        </div>
      </div>
      <div className="notice warm">
        <CircleAlert size={20} aria-hidden="true" />
        {tr(safety.detail)}
      </div>
    </section>
  );
}
