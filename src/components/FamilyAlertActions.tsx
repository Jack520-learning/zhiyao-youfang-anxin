import {
  CheckCircle2,
  LoaderCircle,
  MessageCircleHeart,
  Send
} from "lucide-react";
import { useState } from "react";
import { updateFamilyAlertStatus } from "../lib/cloud";
import {
  familyAcknowledgementLabel
} from "../lib/familyCare";
import { tr } from "../lib/i18n";
import { getLinkedFamilyCodes } from "../lib/workspaces";
import { useAppStore } from "../store/useAppStore";
import type {
  FamilyAlert,
  FamilyAlertAcknowledgement,
  FamilyReply
} from "../types";

const contactedOutcomes: Array<{
  value: FamilyAlertAcknowledgement;
  label: string;
}> = [
  { value: "contacted", label: "已联系老人" },
  { value: "sent_to_care", label: "已送医" },
  { value: "unable_to_reach", label: "暂时联系不上" }
];

const refillOutcomes: Array<{
  value: FamilyAlertAcknowledgement;
  label: string;
}> = [
  { value: "refill_arranged", label: "已开药或取药" },
  { value: "contacted", label: "已联系老人" },
  { value: "unable_to_reach", label: "暂时联系不上" }
];

const contactOutcomes: Array<{
  value: FamilyAlertAcknowledgement;
  label: string;
}> = [
  { value: "contacted", label: "已联系老人" },
  { value: "unable_to_reach", label: "暂时联系不上" }
];

const refillReplies: Array<{
  message: string;
  acknowledgement: FamilyAlertAcknowledgement;
}> = [
  { message: "我看到了", acknowledgement: "seen" },
  { message: "马上联系您", acknowledgement: "contacting" },
  { message: "药已开好", acknowledgement: "refill_arranged" },
  { message: "下午送过去", acknowledgement: "refill_arranged" }
];

