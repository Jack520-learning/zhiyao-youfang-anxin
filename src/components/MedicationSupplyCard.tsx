import { PackageOpen } from "lucide-react";
import type { MedicationSupplyStatus } from "../lib/medicationSupply";
import { getAppLocale, tr } from "../lib/i18n";
import { useLocalizedDrugNames } from "../lib/nameLocalization";

export function MedicationSupplyCard({
  alerts,
  onOpenMedication
}: {
  alerts: MedicationSupplyStatus[];
  onOpenMedication: (medicationId: string) => void;
}) {
  const localizedNames = useLocalizedDrugNames(
    alerts.map((alert) => alert.medicationName)
  );
  if (!alerts.length) return null;
  return (
    <section className="card card-pad supply-alert-card">
      <div className="section-heading">
        <div>
          <h2>{tr("药快吃完了")}</h2>
          <p>{tr("按当前用药计划估算，请提前联系医生或药师安排开药。")}</p>
        </div>
        <PackageOpen size={24} color="var(--amber)" aria-hidden="true" />
      </div>
      <div className="supply-alert-list">
        {alerts.map((alert, index) => (
          <button
            type="button"
            className={`supply-alert-row ${alert.level}`}
            key={alert.medicationId}
            onClick={() => onOpenMedication(alert.medicationId)}
          >
            <span>
              <strong>
                {getAppLocale() === "zh-CN"
                  ? alert.medicationName
                  : localizedNames.values[index] || "…"}
              </strong>
              <small>{alert.message}</small>
            </span>
            <span className={`chip ${alert.level === "urgent" ? "risk-high" : "risk-medium"}`}>
              {alert.level === "urgent" ? tr("尽快开药") : tr("准备开药")}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
