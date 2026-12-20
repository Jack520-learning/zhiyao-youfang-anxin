import type {
  AppPreferences,
  CloudSnapshot,
  EmergencyContact,
  FamilyAlert,
  FamilyAlertAcknowledgement,
  FamilyReply
} from "../types";
import {
  getAppLocale,
  getChineseDialect,
  getCustomDialectName
} from "./i18n";
import {
  beginCloudMutation,
  endCloudMutation
} from "./cloudMutationGate";

export interface FamilySnapshotState {
  snapshot: CloudSnapshot;
  revision: number;
}

export class CloudRevisionConflictError extends Error {
  revision: number;
  snapshot: CloudSnapshot;

  constructor(snapshot: CloudSnapshot, revision: number) {
    super("云端数据已在其他设备更新");
    this.name = "CloudRevisionConflictError";
    this.revision = revision;
    this.snapshot = snapshot;
  }
}

async function fetchCloudMutation(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  beginCloudMutation();
  try {
    return await fetch(input, init);
  } finally {
    endCloudMutation();
  }
}

function bearerHeaders(token?: string): Record<string, string> {
  return token
    ? { Authorization: `Bearer ${token}` }
    : {};
}

export async function sendConcernAlert(input: {
  familyCode: string;
  elderName: string;
  message: string;
  token?: string;
}): Promise<void> {
  const response = await fetchCloudMutation("/api/concern", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...bearerHeaders(input.token)
    },
    body: JSON.stringify({
      familyCode: input.familyCode,
      elderName: input.elderName,
      message: input.message
    })
  });
  if (!response.ok) throw new Error("家属提醒发送失败");
}

export async function sendFamilyAlert(input: {
  familyCode: string;
  elderName: string;
  alert: Pick<
    FamilyAlert,
    | "id"
    | "type"
    | "title"
    | "message"
    | "referenceId"
    | "medicationName"
    | "remainingDoses"
    | "daysRemaining"
    | "urgent"
    | "symptomCodes"
    | "note"
    | "medicationNames"
  >;
  token?: string;
}): Promise<FamilyAlert> {
  const response = await fetchCloudMutation("/api/family-alert", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...bearerHeaders(input.token)
    },
    body: JSON.stringify({
      familyCode: input.familyCode,
      elderName: input.elderName,
      ...input.alert
    })
  });
  if (!response.ok) throw new Error("家属提醒发送失败");
  const payload = (await response.json()) as { alert?: FamilyAlert };
  if (!payload.alert) throw new Error("家属提醒没有返回记录");
  return payload.alert;
}

export async function syncCloudSnapshot(
  snapshot: CloudSnapshot,
  baseRevision?: number,
  token?: string
): Promise<number> {
  const response = await fetch("/api/sync", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...bearerHeaders(token),
      ...(Number.isInteger(baseRevision)
        ? { "If-Match": String(baseRevision) }
        : {})
    },
    body: JSON.stringify(snapshot)
  });
  if (response.status === 409) {
    const conflict = (await response.json().catch(() => ({}))) as {
      revision?: number;
      snapshot?: CloudSnapshot;
    };
    if (conflict.snapshot) {
      throw new CloudRevisionConflictError(
        conflict.snapshot,
        conflict.revision || 0
      );
    }
  }
  if (!response.ok) {
    throw new Error("同步没有完成，请稍后重试。");
  }
  const payload = (await response.json()) as { revision: number };
  return payload.revision;
}

export async function syncFamilySharedPreferences(
  familyCode: string,
  preferences: Partial<AppPreferences>,
  token?: string
): Promise<{
  applied: boolean;
  preferences: AppPreferences;
  revision: number;
}> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(
      familyCode.toUpperCase()
    )}/preferences`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...bearerHeaders(token)
      },
      body: JSON.stringify({ preferences })
    }
  );
  if (!response.ok) {
    throw new Error("设置同步没有完成，请稍后重试。");
  }
  return (await response.json()) as {
    applied: boolean;
    preferences: AppPreferences;
    revision: number;
  };
}

export async function fetchFamilySnapshot(
  familyCode: string
): Promise<CloudSnapshot | null> {
  return (await fetchFamilySnapshotState(familyCode))?.snapshot ?? null;
}

export async function fetchFamilySnapshotState(
  familyCode: string,
  token?: string
): Promise<FamilySnapshotState | null> {
  const response = await fetch(
    `/api/family/${encodeURIComponent(familyCode.toUpperCase())}`,
    token
      ? {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      : undefined
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error("读取数据没有完成，请稍后重试。");
  }
  return {
    snapshot: (await response.json()) as CloudSnapshot,
    revision: Number(response.headers.get("X-Cloud-Revision")) || 0
  };
}

export async function deleteCloudFamily(
  familyCode: string,
  token?: string
): Promise<void> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(familyCode.toUpperCase())}`,
    {
      method: "DELETE",
      headers: bearerHeaders(token)
    }
  );
  if (!response.ok && response.status !== 404) {
    throw new Error("云端数据删除没有完成，请稍后重试。");
  }
}

