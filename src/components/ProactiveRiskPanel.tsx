import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight
} from "lucide-react";
import { useState } from "react";
import { FamilyAlertHandlingDialog } from "./FamilyAlertHandlingDialog";
import { tr } from "../lib/i18n";
import { buildProactiveRiskInsights } from "../lib/proactiveRisk";
import { useAppStore } from "../store/useAppStore";
import type { FamilyAlert } from "../types";

export function ProactiveRiskPanel({ limit = 3 }: { limit?: number }) {
  const role = useAppStore((state) => state.role);
  const familyCode = useAppStore((state) => state.familyCode);
  const medications = useAppStore((state) => state.medications);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const riskChecks = useAppStore((state) => state.riskChecks);
  const familyAlerts = useAppStore((state) => state.familyAlerts);
  const profile = useAppStore((state) => state.profile);
  const [handlingAlert, setHandlingAlert] =
    useState<FamilyAlert | null>(null);
  const insights = buildProactiveRiskInsights({
    medications,
    doseEvents,
    riskChecks,
    familyAlerts,
    profile
  });
  const visible = insights.slice(0, limit);
  const openAlert = familyAlerts.find(
    (alert) =>
      !alert.handledAt &&
      Date.now() - new Date(alert.createdAt).getTime() <=
        15 * 24 * 60 * 60 * 1000
  );

  function renderInsightActions(insightId: string) {
    if (
      role !== "family" ||
      insightId !== "unhandled-family-alert" ||
      !openAlert
    ) {
      return null;
    }
    return (
      <button
        type="button"
        className="btn proactive-risk-action"
        onClick={() => setHandlingAlert(openAlert)}
      >
        {tr("去处理")}
      </button>
    );
  }

  return (
    <section className="card card-pad proactive-risk-panel" aria-live="polite">
      <div className="section-heading">
        <div>
          <p className="eyebrow">主动安全趋势</p>
          <h2>系统提前发现的风险</h2>
          <p>综合分析近 7 天服药记录、当前药物和家庭求助。</p>
        </div>
        <Activity size={24} color="var(--primary)" aria-hidden="true" />
      </div>
      <div className="proactive-risk-list">
        {visible.map((insight) => (
          <article
            className={`proactive-risk-item ${insight.level}`}
            key={insight.id}
          >
            <span className="proactive-risk-icon" aria-hidden="true">
              {insight.level === "low" ? (
                <CheckCircle2 size={20} />
              ) : (
                <AlertTriangle size={20} />
              )}
            </span>
            <div>
              <div className="proactive-risk-title">
                <strong>{insight.title}</strong>
                {insight.metric ? <b>{insight.metric}</b> : null}
              </div>
              <p>{insight.detail}</p>
              <span>{insight.action}</span>
              {renderInsightActions(insight.id)}
            </div>
          </article>
        ))}
      </div>
      {insights.length > visible.length ? (
        <details className="proactive-risk-more">
          <summary>
            查看其余 {insights.length - visible.length} 项趋势
            <ChevronRight size={16} aria-hidden="true" />
          </summary>
          <div className="proactive-risk-list">
            {insights.slice(visible.length).map((insight) => (
              <article
                className={`proactive-risk-item ${insight.level}`}
                key={`more-${insight.id}`}
              >
                <span className="proactive-risk-icon" aria-hidden="true">
                  <AlertTriangle size={20} />
                </span>
                <div>
                  <strong>{insight.title}</strong>
                  <p>{insight.detail}</p>
                  <span>{insight.action}</span>
                  {renderInsightActions(insight.id)}
                </div>
              </article>
            ))}
          </div>
        </details>
      ) : null}
      {handlingAlert ? (
        <FamilyAlertHandlingDialog
          alert={handlingAlert}
          familyCode={familyCode}
          elderName={profile.name || tr("老人")}
          onClose={() => setHandlingAlert(null)}
          onUpdated={(updated) =>
            setHandlingAlert(updated)
          }
        />
      ) : null}
    </section>
  );
}
