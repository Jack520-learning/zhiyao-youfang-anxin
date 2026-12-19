import {
  ChevronDown,
  ChevronUp,
  ShieldAlert
} from "lucide-react";
import { useState } from "react";
import { RiskBadge } from "./RiskBadge";
import { tr } from "../lib/i18n";
import { localizeRiskCheckForScenario } from "../lib/localizedFallback";
import { collectTrackableRiskChecks } from "../lib/riskTracking";
import { useAppStore } from "../store/useAppStore";

const INITIAL_VISIBLE_COUNT = 3;

export function MedicationRiskHistoryPanel() {
  const riskChecks = useAppStore(
    (state) => state.riskChecks
  );
  const conversations = useAppStore(
    (state) => state.conversations
  );
  const medications = useAppStore(
    (state) => state.medications
  );
  const [expanded, setExpanded] = useState(false);
  const checks = collectTrackableRiskChecks(
    riskChecks,
    conversations
  ).map((check) =>
    localizeRiskCheckForScenario(check, medications)
  );
  if (!checks.length) return null;

  const visibleChecks = expanded
    ? checks
    : checks.slice(0, INITIAL_VISIBLE_COUNT);
  const hiddenCount = Math.max(
    0,
    checks.length - INITIAL_VISIBLE_COUNT
  );
  const hasInsufficientInformation = visibleChecks.some(
    (check) => check.level === "unknown"
  );

  return (
    <section
      className="card card-pad medication-risk-history-panel"
      aria-labelledby="medication-risk-history-title"
    >
      <div className="section-heading">
        <div>
          <h2 id="medication-risk-history-title">
            {tr("最近一次安全核查")}
          </h2>
          <p>
            {tr("最近 3 条安全核查会显示在这里，更早的记录可以展开查看。")}
          </p>
        </div>
        <ShieldAlert
          size={24}
          color="var(--primary)"
          aria-hidden="true"
        />
      </div>

      {hasInsufficientInformation ? (
        <div className="notice warm risk-unknown-explanation">
          <ShieldAlert size={20} aria-hidden="true" />
          <span>
            {tr(
              "“资料不足”表示缺少足够可靠的药名、剂量、成分或规则资料，暂时不能给出确定的风险等级；它不等于“没有风险”。"
            )}
          </span>
        </div>
      ) : null}

      <div className="medication-risk-history-list">
        {visibleChecks.map((displayRisk, index) => (
          <article
            className="medication-risk-history-item"
            key={displayRisk.id}
          >
            <div className="medication-risk-history-head">
              <div>
                <small>
                  {index === 0
                    ? tr("最近一次")
                    : new Date(
                        displayRisk.createdAt
                      ).toLocaleString()}
                </small>
                <h3>{displayRisk.title}</h3>
              </div>
              <RiskBadge level={displayRisk.level} />
            </div>
            <p>{displayRisk.summary}</p>
            <div className="notice warm">
              <ShieldAlert size={19} aria-hidden="true" />
              <span>{displayRisk.nextStep}</span>
            </div>
            {index === 0 ? null : (
              <time dateTime={displayRisk.createdAt}>
                {new Date(
                  displayRisk.createdAt
                ).toLocaleString()}
              </time>
            )}
          </article>
        ))}
      </div>

      {hiddenCount > 0 ? (
        <button
          type="button"
          className="btn medication-list-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? (
            <ChevronUp size={18} aria-hidden="true" />
          ) : (
            <ChevronDown size={18} aria-hidden="true" />
          )}
          {expanded
            ? tr("收起记录")
            : tr("展开其余 {count} 条记录", {
                count: hiddenCount
              })}
        </button>
      ) : null}
    </section>
  );
}
