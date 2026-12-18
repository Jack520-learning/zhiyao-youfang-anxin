import {
  CheckCircle2,
  LoaderCircle,
  PackageOpen,
  Send
} from "lucide-react";
import { useState } from "react";
import type { MedicationSupplyStatus } from "../lib/medicationSupply";
import { getAppLocale, tr } from "../lib/i18n";
import { useLocalizedDrugNames } from "../lib/nameLocalization";

export function MedicationSupplyCard({
  alerts,
  onOpenMedication,
  onRequestRefill,
  requestedMedicationIds = []
}: {
  alerts: MedicationSupplyStatus[];
  onOpenMedication: (medicationId: string) => void;
  onRequestRefill?: (
    alert: MedicationSupplyStatus
  ) => Promise<"sent" | "queued">;
  requestedMedicationIds?: string[];
}) {
  const [requestStates, setRequestStates] = useState<
    Record<string, "sending" | "sent" | "queued">
  >({});
  const localizedNames = useLocalizedDrugNames(
    alerts.map((alert) => alert.medicationName)
  );
  if (!alerts.length) return null;
  const requestedIds = new Set(requestedMedicationIds);

  async function requestRefill(alert: MedicationSupplyStatus) {
    if (!onRequestRefill) return;
    setRequestStates((current) => ({
      ...current,
      [alert.medicationId]: "sending"
    }));
    const result = await onRequestRefill(alert);
    setRequestStates((current) => ({
      ...current,
      [alert.medicationId]: result
    }));
  }

  return (
    <section className="card card-pad supply-alert-card">
      <div className="section-heading">
        <div>
          <h2>{tr("药快吃完了")}</h2>
          <p>
            {tr(
              "按当前用药计划估算，请提前开药；买到药后，点药名进入详情，再点“更新余量”即可。"
            )}
          </p>
        </div>
        <PackageOpen size={24} color="var(--amber)" aria-hidden="true" />
      </div>
      <div className="supply-alert-list">
        {alerts.map((alert, index) => {
          const requestState =
            requestStates[alert.medicationId] ||
            (requestedIds.has(alert.medicationId) ? "sent" : undefined);
          return (
            <div
              className={`supply-alert-row ${alert.level}`}
              key={alert.medicationId}
            >
              <button
                type="button"
                className="supply-alert-open"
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
                <span
                  className={`chip ${
                    alert.level === "urgent"
                      ? "risk-high"
                      : "risk-medium"
                  }`}
                >
                  {alert.level === "urgent"
                    ? tr("尽快开药")
                    : tr("准备开药")}
                </span>
              </button>
              {onRequestRefill ? (
                <button
                  type="button"
                  className="btn supply-refill-button"
                  disabled={requestState === "sending" || requestState === "sent"}
                  onClick={() => void requestRefill(alert)}
                >
                  {requestState === "sending" ? (
                    <LoaderCircle
                      size={18}
                      className="spin"
                      aria-hidden="true"
                    />
                  ) : requestState === "sent" ? (
                    <CheckCircle2 size={18} aria-hidden="true" />
                  ) : (
                    <Send size={18} aria-hidden="true" />
                  )}
                  {requestState === "sending"
                    ? tr("正在通知家人…")
                    : requestState === "sent"
                      ? tr("已提醒家人")
                      : requestState === "queued"
                        ? tr("已保存，等待同步")
                        : tr("请家人开药")}
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
