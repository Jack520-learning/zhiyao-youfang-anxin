import {
  ChevronDown,
  ChevronUp,
  History
} from "lucide-react";
import { useState } from "react";
import {
  medicationChangeSummary
} from "../lib/medicationChanges";
import { getAppLocale, tr } from "../lib/i18n";
import { useLocalizedDrugNames } from "../lib/nameLocalization";
import { useAppStore } from "../store/useAppStore";

export function MedicationChangeList() {
  const changes = useAppStore(
    (state) => state.medicationChanges ?? []
  );
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? changes : changes.slice(0, 3);
  const hiddenCount = Math.max(0, changes.length - 3);
  const localizedNames = useLocalizedDrugNames(
    visible.map((change) => change.medicationName)
  );
  if (!visible.length) return null;

  return (
    <section className="card card-pad medication-change-list">
      <div className="section-heading">
        <div>
          <h2>{tr("用药清单变更记录")}</h2>
          <p>{tr("记录新增、修改、停用和删除药物的时间与操作人。")}</p>
        </div>
        <History size={23} color="var(--primary)" aria-hidden="true" />
      </div>
      <div className="medication-change-rows">
        {visible.map((change, index) => (
          <article key={change.id}>
            <span>
              <strong>
                {getAppLocale() === "zh-CN"
                  ? change.medicationName
                  : localizedNames.values[index] ||
                    change.medicationName}
              </strong>
              <small>
                {medicationChangeSummary(change)}
                {change.changedBy
                  ? ` · ${tr("操作人：{name}", {
                      name: change.changedBy
                    })}`
                  : ""}
              </small>
            </span>
            <time dateTime={change.createdAt}>
              {new Date(change.createdAt).toLocaleString(
                getAppLocale()
              )}
            </time>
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
