import {
  CheckCircle2,
  LoaderCircle,
  MessageCircleHeart,
  Send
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
  FamilyAlertAcknowledgement,
  FamilyReply
} from "../types";

export function FamilyAlertActions({
  alert,
  familyCode: targetFamilyCode,
  onUpdated
}: {
  alert: FamilyAlert;
  familyCode?: string;
  onUpdated?: (
    alert: FamilyAlert,
    reply?: FamilyReply
  ) => void;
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
  const addFamilyReply = useAppStore(
    (state) => state.addFamilyReply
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
  const [replyDraft, setReplyDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const plan = buildFamilyAlertActionPlan(alert);

  async function saveUpdate(input: {
    acknowledgement: FamilyAlertAcknowledgement;
    reply?: string;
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
        reply: input.reply,
        token: current?.sessionToken
      });
      if (
        familyCode === activeFamilyCode.toUpperCase()
      ) {
        addFamilyAlert(result.alert);
        if (result.reply) addFamilyReply(result.reply);
      }
      onUpdated?.(result.alert, result.reply);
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
        <span>{tr("快捷回复")}</span>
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
                  reply: choice.reply,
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

      <div className="family-alert-reply-row">
        <input
          className="input"
          maxLength={200}
          value={replyDraft}
          placeholder={plan.replyPlaceholder}
          aria-label={tr("回复老人")}
          onChange={(event) =>
            setReplyDraft(event.target.value)
          }
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              replyDraft.trim() &&
              !busy
            ) {
              event.preventDefault();
              const message = replyDraft.trim();
              void saveUpdate({
                acknowledgement: "seen",
                reply: message,
                busyKey: "reply"
              }).then((saved) => {
                if (saved) setReplyDraft("");
              });
            }
          }}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={!replyDraft.trim() || Boolean(busy)}
          onClick={() => {
            const message = replyDraft.trim();
            if (!message) return;
            void saveUpdate({
              acknowledgement: "seen",
              reply: message,
              busyKey: "reply"
            }).then((saved) => {
              if (saved) setReplyDraft("");
            });
          }}
        >
          {busy === "reply" ? (
            <LoaderCircle
              size={16}
              className="spin"
              aria-hidden="true"
            />
          ) : (
            <Send size={16} aria-hidden="true" />
          )}
          {tr("回复并处理")}
        </button>
      </div>

      {error ? (
        <div className="notice warm" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}
