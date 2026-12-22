import type { CloudSnapshot, UserRole } from "../types";

export interface ServerAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  householdCode?: string;
  familyCode: string;
  linkedFamilyCodes: string[];
  createdAt: string;
  disabled?: boolean;
}

export interface AccountSessionResponse {
  token: string;
  account: ServerAccount;
  accounts: ServerAccount[];
  snapshot?: CloudSnapshot | null;
  revision?: number;
}

export interface AssistantLoginPreparation {
  ticket: string;
  account: ServerAccount;
  passwordMasked: string;
  resolvedAt: string;
}

export interface AssistantLoginSessionResponse
  extends AccountSessionResponse {
  autoFilled: {
    username: string;
    passwordMasked: string;
  };
  matchedAt: string;
}

export interface AssistantLoginCandidate {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface FamilyMemberPreview {
  id: string;
  displayName: string;
  role: UserRole;
}

export interface FamilyPreviewResponse {
  familyCode: string;
  members: FamilyMemberPreview[];
}

export class AccountRequestError extends Error {
  status: number;
  code?: string;
  candidates?: AssistantLoginCandidate[];

  constructor(
    message: string,
    status: number,
    payload: {
      code?: string;
      candidates?: AssistantLoginCandidate[];
    } = {}
  ) {
    super(message);
    this.name = "AccountRequestError";
    this.status = status;
    this.code = payload.code;
    this.candidates = payload.candidates;
  }
}

interface AccountRequest {
  username: string;
  password: string;
  displayName: string;
  role: UserRole;
  familyCode?: string;
}

const ACCOUNT_REQUEST_TIMEOUT_MS = 12000;

async function accountRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    token?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(
    () => controller.abort(),
    ACCOUNT_REQUEST_TIMEOUT_MS
  );
  try {
    const response = await fetch(path, {
      method: options.method || "GET",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.token
          ? { Authorization: `Bearer ${options.token}` }
          : {})
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      candidates?: AssistantLoginCandidate[];
    };
    if (!response.ok) {
      throw new AccountRequestError(
        payload.error || "账号服务暂时不可用，请稍后重试。",
        response.status,
        payload
      );
    }
    return payload as T;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("请求超时，请检查手机与电脑是否连接同一个 Wi‑Fi／热点后重试。");
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

export function registerServerAccount(
  input: AccountRequest
): Promise<AccountSessionResponse> {
  return accountRequest("/api/auth/register", {
    method: "POST",
    body: input
  });
}

export function previewFamilyMembers(
  familyCode: string
): Promise<FamilyPreviewResponse> {
  return accountRequest("/api/auth/family-preview", {
    method: "POST",
    body: { familyCode }
  });
}

export function loginServerAccount(
  username: string,
  password: string,
  role: UserRole
): Promise<AccountSessionResponse> {
  return accountRequest("/api/auth/login", {
    method: "POST",
    body: { username, password, role }
  });
}

export function prepareServerAssistantLogin(input: {
  displayName: string;
  role?: UserRole;
  familyCode?: string;
}): Promise<AssistantLoginPreparation> {
  return accountRequest("/api/auth/assistant-lookup", {
    method: "POST",
    body: input
  });
}

export function completeServerAssistantLogin(
  ticket: string
): Promise<AssistantLoginSessionResponse> {
  return accountRequest("/api/auth/assistant-login", {
    method: "POST",
    body: { ticket }
  });
}

export function resetServerAccountPassword(input: {
  username: string;
  displayName: string;
  newPassword: string;
  role: UserRole;
}): Promise<{
  ok: boolean;
  username: string;
  displayName: string;
  resetAt: string;
}> {
  return accountRequest("/api/auth/reset-password", {
    method: "POST",
    body: input
  });
}

export function fetchServerAccounts(
  token: string
): Promise<Omit<AccountSessionResponse, "token">> {
  return accountRequest("/api/auth/accounts", { token });
}

export function createServerLinkedAccount(
  token: string,
  input: AccountRequest
): Promise<{ account: ServerAccount; accounts: ServerAccount[] }> {
  return accountRequest("/api/auth/linked-account", {
    method: "POST",
    token,
    body: input
  });
}

export function selectServerFamilyElder(
  token: string,
  familyCode: string
): Promise<{
  account: ServerAccount;
  snapshot?: CloudSnapshot | null;
  revision?: number;
}> {
  return accountRequest("/api/auth/select-elder", {
    method: "POST",
    token,
    body: { familyCode }
  });
}

export function switchServerAccount(
  token: string,
  account: { accountId?: string; username?: string; password?: string }
): Promise<AccountSessionResponse> {
  return accountRequest("/api/auth/switch", {
    method: "POST",
    token,
    body: account
  });
}

export async function logoutServerAccount(token?: string): Promise<void> {
  if (!token) return;
  await accountRequest("/api/auth/logout", {
    method: "POST",
    token
  });
}

export async function verifyServerAccountPassword(input: {
  token: string;
  accountId: string;
  password: string;
}): Promise<boolean> {
  try {
    await accountRequest("/api/auth/verify-password", {
      method: "POST",
      token: input.token,
      body: {
        accountId: input.accountId,
        password: input.password
      }
    });
    return true;
  } catch {
    return false;
  }
}

export async function deleteServerAccount(input: {
  token: string;
  accountId: string;
  password: string;
}): Promise<void> {
  await accountRequest("/api/auth/delete", {
    method: "POST",
    token: input.token,
    body: {
      accountId: input.accountId,
      password: input.password
    }
  });
}

export interface AdminOverview {
  totalAccounts: number;
  elderAccounts: number;
  familyAccounts: number;
  adminAccounts: number;
  disabledAccounts: number;
  linkedFamilies: number;
  syncedFamilies: number;
  medicationRecords: number;
  activeMedicationRecords: number;
  doseRecords: number;
  takenDoseRecords: number;
  familyAlertRecords: number;
  handledFamilyAlertRecords: number;
  conversationRecords: number;
  riskRecords: number;
  completedHealthProfiles: number;
  medicalRecordSummaries: number;
  emergencyContactRecords: number;
  discomfortRecords: number;
  medicationChangeRecords: number;
  familyReplyRecords: number;
  elderFamilyMessageRecords: number;
  unreadElderFamilyMessages: number;
  familyCallbackRequestRecords: number;
  lastHealthProfileUpdateAt?: string | null;
  generatedAt: string;
}

export interface AdminAccountSummary extends ServerAccount {
  hasSession: boolean;
  online: boolean;
}

export type ContentReviewStatus =
  | "pending"
  | "approved"
  | "changes_requested"
  | "rejected";

export interface ContentReviewRecord {
  key: string;
  itemType: "medication" | "herb";
  itemId: string;
  itemName: string;
  status: ContentReviewStatus;
  note: string;
  reviewer: string;
  updatedAt: string;
}

export type FeedbackCategory =
  | "content"
  | "ocr"
  | "reminder"
  | "sync"
  | "voice"
  | "other";

export interface FeedbackRecord {
  id: string;
  familyCode: string;
  role: "elder" | "family";
  page: string;
  category: FeedbackCategory;
  message: string;
  status: "new" | "in_progress" | "resolved";
  createdAt: string;
  updatedAt: string;
  resolution?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface AdminAuditEvent {
  id: string;
  action: string;
  target: string;
  detail: string;
  operator: string;
  createdAt: string;
}

export interface AdminOperations {
  serverStartedAt: string;
  reminderRuns: number;
  lastReminderRunAt: string | null;
  pushAttempts: number;
  pushDelivered: number;
  pushFailed: number;
  pushInvalid: number;
  totalFamilies: number;
  subscribedFamilies: number;
  elderSubscriptions: number;
  familySubscriptions: number;
  missingElderChannels: number;
  missingFamilyChannels: number;
  openFeedback: number;
  reviewRecords: number;
  auditEvents: AdminAuditEvent[];
}

export function fetchAdminOverview(token: string): Promise<{
  overview: AdminOverview;
  accounts: AdminAccountSummary[];
}> {
  return accountRequest("/api/admin/overview", { token });
}

export function setAdminAccountDisabled(
  token: string,
  accountId: string,
  disabled: boolean
): Promise<{ ok: boolean; account: ServerAccount }> {
  return accountRequest("/api/admin/accounts/status", {
    method: "POST",
    token,
    body: { accountId, disabled }
  });
}

export function fetchContentReviews(
  token: string
): Promise<{ reviews: ContentReviewRecord[] }> {
  return accountRequest("/api/admin/reviews", { token });
}

export function updateContentReview(
  token: string,
  input: {
    itemType: "medication" | "herb";
    itemId: string;
    itemName: string;
    status: ContentReviewStatus;
    note?: string;
    reviewer?: string;
  }
): Promise<{ ok: boolean; review: ContentReviewRecord }> {
  return accountRequest("/api/admin/reviews/update", {
    method: "POST",
    token,
    body: input
  });
}

export function submitUserFeedback(input: {
  familyCode: string;
  role: "elder" | "family";
  page: string;
  category: FeedbackCategory;
  message: string;
}): Promise<{ ok: boolean; feedback: FeedbackRecord }> {
  return accountRequest("/api/feedback", {
    method: "POST",
    body: input
  });
}

export function fetchAdminFeedback(
  token: string
): Promise<{ feedback: FeedbackRecord[] }> {
  return accountRequest("/api/admin/feedback", { token });
}

export function updateAdminFeedback(
  token: string,
  input: {
    id: string;
    status: FeedbackRecord["status"];
    resolution?: string;
  }
): Promise<{ ok: boolean; feedback: FeedbackRecord }> {
  return accountRequest("/api/admin/feedback/update", {
    method: "POST",
    token,
    body: input
  });
}

export function fetchAdminOperations(
  token: string
): Promise<{ operations: AdminOperations }> {
  return accountRequest("/api/admin/operations", { token });
}

export async function updateServerAccount(input: {
  token: string;
  accountId: string;
  currentPassword: string;
  newUsername?: string;
  newPassword?: string;
  displayName?: string;
}): Promise<{ ok: boolean; changes?: Record<string, unknown> }> {
  return accountRequest("/api/auth/update", {
    method: "POST",
    token: input.token,
    body: {
      accountId: input.accountId,
      currentPassword: input.currentPassword,
      ...(input.newUsername ? { newUsername: input.newUsername } : {}),
      ...(input.newPassword ? { newPassword: input.newPassword } : {}),
      ...(input.displayName ? { displayName: input.displayName } : {})
    }
  });
}
