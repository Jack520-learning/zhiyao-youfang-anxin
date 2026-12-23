import type { GuidedOperation } from "./guidedOperations";

export type PendingFamilyMessageOperation = Extract<
  GuidedOperation,
  { type: "send-family-message" }
>;

export const CHAT_PENDING_FAMILY_MESSAGE_PREFIX =
  "zhiyao-chat-pending-family:";

function storageKey(accountId?: string): string {
  return `${CHAT_PENDING_FAMILY_MESSAGE_PREFIX}${encodeURIComponent(
    accountId?.trim() || "guest"
  )}`;
}

function resolveStorage(storage?: Storage): Storage | undefined {
  if (storage) return storage;
  return typeof window === "undefined"
    ? undefined
    : window.sessionStorage;
}

function isPendingFamilyMessageOperation(
  value: unknown
): value is PendingFamilyMessageOperation {
  if (!value || typeof value !== "object") return false;
  const operation = value as Partial<PendingFamilyMessageOperation>;
  return (
    operation.type === "send-family-message" &&
    (operation.stage === "await-message" ||
      operation.stage === "confirm") &&
    typeof operation.recipientName === "string" &&
    Boolean(operation.recipientName.trim()) &&
    typeof operation.recipientLabel === "string" &&
    Boolean(operation.recipientLabel.trim()) &&
    typeof operation.message === "string" &&
    (operation.stage === "await-message" ||
      Boolean(operation.message.trim())) &&
    (operation.kind === "message" ||
      operation.kind === "callback" ||
      operation.kind === "refill-request") &&
    (operation.recipientAccountId === undefined ||
      typeof operation.recipientAccountId === "string")
  );
}

export function loadPendingFamilyMessage(
  accountId?: string,
  storage?: Storage
): PendingFamilyMessageOperation | null {
  try {
    const raw = resolveStorage(storage)?.getItem(
      storageKey(accountId)
    );
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isPendingFamilyMessageOperation(parsed)
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export function savePendingFamilyMessage(
  accountId: string | undefined,
  operation: PendingFamilyMessageOperation,
  storage?: Storage
): void {
  try {
    resolveStorage(storage)?.setItem(
      storageKey(accountId),
      JSON.stringify(operation)
    );
  } catch {
    // Session storage may be unavailable in restricted contexts.
  }
}

export function clearPendingFamilyMessage(
  accountId?: string,
  storage?: Storage
): void {
  try {
    resolveStorage(storage)?.removeItem(
      storageKey(accountId)
    );
  } catch {
    // Ignore storage cleanup failures.
  }
}
