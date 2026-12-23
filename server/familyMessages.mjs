export const FAMILY_MESSAGE_CENTER_SOURCE =
  "message-center";

export function isMisroutedAlertReply(reply) {
  if (!reply || typeof reply !== "object") return false;
  return Boolean(
    String(reply.alertId || "").trim() &&
      reply.source !== FAMILY_MESSAGE_CENTER_SOURCE
  );
}

export function removeMisroutedAlertReplies(snapshot) {
  if (!snapshot || !Array.isArray(snapshot.familyReplies)) {
    return false;
  }
  const alerts = Array.isArray(snapshot.familyAlerts)
    ? snapshot.familyAlerts
    : [];
  const alertsById = new Map(
    alerts
      .filter((alert) => alert?.id)
      .map((alert) => [alert.id, alert])
  );
  const replies = [];
  let changed = false;

  for (const reply of snapshot.familyReplies) {
    if (!isMisroutedAlertReply(reply)) {
      replies.push(reply);
      continue;
    }
    changed = true;
    const alert = alertsById.get(String(reply.alertId || ""));
    const note = String(reply.message || "").trim().slice(0, 300);
    if (alert && note && !alert.handlingNote) {
      alert.handlingNote = note;
      alert.updatedAt =
        alert.updatedAt || reply.createdAt || alert.updatedAt;
    }
  }

  if (changed) {
    snapshot.familyReplies = replies;
  }
  return changed;
}

export function removeMisroutedAlertRepliesFromDatabase(database) {
  let changed = false;
  for (const family of Object.values(database?.families || {})) {
    if (removeMisroutedAlertReplies(family?.snapshot)) {
      changed = true;
    }
  }
  return changed;
}