const safetyReplies: Array<{
  message: string;
  acknowledgement: FamilyAlertAcknowledgement;
}> = [
  { message: "我看到了", acknowledgement: "seen" },
  { message: "马上联系您", acknowledgement: "contacting" },
  { message: "已送医", acknowledgement: "sent_to_care" }
];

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
  const [outcome, setOutcome] =
    useState<FamilyAlertAcknowledgement>();
  const [assignedTo, setAssignedTo] = useState(
    current?.displayName || tr("家属")
  );
  const [note, setNote] = useState(alert.handlingNote || "");
  const [replyDraft, setReplyDraft] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const outcomeOptions =
    alert.type === "refill" || alert.type === "request"
      ? refillOutcomes
      : alert.type === "contact"
        ? contactOutcomes
        : contactedOutcomes;
  const quickReplies =
    alert.type === "refill" || alert.type === "request"
      ? refillReplies
      : safetyReplies;

  async function saveUpdate(input?: {
    handled?: boolean;
    acknowledgement?: FamilyAlertAcknowledgement;
    reply?: string;
  }): Promise<boolean> {
    setBusy(input?.reply ? "reply" : "outcome");
    setError("");
    setNotice("");
    try {
      const result = await updateFamilyAlertStatus({
        familyCode,
        alertId: alert.id,
        handledBy: assignedTo || current?.displayName || tr("家属"),
        handled: input?.handled,
        acknowledgement:
          input?.acknowledgement || outcome,
        handlingNote: input?.reply ? undefined : note.trim() || undefined,
        assignedTo,
        reply: input?.reply,
        token: current?.sessionToken
      });
      if (
        familyCode === activeFamilyCode.toUpperCase()
      ) {
        addFamilyAlert(result.alert);
        if (result.reply) addFamilyReply(result.reply);
      }
      onUpdated?.(result.alert, result.reply);
      setNotice(
        input?.reply
          ? tr("回应已发送到老人端")
          : tr("处理结果已同步给老人")
      );
      return true;
    } catch {
      setError(tr("处理结果尚未同步，请检查网络后重试。"));
      return false;
    } finally {
      setBusy("");
    }
  }

  const statusText =
    alert.acknowledgement
      ? familyAcknowledgementLabel(alert.acknowledgement)
      : alert.handledAt
        ? tr("已处理")
        : "";

  return (
    <div className="family-alert-actions">
      {statusText ? (
        <div className="family-alert-status">
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>
            {statusText}
            {alert.assignedTo ? ` · ${alert.assignedTo}` : ""}
            {alert.handlingNote ? ` · ${alert.handlingNote}` : ""}
          </span>
        </div>
      ) : null}

      {familyAccounts.length > 1 ? (
        <div className="family-alert-contact-row">
          <label className="field family-alert-assignee">
            <span className="field-label">{tr("由谁处理")}</span>
            <select
              className="select"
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
          </label>
        </div>
      ) : null}

      <div className="family-quick-replies">
        <span>{tr("快速回应老人")}</span>
        <div>
          {quickReplies.map((quick) => (
            <button
              type="button"
              className="btn"
              disabled={Boolean(busy)}
              key={quick.message}
              onClick={() =>
                void saveUpdate({
                  acknowledgement: quick.acknowledgement,
                  reply: quick.message
                })
              }
            >
              {busy === "reply" ? (
                <LoaderCircle
                  size={17}
                  className="spin"
                  aria-hidden="true"
                />
              ) : (
                <MessageCircleHeart
                  size={17}
                  aria-hidden="true"
                />
              )}
              {tr(quick.message)}
            </button>
          ))}
        </div>
      </div>

      {!alert.handledAt ? (
        <div className="family-alert-outcome">
          <span>{tr("选择处理结果")}</span>
          <div>
            {outcomeOptions.map((option) => (
              <button
                type="button"
                className={
                  outcome === option.value ? "active" : ""
                }
                aria-pressed={outcome === option.value}
                key={option.value}
                onClick={() => setOutcome(option.value)}
              >
                {tr(option.label)}
              </button>
            ))}
          </div>
          <textarea
            className="input"
            rows={2}
            maxLength={300}
            value={note}
            placeholder={tr("补充处理说明（可选），例如已联系社区医生")}
            onChange={(event) => setNote(event.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!outcome || Boolean(busy)}
            onClick={() =>
              void saveUpdate({ handled: true })
            }
          >
            {busy === "outcome" ? (
              <LoaderCircle
                size={18}
                className="spin"
                aria-hidden="true"
              />
            ) : (
              <Send size={18} aria-hidden="true" />
            )}
            {tr("保存处理结果并通知老人")}
          </button>
        </div>
      ) : null}

      <div className="family-alert-custom-reply">
        <label className="field">
          <span className="field-label">
            {tr("回复老人")}
          </span>
          <textarea
            className="input"
            rows={2}
            maxLength={500}
            value={replyDraft}
            placeholder={tr(
              "例如：收到了，我下午过去看您。"
            )}
            onChange={(event) =>
              setReplyDraft(event.target.value)
            }
          />
        </label>
        <button
          type="button"
          className="btn"
          disabled={
            !replyDraft.trim() || Boolean(busy)
          }
          onClick={() => {
            const message = replyDraft.trim();
            if (!message) return;
            void saveUpdate({ reply: message }).then(
              (saved) => {
                if (saved) setReplyDraft("");
              }
            );
          }}
        >
          {busy === "reply" ? (
            <LoaderCircle
              size={17}
              className="spin"
              aria-hidden="true"
            />
          ) : (
            <MessageCircleHeart
              size={17}
              aria-hidden="true"
            />
          )}
          {tr("发送消息")}
        </button>
      </div>

      {notice ? (
        <div className="notice" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          {notice}
        </div>
      ) : null}
      {error ? (
        <div className="notice warm" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}
