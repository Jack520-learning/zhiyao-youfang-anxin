import { get, set, del } from "idb-keyval";
import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage
} from "zustand/middleware";
import { createInitialState } from "../data/seed";
import {
  createPasswordRecord,
  encryptPassword,
  verifyPassword
} from "../lib/auth";
import {
  AccountRequestError,
  completeServerAssistantLogin,
  createServerLinkedAccount,
  deleteServerAccount,
  loginServerAccount,
  logoutServerAccount,
  prepareServerAssistantLogin,
  registerServerAccount,
  resetServerAccountPassword,
  selectServerFamilyElder,
  switchServerAccount,
  verifyServerAccountPassword,
  type AccountSessionResponse,
  type ServerAccount
} from "../lib/accountApi";
import { createId } from "../lib/ids";
import {
  dateKey,
  nowIso,
  scheduledDateTime
} from "../lib/time";
import {
  isLocalSpeechSettingNewer,
  mergeSharedSpeechPreferencesFromCloud,
  sanitizeVoicePreferences,
  sharedSpeechPreferences,
  updateTouchesSharedSpeech
} from "../lib/voiceDefaults";
import { toChineseErrorMessage } from "../lib/userMessage";
import {
  clearLegacyLongTermMemories,
  loadLegacyLongTermMemories,
  mergeLongTermMemoryState
} from "../lib/longTermMemory";
import { healthProfileSignature } from "../lib/healthProfileContext";
import {
  preserveLocalConversationImages,
  preserveLocalDraftImage
} from "../lib/cloudSnapshot";
import { preserveLocalMedicationImages } from "../lib/medicationImages";
import {
  mergeDiscomfortRecords,
  normalizeDiscomfortRecords
} from "../lib/discomfort";
import {
  mergeMedicationChanges,
  normalizeMedicationChanges
} from "../lib/medicationChanges";
import {
  mergeFamilyReplies,
  normalizeFamilyReplies
} from "../lib/familyCare";
import {
  collectTrackableRiskChecks,
  isTrackableRiskCheck
} from "../lib/riskTracking";
import {
  createDefaultConversationGroups,
  DEFAULT_CONVERSATION_GROUP_ID,
  effectiveConversationGroupId,
  latestConversationForGroup,
  limitRecentConversations,
  MAX_RECENT_CONVERSATIONS,
  mergeConversationGroups,
  normalizeConversationGroups,
  normalizeConversations,
  normalizeConversationTopicState,
  resolveConversationGroupId,
  sortConversationGroup,
  UNGROUPED_CONVERSATION_GROUP_ID
} from "../lib/conversationGroups";
import {
  captureWorkspace,
  createBlankWorkspace,
  getHouseholdCode,
  getLinkedFamilyCodes,
  normalizeFamilyCode,
  saveActiveWorkspace,
  workspaceFromCloud,
  workspaceKey,
  workspacePatch
} from "../lib/workspaces";
import type {
  AccountWorkspace,
  AppPreferences,
  AppState,
  AuditEvent,
  ChatMessage,
  CloudSnapshot,
  Conversation,
  ConversationGroup,
  ConversationTopicState,
  ConsentSettings,
  DoseEvent,
  DoseStatus,
  DiscomfortRecord,
  ElderProfile,
  EmergencyContact,
  FamilyAlert,
  FamilyReply,
  FamilyRiskReview,
  IntakeDraft,
  LocalAccount,
  Medication,
  MedicationChange,
  MissedDoseReason,
  RiskCheck,
  UserRole
} from "../types";

const STORAGE_NAME = "zhiyao-youfang-anxin-app-state";
const legacyDefaultMedicationSource =
  "\u6f14\u793a\u5904\u65b9\uff08\u5df2\u786e\u8ba4\uff09";

function auditEvent(
  type: AuditEvent["type"],
  summary: string,
  metadata?: AuditEvent["metadata"]
): AuditEvent {
  return {
    id: createId("audit"),
    type,
    summary,
    createdAt: nowIso(),
    metadata
  };
}

function transferTodayDoseEventsAfterScheduleEdit(
  doseEvents: DoseEvent[],
  medicationId: string,
  previousTimes: string[],
  nextTimes: string[],
  timeZone: string,
  now: Date
): DoseEvent[] {
  const oldTimes = [...previousTimes].sort();
  const newTimes = [...nextTimes].sort();
  if (
    oldTimes.length === newTimes.length &&
    oldTimes.every(
      (time, index) => time === newTimes[index]
    )
  ) {
    return doseEvents;
  }
  const dayKey = dateKey(now, timeZone);
  const retainedStatuses = new Set<DoseStatus>([
    "taken",
    "skipped",
    "unsure"
  ]);
  const replacedIds = new Set<string>();
  const replacements: DoseEvent[] = [];
  newTimes.forEach((nextTime, index) => {
    const previousTime = oldTimes[index];
    if (!previousTime) return;
    const previousId = `${dayKey}-${medicationId}-${previousTime}`;
    const nextId = `${dayKey}-${medicationId}-${nextTime}`;
    if (previousId === nextId) return;
    const previousEvent = doseEvents.find(
      (event) => event.id === previousId
    );
    if (
      !previousEvent ||
      !retainedStatuses.has(previousEvent.status)
    ) {
      return;
    }
    replacedIds.add(previousId);
    replacements.push({
      ...previousEvent,
      id: nextId,
      scheduledAt: scheduledDateTime(
        nextTime,
        now,
        timeZone
      ).toISOString(),
      note:
        previousEvent.note ||
        "更改用药时间后保留今日记录"
    });
  });
  if (!replacements.length) return doseEvents;
  const replacementIds = new Set(
    replacements.map((event) => event.id)
  );
  return [
    ...replacements,
    ...doseEvents.filter(
      (event) =>
        !replacedIds.has(event.id) &&
        !replacementIds.has(event.id)
    )
  ].slice(0, 500);
}

function createConversationRecord(
  title = "新对话",
  groupId = DEFAULT_CONVERSATION_GROUP_ID
): Conversation {
  const createdAt = nowIso();
  return {
    id: createId("conversation"),
    title,
    createdAt,
    updatedAt: createdAt,
    messages: [],
    groupId
  };
}

function titleFromQuestion(content: string): string {
  const clean = content
    .replace(/^(请问|请帮我|帮我|想问一下|我想问|我想知道)[，,\s]*/u, "")
    .replace(/\s+/g, " ")
    .trim();
  return clean.length > 20 ? `${clean.slice(0, 20)}…` : clean || "新的用药咨询";
}

function pruneHandledAlerts(alerts: FamilyAlert[]): FamilyAlert[] {
  const cutoff = Date.now() - 15 * 24 * 60 * 60 * 1000;
  return alerts.filter(
    (alert) =>
      !alert.handledAt || new Date(alert.handledAt).getTime() >= cutoff
  );
}

function actorName(state: AppState): string {
  return (
    state.accounts.find((account) => account.id === state.sessionAccountId)
      ?.displayName ||
    state.profile.name ||
    "老人"
  );
}

function normalizeAccount(account: LocalAccount): LocalAccount {
  return {
    ...account,
    householdCode: getHouseholdCode(account),
    linkedFamilyCodes: getLinkedFamilyCodes(account)
  };
}

function roleName(role: UserRole): string {
  return role === "elder"
    ? "老人端"
    : role === "family"
      ? "家属端"
      : "后台管理端";
}

function nextPreferenceTimestamp(previous?: string): string {
  const now = Date.now();
  const previousTime = previous ? Date.parse(previous) : Number.NaN;
  return new Date(
    Number.isFinite(previousTime)
      ? Math.max(now, previousTime + 1)
      : now
  ).toISOString();
}

function removeAccountWorkspaces(
  workspaces: Record<string, AccountWorkspace>,
  accountIds: Iterable<string>
): Record<string, AccountWorkspace> {
  const removed = new Set(accountIds);
  return Object.fromEntries(
    Object.entries(workspaces).filter(
      ([key]) => !removed.has(key.split("::")[0] || "")
    )
  );
}

function accountFromServer(
  serverAccount: ServerAccount,
  existing?: LocalAccount,
  token?: string
): LocalAccount {
  return {
    id: existing?.id ?? `server-${serverAccount.id}`,
    username: serverAccount.username,
    displayName: serverAccount.displayName,
    role: serverAccount.role,
    householdCode:
      serverAccount.householdCode || serverAccount.familyCode,
    familyCode: serverAccount.familyCode,
    linkedFamilyCodes: serverAccount.linkedFamilyCodes,
    serverAccountId: serverAccount.id,
    sessionToken: token ?? existing?.sessionToken,
    passwordHash: existing?.passwordHash ?? "",
    passwordSalt: existing?.passwordSalt ?? "",
    createdAt: serverAccount.createdAt
  };
}

function mergeServerAccounts(
  localAccounts: LocalAccount[],
  serverAccounts: ServerAccount[],
  activeServerAccountId: string,
  token: string
): LocalAccount[] {
  const serverIds = new Set(serverAccounts.map((account) => account.id));
  const merged = localAccounts
    .map(normalizeAccount)
    .filter(
      (account) =>
        !account.serverAccountId ||
        serverIds.has(account.serverAccountId)
    );
  for (const serverAccount of serverAccounts) {
    const index = merged.findIndex(
      (account) =>
        account.serverAccountId === serverAccount.id ||
        account.username === serverAccount.username
    );
    const existing = index >= 0 ? merged[index] : undefined;
    const next = accountFromServer(
      serverAccount,
      existing,
      serverAccount.id === activeServerAccountId ? token : undefined
    );
    if (index >= 0) merged[index] = next;
    else merged.push(next);
  }
  return merged;
}

function activeLocalAccount(
  accounts: LocalAccount[],
  accountId: string
): LocalAccount | undefined {
  return accounts.find((account) => account.id === accountId);
}

const indexedDbStorage: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: async (name, value) => {
    await set(name, value);
  },
  removeItem: async (name) => {
    await del(name);
  }
};

