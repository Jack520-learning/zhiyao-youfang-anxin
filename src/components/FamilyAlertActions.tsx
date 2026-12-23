import {
  CheckCircle2,
  LoaderCircle,
  MessageCircleHeart
} from "lucide-react";
import { useState } from "react";
import { updateFamilyAlertStatus } from "../lib/cloud";
import { buildFamilyAlertActionPlan } from "../lib/familyAlertActionPlan";
import { familyAcknowledgementLabel } from "../lib/familyCare";
import { tr } from "../lib/i18n";
import { getLinkedFamilyCodes } from "../lib/workspaces";
import { useAppStore } from "../store/useAppStore";
import type {
  FamilyAlert,
  FamilyAlertAcknowledgement
} from "../types";

export function FamilyAlertActions({
  alert,
  familyCode: targetFamilyCode,
  onUpdated
}: {
  alert: FamilyAlert;
  familyCode?: string;
  onUpdated?: (alert: FamilyAlert) => void;
}) {
  const activeFamilyCode = useAppStore(
    (state) => state.familyCode
  );
  const familyCode = (
    targetFamilyCode || activeFamilyCode
  ).toUpperCase();
  const accounts = useAppStore((state) => state.accounts);
  const sessionAccountId = useAppStore(
    (state) => state.sessionAccountId
  );
  const addFamilyAlert = useAppStore(
    (state) => state.addFamilyAlert
  );
  const current = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const familyAccounts = accounts.filter(
    (account) =>
      account.role === "family" &&
      getLinkedFamilyCodes(account).includes(familyCode)
  );
  const [assignedTo, setAssignedTo] = useState(
    current?.displayName || tr("家属")
  );
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const plan = buildFamilyAlertActionPlan(alert);

  async function saveUpdate(input: {
    acknowledgement: FamilyAlertAcknowledgement;
    handlingNote?: string;
    busyKey: string;
  }): Promise<boolean> {
    setBusy(input.busyKey);
    setError("");
    try {
      const result = await updateFamilyAlertStatus({
        familyCode,
        alertId: alert.id,
        handledBy:
          assignedTo || current?.displayName || tr("家属"),
        handled: true,
        acknowledgement: input.acknowledgement,
        assignedTo,
        handlingNote: input.handlingNote,
        token: current?.sessionToken
      });
      if (
        familyCode === activeFamilyCode.toUpperCase()
      ) {
        addFamilyAlert(result.alert);
      }
      onUpdated?.(result.alert);
      return true;
    } catch {
      setError(tr("处理结果尚未同步，请检查网络后重试。"));
      return false;
    } finally {
      setBusy("");
    }
  }

  if (alert.handledAt) {
    const statusText = alert.acknowledgement
      ? familyAcknowledgementLabel(alert.acknowledgement)
      : tr("已处理");
    return (
      <div className="family-alert-status">
        <CheckCircle2 size={17} aria-hidden="true" />
        <span>
          {statusText}
          {alert.assignedTo ? ` · ${alert.assignedTo}` : ""}
          {alert.handlingNote ? ` · ${alert.handlingNote}` : ""}
        </span>
      </div>
    );
  }

  return (
    <div className="family-alert-actions">
      {familyAccounts.length > 1 ? (
        <div className="family-alert-action-summary">
          <span>{tr("由谁处理")}</span>
          <select
            className="select"
            aria-label={tr("由谁处理")}
            value={assignedTo}
            onChange={(event) =>
              setAssignedTo(event.target.value)
            }
          >
            {familyAccounts.map((account) => (
              <option
                value={account.displayName}
                key={account.id}
              >
                {account.displayName}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="family-alert-action-group">
        <span>{tr("快捷处理")}</span>
        <div>
          {plan.quickReplies.map((choice) => (
            <button
              type="button"
              className="btn"
              disabled={Boolean(busy)}
              key={choice.key}
              onClick={() =>
                void saveUpdate({
                  acknowledgement:
                    choice.acknowledgement,
                  handlingNote: choice.label,
                  busyKey: `quick-${choice.key}`
                })
              }
            >
              {busy === `quick-${choice.key}` ? (
                <LoaderCircle
                  size={16}
                  className="spin"
                  aria-hidden="true"
                />
              ) : (
                <MessageCircleHeart
                  size={16}
                  aria-hidden="true"
                />
              )}
              {choice.label}
            </button>
          ))}
        </div>
      </div>

      <div className="family-alert-action-group">
        <span>{tr("处理结果")}</span>
        <div>
          {plan.outcomes.map((choice) => (
            <button
              type="button"
              className="btn"
              disabled={Boolean(busy)}
              key={choice.key}
              onClick={() =>
                void saveUpdate({
                  acknowledgement:
                    choice.acknowledgement,
                  handlingNote: choice.label,
                  busyKey: `outcome-${choice.key}`
                })
              }
            >
              {busy === `outcome-${choice.key}` ? (
                <LoaderCircle
                  size={16}
                  className="spin"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  size={16}
                  aria-hidden="true"
                />
              )}
              {choice.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="notice warm" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}
