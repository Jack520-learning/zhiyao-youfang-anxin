import {
  CheckCircle2,
  MessageCircleHeart,
  Volume2
} from "lucide-react";
import {
  familyAcknowledgementLabel,
  isMisroutedAlertReply
} from "../lib/familyCare";
import { tr } from "../lib/i18n";
import { localizeFamilyAlertForScenario } from "../lib/localizedFallback";
import { speakText } from "../lib/speech";
import { useAppStore } from "../store/useAppStore";
import type { FamilyAlert } from "../types";

function alertUpdatedTime(alert: FamilyAlert): number {
  const timestamp = Date.parse(
    alert.updatedAt ||
      alert.handledAt ||
      alert.createdAt ||
      ""
  );
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function FamilyResponsePanel() {
  const replies = useAppStore(
    (state) => state.familyReplies ?? []
  );
  const alerts = useAppStore((state) => state.familyAlerts);
  const preferences = useAppStore((state) => state.preferences);
  const markRead = useAppStore(
    (state) => state.markFamilyRepliesRead
  );
  const unread = replies.filter(
    (reply) =>
      !isMisroutedAlertReply(reply) &&
      reply.direction !== "elder-to-family" &&
      !reply.readAt
  );
  const activeAlerts = alerts
    .filter(
      (alert) =>
        alert.acknowledgement ||
        alert.handledAt ||
        alert.handlingNote
    )
    .sort(
      (left, right) =>
        alertUpdatedTime(right) -
        alertUpdatedTime(left)
    )
    .slice(0, 5);
  if (!unread.length && !activeAlerts.length) return null;

  return (
    <section className="card card-pad family-response-panel">
      <div className="section-heading">
        <div>
          <h2>{tr("家人回应")}</h2>
          <p>{tr("家属收到、联系或处理后的结果会同步显示在这里。")}</p>
        </div>
        <MessageCircleHeart
          size={23}
          color="var(--primary)"
          aria-hidden="true"
        />
      </div>
      {unread.length ? (
        <div className="family-reply-list">
          {unread.slice(0, 4).map((reply) => (
            <article key={reply.id}>
              <span>
                <strong>{reply.message}</strong>
                <small>
                  {reply.sentBy || tr("家属")} ·{" "}
                  {new Date(reply.createdAt).toLocaleString()}
                </small>
              </span>
              <div>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    void speakText(
                      reply.message,
                      true,
                      preferences.voiceMode,
                      preferences.customVoiceId
                    )
                  }
                >
                  <Volume2 size={17} aria-hidden="true" />
                  {tr("朗读")}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => markRead([reply.id])}
                >
                  <CheckCircle2 size={17} aria-hidden="true" />
                  {tr("知道了")}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : null}
      {activeAlerts.length ? (
        <div className="family-alert-status-list">
          {activeAlerts.map((alert) => {
            const copy = localizeFamilyAlertForScenario(alert);
            const status =
              familyAcknowledgementLabel(alert.acknowledgement) ||
              tr("家人已处理");
            return (
              <div key={alert.id}>
                <CheckCircle2 size={17} aria-hidden="true" />
                <span>
                  <strong>{status}</strong>
                  <small>
                    {copy.title}
                    {alert.handledBy ? ` · ${alert.handledBy}` : ""}
                    {alert.handlingNote
                      ? ` · ${alert.handlingNote}`
                      : ""}
                  </small>
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