export async function updateFamilyEmergencyContacts(
  familyCode: string,
  contacts: EmergencyContact[],
  token?: string
): Promise<void> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(familyCode.toUpperCase())}/contacts`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...bearerHeaders(token)
      },
      body: JSON.stringify({ contacts })
    }
  );
  if (!response.ok) {
    throw new Error("联系人同步没有完成，请稍后重试。");
  }
}

export async function sendFamilyMessageToElder(input: {
  familyCode: string;
  token: string;
  senderName: string;
  message: string;
  kind?: "message" | "callback" | "refill-request";
  alertId?: string;
  replyToId?: string;
  id?: string;
}): Promise<FamilyReply> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(
      input.familyCode.toUpperCase()
    )}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.token}`
      },
      body: JSON.stringify({
        senderName: input.senderName,
        message: input.message,
        kind: input.kind,
        alertId: input.alertId,
        replyToId: input.replyToId,
        id: input.id,
        direction: "family-to-elder",
        recipientName: "老人"
      })
    }
  );
  if (!response.ok) {
    throw new Error("消息发送没有完成，请稍后重试。");
  }
  const payload = (await response.json()) as {
    reply?: FamilyReply;
  };
  if (!payload.reply) throw new Error("消息发送后没有返回记录");
  return payload.reply;
}

export async function sendElderMessageToFamily(input: {
  familyCode: string;
  token: string;
  id: string;
  senderName: string;
  recipientName: string;
  recipientAccountId?: string;
  recipientAccountName?: string;
  message: string;
  kind?: "message" | "callback" | "refill-request";
}): Promise<FamilyReply> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(
      input.familyCode.toUpperCase()
    )}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.token}`
      },
      body: JSON.stringify({
        id: input.id,
        senderName: input.senderName,
        recipientName: input.recipientName,
        recipientAccountId: input.recipientAccountId,
        recipientAccountName: input.recipientAccountName,
        message: input.message,
        kind: input.kind,
        direction: "elder-to-family"
      })
    }
  );
  if (!response.ok) {
    throw new Error("消息发送没有完成，请稍后重试。");
  }
  const payload = (await response.json()) as {
    reply?: FamilyReply;
  };
  if (!payload.reply) throw new Error("消息发送后没有返回记录");
  return payload.reply;
}

export async function markFamilyMessagesReadRemote(
  familyCode: string,
  ids: string[],
  token: string
): Promise<FamilyReply[]> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(
      familyCode.toUpperCase()
    )}/messages/read`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ ids })
    }
  );
  if (!response.ok) {
    throw new Error("已读状态同步没有完成，请稍后重试。");
  }
  const payload = (await response.json()) as {
    familyReplies?: FamilyReply[];
  };
  return payload.familyReplies || [];
}

export async function updateFamilyAlertStatus(input: {
  familyCode: string;
  alertId: string;
  handledBy: string;
  handled?: boolean;
  acknowledgement?: FamilyAlertAcknowledgement;
  handlingNote?: string;
  assignedTo?: string;
  reply?: string;
  token?: string;
}): Promise<{
  alert: FamilyAlert;
  reply?: FamilyReply;
}> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(
      input.familyCode.toUpperCase()
    )}/alerts/${encodeURIComponent(input.alertId)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...bearerHeaders(input.token)
      },
      body: JSON.stringify({
        handled: input.handled,
        handledBy: input.handledBy,
        acknowledgement: input.acknowledgement,
        handlingNote: input.handlingNote,
        assignedTo: input.assignedTo,
        reply: input.reply
      })
    }
  );
  if (!response.ok) {
    throw new Error("记录状态同步没有完成，请稍后重试。");
  }
  return (await response.json()) as {
    alert: FamilyAlert;
    reply?: FamilyReply;
  };
}

export async function updateFamilyRiskReview(input: {
  familyCode: string;
  riskCheckId: string;
  reviewedBy: string;
  reviewedAt?: string;
  token?: string;
}): Promise<{ reviewedAt: string; reviewedBy: string }> {
  const response = await fetchCloudMutation(
    `/api/family/${encodeURIComponent(
      input.familyCode.toUpperCase()
    )}/risks/${encodeURIComponent(input.riskCheckId)}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...bearerHeaders(input.token)
      },
      body: JSON.stringify({
        reviewed: true,
        reviewedBy: input.reviewedBy,
        reviewedAt: input.reviewedAt
      })
    }
  );
  if (!response.ok) {
    throw new Error("核对状态同步没有完成，请稍后重试。");
  }
  const payload = (await response.json()) as {
    familyReview: { reviewedAt: string; reviewedBy: string };
  };
  return payload.familyReview;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const rawData = window.atob(base64);
  const bytes = new Uint8Array(rawData.length);
  for (let index = 0; index < rawData.length; index += 1) {
    bytes[index] = rawData.charCodeAt(index);
  }
  return bytes.buffer;
}

export async function subscribeToPush(
  familyCode: string,
  role: "elder" | "family",
  token?: string
): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;
  const registration = await navigator.serviceWorker.ready;
  const keyResponse = await fetch("/api/push/public-key");
  if (!keyResponse.ok) return false;
  const { publicKey } = (await keyResponse.json()) as { publicKey: string };
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    }));
  const response = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : {})
    },
    body: JSON.stringify({
      familyCode: familyCode.toUpperCase(),
      role,
      subscription: subscription.toJSON(),
      locale: getAppLocale(),
      chineseDialect: getChineseDialect(),
      customDialectName: getCustomDialectName()
    })
  });
  return response.ok;
}

export async function unsubscribeFromPush(
  familyCode?: string,
  token?: string
): Promise<void> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  await fetch("/api/push/subscribe", {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...bearerHeaders(token)
    },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      familyCode: familyCode?.toUpperCase()
    })
  });
  await subscription.unsubscribe();
}