interface AppActions {
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  syncServerAccounts: (
    serverAccounts: ServerAccount[],
    token: string
  ) => void;
  registerAccount: (input: {
    username: string;
    password: string;
    displayName: string;
    role: UserRole;
    familyCode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  createLinkedAccount: (input: {
    username: string;
    password: string;
    displayName: string;
    role: UserRole;
    familyCode?: string;
  }) => Promise<{ ok: boolean; error?: string; accountId?: string }>;
  loginAccount: (
    username: string,
    password: string,
    role: UserRole
  ) => Promise<{ ok: boolean; error?: string }>;
  prepareAssistantLogin: (input: {
    displayName: string;
    role?: UserRole;
    familyCode?: string;
  }) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    ticket?: string;
    account?: ServerAccount;
    passwordMasked?: string;
  }>;
  completeAssistantLogin: (
    ticket: string
  ) => Promise<{ ok: boolean; error?: string }>;
  resetAccountPassword: (input: {
    username: string;
    displayName: string;
    newPassword: string;
    role: UserRole;
  }) => Promise<{ ok: boolean; error?: string }>;
  switchAccount: (
    accountId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  verifyAccountPassword: (
    accountId: string,
    password: string
  ) => Promise<boolean>;
  deleteLinkedAccount: (
    accountId: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  activateFamilyCode: (
    familyCode: string
  ) => { ok: boolean; error?: string };
  logoutAccount: () => void;
  verifyCurrentPassword: (password: string) => Promise<boolean>;
  cancelCurrentAccount: () => void;
  clearFamilyAccountData: (familyCode: string) => void;
  setRole: (role: UserRole) => void;
  setFamilyCode: (familyCode: string) => void;
  setAutomaticSpeechEnabled: (enabled: boolean) => void;
  updateProfile: (profile: Partial<ElderProfile>) => void;
  updateConsent: (consent: Partial<ConsentSettings>) => void;
  updatePreferences: (preferences: Partial<AppPreferences>) => void;
  updateEmergencyContacts: (contacts: EmergencyContact[]) => void;
  mergeFamilyEmergencyContacts: (contacts: EmergencyContact[]) => void;
  addFamilyAlert: (alert: FamilyAlert) => void;
  addDiscomfortRecord: (record: DiscomfortRecord) => void;
  addFamilyReply: (reply: FamilyReply) => void;
  markFamilyRepliesRead: (ids?: string[]) => void;
  markFamilyAlertHandled: (id: string) => void;
  saveIntakeDraft: (draft: IntakeDraft) => void;
  clearIntakeDraft: () => void;
  addMedication: (medication: Medication, riskCheck: RiskCheck) => void;
  updateMedication: (id: string, patch: Partial<Medication>) => void;
  deleteMedication: (id: string) => void;
  addRiskCheck: (riskCheck: RiskCheck) => void;
  markRiskReviewed: (riskCheckId: string, review: FamilyRiskReview) => void;
  updateDose: (
    medicationId: string,
    scheduledAt: string,
    status: DoseStatus,
    doseId: string,
    details?: {
      reason?: MissedDoseReason;
      reasonNote?: string;
      snoozedUntil?: string;
      snoozeCount?: number;
    }
  ) => void;
  cancelDoseRecord: (
    medicationId: string,
    scheduledAt: string,
    doseId: string
  ) => void;
  addChatMessage: (message: ChatMessage, conversationId?: string) => void;
  replaceChatMessage: (
    id: string,
    message: ChatMessage,
    conversationId?: string
  ) => void;
  createConversation: (groupId?: string) => string;
  ensureConversationGroup: (groupId: string) => string;
  ensureGroupConversation: (groupId: string) => string;
  createConversationGroup: (name: string) => string;
  renameConversationGroup: (groupId: string, name: string) => void;
  moveConversationGroupOrder: (
    groupId: string,
    direction: -1 | 1
  ) => void;
  placeConversationGroup: (
    groupId: string,
    targetGroupId: string,
    placement: "before" | "after"
  ) => void;
  deleteConversationGroup: (
    groupId: string,
    destinationGroupId?: string | null
  ) => void;
  moveConversationToGroup: (
    conversationId: string,
    groupId: string
  ) => void;
  moveConversationPosition: (
    conversationId: string,
    direction: -1 | 1,
    groupId?: string
  ) => void;
  placeConversation: (
    conversationId: string,
    targetGroupId: string,
    targetConversationId?: string,
    placement?: "before" | "after"
  ) => void;
  renameConversation: (conversationId: string, title: string) => void;
  setActiveConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  deleteChatMessage: (messageId: string, conversationId?: string) => void;
  setConversationMedicineContext: (
    draft?: IntakeDraft,
    conversationId?: string
  ) => void;
  setConversationTopicState: (
    topicState: ConversationTopicState,
    conversationId?: string
  ) => void;
  addAuditEvent: (
    type: AuditEvent["type"],
    summary: string,
    metadata?: AuditEvent["metadata"]
  ) => void;
  markSynced: (revision?: number) => void;
  clearAllData: () => Promise<void>;
  exportSnapshot: () => string;
  getCloudSnapshot: () => CloudSnapshot;
  mergeFamilySummary: (
    snapshot: CloudSnapshot,
    options?: { preserveLocalElderData?: boolean }
  ) => void;
}

export type AppStore = AppState & AppActions;

const initial = createInitialState();

export const useAppStore = create<AppStore>()(
  persist(
    (setState, getState) => ({
      ...initial,
      hydrated: false,
      setHydrated: (hydrated) => setState({ hydrated }),
      syncServerAccounts: (serverAccounts, token) =>
        setState((state) => {
          const currentAccount = state.accounts.find(
            (account) => account.id === state.sessionAccountId
          );
          const accounts = mergeServerAccounts(
            state.accounts,
            serverAccounts,
            currentAccount?.serverAccountId || "",
            token
          );
          const updatedCurrent = accounts.find(
            (account) =>
              account.id === state.sessionAccountId
          );
          if (!currentAccount || !updatedCurrent) {
            return { accounts };
          }

          if (
            currentAccount.role === "family" &&
            updatedCurrent.role === "family"
          ) {
            const selectedCode = normalizeFamilyCode(
              state.familyCode
            );
            if (
              selectedCode &&
              getLinkedFamilyCodes(updatedCurrent).includes(
                selectedCode
              )
            ) {
              return {
                accounts: accounts.map((account) =>
                  account.id === updatedCurrent.id
                    ? {
                        ...account,
                        familyCode: selectedCode
                      }
                    : account
                )
              };
            }
            return { accounts };
          }

          if (
            currentAccount.role === "elder" &&
            updatedCurrent.familyCode !==
              currentAccount.familyCode
          ) {
            const targetKey = workspaceKey(
              updatedCurrent.id,
              updatedCurrent.familyCode
            );
            const targetWorkspace =
              state.workspaces[targetKey] ??
              createBlankWorkspace(
                updatedCurrent.familyCode,
                state.preferences
              );
            if (!targetWorkspace.profile.name) {
              targetWorkspace.profile = {
                ...targetWorkspace.profile,
                name: updatedCurrent.displayName
              };
            }
            return {
              accounts,
              ...workspacePatch(targetWorkspace),
              workspaces: {
                ...state.workspaces,
                [targetKey]: targetWorkspace
              }
            };
          }

          return { accounts };
        }),
      registerAccount: async ({
        username,
        password,
        displayName,
        role,
        familyCode
      }) => {
        const normalizedUsername = username.trim().toLowerCase();
        if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{3,24}$/u.test(normalizedUsername)) {
          return {
            ok: false,
            error: "账号需为 3 到 24 位中文、字母、数字或下划线"
          };
        }
        if (password.length < 6) {
          return { ok: false, error: "密码至少需要 6 位" };
        }
        const state = getState();
        if (
          state.accounts.some(
            (account) => account.username === normalizedUsername
          )
        ) {
          return { ok: false, error: "这个账号已经注册，请直接登录" };
        }
        const cleanFamilyCode =
          role === "admin"
            ? "ADMIN"
            : normalizeFamilyCode(familyCode || state.familyCode);
        if (role !== "admin" && cleanFamilyCode.length < 6) {
          return {
            ok: false,
            error:
              role === "elder"
                ? "请设置 6 到 8 位家庭连接码"
                : "请输入老人端提供的 6 到 8 位家庭连接码"
          };
        }
        let serverSession: AccountSessionResponse;
        try {
          serverSession = await registerServerAccount({
            username: normalizedUsername,
            password,
            displayName: displayName.trim() || normalizedUsername,
            role,
            familyCode: cleanFamilyCode
          });
        } catch (error) {
          return {
            ok: false,
            error:
              toChineseErrorMessage(
                error,
                "无法连接账号服务，请检查网络后重试。"
              )
          };
        }
        const passwordRecord = await createPasswordRecord(password);
        const encryptedPassword = await encryptPassword(password, normalizedUsername);
        const cleanDisplayName = displayName.trim() || normalizedUsername;
        const account: LocalAccount = {
          ...accountFromServer(
            serverSession.account,
            undefined,
            serverSession.token
          ),
          ...passwordRecord,
          encryptedPassword,
          displayName: cleanDisplayName
        };
        const latest = getState();
        const storedDataCode = normalizeFamilyCode(
          serverSession.account.familyCode ||
            cleanFamilyCode
        );
        const blankWorkspace = serverSession.snapshot
          ? workspaceFromCloud(
              serverSession.snapshot,
              serverSession.revision,
              latest.preferences
            )
          : createBlankWorkspace(
              storedDataCode,
              latest.preferences
            );
        if (role === "elder") {
          blankWorkspace.profile = {
            ...blankWorkspace.profile,
            name:
              blankWorkspace.profile.name ||
              cleanDisplayName,
            healthProfilePromptSeen: false
          };
        }
        const workspaces = {
          ...saveActiveWorkspace(latest),
          [workspaceKey(account.id, storedDataCode)]:
            blankWorkspace
        };
        const registrationAudit = auditEvent(
          "settings-updated",
          `注册并登录${
            role === "elder"
              ? "老人端"
              : role === "family"
                ? "家属端"
                : "后台管理端"
          }账号`
        );
        setState((current) => ({
          ...workspacePatch(blankWorkspace),
          accounts: mergeServerAccounts(
            current.accounts,
            serverSession.accounts,
            serverSession.account.id,
            serverSession.token
          ).map((item) =>
            item.id === account.id
              ? { ...item, ...passwordRecord, displayName: cleanDisplayName }
              : item
          ),
          workspaces,
          sessionAccountId: account.id,
          role,
          auditEvents: [
            registrationAudit,
            ...blankWorkspace.auditEvents
          ].slice(0, 100)
        }));
        return { ok: true };
      },
      createLinkedAccount: async ({
        username,
        password,
        displayName,
        role
      }) => {
        const normalizedUsername = username.trim().toLowerCase();
        if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{3,24}$/u.test(normalizedUsername)) {
          return {
            ok: false,
            error: "账号需为 3 到 24 位中文、字母、数字或下划线"
          };
        }
        if (password.length < 6) {
          return { ok: false, error: "密码至少需要 6 位" };
        }
        const state = getState();
        const currentAccount = state.accounts
          .map(normalizeAccount)
          .find((account) => account.id === state.sessionAccountId);
        if (!currentAccount) {
          return { ok: false, error: "请先登录当前账号" };
        }
        if (
          state.accounts.some(
            (account) => account.username === normalizedUsername
          )
        ) {
          return { ok: false, error: "这个账号已经注册，请换一个账号" };
        }
        if (role === "elder" && currentAccount.role !== "family") {
          return {
            ok: false,
            error: "只有家属账号可以新建老人档案"
          };
        }
        const targetHouseholdCode = getHouseholdCode(
          currentAccount
        );
        if (targetHouseholdCode.length < 6) {
          return {
            ok: false,
            error: "当前账号尚未绑定 6 到 8 位家庭连接码"
          };
        }
        if (!currentAccount.sessionToken) {
          return {
            ok: false,
            error: "账号会话已失效，请重新登录后再添加账号"
          };
        }
        let serverResult: {
          account: ServerAccount;
          accounts: ServerAccount[];
        };
        try {
          serverResult = await createServerLinkedAccount(
            currentAccount.sessionToken,
            {
              username: normalizedUsername,
              password,
              displayName: displayName.trim() || normalizedUsername,
              role,
              familyCode: targetHouseholdCode
            }
          );
        } catch (error) {
          return {
            ok: false,
            error:
              toChineseErrorMessage(
                error,
                "账号添加失败，请检查网络后重试。"
              )
          };
        }
        const passwordRecord = await createPasswordRecord(password);
        const encryptedPassword = await encryptPassword(password, normalizedUsername);
        const cleanDisplayName = displayName.trim() || normalizedUsername;
        const account = {
          ...accountFromServer(serverResult.account),
          ...passwordRecord,
          encryptedPassword,
          displayName: cleanDisplayName
        };
        let accounts = mergeServerAccounts(
          state.accounts,
          serverResult.accounts,
          currentAccount.serverAccountId || "",
          currentAccount.sessionToken
        );
        if (!accounts.some((item) => item.id === account.id)) {
          accounts = [...accounts, account];
        }
        let workspaces = state.workspaces;
        if (role === "elder") {
          const blankWorkspace = createBlankWorkspace(
            account.familyCode,
            state.preferences
          );
          blankWorkspace.profile = {
            ...blankWorkspace.profile,
            name: cleanDisplayName
          };
          workspaces = {
            ...workspaces,
            [workspaceKey(
              account.id,
              account.familyCode
            )]: blankWorkspace
          };
        }
        setState({
          accounts,
          workspaces,
          auditEvents: [
            auditEvent(
              "settings-updated",
              `新增${role === "elder" ? "老人档案" : "家属账号"}：${cleanDisplayName}`,
              {
                householdCode: targetHouseholdCode,
                familyCode: account.familyCode
              }
            ),
            ...state.auditEvents
          ].slice(0, 100)
        });
        return { ok: true, accountId: account.id };
      },
      loginAccount: async (username, password, requestedRole) => {
        const normalizedUsername = username.trim().toLowerCase();
        const state = getState();
        const localAccount = state.accounts.find(
          (item) =>
            item.username === normalizedUsername &&
            item.role === requestedRole
        );
        let localPasswordValid = false;
        if (
          localAccount?.passwordHash &&
          localAccount.passwordSalt
        ) {
          try {
            localPasswordValid = await verifyPassword(
              password,
              localAccount.passwordHash,
              localAccount.passwordSalt
            );
          } catch {
            // 浏览器环境受限时以真实后台登录结果为准。
            localPasswordValid = false;
          }
        }
        let serverSession: AccountSessionResponse | undefined;
        let serverError = "";

        try {
          serverSession = await loginServerAccount(
            normalizedUsername,
            password,
            requestedRole
          );
        } catch (error) {
          if (
            error instanceof AccountRequestError &&
            error.status === 401
          ) {
            return {
              ok: false,
              error: toChineseErrorMessage(
                error,
                "账号、密码或登录身份不匹配"
              )
            };
          }
          serverError = toChineseErrorMessage(
            error,
            "无法连接账号服务，请检查网络后重试。"
          );
        }

        if (
          !serverSession &&
          localAccount &&
          localPasswordValid &&
          localAccount.role === requestedRole
        ) {
          try {
            serverSession = await registerServerAccount({
              username: localAccount.username,
              password,
              displayName: localAccount.displayName,
              role: localAccount.role,
              familyCode: localAccount.familyCode
            });
          } catch {
            // Existing local accounts remain usable while the account service is
            // temporarily unavailable.
          }
        }

        if (serverSession) {
          const accounts = mergeServerAccounts(
            state.accounts,
            serverSession.accounts,
            serverSession.account.id,
            serverSession.token
          );
          const accountIdx = accounts.findIndex(
            (item) => item.serverAccountId === serverSession!.account.id
          );
          if (accountIdx < 0) return { ok: false, error: "账号数据不完整" };
          // 本地密码缓存只是离线辅助；即使浏览器限制本地加密能力，
          // 也不能影响已经成功的后台登录。
          const account = accounts[accountIdx];
          try {
            const currentPasswordRecord =
              await createPasswordRecord(password);
            const encryptedPassword = await encryptPassword(
              password,
              account.username
            );
            accounts[accountIdx] = {
              ...account,
              ...currentPasswordRecord,
              encryptedPassword
            };
          } catch {
            accounts[accountIdx] = account;
          }
          const activeAccount = accounts[accountIdx];
          const workspaces = saveActiveWorkspace(state);
          const targetKey = workspaceKey(
            activeAccount.id,
            activeAccount.familyCode
          );
          const existingWorkspace = workspaces[targetKey];
          const targetWorkspace =
            serverSession.snapshot
              ? workspaceFromCloud(
                  serverSession.snapshot,
                  serverSession.revision,
                  existingWorkspace?.preferences ?? state.preferences,
                  activeAccount.role === "elder"
                    ? existingWorkspace?.profile ??
                      (state.role === "elder"
                        ? state.profile
                        : undefined)
                    : undefined
                )
              : existingWorkspace ||
                createBlankWorkspace(
                  activeAccount.familyCode,
                  state.preferences
                );
          setState({
            ...workspacePatch(targetWorkspace),
            accounts,
            workspaces: {
              ...workspaces,
              [targetKey]: targetWorkspace
            },
            sessionAccountId: activeAccount.id,
            role: activeAccount.role,
            auditEvents: [
              auditEvent(
                "settings-updated",
                `登录${roleName(activeAccount.role)}账号`
              ),
              ...targetWorkspace.auditEvents
            ].slice(0, 100)
          });
          return { ok: true };
        }

        if (localAccount && localPasswordValid) {
          const workspaces = saveActiveWorkspace(state);
          const targetKey = workspaceKey(
            localAccount.id,
            localAccount.familyCode
          );
          const targetWorkspace =
            workspaces[targetKey] ??
            createBlankWorkspace(
              localAccount.familyCode,
              state.preferences
            );
          setState({
            ...workspacePatch(targetWorkspace),
            workspaces: {
              ...workspaces,
              [targetKey]: targetWorkspace
            },
            sessionAccountId: localAccount.id,
            role: localAccount.role,
            auditEvents: [
              auditEvent("settings-updated", "使用本地账号登录"),
              ...targetWorkspace.auditEvents
            ].slice(0, 100)
          });
          return { ok: true };
        }

        return {
          ok: false,
          error: serverError || "账号或密码不正确"
        };
      },
      prepareAssistantLogin: async (input) => {
        try {
          const prepared = await prepareServerAssistantLogin(
            input
          );
          return {
            ok: true,
            ticket: prepared.ticket,
            account: prepared.account,
            passwordMasked: prepared.passwordMasked
          };
        } catch (error) {
          return {
            ok: false,
            error: toChineseErrorMessage(
              error,
              "无法连接账号服务，请检查网络后重试。"
            ),
            code:
              error instanceof AccountRequestError
                ? error.code
                : undefined
          };
        }
      },
      completeAssistantLogin: async (ticket) => {
        let serverSession: AccountSessionResponse;
        try {
          serverSession =
            await completeServerAssistantLogin(ticket);
        } catch (error) {
          return {
            ok: false,
            error: toChineseErrorMessage(
              error,
              "自动登录没有完成，请重新确认特殊信息。"
            )
          };
        }
        const state = getState();
        const accounts = mergeServerAccounts(
          state.accounts,
          serverSession.accounts,
          serverSession.account.id,
          serverSession.token
        );
        const accountIdx = accounts.findIndex(
          (item) =>
            item.serverAccountId === serverSession.account.id
        );
        if (accountIdx < 0) {
          return { ok: false, error: "账号数据不完整" };
        }
        const account = accounts[accountIdx];
        const workspaces = saveActiveWorkspace(state);
        const targetKey = workspaceKey(
          account.id,
          account.familyCode
        );
        const existingWorkspace = workspaces[targetKey];
        const targetWorkspace = serverSession.snapshot
          ? workspaceFromCloud(
              serverSession.snapshot,
              serverSession.revision,
              existingWorkspace?.preferences ?? state.preferences,
              account.role === "elder"
                ? existingWorkspace?.profile
                : undefined
            )
          : existingWorkspace ||
            createBlankWorkspace(
              account.familyCode,
              state.preferences
            );
        setState({
          ...workspacePatch(targetWorkspace),
          accounts,
          workspaces: {
            ...workspaces,
            [targetKey]: targetWorkspace
          },
          sessionAccountId: account.id,
          role: account.role,
          auditEvents: [
            auditEvent(
              "settings-updated",
              `小智按已确认特殊信息自动登录${roleName(account.role)}账号`
            ),
            ...targetWorkspace.auditEvents
          ].slice(0, 100)
        });
        return { ok: true };
      },
      resetAccountPassword: async ({
        username,
        displayName,
        newPassword,
        role
      }) => {
        try {
          const result = await resetServerAccountPassword({
            username,
            displayName,
            newPassword,
            role
          });
          const normalizedUsername =
            result.username.trim().toLowerCase();
          const state = getState();
          const target = state.accounts.find(
            (item) =>
              item.username.trim().toLowerCase() ===
              normalizedUsername
          );
          if (target) {
            const passwordRecord =
              await createPasswordRecord(newPassword);
            const encryptedPassword = await encryptPassword(
              newPassword,
              target.username
            );
            setState((current) => ({
              accounts: current.accounts.map((item) =>
                item.id === target.id
                  ? {
                      ...item,
                      ...passwordRecord,
                      encryptedPassword
                    }
                  : item
              )
            }));
          }
          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            error: toChineseErrorMessage(
              error,
              "密码重置没有完成，请稍后重试。"
            )
          };
        }
      },
      switchAccount: async (accountId) => {
        const state = getState();
        const selectedAccount = state.accounts
          .map(normalizeAccount)
          .find((item) => item.id === accountId);
        if (!selectedAccount) return { ok: false, error: "账号不存在" };
        const currentAccount = activeLocalAccount(
          state.accounts.map(normalizeAccount),
          state.sessionAccountId || ""
        );
        if (!currentAccount) {
          return { ok: false, error: "请先登录当前账号" };
        }
        if (
          currentAccount.role === "admin" ||
          selectedAccount.role === "admin"
        ) {
          return {
            ok: false,
            error: "后台管理员账号需要单独登录，不能通过切换账号进入。"
          };
        }
        if (selectedAccount.id !== currentAccount.id) {
          return {
            ok: false,
            error:
              "不能直接切换到其他账号，请先退出当前账号再登录。"
          };
        }
        let serverSession: AccountSessionResponse | undefined;
        if (currentAccount?.sessionToken) {
          try {
            serverSession = await switchServerAccount(
              currentAccount.sessionToken,
              {
                accountId: selectedAccount.serverAccountId,
                username: selectedAccount.username
              }
            );
          } catch (error) {
            if (error instanceof AccountRequestError) {
              return {
                ok: false,
                error: toChineseErrorMessage(
                  error,
                  "切换账号没有完成，请稍后重试。"
                )
              };
            }
            // Local switching remains available as a temporary offline fallback.
          }
        }
        let accounts = state.accounts.map(normalizeAccount);
        let account = selectedAccount;
        if (serverSession) {
          accounts = mergeServerAccounts(
            accounts,
            serverSession.accounts,
            serverSession.account.id,
            serverSession.token
          );
          account =
            accounts.find(
              (item) => item.serverAccountId === serverSession!.account.id
            ) || selectedAccount;
        }
        const workspaces = saveActiveWorkspace(state);
        const targetKey = workspaceKey(account.id, account.familyCode);
        const existingWorkspace = workspaces[targetKey];
        const targetWorkspace =
          serverSession?.snapshot
            ? workspaceFromCloud(
                serverSession.snapshot,
                serverSession.revision,
                existingWorkspace?.preferences ?? state.preferences,
                account.role === "elder"
                  ? existingWorkspace?.profile ??
                    (state.role === "elder"
                      ? state.profile
                      : undefined)
                  : undefined
              )
            : existingWorkspace ||
              createBlankWorkspace(
                account.familyCode,
                state.preferences
              );
        setState({
          ...workspacePatch(targetWorkspace),
          accounts,
          workspaces: {
            ...workspaces,
            [targetKey]: targetWorkspace
          },
          sessionAccountId: account.id,
          role: account.role,
          auditEvents: [
            auditEvent(
              "settings-updated",
              `切换为${account.displayName}的${roleName(account.role)}`
            ),
            ...targetWorkspace.auditEvents
          ].slice(0, 100)
        });
        return { ok: true };
      },
      verifyAccountPassword: async (accountId, password) => {
        const state = getState();
        const account = state.accounts.find(
          (item) => item.id === accountId
        );
        if (
          !account ||
          account.id !== state.sessionAccountId
        ) {
          return false;
        }
        // 优先用本地 hash 验证
        const localValid =
          Boolean(account.passwordHash) &&
          (await verifyPassword(
            password,
            account.passwordHash,
            account.passwordSalt
          ));
        if (localValid) return true;
        // 本地没有 hash 或验证失败，若有服务端账号则直接请求服务端验证
        if (!account.serverAccountId) return false;
        return verifyServerAccountPassword({
          token: account.sessionToken || "",
          accountId: account.serverAccountId,
          password
        });
      },
      deleteLinkedAccount: async (accountId, password) => {
        const state = getState();
        const targetAccount = state.accounts
          .map(normalizeAccount)
          .find((account) => account.id === accountId);
        if (!targetAccount) {
          return { ok: false, error: "找不到这个账号" };
        }
        if (targetAccount.id !== state.sessionAccountId) {
          return {
            ok: false,
            error: "只能删除当前登录账号，不能删除其他家庭账号。"
          };
        }
        // 服务端账号：尽力调后端删除，失败不阻断（密码已由上层 verifyAccountPassword 验证）
        if (targetAccount.serverAccountId) {
          try {
            await deleteServerAccount({
              token: targetAccount.sessionToken || "",
              accountId: targetAccount.serverAccountId,
              password
            });
          } catch (error) {
            return {
              ok: false,
              error: toChineseErrorMessage(
                error,
                "账号删除没有完成，请检查连接后重试。"
              )
            };
          }
        } else {
          // 纯本地账号：本地 hash 验证
          const valid = await verifyPassword(
            password,
            targetAccount.passwordHash,
            targetAccount.passwordSalt
          );
          if (!valid) {
            return { ok: false, error: "密码不正确，账号尚未删除" };
          }
        }

        const latest = getState();
        let accounts = latest.accounts
          .map(normalizeAccount)
          .filter((account) => account.id !== targetAccount.id);
        let workspaces = removeAccountWorkspaces(latest.workspaces, [
          targetAccount.id
        ]);

        if (targetAccount.role === "elder") {
          const deletedFamilyCode = targetAccount.familyCode;
          accounts = accounts.map((account) => {
            if (account.role !== "family") return account;
            const remainingCodes = getLinkedFamilyCodes(account).filter(
              (code) => code !== deletedFamilyCode
            );
            if (!remainingCodes.length) {
              return {
                ...account,
                linkedFamilyCodes: []
              };
            }
            return normalizeAccount({
              ...account,
              familyCode:
                account.familyCode === deletedFamilyCode
                  ? remainingCodes[0]
                  : account.familyCode,
              linkedFamilyCodes: remainingCodes
            });
          });
          workspaces = Object.fromEntries(
            Object.entries(workspaces).filter(
              ([key]) => !key.endsWith(`::${deletedFamilyCode}`)
            )
          );
        }

        const wasCurrent = latest.sessionAccountId === targetAccount.id;
        setState({
          accounts,
          workspaces,
          sessionAccountId: wasCurrent
            ? undefined
            : latest.sessionAccountId,
          auditEvents: [
            auditEvent(
              "data-deleted",
              `删除${targetAccount.role === "elder" ? "老人" : "家属"}账号：${targetAccount.displayName}`,
              { familyCode: targetAccount.familyCode }
            ),
            ...latest.auditEvents
          ].slice(0, 100)
        });
        return { ok: true };
      },
      activateFamilyCode: (familyCode) => {
        const clean = normalizeFamilyCode(familyCode);
        const state = getState();
        const account = state.accounts
          .map(normalizeAccount)
          .find((item) => item.id === state.sessionAccountId);
        if (!account || account.role !== "family") {
          return { ok: false, error: "只有家属账号可以切换老人档案" };
        }
        if (!getLinkedFamilyCodes(account).includes(clean)) {
          return { ok: false, error: "当前账号没有关联这个家庭连接码" };
        }
        const workspaces = saveActiveWorkspace(state);
        const targetKey = workspaceKey(account.id, clean);
        const targetWorkspace =
          workspaces[targetKey] ??
          createBlankWorkspace(clean, state.preferences);
        setState({
          ...workspacePatch(targetWorkspace),
          accounts: state.accounts.map((item) =>
            normalizeAccount(
              item.id === account.id ? { ...item, familyCode: clean } : item
            )
          ),
          workspaces: {
            ...workspaces,
            [targetKey]: targetWorkspace
          },
          sessionAccountId: account.id,
          role: "family",
          auditEvents: [
            auditEvent("settings-updated", `切换正在查看的老人档案：${clean}`),
            ...targetWorkspace.auditEvents
          ].slice(0, 100)
        });
        if (account.sessionToken) {
          void selectServerFamilyElder(
            account.sessionToken,
            clean
          ).catch(() => undefined);
        }
        return { ok: true };
      },
      logoutAccount: () => {
        const state = getState();
        const account = activeLocalAccount(
          state.accounts,
          state.sessionAccountId || ""
        );
        if (account?.sessionToken) {
          void logoutServerAccount(account.sessionToken).catch(() => undefined);
        }
        setState((current) => ({
          workspaces: saveActiveWorkspace(current),
          sessionAccountId: undefined,
          auditEvents: [
            auditEvent("settings-updated", "退出当前账号，数据已保留"),
            ...current.auditEvents
          ].slice(0, 100)
        }));
      },
      verifyCurrentPassword: async (password) => {
        const state = getState();
        const account = state.accounts.find(
          (item) => item.id === state.sessionAccountId
        );
        if (!account) return false;
        return state.verifyAccountPassword(account.id, password);
      },
      cancelCurrentAccount: () =>
        setState((state) => {
          const account = state.accounts.find(
            (item) => item.id === state.sessionAccountId
          );
          if (!account) return state;
          const accounts = state.accounts.filter(
            (item) => item.id !== account.id
          );
          const workspaces = removeAccountWorkspaces(state.workspaces, [
            account.id
          ]);
          if (account.role === "family") {
            return {
              accounts,
              workspaces,
              sessionAccountId: undefined,
              auditEvents: [
                auditEvent("data-deleted", "注销家属账号，老人档案继续保留"),
                ...state.auditEvents
              ].slice(0, 100)
            };
          }
          return {
            ...createInitialState({ role: "elder" }),
            accounts,
            workspaces,
            sessionAccountId: undefined,
            hydrated: true,
            auditEvents: [
              auditEvent(
                "data-deleted",
                "注销老人账号并删除老人健康数据，家属账号保留"
              )
            ]
          };
        }),
      clearFamilyAccountData: (familyCode) =>
        setState((state) => {
          const account = state.accounts.find(
            (item) => item.id === state.sessionAccountId
          );
          const cleanFamilyCode = normalizeFamilyCode(familyCode);
          const removedAccounts = state.accounts.filter((item) =>
            getLinkedFamilyCodes(item).includes(cleanFamilyCode)
          );
          const accounts = state.accounts.filter(
            (item) => !getLinkedFamilyCodes(item).includes(cleanFamilyCode)
          );
          return {
            ...createInitialState({ role: "elder" }),
            accounts,
            workspaces: removeAccountWorkspaces(
              state.workspaces,
              removedAccounts.map((item) => item.id)
            ),
            sessionAccountId: undefined,
            hydrated: true,
            auditEvents: [
              auditEvent(
                "data-deleted",
                `注销账号并删除家庭 ${cleanFamilyCode}`,
                { account: account?.username || "family" }
              )
            ]
          };
        }),
      setRole: (role) =>
        setState((state) => {
          const account = state.accounts.find(
            (item) => item.id === state.sessionAccountId
          );
          if (!account || account.role !== role) return state;
          return {
            role,
            auditEvents: [
              auditEvent(
                "settings-updated",
                `恢复${roleName(role)}登录身份`
              ),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      setFamilyCode: (familyCode) =>
        setState((state) => {
          const clean = normalizeFamilyCode(familyCode);
          const account = state.accounts
            .map(normalizeAccount)
            .find((item) => item.id === state.sessionAccountId);
          if (
            !account ||
            !clean ||
            !getLinkedFamilyCodes(account).includes(clean)
          ) {
            return state;
          }
          const workspaces = saveActiveWorkspace(state);
          const targetKey = workspaceKey(account.id, clean);
          const targetWorkspace =
            workspaces[targetKey] ??
            createBlankWorkspace(clean, state.preferences);
          return {
            ...workspacePatch(targetWorkspace),
            accounts: state.accounts.map((item) =>
              item.id === account.id
                ? normalizeAccount({
                    ...item,
                    familyCode: clean,
                    linkedFamilyCodes: Array.from(
                      new Set([
                        ...getLinkedFamilyCodes(account),
                        clean
                      ])
                    )
                  })
                : normalizeAccount(item)
            ),
            workspaces: {
              ...workspaces,
              [targetKey]: targetWorkspace
            }
          };
        }),
      setAutomaticSpeechEnabled: (enabled) =>
        setState((state) => {
          const updatedAt = nextPreferenceTimestamp(
            state.preferences.speechUpdatedAt
          );
          return {
            profile: {
              ...state.profile,
              voiceEnabled: enabled
            },
            preferences: {
              ...state.preferences,
              soundEnabled: enabled,
              speechUpdatedAt: updatedAt
            },
            lastLocalSaveAt: updatedAt
          };
        }),
      updateProfile: (profile) =>
        setState((state) => {
          const onlyTimeZone =
            Object.keys(profile).length > 0 &&
            Object.keys(profile).every((key) => key === "timeZone");
          const updatedAt = onlyTimeZone ? undefined : nowIso();
          return {
            profile: {
              ...state.profile,
              ...profile,
              ...(updatedAt ? { updatedAt } : {})
            },
            ...(updatedAt ? { lastLocalSaveAt: updatedAt } : {})
          };
        }),
      updateConsent: (consent) =>
        setState((state) => ({
          consent: { ...state.consent, ...consent },
          auditEvents: [
            auditEvent("settings-updated", "更新家属共享范围"),
            ...state.auditEvents
          ].slice(0, 100)
        })),
      updatePreferences: (preferences) =>
        setState((state) => {
          const updatesSpeech =
            updateTouchesSharedSpeech(preferences);
          const updatedAt = updatesSpeech
            ? nextPreferenceTimestamp(
                state.preferences.speechUpdatedAt
              )
            : state.preferences.speechUpdatedAt;
          return {
            preferences: sanitizeVoicePreferences({
              ...state.preferences,
              ...preferences,
              speechUpdatedAt: updatedAt
            }),
            ...(updatesSpeech && updatedAt
              ? { lastLocalSaveAt: updatedAt }
              : {})
          };
        }),
      updateEmergencyContacts: (emergencyContacts) =>
        setState((state) => ({
          emergencyContacts,
          auditEvents: [
            auditEvent("settings-updated", "更新紧急联系人"),
            ...state.auditEvents
          ].slice(0, 100)
        })),
      mergeFamilyEmergencyContacts: (emergencyContacts) =>
        setState((state) => {
          if (
            JSON.stringify(state.emergencyContacts) ===
            JSON.stringify(emergencyContacts)
          ) {
            return {};
          }
          return {
            emergencyContacts,
            lastSyncedAt: nowIso()
          };
        }),
      addFamilyAlert: (alert) =>
        setState((state) => ({
          familyAlerts: pruneHandledAlerts([
            alert,
            ...state.familyAlerts.filter((item) => item.id !== alert.id)
          ]).slice(0, 100),
          lastLocalSaveAt: nowIso()
        })),
      addDiscomfortRecord: (record) =>
        setState((state) => ({
          discomfortRecords: [
            record,
            ...(state.discomfortRecords ?? []).filter(
              (item) => item.id !== record.id
            )
          ].slice(0, 100),
          lastLocalSaveAt: nowIso()
        })),
      addFamilyReply: (reply) =>
        setState((state) => ({
          familyReplies: mergeFamilyReplies(
            state.familyReplies ?? [],
            [reply]
          ),
          lastLocalSaveAt: nowIso()
        })),
      markFamilyRepliesRead: (ids) =>
        setState((state) => {
          const selected = ids ? new Set(ids) : null;
          const readAt = nowIso();
          return {
            familyReplies: (state.familyReplies ?? []).map((reply) =>
              !reply.readAt && (!selected || selected.has(reply.id))
                ? { ...reply, readAt }
                : reply
            )
          };
        }),
      markFamilyAlertHandled: (id) =>
        setState((state) => {
          const account = state.accounts.find(
            (item) => item.id === state.sessionAccountId
          );
          return {
            familyAlerts: state.familyAlerts.map((alert) =>
              alert.id === id
                ? {
                    ...alert,
                    handledAt: nowIso(),
                    handledBy: account?.displayName || "家属"
                  }
                : alert
            )
          };
        }),
      saveIntakeDraft: (intakeDraft) =>
        setState({
          intakeDraft,
          lastLocalSaveAt: nowIso()
        }),
      clearIntakeDraft: () => setState({ intakeDraft: undefined }),
      addMedication: (medication, riskCheck) =>
        setState((state) => {
          const createdAt = nowIso();
          const change: MedicationChange = {
            id: createId("med-change"),
            medicationId: medication.id,
            medicationName: medication.name,
            action: "added",
            changedBy: actorName(state),
            createdAt
          };
          return {
            medications: [medication, ...state.medications],
            riskChecks: [riskCheck, ...state.riskChecks].slice(0, 100),
            medicationChanges: [
              change,
              ...(state.medicationChanges ?? [])
            ].slice(0, 100),
            intakeDraft: undefined,
            lastLocalSaveAt: createdAt,
            auditEvents: [
              auditEvent(
                "medication-added",
                `新增药物并完成风险核查：${medication.name}`,
                { riskLevel: riskCheck.level }
              ),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      updateMedication: (id, patch) =>
        setState((state) => {
          const updatedAt = nowIso();
          const previous = state.medications.find(
            (item) => item.id === id
          );
          const updatesStock =
            "remainingDoses" in patch ||
            "refillReminderDays" in patch;
          const scheduleChanged = Boolean(
            previous &&
              ("times" in patch ||
                "frequency" in patch ||
                (patch.reminderEnabled === true &&
                  previous.reminderEnabled === false))
          );
          const nextTimes =
            patch.times ?? previous?.times ?? [];
          const doseEvents =
            previous && scheduleChanged
              ? transferTodayDoseEventsAfterScheduleEdit(
                  state.doseEvents,
                  previous.id,
                  previous.times,
                  nextTimes,
                  state.profile.timeZone,
                  new Date(updatedAt)
                )
              : state.doseEvents;
          const changedFields = previous
            ? Object.keys(patch).filter(
                (key) =>
                  JSON.stringify(
                    (previous as unknown as Record<string, unknown>)[
                      key
                    ]
                  ) !==
                  JSON.stringify(
                    (patch as Record<string, unknown>)[key]
                  )
              )
            : [];
          const change: MedicationChange | undefined =
            previous && changedFields.length
              ? {
                  id: createId("med-change"),
                  medicationId: previous.id,
                  medicationName:
                    patch.name || previous.name,
                  action:
                    patch.status === "stopped"
                      ? "stopped"
                      : "updated",
                  changedFields,
                  changedBy: actorName(state),
                  createdAt: updatedAt
                }
              : undefined;
          return {
            medications: state.medications.map((medication) =>
              medication.id === id
                ? {
                    ...medication,
                    ...patch,
                    ...(updatesStock ? { stockUpdatedAt: updatedAt } : {}),
                    ...(scheduleChanged
                      ? {
                          reminderScheduleUpdatedAt:
                            updatedAt
                        }
                      : {}),
                    updatedAt
                  }
                : medication
            ),
            doseEvents,
            medicationChanges: change
              ? [change, ...(state.medicationChanges ?? [])].slice(0, 100)
              : state.medicationChanges,
            auditEvents: [
              auditEvent(
                "medication-updated",
                `修改药物信息：${
                  state.medications.find((item) => item.id === id)?.name ?? id
                }`
              ),
              ...state.auditEvents
            ].slice(0, 100),
            lastLocalSaveAt: updatedAt
          };
        }),
      deleteMedication: (id) =>
        setState((state) => {
          const medication = state.medications.find((item) => item.id === id);
          return {
            medications: state.medications.filter((item) => item.id !== id),
            doseEvents: state.doseEvents.filter(
              (dose) => dose.medicationId !== id
            ),
            riskChecks: state.riskChecks.filter(
              (riskCheck) => !riskCheck.involvedMedicationIds.includes(id)
            ),
            medicationChanges: medication
              ? [
                  {
                    id: createId("med-change"),
                    medicationId: medication.id,
                    medicationName: medication.name,
                    action: "deleted" as const,
                    changedBy: actorName(state),
                    createdAt: nowIso()
                  },
                  ...(state.medicationChanges ?? [])
                ].slice(0, 100)
              : state.medicationChanges,
            auditEvents: [
              auditEvent(
                "medication-updated",
                `删除药物：${medication?.name ?? id}`
              ),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      addRiskCheck: (riskCheck) =>
        setState((state) => ({
          riskChecks: [riskCheck, ...state.riskChecks].slice(0, 100),
          auditEvents: [
            auditEvent(
              "risk-checked",
              `完成风险核查：${riskCheck.title}`,
              { riskLevel: riskCheck.level }
            ),
            ...state.auditEvents
          ].slice(0, 100)
        })),
      markRiskReviewed: (riskCheckId, review) =>
        setState((state) => ({
          riskChecks: state.riskChecks.map((riskCheck) =>
            riskCheck.id === riskCheckId
              ? { ...riskCheck, familyReview: review }
              : riskCheck
          ),
          lastLocalSaveAt: nowIso()
        })),
      updateDose: (
        medicationId,
        scheduledAt,
        status,
        doseId,
        details
      ) =>
        setState((state) => {
          const updatedAt = nowIso();
          const previous = state.doseEvents.find((item) => item.id === doseId);
          const wasTaken = previous?.status === "taken";
          const nowTaken = status === "taken";
          const stockDelta =
            nowTaken && !wasTaken ? -1 : !nowTaken && wasTaken ? 1 : 0;
          const event: DoseEvent = {
            id: doseId,
            medicationId,
            scheduledAt,
            status,
            updatedAt,
            ...(details?.reason ? { reason: details.reason } : {}),
            ...(details?.reasonNote
              ? { reasonNote: details.reasonNote.trim().slice(0, 500) }
              : {}),
            ...(details?.snoozedUntil
              ? {
                  snoozedUntil: details.snoozedUntil
                }
              : {}),
            ...(typeof details?.snoozeCount === "number"
              ? {
                  snoozeCount: Math.max(
                    0,
                    details.snoozeCount
                  )
                }
              : {})
          };
          return {
            doseEvents: [
              event,
              ...state.doseEvents.filter((item) => item.id !== doseId)
            ].slice(0, 500),
            medications:
              stockDelta === 0
                ? state.medications
                : state.medications.map((medication) =>
                    medication.id === medicationId &&
                    typeof medication.remainingDoses === "number"
                      ? {
                          ...medication,
                          remainingDoses: Math.max(
                            0,
                            medication.remainingDoses + stockDelta
                          ),
                          stockUpdatedAt: updatedAt
                        }
                      : medication
                  ),
            lastLocalSaveAt: updatedAt,
            auditEvents: [
              auditEvent(
                "dose-updated",
                `更新服药状态：${status}`,
                { medicationId, scheduledAt }
              ),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      cancelDoseRecord: (medicationId, scheduledAt, doseId) =>
        setState((state) => {
          const cancelledAt = nowIso();
          const previous = state.doseEvents.find((item) => item.id === doseId);
          const restoreStock = previous?.status === "taken";
          const cancellation: DoseEvent = {
            id: doseId,
            medicationId,
            scheduledAt,
            status: "pending",
            updatedAt: cancelledAt,
            note: "老人取消了服药确认，已恢复为尚未确认"
          };
          return {
            doseEvents: [
              cancellation,
              ...state.doseEvents.filter((item) => item.id !== doseId)
            ].slice(0, 500),
            medications: restoreStock
              ? state.medications.map((medication) =>
                  medication.id === medicationId &&
                  typeof medication.remainingDoses === "number"
                    ? {
                        ...medication,
                        remainingDoses: medication.remainingDoses + 1,
                        stockUpdatedAt: cancelledAt
                      }
                    : medication
                )
              : state.medications,
            lastLocalSaveAt: cancelledAt,
            auditEvents: [
              auditEvent(
                "dose-updated",
                "取消服药记录并恢复为尚未确认",
                { medicationId, scheduledAt }
              ),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      addChatMessage: (message, requestedConversationId) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const activeId =
            requestedConversationId ||
            state.activeConversationId ||
            state.conversations[0]?.id;
          const existing =
            state.conversations.find((item) => item.id === activeId) ??
            createConversationRecord(
              "新对话",
              conversationGroups.length
                ? resolveConversationGroupId(
                    DEFAULT_CONVERSATION_GROUP_ID,
                    conversationGroups
                  )
                : UNGROUPED_CONVERSATION_GROUP_ID
            );
          const existingGroupId =
            existing.groupId ===
            UNGROUPED_CONVERSATION_GROUP_ID
              ? UNGROUPED_CONVERSATION_GROUP_ID
              : effectiveConversationGroupId(
                  existing.groupId,
                  conversationGroups
                );
          const shouldRename =
            message.role === "user" &&
            (existing.title === "新对话" ||
              existing.title === "新的用药咨询" ||
              existing.messages.length === 0);
          const updated: Conversation = {
            ...existing,
            groupId: existingGroupId,
            title: shouldRename
              ? titleFromQuestion(
                  message.voiceTranscript || message.content
                )
              : existing.title,
            updatedAt: message.createdAt,
            messages: [...existing.messages, message].slice(-120),
            healthProfileSignature:
              message.role === "assistant" &&
              !message.pending
                ? healthProfileSignature(state.profile)
                : existing.healthProfileSignature
          };
          const conversations = limitRecentConversations([
            updated,
            ...state.conversations.filter((item) => item.id !== updated.id)
          ]);
          const activeConversationId = requestedConversationId
            ? conversations.some(
                (conversation) =>
                  conversation.id === state.activeConversationId
              )
              ? state.activeConversationId
              : updated.id
            : updated.id;
          return {
            conversationGroups,
            conversations,
            activeConversationId,
            lastLocalSaveAt: nowIso(),
            riskChecks:
              message.riskCheck &&
              isTrackableRiskCheck(message.riskCheck)
              ? [message.riskCheck, ...state.riskChecks].slice(0, 100)
              : state.riskChecks
          };
        }),
      replaceChatMessage: (id, message, requestedConversationId) =>
        setState((state) => {
          const targetId =
            requestedConversationId || state.activeConversationId;
          const updated = state.conversations
            .map((conversation) =>
              conversation.id === targetId
                ? {
                    ...conversation,
                    updatedAt: nowIso(),
                    healthProfileSignature:
                      message.role === "assistant" &&
                      !message.pending
                        ? healthProfileSignature(state.profile)
                        : conversation.healthProfileSignature,
                    messages: conversation.messages.map((item) =>
                      item.id === id ? message : item
                    )
                  }
                : conversation
            )
            .sort((left, right) => {
              if (left.id === targetId) return -1;
              if (right.id === targetId) return 1;
              return (
                (Date.parse(right.updatedAt) || 0) -
                (Date.parse(left.updatedAt) || 0)
              );
            });
          return {
            conversations: limitRecentConversations(updated),
            lastLocalSaveAt: nowIso(),
            riskChecks:
              message.riskCheck &&
              isTrackableRiskCheck(message.riskCheck)
                ? [message.riskCheck, ...state.riskChecks].slice(0, 100)
                : state.riskChecks
          };
        }),
      createConversation: (requestedGroupId) => {
        let createdId = "";
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const groupId =
            !requestedGroupId ||
            requestedGroupId ===
              UNGROUPED_CONVERSATION_GROUP_ID
              ? UNGROUPED_CONVERSATION_GROUP_ID
              : resolveConversationGroupId(
                  requestedGroupId,
                  conversationGroups
                ) || UNGROUPED_CONVERSATION_GROUP_ID;
          const conversation = createConversationRecord(
            "新对话",
            groupId
          );
          const groupPositions = state.conversations
            .filter(
              (item) =>
                item.groupId === groupId &&
                typeof item.position === "number"
            )
            .map((item) => item.position as number);
          if (groupPositions.length) {
            conversation.position = Math.min(...groupPositions) - 1;
          }
          createdId = conversation.id;
          const limited = limitRecentConversations([
            conversation,
            ...state.conversations
          ]);
          return {
            conversationGroups,
            conversations: limited.some(
              (item) => item.id === conversation.id
            )
              ? limited
              : [
                  conversation,
                  ...limited.slice(0, MAX_RECENT_CONVERSATIONS - 1)
                ],
            activeConversationId: conversation.id,
            lastLocalSaveAt: nowIso()
          };
        });
        return createdId;
      },
      ensureConversationGroup: (requestedGroupId) => {
        let targetId = "";
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          targetId = resolveConversationGroupId(
            requestedGroupId,
            conversationGroups
          );
          if (
            conversationGroups.some(
              (group) => group.id === requestedGroupId
            )
          ) {
            targetId = requestedGroupId;
            return { conversationGroups };
          }
          const defaults = createDefaultConversationGroups();
          const defaultGroup = defaults.find(
            (group) => group.id === requestedGroupId
          );
          if (!defaultGroup) return { conversationGroups };
          const defaultIndex = defaults.findIndex(
            (group) => group.id === requestedGroupId
          );
          const reordered = [...conversationGroups];
          reordered.splice(
            Math.min(defaultIndex, reordered.length),
            0,
            defaultGroup
          );
          targetId = defaultGroup.id;
          return {
            conversationGroups: reordered,
            lastLocalSaveAt: nowIso()
          };
        });
        return targetId;
      },
      ensureGroupConversation: (requestedGroupId) => {
        let targetId = "";
        setState((state) => {
          const normalizedGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const conversationGroups = normalizedGroups.length
            ? normalizedGroups
            : createDefaultConversationGroups().filter(
                (group) =>
                  group.id === DEFAULT_CONVERSATION_GROUP_ID
              );
          const groupId = resolveConversationGroupId(
            requestedGroupId,
            conversationGroups
          );
          const existing = latestConversationForGroup(
            state.conversations,
            groupId,
            conversationGroups
          );
          const target =
            existing ?? createConversationRecord("新对话", groupId);
          if (!existing) {
            const groupPositions = state.conversations
              .filter(
                (item) =>
                  item.groupId !==
                    UNGROUPED_CONVERSATION_GROUP_ID &&
                  effectiveConversationGroupId(
                    item.groupId,
                    conversationGroups
                  ) === groupId &&
                  typeof item.position === "number"
              )
              .map((item) => item.position as number);
            if (groupPositions.length) {
              target.position = Math.min(...groupPositions) - 1;
            }
          }
          targetId = target.id;
          const conversations = existing
            ? state.conversations
            : (() => {
                const limited = limitRecentConversations([
                  target,
                  ...state.conversations
                ]);
                return limited.some(
                  (item) => item.id === target.id
                )
                  ? limited
                  : [
                      target,
                      ...limited.slice(0, MAX_RECENT_CONVERSATIONS - 1)
                    ];
              })();
          return {
            conversationGroups,
            conversations,
            activeConversationId: target.id,
            lastLocalSaveAt: nowIso()
          };
        });
        return targetId;
      },
      createConversationGroup: (requestedName) => {
        let groupId = "";
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const name =
            String(requestedName || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 24) || "新建分组";
          const existing = conversationGroups.find(
            (group) => group.name === name
          );
          if (existing) {
            groupId = existing.id;
            return { conversationGroups };
          }
          const group: ConversationGroup = {
            id: createId("group"),
            name,
            system: false,
            createdAt: nowIso()
          };
          groupId = group.id;
          return {
            conversationGroups: [...conversationGroups, group],
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "新建问药对话分组", {
                group: name
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        });
        return groupId;
      },
      renameConversationGroup: (requestedGroupId, requestedName) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const name = String(requestedName || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 24);
          const group = conversationGroups.find(
            (item) => item.id === requestedGroupId
          );
          if (
            !group ||
            !name ||
            group.name === name ||
            conversationGroups.some(
              (item) =>
                item.id !== requestedGroupId && item.name === name
            )
          ) {
            return {};
          }
          return {
            conversationGroups: conversationGroups.map((item) =>
              item.id === requestedGroupId
                ? { ...item, name }
                : item
            ),
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "修改问药对话分组名称", {
                groupId: requestedGroupId,
                group: name
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      moveConversationGroupOrder: (requestedGroupId, direction) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const index = conversationGroups.findIndex(
            (group) => group.id === requestedGroupId
          );
          const nextIndex = index + direction;
          if (
            index < 0 ||
            nextIndex < 0 ||
            nextIndex >= conversationGroups.length
          ) {
            return {};
          }
          const reordered = [...conversationGroups];
          const [group] = reordered.splice(index, 1);
          reordered.splice(nextIndex, 0, group);
          return {
            conversationGroups: reordered,
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "调整问药对话分组顺序", {
                groupId: requestedGroupId,
                group: group.name
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      placeConversationGroup: (
        requestedGroupId,
        targetGroupId,
        placement
      ) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const group = conversationGroups.find(
            (item) => item.id === requestedGroupId
          );
          if (!group || requestedGroupId === targetGroupId) return {};
          const reordered = conversationGroups.filter(
            (item) => item.id !== requestedGroupId
          );
          const targetIndex = reordered.findIndex(
            (item) => item.id === targetGroupId
          );
          if (targetIndex < 0) return {};
          reordered.splice(
            targetIndex + (placement === "after" ? 1 : 0),
            0,
            group
          );
          if (
            reordered.every(
              (item, index) =>
                item.id === conversationGroups[index]?.id
            )
          ) {
            return {};
          }
          return {
            conversationGroups: reordered,
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "拖动调整问药对话分组顺序", {
                groupId: requestedGroupId,
                targetGroupId,
                placement
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      deleteConversationGroup: (
        requestedGroupId,
        requestedDestinationGroupId
      ) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const group = conversationGroups.find(
            (item) => item.id === requestedGroupId
          );
          if (!group) return {};
          const conversationGroupsNext = conversationGroups.filter(
            (item) => item.id !== group.id
          );
          const shouldDeleteConversations =
            requestedDestinationGroupId === null;
          const destinationGroupId =
            requestedDestinationGroupId ===
            UNGROUPED_CONVERSATION_GROUP_ID
              ? UNGROUPED_CONVERSATION_GROUP_ID
              : conversationGroupsNext.find(
                  (item) =>
                    item.id === requestedDestinationGroupId
                )?.id || UNGROUPED_CONVERSATION_GROUP_ID;
          const affectedIds = new Set(
            state.conversations
              .filter(
                (conversation) =>
                  effectiveConversationGroupId(
                    conversation.groupId,
                    conversationGroups
                  ) === group.id
              )
              .map((conversation) => conversation.id)
          );
          const conversations = limitRecentConversations(
            state.conversations
              .filter(
                (conversation) =>
                  !(
                    shouldDeleteConversations &&
                    affectedIds.has(conversation.id)
                  )
              )
              .map((conversation) =>
                affectedIds.has(conversation.id)
                  ? {
                      ...conversation,
                      groupId: destinationGroupId,
                      position: undefined
                    }
                  : conversation
              )
          );
          return {
            conversationGroups: conversationGroupsNext,
            conversations,
            lastLocalSaveAt: nowIso(),
            conversationDeletedAt: nowIso(),
            activeConversationId: affectedIds.has(
              state.activeConversationId
            )
              ? shouldDeleteConversations
                ? conversations[0]?.id || ""
                : state.activeConversationId
              : state.activeConversationId,
            auditEvents: [
              auditEvent("settings-updated", "删除问药对话分组", {
                group: group.name,
                destinationGroupId: shouldDeleteConversations
                  ? "__deleted_with_group__"
                  : destinationGroupId
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      moveConversationToGroup: (conversationId, requestedGroupId) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const groupId = resolveConversationGroupId(
            requestedGroupId,
            conversationGroups
          );
          const target = state.conversations.find(
            (conversation) => conversation.id === conversationId
          );
          if (!target) return {};
          const targetGroupPositions = state.conversations
            .filter(
              (conversation) =>
                conversation.id !== conversationId &&
                conversation.groupId !==
                  UNGROUPED_CONVERSATION_GROUP_ID &&
                effectiveConversationGroupId(
                  conversation.groupId,
                  conversationGroups
                ) === groupId &&
                typeof conversation.position === "number"
            )
            .map((conversation) => conversation.position as number);
          return {
            conversationGroups,
            conversations: limitRecentConversations(
              state.conversations.map((conversation) =>
                conversation.id === conversationId
                  ? {
                      ...conversation,
                      groupId,
                      position: targetGroupPositions.length
                        ? Math.min(...targetGroupPositions) - 1
                        : undefined
                    }
                  : conversation
              )
            ),
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "移动问药对话分组", {
                conversationId,
                groupId
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      moveConversationPosition: (
        conversationId,
        direction,
        requestedGroupId
      ) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const target = state.conversations.find(
            (conversation) => conversation.id === conversationId
          );
          if (!target) return {};
          const groupId = resolveConversationGroupId(
            requestedGroupId || target.groupId,
            conversationGroups
          );
          const groupConversations = sortConversationGroup(
            limitRecentConversations(
              state.conversations.filter(
                (conversation) =>
                  conversation.groupId !==
                    UNGROUPED_CONVERSATION_GROUP_ID &&
                  effectiveConversationGroupId(
                    conversation.groupId,
                    conversationGroups
                  ) === groupId
              )
            )
          );
          const index = groupConversations.findIndex(
            (conversation) => conversation.id === conversationId
          );
          const nextIndex = index + direction;
          if (
            index < 0 ||
            nextIndex < 0 ||
            nextIndex >= groupConversations.length
          ) {
            return {};
          }
          const reordered = [...groupConversations];
          const [moved] = reordered.splice(index, 1);
          reordered.splice(nextIndex, 0, moved);
          const positions = new Map(
            reordered.map((conversation, position) => [
              conversation.id,
              position
            ])
          );
          return {
            conversations: state.conversations.map((conversation) =>
              positions.has(conversation.id)
                ? {
                    ...conversation,
                    position: positions.get(conversation.id)
                  }
                : conversation
            ),
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "调整问药对话顺序", {
                conversationId,
                groupId,
                direction
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      placeConversation: (
        conversationId,
        requestedTargetGroupId,
        targetConversationId,
        placement = "before"
      ) =>
        setState((state) => {
          const conversationGroups = normalizeConversationGroups(
            state.conversationGroups
          );
          const source = state.conversations.find(
            (conversation) => conversation.id === conversationId
          );
          if (!source) return {};
          const sourceGroupId =
            effectiveConversationGroupId(
              source.groupId,
              conversationGroups
            );
          const targetGroupId =
            requestedTargetGroupId ===
              UNGROUPED_CONVERSATION_GROUP_ID ||
            !conversationGroups.some(
              (group) =>
                group.id === requestedTargetGroupId
            )
              ? UNGROUPED_CONVERSATION_GROUP_ID
              : requestedTargetGroupId;
          const conversationsForGroup = (
            groupId: string,
            excludeId?: string
          ) =>
            sortConversationGroup(
              limitRecentConversations(
                state.conversations.filter(
                  (conversation) =>
                    conversation.id !== excludeId &&
                    (groupId ===
                    UNGROUPED_CONVERSATION_GROUP_ID
                      ? conversation.groupId ===
                        UNGROUPED_CONVERSATION_GROUP_ID
                      : conversation.groupId !==
                          UNGROUPED_CONVERSATION_GROUP_ID &&
                        effectiveConversationGroupId(
                          conversation.groupId,
                          conversationGroups
                        ) === groupId)
                )
              )
            );
          const targetGroupConversations = conversationsForGroup(
            targetGroupId,
            conversationId
          );
          if (targetConversationId) {
            const targetIndex = targetGroupConversations.findIndex(
              (conversation) =>
                conversation.id === targetConversationId
            );
            const insertIndex =
              targetIndex < 0
                ? 0
                : targetIndex + (placement === "after" ? 1 : 0);
            targetGroupConversations.splice(
              insertIndex,
              0,
              source
            );
          } else {
            targetGroupConversations.unshift(source);
          }
          const targetPositions = new Map(
            targetGroupConversations.map((conversation, index) => [
              conversation.id,
              index
            ])
          );
          const sourceGroupPositions =
            sourceGroupId !== targetGroupId
              ? new Map(
                  conversationsForGroup(
                    sourceGroupId,
                    conversationId
                  ).map((conversation, index) => [
                    conversation.id,
                    index
                  ])
                )
              : new Map<string, number>();
          return {
            conversationGroups,
            conversations: limitRecentConversations(
              state.conversations.map((conversation) => {
                if (conversation.id === conversationId) {
                  return {
                    ...conversation,
                    groupId: targetGroupId,
                    position: targetPositions.get(conversationId)
                  };
                }
                if (targetPositions.has(conversation.id)) {
                  return {
                    ...conversation,
                    groupId: targetGroupId,
                    position: targetPositions.get(conversation.id)
                  };
                }
                if (sourceGroupPositions.has(conversation.id)) {
                  return {
                    ...conversation,
                    position: sourceGroupPositions.get(
                      conversation.id
                    )
                  };
                }
                return conversation;
              })
            ),
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "拖动调整问药对话位置", {
                conversationId,
                sourceGroupId,
                targetGroupId,
                ...(targetConversationId
                  ? { targetConversationId }
                  : {})
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      renameConversation: (conversationId, requestedTitle) =>
        setState((state) => {
          const title = String(requestedTitle || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 40);
          const target = state.conversations.find(
            (conversation) => conversation.id === conversationId
          );
          if (!target || !title || target.title === title) return {};
          return {
            conversations: state.conversations.map((conversation) =>
              conversation.id === conversationId
                ? { ...conversation, title }
                : conversation
            ),
            lastLocalSaveAt: nowIso(),
            auditEvents: [
              auditEvent("settings-updated", "修改问药对话名称", {
                conversationId,
                title
              }),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      setActiveConversation: (id) =>
        setState((state) =>
          id === "" ||
          state.conversations.some((item) => item.id === id)
            ? { activeConversationId: id }
            : state
        ),
      deleteConversation: (id) =>
        setState((state) => {
          const remaining = state.conversations.filter(
            (conversation) => conversation.id !== id
          );
          const conversations = limitRecentConversations(remaining);
          return {
            conversations,
            lastLocalSaveAt: nowIso(),
            conversationDeletedAt: nowIso(),
            activeConversationId:
              state.activeConversationId === id ||
              !conversations.some(
                (conversation) =>
                  conversation.id === state.activeConversationId
              )
                ? conversations[0]?.id || ""
                : state.activeConversationId,
            auditEvents: [
              auditEvent("settings-updated", "删除一条问药对话记录"),
              ...state.auditEvents
            ].slice(0, 100)
          };
        }),
      deleteChatMessage: (messageId, conversationId) =>
        setState((state) => {
          const targetId = conversationId || state.activeConversationId;
          const updatedAt = nowIso();
          return {
            conversations: state.conversations.map((conversation) =>
              conversation.id === targetId
                ? {
                    ...conversation,
                    updatedAt,
                    messages: conversation.messages.filter(
                      (m) => m.id !== messageId
                    )
                  }
                : conversation
            ),
            lastLocalSaveAt: updatedAt
          };
        }),
      setConversationMedicineContext: (draft, conversationId) =>
        setState((state) => {
          const targetId = conversationId || state.activeConversationId;
          const updated = state.conversations
            .map((conversation) =>
              conversation.id === targetId
                ? {
                    ...conversation,
                    medicineContext: draft,
                    updatedAt: nowIso()
                  }
                : conversation
            )
            .sort((left, right) => {
              if (left.id === targetId) return -1;
              if (right.id === targetId) return 1;
              return (
                (Date.parse(right.updatedAt) || 0) -
                (Date.parse(left.updatedAt) || 0)
              );
            });
          return {
            conversations: limitRecentConversations(updated),
            lastLocalSaveAt: nowIso()
          };
        }),
      setConversationTopicState: (
        topicState,
        conversationId
      ) =>
        setState((state) => {
          const targetId =
            conversationId || state.activeConversationId;
          const normalizedTopic =
            normalizeConversationTopicState(topicState);
          if (!targetId || !normalizedTopic) return {};
          return {
            conversations: limitRecentConversations(
              state.conversations.map((conversation) =>
                conversation.id === targetId
                  ? {
                      ...conversation,
                      topicState: normalizedTopic
                    }
                  : conversation
              )
            ),
            lastLocalSaveAt: nowIso()
          };
        }),
      addAuditEvent: (type, summary, metadata) =>
        setState((state) => ({
          auditEvents: [
            auditEvent(type, summary, metadata),
            ...state.auditEvents
          ].slice(0, 100)
        })),
      markSynced: (cloudRevision) =>
        setState({
          lastSyncedAt: nowIso(),
          cloudRevision
        }),
      clearAllData: async () => {
        await indexedDbStorage.removeItem(STORAGE_NAME);
        const currentRole = getState().role;
        const replacement = createInitialState({
          familyCode: getState().familyCode,
          role: currentRole
        });
        setState({
          ...replacement,
          role: currentRole,
          auditEvents: [
            auditEvent("data-deleted", "删除本地用药档案")
          ],
          hydrated: true
        });
      },
      exportSnapshot: () => {
        const state = getState();
        return JSON.stringify(
          {
            exportedAt: nowIso(),
            familyCode: state.familyCode,
            profile: state.profile,
            emergencyContacts: state.emergencyContacts,
            medications: state.medications,
            doseEvents: state.doseEvents,
            riskChecks: state.riskChecks,
            consent: state.consent,
            auditEvents: state.auditEvents
          },
          null,
          2
        );
      },
      getCloudSnapshot: () => {
        const state = getState();
        const visibleMedications = state.medications.filter(
          (medication) => medication.status !== "stopped"
        );
        const syncedRiskChecks = collectTrackableRiskChecks(
          state.riskChecks,
          state.conversations
        );
        const syncedFamilyReplies = normalizeFamilyReplies(
          state.familyReplies
        ).filter(
          (reply) =>
            reply.direction === "elder-to-family" ||
            state.consent.shareEmergency
        );
        return {
          version: 1,
          familyCode: state.familyCode,
          updatedAt: nowIso(),
          elderName: state.profile.name,
          profile: {
            age: state.profile.age,
            conditions: state.consent.shareMedicationSummary
              ? state.profile.conditions
              : [],
            allergies: state.consent.shareMedicationSummary
              ? state.profile.allergies
              : [],
            timeZone: state.profile.timeZone || "Asia/Shanghai",
            visionPreference: state.profile.visionPreference,
            healthProfileCompleted: state.profile.healthProfileCompleted,
            healthProfilePromptSeen: state.profile.healthProfilePromptSeen,
            voiceEnabled: state.profile.voiceEnabled,
            updatedAt: state.profile.updatedAt,
            ...(state.consent.shareMedicationSummary
              ? {
                  sex: state.profile.sex,
                  heightCm: state.profile.heightCm,
                  weightKg: state.profile.weightKg,
                  kidneyFunction: state.profile.kidneyFunction,
                  liverFunction: state.profile.liverFunction,
                  swallowingDifficulty: state.profile.swallowingDifficulty,
                  alcoholUse: state.profile.alcoholUse,
                  medicalRecordSummary:
                    state.profile.medicalRecordSummary
                }
              : {})
          },
          consent: state.consent,
          medications: state.consent.shareMedicationSummary
            ? visibleMedications.map((medication) => ({
                ...medication,
                source: {
                  ...medication.source
                }
              }))
            : [],
          doseEvents: state.consent.shareMissedDose
            ? state.doseEvents.slice(0, 100)
            : [],
          riskChecks: state.consent.shareHighRisk
            ? syncedRiskChecks.slice(0, 100)
            : syncedRiskChecks
                .filter((riskCheck) => riskCheck.level !== "high")
                .slice(0, 100),
          emergencyContacts: state.emergencyContacts,
          familyAlerts: state.consent.shareEmergency
            ? pruneHandledAlerts(state.familyAlerts).slice(0, 100)
            : [],
          discomfortRecords: state.consent.shareEmergency
            ? normalizeDiscomfortRecords(
                state.discomfortRecords
              ).slice(0, 100)
            : [],
          medicationChanges: state.consent.shareMedicationSummary
            ? normalizeMedicationChanges(
                state.medicationChanges
              ).slice(0, 100)
            : [],
          familyReplies: syncedFamilyReplies.slice(0, 150),
          conversationGroups: state.conversationGroups,
          conversationDeletedAt:
            state.conversationDeletedAt,
          conversations: limitRecentConversations(
            state.conversations
          ).map((conversation) => ({
            ...conversation,
            groupId:
              conversation.groupId ===
              UNGROUPED_CONVERSATION_GROUP_ID
                ? UNGROUPED_CONVERSATION_GROUP_ID
                : effectiveConversationGroupId(
                    conversation.groupId,
                    state.conversationGroups
                  ),
            messages: conversation.messages.map((message) => ({
              ...message,
              imageDataUrls: undefined,
              audioDataUrl: undefined,
              audioDurationMs: undefined
            }))
          })),
          preferences: {
            ...state.preferences,
            ...sharedSpeechPreferences(state.preferences)
          },
          intakeDraft: state.intakeDraft
            ? {
                ...state.intakeDraft,
                imageDataUrl: undefined
              }
            : undefined
        };
      },
      mergeFamilySummary: (snapshot, options) =>
        setState((state) => {
          const familyAlerts = pruneHandledAlerts(
            snapshot.familyAlerts ?? state.familyAlerts
          );
          const discomfortRecords = mergeDiscomfortRecords(
            state.discomfortRecords,
            snapshot.discomfortRecords
          );
          const medicationChanges = mergeMedicationChanges(
            state.medicationChanges,
            snapshot.medicationChanges
          );
          const mergedFamilyReplies = mergeFamilyReplies(
            state.familyReplies,
            snapshot.familyReplies
          );
          const currentFamilyAccount =
            state.accounts.find(
              (account) =>
                account.id === state.sessionAccountId
            );
          const familyReplies =
            state.role === "family"
              ? mergedFamilyReplies.filter(
                  (reply) =>
                    reply.direction !==
                      "elder-to-family" ||
                    !reply.recipientAccountId ||
                    reply.recipientAccountId ===
                      currentFamilyAccount?.serverAccountId
                )
              : mergedFamilyReplies;
          const localSaveTime = Date.parse(
            state.lastLocalSaveAt || ""
          );
          const snapshotTime = Date.parse(
            snapshot.updatedAt || ""
          );
          const hasPendingLocalElderChanges =
            state.role === "elder" &&
            (options?.preserveLocalElderData === true ||
              (Number.isFinite(localSaveTime) &&
                Number.isFinite(snapshotTime) &&
                localSaveTime > snapshotTime));
          const hasPendingLocalConversationChanges = Boolean(
            (state.conversationDeletedAt &&
              Date.parse(state.conversationDeletedAt) >=
                Date.parse(snapshot.updatedAt)) ||
              hasPendingLocalElderChanges ||
              (state.lastSyncedAt &&
                state.lastLocalSaveAt &&
                Date.parse(state.lastLocalSaveAt) >=
                  Date.parse(snapshot.updatedAt))
          );
          const conversationGroups =
            hasPendingLocalConversationChanges
              ? normalizeConversationGroups(
                  state.conversationGroups
                )
              : mergeConversationGroups(
                  state.conversationGroups,
                  snapshot.conversationGroups
                );
          const conversations =
            hasPendingLocalConversationChanges
              ? normalizeConversations(
                  state.conversations,
                  conversationGroups
                )
              : normalizeConversations(
                  preserveLocalConversationImages(
                    snapshot.conversations,
                    state.conversations
                  ) ?? state.conversations,
                  conversationGroups
                );
          const activeConversationId = conversations.some(
            (conversation) =>
              conversation.id === state.activeConversationId
          )
            ? state.activeConversationId
            : conversations[0]?.id ?? "";
          const medicationImageOptions = {
            intakeDraft: state.intakeDraft,
            conversations: state.conversations
          };
          const localMedicationsWithImages =
            preserveLocalMedicationImages(
              state.medications,
              state.medications,
              medicationImageOptions
            ) ?? state.medications;
          const syncedMedicationsWithImages =
            hasPendingLocalElderChanges
              ? localMedicationsWithImages
              : preserveLocalMedicationImages(
                  snapshot.medications,
                  state.medications,
                  medicationImageOptions
                ) ?? snapshot.medications;
          const keepLocalSpeechSetting = isLocalSpeechSettingNewer(
            snapshot.preferences?.speechUpdatedAt,
            state.preferences.speechUpdatedAt
          );
          const next = {
          profile: {
            ...state.profile,
            name: hasPendingLocalElderChanges
              ? state.profile.name
              : snapshot.elderName || state.profile.name,
            age: hasPendingLocalElderChanges
              ? state.profile.age
              : snapshot.profile.age,
            conditions: hasPendingLocalElderChanges
              ? state.profile.conditions
              : snapshot.profile.conditions,
            allergies: hasPendingLocalElderChanges
              ? state.profile.allergies
              : snapshot.profile.allergies,
            timeZone: hasPendingLocalElderChanges
              ? state.profile.timeZone
              : snapshot.profile.timeZone ||
                state.profile.timeZone,
            visionPreference:
              hasPendingLocalElderChanges
                ? state.profile.visionPreference
                : snapshot.profile.visionPreference ??
                  state.profile.visionPreference,
            sex: hasPendingLocalElderChanges
              ? state.profile.sex
              : snapshot.profile.sex ?? state.profile.sex,
            heightCm: hasPendingLocalElderChanges
              ? state.profile.heightCm
              : snapshot.profile.heightCm ??
                state.profile.heightCm,
            weightKg: hasPendingLocalElderChanges
              ? state.profile.weightKg
              : snapshot.profile.weightKg ??
                state.profile.weightKg,
            kidneyFunction:
              hasPendingLocalElderChanges
                ? state.profile.kidneyFunction
                : snapshot.profile.kidneyFunction ??
                  state.profile.kidneyFunction,
            liverFunction:
              hasPendingLocalElderChanges
                ? state.profile.liverFunction
                : snapshot.profile.liverFunction ??
                  state.profile.liverFunction,
            swallowingDifficulty:
              hasPendingLocalElderChanges
                ? state.profile.swallowingDifficulty
                : snapshot.profile.swallowingDifficulty ??
                  state.profile.swallowingDifficulty,
            alcoholUse:
              hasPendingLocalElderChanges
                ? state.profile.alcoholUse
                : snapshot.profile.alcoholUse ??
                  state.profile.alcoholUse,
            medicalRecordSummary:
              hasPendingLocalElderChanges
                ? state.profile.medicalRecordSummary
                : snapshot.profile.medicalRecordSummary ??
                  state.profile.medicalRecordSummary,
            updatedAt:
              hasPendingLocalElderChanges
                ? state.profile.updatedAt
                : snapshot.profile.updatedAt ??
                  state.profile.updatedAt,
            healthProfileCompleted:
              hasPendingLocalElderChanges
                ? state.profile.healthProfileCompleted
                : snapshot.profile.healthProfileCompleted ??
                  state.profile.healthProfileCompleted,
            healthProfilePromptSeen:
              hasPendingLocalElderChanges
                ? state.profile.healthProfilePromptSeen
                : snapshot.profile.healthProfilePromptSeen ??
                  state.profile.healthProfilePromptSeen,
            voiceEnabled:
              keepLocalSpeechSetting
                ? state.profile.voiceEnabled
                : snapshot.profile.voiceEnabled ?? state.profile.voiceEnabled
          },
          medications: syncedMedicationsWithImages,
          doseEvents: hasPendingLocalElderChanges
            ? state.doseEvents
            : snapshot.doseEvents,
          riskChecks: hasPendingLocalElderChanges
            ? collectTrackableRiskChecks(
                state.riskChecks,
                conversations
              )
            : collectTrackableRiskChecks(
                snapshot.riskChecks || [],
                conversations
              ),
          emergencyContacts: hasPendingLocalElderChanges
            ? state.emergencyContacts
            : snapshot.emergencyContacts,
          familyAlerts,
          discomfortRecords,
          medicationChanges,
          familyReplies,
          consent: hasPendingLocalElderChanges
            ? state.consent
            : snapshot.consent,
          conversationGroups,
          conversations,
          activeConversationId,
          preferences: mergeSharedSpeechPreferencesFromCloud(
            state.preferences,
            snapshot.preferences
          ),
          intakeDraft: hasPendingLocalElderChanges
            ? state.intakeDraft
            : preserveLocalDraftImage(
                snapshot.intakeDraft,
                state.intakeDraft
              ),
          lastSyncedAt: snapshot.updatedAt,
          hydrated: true
          };
          const mergedState = { ...state, ...next };
          return {
            ...next,
            workspaces: state.sessionAccountId
              ? {
                  ...state.workspaces,
                  [workspaceKey(
                    state.sessionAccountId,
                    snapshot.familyCode
                  )]: captureWorkspace(mergedState)
                }
              : state.workspaces
          };
        })
    }),
    {
      name: STORAGE_NAME,
      storage: createJSONStorage(() => indexedDbStorage),
      version: 1,
      merge: (persisted, current) => {
        const saved = persisted as Partial<AppStore>;
        const legacyMessages = (
          saved as unknown as { chatMessages?: ChatMessage[] }
        ).chatMessages;
        const legacyFirstQuestion = legacyMessages?.find(
          (message) => message.role === "user"
        )?.content;
        const migratedConversation = createConversationRecord(
          legacyFirstQuestion
            ? titleFromQuestion(legacyFirstQuestion)
            : "新的用药咨询",
          DEFAULT_CONVERSATION_GROUP_ID
        );
        migratedConversation.messages = legacyMessages ?? [];
        const conversationGroups = normalizeConversationGroups(
          saved.conversationGroups ?? current.conversationGroups
        );
        const conversations = normalizeConversations(
          Array.isArray(saved.conversations)
            ? saved.conversations
            : legacyMessages?.length
              ? [migratedConversation]
              : current.conversations,
          conversationGroups
        );
        const activeConversationId = conversations.some(
          (conversation) =>
            conversation.id === saved.activeConversationId
        )
          ? saved.activeConversationId!
          : conversations[0]?.id ?? "";
        const workspaces = Object.fromEntries(
          Object.entries(saved.workspaces ?? current.workspaces).map(
            ([key, workspace]) => {
              const workspaceGroups = normalizeConversationGroups(
                workspace.conversationGroups ?? conversationGroups
              );
              const workspaceConversations = normalizeConversations(
                workspace.conversations,
                workspaceGroups
              );
              return [
                key,
                {
                  ...workspace,
                  conversationGroups: workspaceGroups,
                  conversations: workspaceConversations,
                  discomfortRecords: normalizeDiscomfortRecords(
                    workspace.discomfortRecords
                  ),
                  medicationChanges: normalizeMedicationChanges(
                    workspace.medicationChanges
                  ),
                  familyReplies: normalizeFamilyReplies(
                    workspace.familyReplies
                  ),
                  activeConversationId:
                    workspaceConversations.some(
                      (conversation) =>
                        conversation.id === workspace.activeConversationId
                    )
                      ? workspace.activeConversationId
                      : workspaceConversations[0]?.id || ""
                }
              ];
            }
          )
        );
        const preferences = sanitizeVoicePreferences({
          ...current.preferences,
          ...saved.preferences,
          customVoices:
            saved.preferences?.customVoices ??
            (saved.preferences?.customVoiceId
              ? [
                  {
                    id: saved.preferences.customVoiceId,
                    name:
                      saved.preferences.customVoiceName ||
                      "我的专属音色",
                    createdAt: nowIso()
                  }
                ]
              : current.preferences.customVoices),
          fontScale:
            saved.preferences?.fontScale ??
            current.preferences.fontScale,
          remindersEnabled:
            saved.preferences?.remindersEnabled ??
            current.preferences.remindersEnabled
        });
        const legacyFamilyCode =
          saved.familyCode || current.familyCode;
        const legacyMemories =
          loadLegacyLongTermMemories(legacyFamilyCode);
        if (legacyMemories.length) {
          const mergedMemory = mergeLongTermMemoryState({
            localItems:
              preferences.assistantMemories ?? [],
            localTombstones:
              preferences.assistantMemoryTombstones,
            remoteItems: legacyMemories
          });
          preferences.assistantMemories =
            mergedMemory.items;
          preferences.assistantMemoryTombstones =
            mergedMemory.tombstones;
          preferences.assistantMemoryUpdatedAt =
            preferences.assistantMemoryUpdatedAt ||
            legacyMemories[0].updatedAt;
          clearLegacyLongTermMemories(legacyFamilyCode);
        }
        const persistedMedications = (
          saved.medications ?? current.medications
        )
          .filter(
            (medication) =>
              medication.source?.title !==
              legacyDefaultMedicationSource
          )
          .map((medication) => ({
            ...medication,
            reminderEnabled: medication.reminderEnabled !== false
          }));
        const medicationsWithRecoveredImages =
          preserveLocalMedicationImages(
            persistedMedications,
            [
              ...(saved.medications ?? []),
              ...current.medications
            ],
            {
              intakeDraft: saved.intakeDraft ?? current.intakeDraft,
              conversations
            }
          ) ?? persistedMedications;
        return {
          ...current,
          ...saved,
          conversationGroups,
          conversations,
          activeConversationId,
          accounts: (saved.accounts ?? current.accounts).map(normalizeAccount),
          workspaces,
          preferences,
          medications: medicationsWithRecoveredImages,
          profile: {
            ...current.profile,
            ...saved.profile,
            healthProfileCompleted:
              saved.profile?.healthProfileCompleted ?? false,
            healthProfilePromptSeen:
              saved.profile?.healthProfilePromptSeen ?? false,
            timeZone:
              saved.profile?.timeZone ||
              Intl.DateTimeFormat().resolvedOptions().timeZone ||
              "Asia/Shanghai"
          },
          familyAlerts: pruneHandledAlerts(saved.familyAlerts ?? []),
          discomfortRecords: normalizeDiscomfortRecords(
            saved.discomfortRecords
          ),
          medicationChanges: normalizeMedicationChanges(
            saved.medicationChanges
          ),
          familyReplies: normalizeFamilyReplies(
            saved.familyReplies
          )
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      }
    }
  )
);

// Ensure an IDB read failure does not leave the interface permanently in a loading state.
if (typeof window !== "undefined") {
  window.setTimeout(() => {
    if (!useAppStore.getState().hydrated) {
      useAppStore.getState().setHydrated(true);
    }
  }, 1500);
}
