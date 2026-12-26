import { createServer } from "node:http";
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual
} from "node:crypto";
import {
  access,
  copyFile,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile
} from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import * as webpush from "web-push";
import { mergeConversationRecords } from "./conversationMerge.mjs";
import {
  FAMILY_MESSAGE_CENTER_SOURCE,
  removeMisroutedAlertReplies,
  removeMisroutedAlertRepliesFromDatabase
} from "./familyMessages.mjs";
import {
  accountDataCodes,
  createEmptyFamilySnapshot,
  generateElderDataCode,
  householdCodeOf,
  householdMemberAccounts,
  migrateHouseholdModel,
  syncHouseholdLinks
} from "./households.mjs";
import { isAccountOnline } from "./presence.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const runtimeDir = process.env.ZHIYAO_RUNTIME_DIR || join(root, "data", "runtime");
const dataPath = join(runtimeDir, "store.json");
const databaseBackupPath = join(runtimeDir, "store.backup.json");
const dynamicKnowledgePath = join(runtimeDir, "dynamic-knowledge.json");
const vapidPath = join(root, "data", "vapid.json");
const distDir = join(root, "dist");
const port = Number(process.env.PORT || 8788);
const shouldServeStatic = process.argv.includes("--serve");

await mkdir(runtimeDir, { recursive: true });

const initialDatabase = {
  version: 3,
  families: {},
  accounts: {},
  sessions: {},
  sentReminders: {},
  contentTranslations: {}
};

let database = await loadDatabase();
let dynamicKnowledge = await loadDynamicKnowledge();
database.accounts ??= {};
database.families ??= {};
database.sessions ??= {};
database.contentTranslations ??= {};
database.contentReviews ??= {};
database.feedback ??= {};
database.adminAudit ??= [];
database.pushRetryQueue ??= [];
for (const account of Object.values(database.accounts)) {
  if (account.role === "admin") {
    account.familyCode = "";
    account.linkedFamilyCodes = [];
  }
}
delete database.families.ADMIN;
let writeQueue = Promise.resolve();
let dynamicKnowledgeWriteQueue = Promise.resolve();
const familyEventClients = new Map();
const adminEventClients = new Set();
const accountEventClients = new Map();
const accountPresenceLastSeen = new Map();
const assistantLoginTickets = new Map();
const sosRateLimits = new Map();
const rateLimitBuckets = new Map();
const ASSISTANT_LOGIN_TICKET_TTL_MS = 2 * 60 * 1000;
const ttsAudioCache = new Map();
const TTS_AUDIO_CACHE_TTL_MS = 30 * 60 * 1000;
const TTS_AUDIO_CACHE_LIMIT = 300;
const runtimeMetrics = {
  serverStartedAt: new Date().toISOString(),
  reminderRuns: 0,
  lastReminderRunAt: null,
  pushAttempts: 0,
  pushDelivered: 0,
  pushFailed: 0,
  pushInvalid: 0
};
const scrypt = promisify(scryptCallback);
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const REMINDER_SNOOZE_MS = 10 * 60 * 1000;
const usernamePattern = /^[a-zA-Z0-9_\u4e00-\u9fa5]{3,24}$/u;

function pruneAssistantLoginTickets() {
  const now = Date.now();
  for (const [ticket, record] of assistantLoginTickets) {
    if (!record || record.expiresAt <= now) {
      assistantLoginTickets.delete(ticket);
    }
  }
}

function compactIdentityText(value) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase("zh-CN")
    .replace(/\s+/g, "");
}

function maskedUsername(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.length <= 2) return `${text[0] || ""}*`;
  return `${text.slice(0, 2)}${"*".repeat(
    Math.min(4, text.length - 2)
  )}`;
}

function broadcastFamily(familyCode, payload) {
  const clients = familyEventClients.get(familyCode);
  if (!clients) return;
  const message = `data: ${JSON.stringify(payload)}\n\n`;
  for (const response of clients) {
    try {
      response.write(message);
    } catch {
      clients.delete(response);
    }
  }
}

function broadcastAdmin(payload) {
  if (!adminEventClients.size) return;
  const message = `data: ${JSON.stringify(payload)}\n\n`;
  for (const response of adminEventClients) {
    try {
      response.write(message);
    } catch {
      adminEventClients.delete(response);
    }
  }
}

function broadcastAccount(accountId, payload) {
  const clients = accountEventClients.get(accountId);
  if (!clients) return;
  const message = `data: ${JSON.stringify(payload)}\n\n`;
  for (const response of clients) {
    try {
      response.write(message);
    } catch {
      clients.delete(response);
    }
  }
}

function broadcastHousehold(householdCode, payload) {
  const members = householdMemberAccounts(
    Object.values(database.accounts),
    householdCode
  );
  for (const member of members) {
    broadcastAccount(member.id, payload);
  }
}

function addAdminAudit(account, action, target, detail = "") {
  database.adminAudit.unshift({
    id: `admin-audit-${Date.now()}-${randomBytes(3).toString("hex")}`,
    action,
    target: String(target || "").slice(0, 120),
    detail: String(detail || "").slice(0, 300),
    operator: account?.displayName || account?.username || "管理员",
    createdAt: new Date().toISOString()
  });
  database.adminAudit = database.adminAudit.slice(0, 300);
}

function pruneHandledAlerts(alerts = []) {
  const cutoff = Date.now() - 15 * 24 * 60 * 60 * 1000;
  return alerts.filter(
    (alert) =>
      !alert?.handledAt || new Date(alert.handledAt).getTime() >= cutoff
  );
}

async function loadDatabase() {
  try {
    return JSON.parse(await readFile(dataPath, "utf8"));
  } catch (primaryError) {
    try {
      const backup = JSON.parse(
        await readFile(databaseBackupPath, "utf8")
      );
      console.warn(
        "Primary database could not be loaded; restored from backup.",
        primaryError
      );
      return backup;
    } catch {
      return structuredClone(initialDatabase);
    }
  }
}

async function loadDynamicKnowledge() {
  try {
    const parsed = JSON.parse(await readFile(dynamicKnowledgePath, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveDynamicKnowledge() {
  dynamicKnowledgeWriteQueue = dynamicKnowledgeWriteQueue.then(() =>
    writeFile(dynamicKnowledgePath, JSON.stringify(dynamicKnowledge, null, 2))
  );
  return dynamicKnowledgeWriteQueue;
}

function saveDatabase() {
  const nextWrite = writeQueue
    .catch(() => undefined)
    .then(async () => {
      const serialized = JSON.stringify(database);
      const temporaryPath = `${dataPath}.${process.pid}.tmp`;
      await writeFile(temporaryPath, serialized, "utf8");
      try {
        await copyFile(dataPath, databaseBackupPath);
      } catch {
        // The first save has no previous database to back up.
      }
      try {
        await rename(temporaryPath, dataPath);
      } catch {
        await copyFile(temporaryPath, dataPath);
        await unlink(temporaryPath).catch(() => undefined);
      }
      broadcastAdmin({
        type: "database-updated",
        updatedAt: new Date().toISOString()
      });
    });
  writeQueue = nextWrite.catch(() => undefined);
  return nextWrite;
}

async function getVapidKeys() {
  try {
    return JSON.parse(await readFile(vapidPath, "utf8"));
  } catch {
    const keys = webpush.generateVAPIDKeys();
    await writeFile(vapidPath, JSON.stringify(keys, null, 2));
    return keys;
  }
}

const vapid = await getVapidKeys();
webpush.setVapidDetails(
  `mailto:${process.env.VAPID_CONTACT || "admin@localhost"}`,
  vapid.publicKey,
  vapid.privateKey
);

function json(response, status, payload) {
  if (response.headersSent) {
    if (!response.writableEnded) response.end();
    return;
  }
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

async function readJson(request, limit = 4 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error("请求内容过大");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sanitizeFamilyCode(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
}

function sanitizeDisplayName(value, fallback) {
  return String(value || "").trim().slice(0, 30) || fallback;
}

async function hashAccountPassword(password, salt = randomBytes(16).toString("hex")) {
  const key = await scrypt(String(password), salt, 64);
  return {
    passwordSalt: salt,
    passwordHash: Buffer.from(key).toString("hex")
  };
}

async function verifyAccountPassword(password, account) {
  const candidate = await hashAccountPassword(password, account.passwordSalt);
  const expected = Buffer.from(account.passwordHash, "hex");
  const actual = Buffer.from(candidate.passwordHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function publicAccount(account) {
  return {
    id: account.id,
    username: account.username,
    displayName: account.displayName,
    role: account.role,
    householdCode: householdCodeOf(account),
    familyCode: account.familyCode,
    linkedFamilyCodes: account.linkedFamilyCodes,
    disabled: Boolean(account.disabled),
    createdAt: account.createdAt
  };
}

function issueSession(accountId) {
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  database.sessions[token] = {
    accountId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_MAX_AGE_MS).toISOString()
  };
  return token;
}

function bearerToken(request) {
  const authorization = String(request.headers.authorization || "");
  return authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";
}

function authenticatedAccount(request) {
  const token = bearerToken(request);
  if (!token) return { account: null, token: "" };
  const session = database.sessions[token];
  if (!session || new Date(session.expiresAt).getTime() <= Date.now()) {
    delete database.sessions[token];
    return { account: null, token: "" };
  }
  const account = Object.values(database.accounts).find(
    (item) => item.id === session.accountId
  );
  if (!account || account.disabled) {
    delete database.sessions[token];
    return { account: null, token: "" };
  }
  accountPresenceLastSeen.set(account.id, Date.now());
  return { account, token };
}

function accountCodes(account) {
  return accountDataCodes(account);
}

function authorizeFamilyAccess(
  request,
  familyCode,
  allowedRoles = ["elder", "family"]
) {
  const { account } = authenticatedAccount(request);
  if (!account) {
    return {
      account: null,
      status: 401,
      error: "请先登录后再访问家庭数据"
    };
  }
  if (
    !allowedRoles.includes(account.role) ||
    !accountCodes(account).includes(familyCode)
  ) {
    return {
      account: null,
      status: 403,
      error: "当前账号无权访问这个家庭的数据"
    };
  }
  return { account };
}

function accountsShareFamily(left, right) {
  const leftCodes = new Set(accountCodes(left));
  return accountCodes(right).some((code) => leftCodes.has(code));
}

function connectedAccounts(account) {
  if (account.role === "admin") {
    return [publicAccount(account)];
  }
  const householdCode = householdCodeOf(account);
  return Object.values(database.accounts)
    .filter(
      (candidate) =>
        candidate.role !== "admin" &&
        (
          candidate.id === account.id ||
          (Boolean(householdCode) &&
            householdCodeOf(candidate) === householdCode)
        )
    )
    .sort((left, right) => {
      if (left.role !== right.role) return left.role === "elder" ? -1 : 1;
      return left.displayName.localeCompare(right.displayName, "zh-CN");
    })
    .map(publicAccount);
}

function accountSnapshot(account) {
  return projectSnapshotForAccount(
    account,
    database.families[account.familyCode]?.snapshot
  );
}

function accountRevision(account) {
  return database.families[account.familyCode]?.revision || 0;
}

function projectSnapshotForAccount(account, snapshot) {
  if (!snapshot || account?.role !== "family") {
    return snapshot || null;
  }
  const {
    conversations: _conversations,
    conversationGroups: _conversationGroups,
    intakeDraft: _intakeDraft,
    preferences,
    ...shared
  } = snapshot;
  return {
    ...shared,
    preferences: preferences
      ? {
          ...preferences,
          assistantMemories: [],
          assistantMemoryTombstones: {},
          assistantMemoryUpdatedAt: ""
        }
      : preferences
  };
}

function requestAddress(request) {
  return String(
    request.socket?.remoteAddress ||
      request.headers["x-forwarded-for"] ||
      "unknown"
  );
}

function consumeRateLimit(key, limit, windowMs) {
  const now = Date.now();
  const recent = (rateLimitBuckets.get(key) || []).filter(
    (time) => now - time < windowMs
  );
  if (recent.length >= limit) {
    rateLimitBuckets.set(key, recent);
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((windowMs - (now - recent[0])) / 1000)
      )
    };
  }
  recent.push(now);
  rateLimitBuckets.set(key, recent);
  if (rateLimitBuckets.size > 5000) {
    for (const [bucketKey, timestamps] of rateLimitBuckets) {
      if (!timestamps.some((time) => now - time < windowMs)) {
        rateLimitBuckets.delete(bucketKey);
      }
    }
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function clearRateLimit(key) {
  rateLimitBuckets.delete(key);
}

function authorizeAiRequest(
  request,
  scope,
  options = {}
) {
  const { account } = authenticatedAccount(request);
  const allowAnonymous = options.allowAnonymous === true;
  if (!allowAnonymous && !account) {
    return {
      ok: false,
      status: 401,
      error: "请先登录后再使用智能服务"
    };
  }
  if (
    options.adminOnly === true &&
    account?.role !== "admin"
  ) {
    return {
      ok: false,
      status: 403,
      error: "需要后台管理员权限"
    };
  }
  const limit = account
    ? options.limit ?? 60
    : options.anonymousLimit ?? 12;
  const key = `ai:${scope}:${
    account?.id || requestAddress(request)
  }`;
  const result = consumeRateLimit(
    key,
    limit,
    options.windowMs ?? 60_000
  );
  if (!result.allowed) {
    return {
      ok: false,
      status: 429,
      retryAfterSeconds: result.retryAfterSeconds,
      error: "当前使用次数较多，请稍后再试。"
    };
  }
  return { ok: true, account };
}

function rejectAiAccess(response, access) {
  if (access.retryAfterSeconds) {
    response.setHeader(
      "Retry-After",
      String(access.retryAfterSeconds)
    );
  }
  return json(response, access.status || 403, {
    error: access.error || "当前无法使用智能服务"
  });
}

const mcpTools = [
  {
    name: "get_active_medications",
    description: "读取老人当前正在使用的药物、剂量、服用时间和提醒状态。",
    inputSchema: {
      type: "object",
      properties: {
        familyCode: { type: "string", description: "老人家庭连接码" }
      },
      required: ["familyCode"]
    }
  },
  {
    name: "get_medication_schedule",
    description: "按时间排序返回当前所有服药计划。",
    inputSchema: {
      type: "object",
      properties: {
        familyCode: { type: "string", description: "老人家庭连接码" }
      },
      required: ["familyCode"]
    }
  },
  {
    name: "get_family_risk_summary",
    description: "读取最近风险核查、未处理求助和多次未确认服药摘要。",
    inputSchema: {
      type: "object",
      properties: {
        familyCode: { type: "string", description: "老人家庭连接码" }
      },
      required: ["familyCode"]
    }
  },
  {
    name: "get_emergency_contacts",
    description: "读取老人授权的紧急联系人列表。",
    inputSchema: {
      type: "object",
      properties: {
        familyCode: { type: "string", description: "老人家庭连接码" }
      },
      required: ["familyCode"]
    }
  }
];

function mcpAuthorizedSnapshot(account, familyCode) {
  const code = sanitizeFamilyCode(familyCode);
  if (!code || !accountCodes(account).includes(code)) {
    throw new Error("当前账号没有访问这个家庭的权限");
  }
  const snapshot = database.families[code]?.snapshot;
  if (!snapshot) throw new Error("尚未找到这个家庭的老人用药摘要");
  return snapshot;
}

function callMcpTool(account, name, args) {
  const snapshot = mcpAuthorizedSnapshot(account, args?.familyCode);
  if (name === "get_active_medications") {
    return (snapshot.medications || [])
      .filter((medication) => medication.status === "active")
      .map((medication) => ({
        name: medication.name,
        genericName: medication.genericName,
        dosage: medication.dosage,
        frequency: medication.frequency,
        times: medication.times,
        relation: medication.relation,
        reminderEnabled: medication.reminderEnabled,
        instructions: medication.instructions
      }));
  }
  if (name === "get_medication_schedule") {
    return (snapshot.medications || [])
      .filter((medication) => medication.status === "active")
      .flatMap((medication) =>
        (medication.times || []).map((time) => ({
          time,
          name: medication.name,
          dosage: medication.dosage,
          relation: medication.relation,
          reminderEnabled: medication.reminderEnabled
        }))
      )
      .sort((left, right) => left.time.localeCompare(right.time));
  }
  if (name === "get_family_risk_summary") {
    const activeAlerts = pruneHandledAlerts(snapshot.familyAlerts || []);
    const highRisks = (snapshot.riskChecks || []).filter(
      (riskCheck) =>
        riskCheck.level === "high" || riskCheck.level === "emergency"
    );
    return {
      riskChecks: (snapshot.riskChecks || []).slice(0, 10),
      activeAlerts,
      highRiskCount: highRisks.length,
      unhandledAlertCount: activeAlerts.filter((alert) => !alert.handledAt)
        .length
    };
  }
  if (name === "get_emergency_contacts") {
    return snapshot.emergencyContacts || [];
  }
  throw new Error("未知的 MCP 工具");
}

function publicSnapshot(snapshot) {
  return {
    ...snapshot,
    medications: Array.isArray(snapshot.medications)
      ? snapshot.medications.map((medication) => ({
          ...medication,
          source: {
            ...medication.source
          }
        }))
      : []
  };
}

const SHARED_SPEECH_VOICE_MODES = new Set([
  "warm",
  "clear",
  "male",
  "calm",
  "custom"
]);
const SHARED_FONT_SCALES = new Set([
  "standard",
  "large",
  "extra-large"
]);

function mergeSharedSpeechPreferences(current, incoming) {
  const existing =
    current && typeof current === "object" ? current : {};
  const patch =
    incoming && typeof incoming === "object" ? incoming : {};
  const existingUpdatedAt = Date.parse(existing.speechUpdatedAt || "");
  const incomingUpdatedAt = Date.parse(patch.speechUpdatedAt || "");
  if (
    Number.isFinite(existingUpdatedAt) &&
    Number.isFinite(incomingUpdatedAt) &&
    incomingUpdatedAt < existingUpdatedAt
  ) {
    return {
      applied: false,
      preferences: existing
    };
  }
  const next = { ...existing };
  if (typeof patch.remindersEnabled === "boolean") {
    next.remindersEnabled = patch.remindersEnabled;
  }
  if (typeof patch.soundEnabled === "boolean") {
    next.soundEnabled = patch.soundEnabled;
  }
  if (typeof patch.highContrast === "boolean") {
    next.highContrast = patch.highContrast;
  }
  if (SHARED_FONT_SCALES.has(patch.fontScale)) {
    next.fontScale = patch.fontScale;
  }
  if (SHARED_SPEECH_VOICE_MODES.has(patch.voiceMode)) {
    next.voiceMode = patch.voiceMode;
  }
  if (typeof patch.customVoiceId === "string") {
    next.customVoiceId = patch.customVoiceId.trim().slice(0, 120) || undefined;
  }
  if (typeof patch.customVoiceName === "string") {
    next.customVoiceName = patch.customVoiceName.trim().slice(0, 24) || undefined;
  }
  if (Array.isArray(patch.customVoices)) {
    next.customVoices = patch.customVoices
      .filter(
        (voice) =>
          voice &&
          typeof voice === "object" &&
          /^qwen-audio-/.test(String(voice.id || ""))
      )
      .slice(0, 20)
      .map((voice, index) => ({
        id: String(voice.id),
        name:
          String(voice.name || "")
            .trim()
            .slice(0, 24) || `我的专属音色 ${index + 1}`,
        createdAt:
          typeof voice.createdAt === "string" &&
          Number.isFinite(Date.parse(voice.createdAt))
            ? voice.createdAt
            : new Date().toISOString()
      }));
  }
  if (typeof patch.chineseDialect === "string") {
    next.chineseDialect = normalizeSpeechDialect(patch.chineseDialect);
  }
  if (typeof patch.customDialectName === "string") {
    next.customDialectName =
      patch.customDialectName.trim().slice(0, 24) || undefined;
  }
  if (Array.isArray(patch.learnedDialects)) {
    next.learnedDialects = patch.learnedDialects
      .filter(
        (entry) =>
          entry &&
          typeof entry === "object" &&
          /^learned:[A-Za-z0-9_-]+$/.test(String(entry.id || ""))
      )
      .slice(0, 50)
      .map((entry, index) => ({
        id: String(entry.id),
        name:
          String(entry.name || "")
            .trim()
            .slice(0, 24) || `我的方言 ${index + 1}`,
        baseDialect: normalizeSpeechDialect(entry.baseDialect),
        createdAt:
          typeof entry.createdAt === "string" &&
          Number.isFinite(Date.parse(entry.createdAt))
            ? entry.createdAt
            : new Date().toISOString()
      }));
  }
  const hasActiveLearnedDialectId = Object.prototype.hasOwnProperty.call(
    patch,
    "activeLearnedDialectId"
  );
  if (hasActiveLearnedDialectId) {
    const requestedActive =
      typeof patch.activeLearnedDialectId === "string"
        ? patch.activeLearnedDialectId.trim().slice(0, 100)
        : "";
    next.activeLearnedDialectId =
      requestedActive &&
      Array.isArray(next.learnedDialects) &&
      next.learnedDialects.some(
        (entry) => entry.id === requestedActive
      )
        ? requestedActive
        : undefined;
  } else if (typeof patch.chineseDialect === "string") {
    // 完整同步里选择标准方言或自定义方言时，旧客户端会省略该字段；
    // 不能继续保留上一个“我的语音”方言，否则下次合并会把选择覆盖回去。
    next.activeLearnedDialectId = undefined;
  }
  next.speechUpdatedAt = Number.isFinite(incomingUpdatedAt)
    ? new Date(incomingUpdatedAt).toISOString()
    : new Date().toISOString();
  return {
    applied: true,
    preferences: next
  };
}

function riskChecksFromSnapshot(snapshot) {
  const records = new Map();
  for (const riskCheck of snapshot.riskChecks || []) {
    if (riskCheck?.id) records.set(riskCheck.id, riskCheck);
  }
  for (const conversation of snapshot.conversations || []) {
    for (const message of conversation.messages || []) {
      const riskCheck = message.riskCheck;
      if (!riskCheck?.id) continue;
      const existing = records.get(riskCheck.id);
      records.set(riskCheck.id, {
        ...(existing || {}),
        ...riskCheck,
        familyReview: riskCheck.familyReview || existing?.familyReview
      });
    }
  }
  return [...records.values()].sort(
    (left, right) =>
      new Date(right.createdAt || 0).getTime() -
      new Date(left.createdAt || 0).getTime()
  );
}

function mergeRiskChecks(previous = [], incoming = []) {
  const records = new Map();
  for (const riskCheck of previous) {
    if (riskCheck?.id) records.set(riskCheck.id, riskCheck);
  }
  for (const riskCheck of incoming) {
    if (!riskCheck?.id) continue;
    const existing = records.get(riskCheck.id);
    records.set(riskCheck.id, {
      ...(existing || {}),
      ...riskCheck,
      familyReview: riskCheck.familyReview || existing?.familyReview
    });
  }
  return [...records.values()].sort(
    (left, right) =>
      new Date(right.createdAt || 0).getTime() -
      new Date(left.createdAt || 0).getTime()
  );
}

function recordTime(value) {
  const time = Date.parse(value || "");
  return Number.isFinite(time) ? time : 0;
}

function mergeMedicationRecords(previous = [], incoming = [], changes = []) {
  const tombstones = new Map();
  for (const change of changes) {
    if (
      change?.action === "deleted" &&
      change.medicationId
    ) {
      const time = recordTime(change.createdAt);
      tombstones.set(
        change.medicationId,
        Math.max(tombstones.get(change.medicationId) || 0, time)
      );
    }
  }
  const records = new Map();
  for (const medication of previous) {
    if (medication?.id) records.set(medication.id, medication);
  }
  for (const medication of incoming) {
    if (!medication?.id) continue;
    const existing = records.get(medication.id);
    records.set(
      medication.id,
      !existing ||
        recordTime(medication.updatedAt) >=
          recordTime(existing.updatedAt)
        ? medication
        : existing
    );
  }
  return Array.from(records.values())
    .filter(
      (medication) =>
        recordTime(medication.updatedAt) >=
        (tombstones.get(medication.id) || 0)
    )
    .sort(
      (left, right) =>
        recordTime(right.updatedAt) -
        recordTime(left.updatedAt)
    );
}

function mergeDoseEventRecords(previous = [], incoming = []) {
  const records = new Map();
  for (const event of previous) {
    if (event?.id) records.set(event.id, event);
  }
  for (const event of incoming) {
    if (!event?.id) continue;
    const existing = records.get(event.id);
    records.set(
      event.id,
      !existing ||
        recordTime(event.updatedAt) >=
          recordTime(existing.updatedAt)
        ? event
        : existing
    );
  }
  return Array.from(records.values())
    .sort(
      (left, right) =>
        recordTime(right.scheduledAt) -
        recordTime(left.scheduledAt)
    )
    .slice(0, 500);
}

async function deliverPush(subscription, payload) {
  runtimeMetrics.pushAttempts += 1;
  try {
    await webpush.sendNotification(
      subscription,
      JSON.stringify(payload),
      { timeout: 5000 }
    );
    runtimeMetrics.pushDelivered += 1;
    return { status: "sent" };
  } catch (error) {
    runtimeMetrics.pushFailed += 1;
    if (error?.statusCode === 404 || error?.statusCode === 410) {
      runtimeMetrics.pushInvalid += 1;
      return { status: "invalid" };
    }
    console.error("Push failed", error?.statusCode || error?.message || error);
    return {
      status: "retry",
      error:
        error?.statusCode
          ? `HTTP ${error.statusCode}`
          : String(error?.message || "push failed").slice(0, 160)
    };
  }
}

function enqueuePushRetry(subscription, payload, error) {
  const endpoint = String(subscription?.endpoint || "");
  const dedupeKey = `${payload?.tag || payload?.url || "push"}:${endpoint}`;
  const existing = database.pushRetryQueue.find(
    (item) => item.dedupeKey === dedupeKey
  );
  const now = Date.now();
  if (existing) {
    existing.subscription = subscription;
    existing.payload = payload;
    existing.lastError = error;
    existing.updatedAt = new Date(now).toISOString();
    return;
  }
  database.pushRetryQueue.push({
    id: `push-retry-${now}-${randomBytes(3).toString("hex")}`,
    dedupeKey,
    subscription,
    payload,
    attempts: 1,
    nextAttemptAt: now + 60_000,
    lastError: error,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString()
  });
}

async function sendPushWithReceipt(subscription, payload) {
  const result = await deliverPush(subscription, payload);
  if (result.status === "retry") {
    enqueuePushRetry(
      subscription,
      payload,
      result.error || "temporary failure"
    );
    return { valid: true, delivered: false };
  }
  if (result.status === "invalid") {
    return { valid: false, delivered: false };
  }
  return { valid: true, delivered: true };
}

async function deliverFamilyPushBatch(
  familyCode,
  jobs,
  { persist = true } = {}
) {
  if (!jobs.length) return [];
  const results = await Promise.all(
    jobs.map(async (job) => ({
      endpoint: String(
        job.subscription?.endpoint || ""
      ),
      receipt: await sendPushWithReceipt(
        job.subscription,
        job.payload
      )
    }))
  );
  const invalidEndpoints = new Set(
    results
      .filter((item) => !item.receipt.valid)
      .map((item) => item.endpoint)
  );
  const family = database.families[familyCode];
  if (family && invalidEndpoints.size) {
    family.subscriptions = (
      family.subscriptions || []
    ).filter(
      (record) =>
        !invalidEndpoints.has(
          String(record.subscription?.endpoint || "")
        )
    );
  }
  const needsPersist =
    invalidEndpoints.size > 0 ||
    results.some((item) => !item.receipt.delivered);
  if (persist && needsPersist) {
    await saveDatabase();
  }
  return results.map((item) => item.receipt);
}

function queueFamilyPushBatch(familyCode, jobs) {
  if (!jobs.length) return;
  setImmediate(() => {
    deliverFamilyPushBatch(familyCode, jobs).catch(
      (error) =>
        console.error("Background push delivery failed", error)
    );
  });
}

async function processPushRetryQueue() {
  const now = Date.now();
  const entries = database.pushRetryQueue || [];
  const due = entries.filter(
    (entry) => entry.nextAttemptAt <= now
  );
  const remaining = entries.filter(
    (entry) => entry.nextAttemptAt > now
  );
  if (!due.length) return false;
  const results = await Promise.all(
    due.map(async (entry) => ({
      entry,
      result: await deliverPush(
        entry.subscription,
        entry.payload
      )
    }))
  );
  for (const { entry, result } of results) {
    if (result.status === "sent") continue;
    if (result.status === "invalid") {
      const endpoint = entry.subscription?.endpoint;
      for (const family of Object.values(database.families)) {
        family.subscriptions = (
          family.subscriptions || []
        ).filter(
          (record) =>
            record.subscription?.endpoint !== endpoint
        );
      }
      continue;
    }
    entry.attempts += 1;
    entry.lastError = result.error || "temporary failure";
    entry.updatedAt = new Date(now).toISOString();
    if (entry.attempts <= 3) {
      const retryDelayMs = [60_000, 300_000, 900_000][
        Math.max(0, entry.attempts - 1)
      ];
      entry.nextAttemptAt = now + retryDelayMs;
      remaining.push(entry);
    }
  }
  database.pushRetryQueue = remaining;
  return true;
}

function timeParts(date = new Date(), timeZone = "Asia/Shanghai") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const value = Object.fromEntries(
    parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value])
  );
  return {
    dateKey: `${value.year}-${value.month}-${value.day}`,
    time: `${value.hour === "24" ? "00" : value.hour}:${value.minute}`
  };
}

function minutesSinceMidnight(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function scheduleWasEditedAfterOccurrence(
  medication,
  current,
  timeZone,
  scheduledTime
) {
  const updatedMs = Date.parse(
    medication.reminderScheduleUpdatedAt || ""
  );
  if (!Number.isFinite(updatedMs)) return false;
  const updated = timeParts(
    new Date(updatedMs),
    timeZone || "Asia/Shanghai"
  );
  if (updated.dateKey !== current.dateKey) return false;
  return (
    minutesSinceMidnight(updated.time) >=
    minutesSinceMidnight(scheduledTime)
  );
}

function addDaysToDateKey(dateKey, days) {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function weekStartDateKey(dateKey) {
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  const weekday = date.getUTCDay();
  return addDaysToDateKey(dateKey, weekday === 0 ? -6 : 1 - weekday);
}

function buildWeeklySummary(snapshot) {
  const timeZone = snapshot.profile?.timeZone || "Asia/Shanghai";
  const todayKey = timeParts(new Date(), timeZone).dateKey;
  const weekStart = weekStartDateKey(todayKey);
  const events = new Map(
    (snapshot.doseEvents || []).map((event) => [event.id, event])
  );
  let scheduled = 0;
  let taken = 0;
  let missed = 0;
  let pending = 0;

  for (let offset = 0; offset < 7; offset += 1) {
    const dayKey = addDaysToDateKey(weekStart, offset);
    for (const medication of snapshot.medications || []) {
      if (medication.status !== "active") continue;
      if (medication.reminderEnabled === false) continue;
      if (medication.startDate && medication.startDate > dayKey) continue;
      if (medication.endDate && medication.endDate < dayKey) continue;
      for (const time of medication.times || []) {
        scheduled += 1;
        const doseId = `${dayKey}-${medication.id}-${time}`;
        const status = events.get(doseId)?.status;
        if (status === "taken") taken += 1;
        else if (status === "skipped") missed += 1;
        else pending += 1;
      }
    }
  }

  const parts = [`这周该吃 ${scheduled} 次，吃了 ${taken} 次`];
  if (missed) parts.push(`明确漏服 ${missed} 次`);
  if (pending) parts.push(`还有 ${pending} 次尚未确认`);
  return {
    weekStart,
    scheduled,
    taken,
    missed,
    pending,
    text: `${parts.join("，")}。`
  };
}

function medicationSupplyAlert(medication) {
  if (medication.status !== "active") return null;
  if (/按需/.test(String(medication.frequency || ""))) return null;
  const dailyDoses = Array.isArray(medication.times)
    ? medication.times.length
    : 0;
  const remaining = Number(medication.remainingDoses);
  if (
    !dailyDoses ||
    medication.remainingDoses === undefined ||
    !Number.isFinite(remaining) ||
    remaining < 0
  ) {
    return null;
  }
  const configured = Number(medication.refillReminderDays);
  const threshold =
    Number.isFinite(configured) && configured >= 1 && configured <= 30
      ? Math.round(configured)
      : 7;
  const daysRemaining = remaining / dailyDoses;
  if (daysRemaining > threshold) return null;
  return {
    remaining: Math.max(0, Math.floor(remaining)),
    daysRemaining,
    urgent: Math.max(0, Math.floor(remaining)) <= dailyDoses || daysRemaining <= 1
  };
}

function notificationScenario(record, snapshot) {
  const source = {
    ...(snapshot?.preferences || {}),
    ...(record || {})
  };
  return {
    locale: normalizeSpeechLocale(source.locale),
    dialect: normalizeSpeechDialect(source.chineseDialect),
    customDialectName: String(source.customDialectName || "")
      .trim()
      .slice(0, 24)
  };
}

function notificationDialectLabel(dialect, customDialectName) {
  if (dialect === "custom" && customDialectName) return customDialectName;
  return (
    DIALECT_PROMPT_LABELS[dialect] ||
    DIALECT_PROMPT_LABELS.mandarin
  );
}

function localizedReminderRelation(relation, locale) {
  const value = String(relation || "");
  if (locale === "en-US") {
    if (/饭前/.test(value)) return "before meals";
    if (/饭后/.test(value)) return "after meals";
    if (/随餐/.test(value)) return "with meals";
    if (/睡前/.test(value)) return "before bed";
    return "as prescribed";
  }
  if (locale === "ko-KR") {
    if (/饭前/.test(value)) return "식전";
    if (/饭后/.test(value)) return "식후";
    if (/随餐/.test(value)) return "식사와 함께";
    if (/睡前/.test(value)) return "취침 전";
    return "처방대로";
  }
  return value || "按处方使用";
}

function localizedDoseReminderTitle(scenario, delta) {
  if (scenario.locale === "en-US") {
    return delta === 0 ? "Time for Your Medicine" : "Medication Reminder";
  }
  if (scenario.locale === "ko-KR") {
    return delta === 0 ? "약 먹을 시간입니다" : "복약 다시 알림";
  }
  if (delta !== 0) return "再提醒一次";
  const dialectTitle = {
    northeastern: "该吃药啦",
    beijing: "到吃药点儿了",
    tianjin: "到吃药点儿啦",
    hebei: "该吃药啦",
    henanese: "到吃药点儿了",
    shandong: "该吃药咧",
    shanxi: "该吃药咧",
    shaanxi: "到吃药点儿了",
    gansu: "该吃药了",
    sichuan: "该吃药了哈",
    chongqing: "该吃药了哈",
    yunnan: "该吃药咯",
    guizhou: "该吃药咯",
    hubei: "该吃药了",
    hunan: "该吃药哒",
    jiangxi: "该吃药哩",
    anhui: "该吃药了",
    jiangsu: "该吃药了",
    zhejiang: "好吃药嘞",
    shanghainese: "好吃药唻",
    cantonese: "够钟食药啦",
    chaoshan: "爱食药了",
    minnan: "爱食药啊",
    fuzhou: "着食药了",
    putian: "爱食药咯",
    hakka: "好食药咧",
    hainan: "爱食药咯",
    guangxi: "该吃药了",
    taiwan: "该吃药啊"
  };
  return dialectTitle[scenario.dialect] || "到吃药时间啦";
}

function localizedWeeklyPush(record, snapshot, summary) {
  const scenario = notificationScenario(record, snapshot);
  const elderName =
    snapshot.elderName ||
    ({ "en-US": "Elder", "ko-KR": "어르신", "zh-CN": "老人" }[
      scenario.locale
    ]);
  if (scenario.locale === "en-US") {
    const parts = [
      `${summary.scheduled} doses scheduled`,
      `${summary.taken} taken`
    ];
    if (summary.missed) parts.push(`${summary.missed} explicitly missed`);
    if (summary.pending) parts.push(`${summary.pending} unconfirmed`);
    return {
      title: `${elderName}'s Weekly Medication Summary`,
      body: `${parts.join(", ")}.`
    };
  }
  if (scenario.locale === "ko-KR") {
    const parts = [
      `예정 ${summary.scheduled}회`,
      `복용 ${summary.taken}회`
    ];
    if (summary.missed) parts.push(`명시적 누락 ${summary.missed}회`);
    if (summary.pending) parts.push(`미확인 ${summary.pending}회`);
    return {
      title: `${elderName}님의 이번 주 복약 요약`,
      body: `${parts.join(", ")}입니다.`
    };
  }
  return {
    title: `${elderName}本周用药小结`,
    body:
      scenario.dialect === "mandarin"
        ? summary.text
        : `${summary.text}（${notificationDialectLabel(
            scenario.dialect,
            scenario.customDialectName
          )}语音场景已开启）`
  };
}

function localizedRefillPush(record, snapshot, medication, supply, approxDays) {
  const scenario = notificationScenario(record, snapshot);
  if (scenario.locale === "en-US") {
    return {
      title: "Medicine Running Low",
      body: supply.urgent
        ? `${medication.name} has ${supply.remaining} doses left and may run out today or tomorrow. Contact a doctor or pharmacist for a refill as soon as possible.`
        : `${medication.name} has about ${supply.remaining} doses left, roughly ${approxDays} days at the current schedule. Contact a doctor or pharmacist early for a refill.`
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: "약이 곧 떨어집니다",
      body: supply.urgent
        ? `${medication.name}이(가) ${supply.remaining}회 남았고 현재 일정대로면 오늘이나 내일 떨어질 수 있습니다. 가능한 한 빨리 의사나 약사에게 처방을 문의하세요.`
        : `${medication.name}이(가) 약 ${supply.remaining}회 남아 현재 일정으로 약 ${approxDays}일분입니다. 미리 의사나 약사에게 처방을 문의하세요.`
    };
  }
  const urgentBody = `${medication.name}只剩 ${supply.remaining} 次，按当前计划今天或明天可能吃完，请尽快联系医生或药师开药。`;
  const soonBody = `${medication.name}约剩 ${supply.remaining} 次，按当前计划约够 ${approxDays} 天，请提前联系医生或药师开药。`;
  return {
    title: "药快吃完了",
    body: supply.urgent ? urgentBody : soonBody
  };
}

function localizedDosePush(record, snapshot, medication, delta) {
  const scenario = notificationScenario(record, snapshot);
  return {
    title: localizedDoseReminderTitle(scenario, delta),
    body: [
      medication.name,
      medication.dosage,
      localizedReminderRelation(medication.relation, scenario.locale)
    ]
      .filter(Boolean)
      .join(" · ")
  };
}

function snoozedReminderAtMs(dose) {
  if (dose?.status !== "later") {
    return Number.NaN;
  }
  const stored = Date.parse(dose.snoozedUntil || "");
  if (Number.isFinite(stored)) return stored;
  const scheduled = Date.parse(dose.scheduledAt || "");
  const updated = Date.parse(dose.updatedAt || "");
  const base = Number.isFinite(updated)
    ? updated
    : Number.isFinite(scheduled)
      ? scheduled
      : 0;
  return Math.max(
    Number.isFinite(scheduled) ? scheduled : 0,
    base + REMINDER_SNOOZE_MS
  );
}

function localizedUnconfirmedPush(record, snapshot, medication) {
  const scenario = notificationScenario(record, snapshot);
  const medicineLabel =
    snapshot.consent.shareMedicationSummary
      ? medication.name
      : scenario.locale === "en-US"
        ? "A medication"
        : scenario.locale === "ko-KR"
          ? "복약 1건"
          : "一次用药";
  if (scenario.locale === "en-US") {
    return {
      title: "An Elder Medication Is Still Unconfirmed",
      body: `${medicineLabel} is past its reminder time. Review the summary first; do not mark it as taken on the elder's behalf.`
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: "어르신의 복약이 아직 확인되지 않았습니다",
      body: `${medicineLabel}의 알림 시간이 지났습니다. 먼저 요약을 확인하고 어르신 대신 복용 완료로 표시하지 마세요.`
    };
  }
  return {
    title: "老人有一次用药尚未确认",
    body: `${medicineLabel} 已超过提醒时间，请先查看摘要，不代替老人确认已服药。`
  };
}

function localizedConcernPush(record, snapshot, elderName) {
  const scenario = notificationScenario(record, snapshot);
  const name =
    String(elderName || snapshot.elderName || "").slice(0, 20) ||
    (scenario.locale === "en-US"
      ? "The older adult"
      : scenario.locale === "ko-KR"
        ? "어르신"
        : "老人");
  if (scenario.locale === "en-US") {
    return {
      title: `${name} reported feeling unwell`,
      body: "Open the family summary to check their condition and medication information."
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: `${name}이(가) 몸이 불편하다고 알렸습니다`,
      body: "가족 요약을 열어 현재 상태와 복약 정보를 확인하세요."
    };
  }
  return {
    title: `${name}说不舒服`,
    body: "请打开家属摘要查看当前身体状态和用药情况。"
  };
}

function localizedFamilyRequestPush(record, snapshot, body) {
  const scenario = notificationScenario(record, snapshot);
  const elderName =
    String(body.elderName || snapshot.elderName || "").slice(0, 20) ||
    (scenario.locale === "en-US"
      ? "The older adult"
      : scenario.locale === "ko-KR"
        ? "어르신"
        : "老人");
  if (body.type === "contact") {
    if (scenario.locale === "en-US") {
      return {
        title: `${elderName} asked for a callback`,
        body: "Open the family message center and call back as soon as possible."
      };
    }
    if (scenario.locale === "ko-KR") {
      return {
        title: `${elderName}님이 전화 회신을 요청했습니다`,
        body: "가족 메시지 화면을 열고 최대한 빨리 전화해 주세요."
      };
    }
    return {
      title: `${elderName}请您尽快回电话`,
      body: "请打开家属端家庭消息，尽快联系老人。"
    };
  }
  if (scenario.locale === "en-US") {
    return {
      title: `${elderName} asked the family for help`,
      body: "Open the family message center to review the request and reply."
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: `${elderName}님이 가족에게 도움을 요청했습니다`,
      body: "가족 메시지 화면에서 요청 내용을 확인하고 답장해 주세요."
    };
  }
  return {
    title: `${elderName}请家人协助开药或取药`,
    body: "请打开家属端家庭消息查看请求并及时回复。"
  };
}

function localizedElderMessagePush(record, snapshot, body) {
  const scenario = notificationScenario(record, snapshot);
  const elderName =
    String(body.senderName || snapshot.elderName || "").slice(0, 20) ||
    (scenario.locale === "en-US"
      ? "The older adult"
      : scenario.locale === "ko-KR"
        ? "어르신"
        : "老人");
  const preview = String(body.message || "")
    .trim()
    .slice(0, 120);
  if (scenario.locale === "en-US") {
    return {
      title: `New message from ${elderName}`,
      body: preview || "Open the family message center to view it."
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: `${elderName}님의 새 메시지`,
      body: preview || "가족 메시지 화면에서 내용을 확인하세요."
    };
  }
  return {
    title: `${elderName}给您发来新消息`,
    body: preview || "请打开家庭消息查看并回复。"
  };
}

function localizedFamilyReplyPush(record, snapshot, body) {
  const scenario = notificationScenario(record, snapshot);
  const sender =
    String(body.senderName || "家属").slice(0, 30);
  const preview = String(body.message || "")
    .trim()
    .slice(0, 120);
  if (scenario.locale === "en-US") {
    return {
      title: `New reply from ${sender}`,
      body: preview || "Open the family message panel to read it."
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: `${sender}님의 새 답장`,
      body: preview || "가족 메시지에서 내용을 확인하세요."
    };
  }
  return {
    title: `${sender}回复了您`,
    body: preview || "请打开家庭消息查看。"
  };
}

function localizedRefillRequestPush(record, snapshot, body) {
  const scenario = notificationScenario(record, snapshot);
  const medicationName = String(body.medicationName || "").slice(0, 80);
  const remaining = Number.isFinite(Number(body.remainingDoses))
    ? Math.max(0, Math.floor(Number(body.remainingDoses)))
    : null;
  const days = Number.isFinite(Number(body.daysRemaining))
    ? Math.max(0, Math.ceil(Number(body.daysRemaining)))
    : null;
  const urgent = body.urgent === true || (days !== null && days <= 1);
  const elderName =
    String(body.elderName || snapshot.elderName || "").slice(0, 20) ||
    (scenario.locale === "en-US"
      ? "The older adult"
      : scenario.locale === "ko-KR"
        ? "어르신"
        : "老人");
  if (scenario.locale === "en-US") {
    return {
      title: "Medicine Refill Requested",
      body: `${elderName} asks for help refilling ${medicationName}${
        remaining !== null ? `, with ${remaining} doses left` : ""
      }. ${urgent ? "Contact the doctor or pharmacist as soon as possible." : "Please arrange a refill in advance."}`
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: "약 처방 도움 요청",
      body: `${elderName}님이 ${medicationName} 처방을 도와달라고 요청했습니다${
        remaining !== null ? ` (${remaining}회 남음)` : ""
      }. ${urgent ? "가능한 한 빨리 의사나 약사에게 문의하세요." : "미리 처방을 준비해 주세요."}`
    };
  }
  return {
    title: "药快吃完了",
    body:
      remaining !== null
        ? `${elderName}请您帮忙给${medicationName}开药，只剩 ${remaining} 次${
            days !== null ? `，按当前计划约够 ${days} 天` : ""
          }。`
        : "老人请您帮忙安排开药，请打开家属摘要查看详情。"
  };
}

function localizedDiscomfortPush(record, snapshot, body) {
  const scenario = notificationScenario(record, snapshot);
  const symptomLabels = {
    en: {
      dizziness: "dizziness",
      chest_tightness: "chest tightness",
      stomach: "stomach discomfort",
      bleeding: "bleeding",
      other: "other discomfort"
    },
    ko: {
      dizziness: "어지러움",
      chest_tightness: "가슴 답답함",
      stomach: "위 불편",
      bleeding: "출혈",
      other: "기타 불편"
    },
    zh: {
      dizziness: "头晕",
      chest_tightness: "胸闷",
      stomach: "胃不舒服",
      bleeding: "出血",
      other: "其他"
    }
  };
  const labels =
    scenario.locale === "en-US"
      ? symptomLabels.en
      : scenario.locale === "ko-KR"
        ? symptomLabels.ko
        : symptomLabels.zh;
  const symptoms = Array.isArray(body.symptomCodes)
    ? Array.from(
        new Set(
          body.symptomCodes
            .map((code) => labels[code])
            .filter(Boolean)
        )
      )
    : [];
  const symptomsText =
    symptoms.length > 0
      ? symptoms.join(scenario.locale === "zh-CN" ? "、" : ", ")
      : labels.other;
  const note = String(body.note || "").trim().slice(0, 500);
  const elderName =
    String(body.elderName || snapshot.elderName || "").slice(0, 20) ||
    (scenario.locale === "en-US"
      ? "The older adult"
      : scenario.locale === "ko-KR"
        ? "어르신"
        : "老人");
  if (scenario.locale === "en-US") {
    return {
      title: "Discomfort After Medication",
      body: `${elderName} reported ${symptomsText}.${note ? ` Note: ${note}` : ""} Open the visit summary for details.`
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: "복약 후 불편 기록",
      body: `${elderName}님이 ${symptomsText}을(를) 기록했습니다.${note ? ` 추가 설명: ${note}` : ""} 진료 요약에서 자세히 확인하세요.`
    };
  }
  return {
    title: "服药后不舒服",
    body: `${elderName}记录了：${symptomsText}。${note ? `补充：${note}` : "请查看复诊摘要。"}`
  };
}

function localizedSosPush(record, snapshot, body) {
  const scenario = notificationScenario(record, snapshot);
  const elderName =
    String(body.elderName || "").slice(0, 20) ||
    (scenario.locale === "en-US"
      ? "Older adult"
      : scenario.locale === "ko-KR"
        ? "어르신"
        : "老人");
  const allergies = Array.isArray(body.allergies)
    ? body.allergies.filter(Boolean)
    : [];
  const medications = Array.isArray(body.medications)
    ? body.medications.filter(Boolean).slice(0, 8)
    : [];
  const emergencyNumber = ["120", "110"].includes(
    String(body.emergencyNumber || "")
  )
    ? String(body.emergencyNumber)
    : "";
  if (scenario.locale === "en-US") {
    return {
      title: emergencyNumber
        ? `Emergency Call Requested: ${emergencyNumber}`
        : `Emergency Help: ${elderName}`,
      body: `${emergencyNumber ? `The older adult pressed one-click call ${emergencyNumber}. ` : ""}Age: ${Number(body.age) || "not entered"}; allergies: ${
        allergies.length ? allergies.join(", ") : "none recorded"
      }; current medicines: ${
        medications.length
          ? medications.join(", ")
          : "none recorded"
      }`
    };
  }
  if (scenario.locale === "ko-KR") {
    return {
      title: emergencyNumber
        ? `긴급 전화 요청: ${emergencyNumber}`
        : `긴급 도움: ${elderName}`,
      body: `${emergencyNumber ? `어르신이 ${emergencyNumber} 원클릭 전화를 눌렀습니다. ` : ""}나이: ${Number(body.age) || "미입력"}; 알레르기: ${
        allergies.length ? allergies.join(", ") : "기록 없음"
      }; 현재 복용 약: ${
        medications.length
          ? medications.join(", ")
          : "기록 없음"
      }`
    };
  }
  return {
    title: emergencyNumber
      ? `紧急电话请求：${emergencyNumber}`
      : `紧急求助：${elderName}`,
    body: `${emergencyNumber ? `老人已点击一键拨打 ${emergencyNumber}。` : ""}年龄 ${Number(body.age) || "未填写"}；过敏：${
      allergies.length ? allergies.join("、") : "未记录"
    }；当前药物：${
      medications.length
        ? medications.join("、")
        : "未记录"
    }`
  };
}

async function checkReminders() {
  runtimeMetrics.reminderRuns += 1;
  runtimeMetrics.lastReminderRunAt = new Date().toISOString();
  let changed = await processPushRetryQueue();
  for (const [familyCode, family] of Object.entries(database.families)) {
    const snapshot = family.snapshot;
    if (!snapshot?.consent) continue;
    const activeAlerts = pruneHandledAlerts(snapshot.familyAlerts || []);
    if (activeAlerts.length !== (snapshot.familyAlerts || []).length) {
      snapshot.familyAlerts = activeAlerts;
      family.revision = (family.revision || 0) + 1;
      changed = true;
    }
    const current = timeParts(
      new Date(),
      snapshot.profile?.timeZone || "Asia/Shanghai"
    );
    const weekStart = weekStartDateKey(current.dateKey);
    const weekday = new Date(`${current.dateKey}T12:00:00.000Z`).getUTCDay();
    const nowMinute = minutesSinceMidnight(current.time);
    const pushJobs = [];

    if (
      weekday === 0 &&
      nowMinute >= 19 * 60 &&
      snapshot.consent.shareMedicationSummary &&
      snapshot.consent.shareMissedDose
    ) {
      const summary = buildWeeklySummary(snapshot);
      const weeklyKey = `weekly-summary:${familyCode}:${weekStart}`;
      if (!database.sentReminders[weeklyKey]) {
        const familySubscriptions = (family.subscriptions || []).filter(
          (item) => item.role === "family"
        );
        for (const record of familySubscriptions) {
          const copy = localizedWeeklyPush(record, snapshot, summary);
          pushJobs.push({
            subscription: record.subscription,
            payload: {
              title: copy.title,
              body: copy.body,
              url: "/family",
              tag: weeklyKey,
              locale: notificationScenario(
                record,
                snapshot
              ).locale
            }
          });
        }
        database.sentReminders[weeklyKey] = Date.now();
        changed = true;
      }
    }

    for (const medication of snapshot.medications || []) {
      const supply = medicationSupplyAlert(medication);
      if (!supply) continue;
      const refillKey = `refill-reminder:${familyCode}:${medication.id}:${weekStart}`;
      if (database.sentReminders[refillKey]) continue;
      const recipients = (family.subscriptions || []).filter(
        (item) =>
          item.role === "elder" ||
          (item.role === "family" &&
            snapshot.consent.shareMedicationSummary)
      );
      const approxDays = Math.max(0, Math.ceil(supply.daysRemaining));
      for (const record of recipients) {
        const copy = localizedRefillPush(
          record,
          snapshot,
          medication,
          supply,
          approxDays
        );
        pushJobs.push({
          subscription: record.subscription,
          payload: {
            title: copy.title,
            body: copy.body,
            url:
              record.role === "family"
                ? "/family"
                : `/medications/${encodeURIComponent(medication.id)}`,
            tag: refillKey,
            locale: notificationScenario(
              record,
              snapshot
            ).locale
          }
        });
      }
      database.sentReminders[refillKey] = Date.now();
      changed = true;
    }

    for (const medication of snapshot.medications || []) {
      if (medication.status !== "active") continue;
      if (medication.reminderEnabled === false) continue;
      for (const time of medication.times || []) {
        if (
          scheduleWasEditedAfterOccurrence(
            medication,
            current,
            snapshot.profile?.timeZone || "Asia/Shanghai",
            time
          )
        ) {
          continue;
        }
        const dueMinute = minutesSinceMidnight(time);
        const nowMinute = minutesSinceMidnight(current.time);
        const delta = nowMinute - dueMinute;
        if (delta < 0 || delta > 15) continue;
        const doseId = `${current.dateKey}-${medication.id}-${time}`;
        const dose = (snapshot.doseEvents || []).find((item) => item.id === doseId);
        if (
          ["taken", "skipped", "unsure", "later"].includes(
            dose?.status
          )
        ) {
          continue;
        }
        const reminderKey = `${current.dateKey}:${familyCode}:${medication.id}:${time}`;
        if (
          database.sentReminders[reminderKey] ||
          database.sentReminders[`${reminderKey}:0`] ||
          database.sentReminders[`${reminderKey}:5`]
        ) {
          continue;
        }

        const elderSubscriptions = (family.subscriptions || []).filter(
          (item) => item.role === "elder"
        );
        for (const record of elderSubscriptions) {
          const copy = localizedDosePush(
            record,
            snapshot,
            medication,
            delta
          );
          pushJobs.push({
            subscription: record.subscription,
            payload: {
              title: copy.title,
              body: copy.body,
              url: "/today",
              tag: doseId,
              locale: notificationScenario(
                record,
                snapshot
              ).locale
            }
          });
        }
        database.sentReminders[reminderKey] = Date.now();
        changed = true;
      }
    }

    for (const medication of snapshot.medications || []) {
      if (medication.status !== "active") continue;
      if (medication.reminderEnabled === false) continue;
      for (const time of medication.times || []) {
        const doseId = `${current.dateKey}-${medication.id}-${time}`;
        const dose = (snapshot.doseEvents || []).find(
          (item) => item.id === doseId
        );
        const snoozedAtMs = snoozedReminderAtMs(dose);
        if (!Number.isFinite(snoozedAtMs)) continue;
        const deltaMs = Date.now() - snoozedAtMs;
        if (deltaMs < 0 || deltaMs > 15 * 60 * 1000) {
          continue;
        }
        const snoozeKey = `snooze:${current.dateKey}:${familyCode}:${medication.id}:${time}:${snoozedAtMs}`;
        if (database.sentReminders[snoozeKey]) continue;
        const elderSubscriptions = (
          family.subscriptions || []
        ).filter((item) => item.role === "elder");
        const deltaMinutes = Math.max(
          1,
          Math.floor(deltaMs / 60000)
        );
        for (const record of elderSubscriptions) {
          const copy = localizedDosePush(
            record,
            snapshot,
            medication,
            deltaMinutes
          );
          pushJobs.push({
            subscription: record.subscription,
            payload: {
              title: copy.title,
              body: copy.body,
              url: "/today",
              tag: `${doseId}-snooze-${snoozedAtMs}`,
              locale: notificationScenario(
                record,
                snapshot
              ).locale
            }
          });
        }
        database.sentReminders[snoozeKey] = Date.now();
        changed = true;
      }
    }

    if (snapshot.consent.shareMissedDose) {
      for (const medication of snapshot.medications || []) {
        if (medication.status !== "active") continue;
        if (medication.reminderEnabled === false) continue;
        for (const time of medication.times || []) {
          const delta = minutesSinceMidnight(current.time) - minutesSinceMidnight(time);
          if (delta < 90 || delta > 180) continue;
          const doseId = `${current.dateKey}-${medication.id}-${time}`;
          const dose = (snapshot.doseEvents || []).find((item) => item.id === doseId);
          if (dose?.status === "taken" || dose?.status === "skipped") continue;
          const alertKey = `family-alert:${current.dateKey}:${familyCode}:${medication.id}:${time}`;
          if (database.sentReminders[alertKey]) continue;
          const familySubscriptions = (family.subscriptions || []).filter(
            (item) => item.role === "family"
          );
          for (const record of familySubscriptions) {
            const copy = localizedUnconfirmedPush(
              record,
              snapshot,
              medication
            );
            pushJobs.push({
              subscription: record.subscription,
              payload: {
                title: copy.title,
                body: copy.body,
                url: "/family",
                tag: alertKey,
                locale: notificationScenario(
                  record,
                  snapshot
                ).locale
              }
            });
          }
          database.sentReminders[alertKey] = Date.now();
          changed = true;
        }
      }
    }

    if (pushJobs.length) {
      await deliverFamilyPushBatch(
        familyCode,
        pushJobs,
        { persist: false }
      );
    }
    const subscriptions = family.subscriptions || [];
    const cleanedSubscriptions = subscriptions.filter(
      (subscription) => !subscription.invalid
    );
    if (cleanedSubscriptions.length !== subscriptions.length) {
      family.subscriptions = cleanedSubscriptions;
      changed = true;
    }
  }
  if (changed) await saveDatabase();
}

function getAiKey() {
  return process.env.AI_API_KEY || process.env.DASHSCOPE_API_KEY || "";
}

function getAiBaseUrl() {
  return (
    process.env.AI_BASE_URL ||
    (process.env.DASHSCOPE_API_KEY
      ? "https://dashscope.aliyuncs.com/compatible-mode/v1"
      : "https://api.openai.com/v1")
  ).replace(/\/$/, "");
}

function getTextModel() {
  return process.env.AI_MODEL || process.env.QWEN_TEXT_MODEL || "";
}

function getVisionModel() {
  return (
    process.env.AI_VISION_MODEL ||
    process.env.QWEN_VISION_MODEL ||
    getTextModel() ||
    "gpt-4.1-mini"
  );
}

function getAsrModel() {
  return (
    process.env.QWEN_ASR_MODEL ||
    process.env.AI_ASR_MODEL ||
    "qwen3-asr-flash"
  );
}

function isAiConfigured() {
  return Boolean(getAiKey() && getTextModel());
}

function hasAiKey() {
  return Boolean(getAiKey());
}

function parseModelJson(content) {
  const cleaned = String(content || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("模型返回格式不正确");
  }
}

async function callVisionIdentification(imageDataUrl, mode) {
  const baseUrl = getAiBaseUrl();
  const model = getVisionModel();
  const subject =
    mode === "auto"
      ? "药品包装、说明书、处方笺、散装药片胶囊，或中药材、中草药、饮片实物"
      : mode === "herb"
      ? "中药材、中草药或饮片实物"
      : "药品包装、瓶身标签、铝箔板、散装药片胶囊、说明书或处方笺";
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${getAiKey()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 2400,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "你是谨慎的药品与中药材图文识别器。先判断照片是西药、中药饮片还是混合对象，再定位每一个独立包装或独立实物。先识别包装或标签主要文字的语言（zh-CN、en-US 或 ko-KR），并保持标签原文，不要因为界面语言而强制改写药名。包装药品要逐字读取最具体名称；中药材要结合形态、颜色、质地和排列特征列出可能名称，不能只凭相似外观给单一结论。品牌名、商品名、通用名、炮制规格和生产企业必须区分。只输出照片中确实可见的信息，不诊断、不推荐剂量、不提供处方，也不得凭名称猜测价格。看不清时降低置信度并说明原因。必须输出 JSON。"
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `请逐项识别照片中的所有${subject}。不同包装、不同颜色、不同药名或不同药材分别作为独立条目；同一对象重复出现只输出一次。照片含西药、中药材或相关用药资料时，isMedicine 均应为 true；仅在完全无关时才为 false。detectedLanguage 必须只填 zh-CN、en-US 或 ko-KR，表示照片中主要文字的真实语言，不按界面语言猜测；labelText 必须原样转录可见文字，不翻译；name 尽量保留包装原文，可另给通用名，不要因界面语言改写成其他语言。输出 JSON：{"detectedLanguage":"zh-CN、en-US 或 ko-KR","isMedicine":true或false,"rejectionReason":"仅在与药品或药材无关时说明原因","candidates":[{"name":"核实后的药名或药材名","confidence":0到1,"visibleFeatures":["名称附近文字或辨识特征"]}],"medicines":[{"position":"例如：上/中/下或左/右","name":"西药填最完整药名，中药材填最可能的标准药材名","genericName":"西药通用名或药材别名，没有则留空","activeIngredient":"西药有效成分；中药可填已知主要成分，不确定则留空","labelText":"包装或药材可见原文/特征","singleDose":"西药仅填明确写出的每次实际服用量；中药不得推荐自行剂量","dosage":"仅填包装可见规格，不把包装数量当单次剂量","price":"只填包装或价签明确可见价格","dosageForm":"西药剂型；中药可填饮片、果实、根茎等形态","strength":"单片或单粒规格","packageSpec":"包装数量","frequency":"西药明确频次，否则留空","relation":"明确写出的服用时机，否则留空","instructions":"仅摘录可见说明；中药不得生成自行煎服方案","confidence":0到1,"visibleFeatures":["用于区分对象的可见特征"]}],"summary":"不超过120字的谨慎结论","cautions":["需要人工核实的点"]}。逐项检查是否遗漏后方对象。中药材形态相似时列出可能候选并说明不能只凭照片确定；西药优先读取每个包装文字，不估算价格。`
            },
            {
              type: "image_url",
              image_url: { url: imageDataUrl, detail: "high" }
            }
          ]
        }
      ]
    })
  });
  if (!response.ok) {
    throw new Error(`视觉模型返回 ${response.status}`);
  }
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  const parsed = parseModelJson(content);
  const parsedMedicines = Array.isArray(parsed.medicines)
    ? parsed.medicines
    : parsed.medicine && typeof parsed.medicine === "object"
      ? [parsed.medicine]
      : [];
  const medicines = parsedMedicines
    .filter((item) => item && typeof item.name === "string" && item.name.trim())
    .slice(0, 10)
    .map((item) => ({
      position: String(item.position || "").slice(0, 30),
      name: String(item.name || "").slice(0, 50),
      genericName: String(item.genericName || "").slice(0, 50),
      activeIngredient: String(item.activeIngredient || "").slice(0, 80),
      singleDose: String(item.singleDose || "").slice(0, 80),
      dosage: String(item.dosage || "").slice(0, 80),
      price: String(item.price || "").slice(0, 40),
      dosageForm: String(item.dosageForm || "").slice(0, 40),
      strength: String(item.strength || "").slice(0, 80),
      packageSpec: String(item.packageSpec || "").slice(0, 80),
      frequency: String(item.frequency || "").slice(0, 40),
      relation: String(item.relation || "").slice(0, 30),
      instructions: String(item.instructions || "").slice(0, 500),
      labelText: String(item.labelText || "").slice(0, 800),
      confidence:
        typeof item.confidence === "number"
          ? Math.max(0, Math.min(1, item.confidence))
          : 0,
      visibleFeatures: Array.isArray(item.visibleFeatures)
        ? item.visibleFeatures
            .filter((value) => typeof value === "string")
            .slice(0, 6)
        : []
    }));
  const candidateMap = new Map();
  for (const candidate of Array.isArray(parsed.candidates)
    ? parsed.candidates
    : []) {
    if (!candidate || typeof candidate.name !== "string") continue;
    const name = candidate.name.trim().slice(0, 40);
    const key = name.toLowerCase().replace(/[\s，。,.、:：;；()（）]/g, "");
    if (name && !candidateMap.has(key)) {
      candidateMap.set(key, { ...candidate, name });
    }
  }
  for (const medicine of medicines) {
    const key = medicine.name
      .toLowerCase()
      .replace(/[\s，。,.、:：;；()（）]/g, "");
    if (key && !candidateMap.has(key)) {
      candidateMap.set(key, {
        name: medicine.name,
        confidence: medicine.confidence,
        visibleFeatures: medicine.visibleFeatures
      });
    }
  }
  return {
    detectedLanguage:
      typeof parsed.detectedLanguage === "string"
        ? parsed.detectedLanguage.slice(0, 16)
        : "",
    isMedicine:
      typeof parsed.isMedicine === "boolean" ? parsed.isMedicine : null,
    rejectionReason:
      typeof parsed.rejectionReason === "string"
        ? parsed.rejectionReason.slice(0, 160)
        : "",
    candidates: Array.from(candidateMap.values())
      .filter((item) => item && typeof item.name === "string")
      .slice(0, 10)
      .map((item) => ({
        name: item.name.slice(0, 40),
        confidence:
          typeof item.confidence === "number"
            ? Math.max(0, Math.min(1, item.confidence))
            : 0,
        visibleFeatures: Array.isArray(item.visibleFeatures)
          ? item.visibleFeatures
              .filter((value) => typeof value === "string")
              .slice(0, 5)
          : []
      })),
    summary:
      typeof parsed.summary === "string" ? parsed.summary.slice(0, 300) : "",
    cautions: Array.isArray(parsed.cautions)
      ? parsed.cautions.filter((value) => typeof value === "string").slice(0, 5)
      : [],
    medicines,
    medicine: medicines[0],
    mode: "live"
  };
}

async function callHandwritingRecognition(imageDataUrl) {
  const response = await fetch(`${getAiBaseUrl()}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${getAiKey()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: getVisionModel(),
      temperature: 0,
      max_tokens: 300,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "你是多语言手写转录器。自动识别白色画布上的中文、英文和韩文手写内容。只转录黑色手写文字，保持原本语言、原文、药名和必要的词间空格；不翻译、不回答问题、不补全不确定内容、不诊断、不给建议。画布已经裁剪到主要笔迹；即使只有一个字或词、字迹不规整或笔画断开，也要按最接近的文字转录，不要因为字数少返回空。确实无法辨认时才返回空文本。必须输出 JSON。"
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: '请转录这张手写画布，自动按实际书写语言（中文、英文或韩文）输出 {"text":"转录文字"}。保留英语和韩语的词间空格，单字或单词也要返回，不要翻译，不要添加解释。'
            },
            {
              type: "image_url",
              image_url: { url: imageDataUrl, detail: "high" }
            }
          ]
        }
      ]
    })
  });
  if (!response.ok) {
    throw new Error(`手写识别模型返回 ${response.status}`);
  }
  const payload = await response.json();
  const parsed = parseModelJson(payload.choices?.[0]?.message?.content);
  return {
    text: typeof parsed.text === "string" ? parsed.text.trim().slice(0, 200) : ""
  };
}

const DIALECT_PROMPT_LABELS = {
  mandarin: "普通话",
  northeastern: "东北话",
  beijing: "北京话",
  hebei: "河北话",
  henanese: "河南话",
  shandong: "山东话",
  tianjin: "天津话",
  shanxi: "山西话（晋语）",
  sichuan: "四川话",
  chongqing: "重庆话",
  yunnan: "云南话",
  guizhou: "贵州话",
  hubei: "湖北话",
  shaanxi: "陕西话",
  gansu: "甘肃/宁夏话",
  anhui: "安徽话",
  jiangsu: "江苏话",
  zhejiang: "浙江话",
  cantonese: "粤语",
  chaoshan: "潮汕话",
  shanghainese: "上海话（吴语）",
  minnan: "闽南语",
  fuzhou: "福州话（闽东）",
  putian: "莆仙话",
  hakka: "客家话",
  hainan: "海南话",
  guangxi: "广西平话",
  taiwan: "台湾话",
  hunan: "湖南话（湘语）",
  jiangxi: "江西话（赣语）"
};

const DIALECT_STYLE_GUIDES = {
  northeastern:
    "用东北官话口语：咱、甭、咋、麻溜、整明白、不得劲、拿不准、搭把手；语序自然直爽。",
  beijing:
    "用北京话口语：您、甭、得嘞、麻利儿、门儿清、这儿、拿不准、搭把手；不要写成舞台腔或普通话书面语。",
  hebei:
    "用河北口语：咱、甭、自个儿、咋办、不得劲、拿不准、瞅瞅、掺着吃；避免通用普通话模板。",
  henanese:
    "用河南话口语：恁、俺、甭、咋弄、中不中、不得劲、先生、核对核计；不要夹普通话连接词。",
  shandong:
    "用山东口语：咱、甭、咋办、弄不明白、不得劲、拿不准、搭把手；保持朴实直白。",
  tianjin:
    "用天津话口语：您了、甭、嘛、介事、麻利儿、不得劲儿、掰扯、拿不准；不要演成北京话。",
  shanxi:
    "用山西方言（晋语）：咱、甭、甚、咋、甚会儿、不得劲、拿不准、核计；不要换成陕西话或普通话。",
  sichuan:
    "用四川话口语：莫、啥子、咋个、整不明白、不得劲、要得、稳当；不要写成重庆话或普通话书面语。",
  chongqing:
    "用重庆话口语：莫、啷个、整不明白、不得劲、斗、马上、稳当；不要混入成都腔的固定套话。",
  yunnan:
    "用云南话口语：莫、哪样、咋个整、款清楚、要得、板扎、不得劲；不要套用四川话模板。",
  guizhou:
    "用贵州话口语：莫、哪样、咋个搞、搞不清、不得劲、安逸；不要整段照搬普通话。",
  hubei:
    "用湖北话口语：莫、么事、么样、晓得、不得劲、搞不清、搭把手；不要混入四川话腔调。",
  shaanxi:
    "用陕西话口语：额、嫑、咋咧、弄不清、不得劲、克里马擦、拿不准；不要夹普通话套句。",
  gansu:
    "用甘肃/宁夏兰银官话口语：嫑、咋咧、先生、弄不清、不得劲、能成；不要照搬陕西话或普通话。",
  anhui:
    "用安徽口语：莫、么事、咋搞、先生、搞不清、不得劲、拿不准；不要只用普通话加语气词。",
  jiangsu:
    "用江苏日常口语：莫、阿要、多大事啊、先生、搞不清、不得劲、拿不准；不要冒充四川话或粤语。",
  zhejiang:
    "用浙江吴语口语：覅、勿、哪能、勿清爽、勿适意、药钿、一记；不要写成上海话或普通话。",
  cantonese:
    "用地道粤语书面口语：唔好、冇、点解、点做、食药、搵医生、睇、而家、唔清楚；不要把粤语词改回普通话。",
  chaoshan:
    "用潮汕话口语：汝、我、莫、爱、食、呾、做呢、底时、家己、无清楚、紧；不要混入普通话或广府粤语。",
  shanghainese:
    "用上海话口语：侬、覅、勿、哪能、清爽、适意、辰光、一记、药钿；不要用普通话书面词替换。",
  minnan:
    "用闽南语口语：汝、毋通、袂记、按怎、食、佮、紧、无清楚、囝；不要夹普通话长句。",
  fuzhou:
    "用福州话（闽东）口语：汝、伓通、食、共、其、乜候、勿清、紧；不要改成闽南话或普通话。",
  putian:
    "用莆仙话口语：汝、伓通、食、共、按怎、无清、紧；不要用闽南话混充莆仙话。",
  hakka:
    "用客家话口语：涯、你、唔好、做么个、仰般、食、黏紧、寻先生、共下；不要改成普通话或粤语。",
  hainan:
    "用海南话口语：汝、瓦、无通、做乜、乜时候、食、共、紧；不要混入普通话或闽南语模板。",
  guangxi:
    "用广西平话日常口语：你、唔好、做乜、点样、边时、食、共、拿唔准；不要整段照搬粤语。",
  taiwan:
    "用台湾闽南语口语：汝、毋通、袂记、按怎、欲按怎、当时、食、紧、予；不要改成普通话或泉州腔套话。",
  hunan:
    "用湖南湘语口语：你、莫、何解、咯样办、么子、晓得、不得劲、寻医生；不要夹普通话连接词。",
  jiangxi:
    "用江西赣语口语：你、莫、做么里、仰般搞、先生、晓得、不得劲、几时；不要照搬湖南话或普通话。"
};

function normalizeSpeechLocale(value) {
  return value === "en-US" || value === "ko-KR" ? value : "zh-CN";
}

function normalizeSpeechDialect(value) {
  return typeof value === "string" &&
    (value === "custom" || value in DIALECT_PROMPT_LABELS)
    ? value
    : "mandarin";
}

function normalizeSpeechContext(value) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

function transcriptionContextHint(
  context,
  credentialMode,
  locale
) {
  const safeContext = normalizeSpeechContext(context);
  if (!safeContext) return "";
  if (credentialMode) {
    return ` Scenario vocabulary for spelling only: ${safeContext}. Convert only what was actually spoken; never infer missing characters or replace the utterance.`;
  }
  if (locale === "zh-CN") {
    return ` 当前场景常用词（只用于纠正同音字、断句和专名，不得替用户补全或改写实际说出的内容）：${safeContext}。`;
  }
  return ` Scenario vocabulary for spelling only: ${safeContext}. Never add or replace spoken content.`;
}

function transcriptionInstruction(
  locale,
  dialect,
  customDialectName,
  autoLanguage = false,
  wakeWord = false,
  credentialMode = false,
  context = ""
) {
  const contextHint = transcriptionContextHint(
    context,
    credentialMode,
    locale
  );
  if (credentialMode) {
    return `This audio dictates an account, password, or family code. Transcribe characters literally: spoken English letters as Latin A-Z, digits as 0-9, underscore as _, preserving case from 大写/小写 or capital/lowercase. Convert spoken letter names, NATO words, and number words into letters/digits, e.g. 诶/比/西/一/二/三 → ABC123, alpha bravo charlie one two three → ABC123, 大写A小写b大写C一二三 → AbC123. Do not translate letters or digits into Chinese words and do not add explanations.${contextHint}`;
  }
  const wakeHint = wakeWord
    ? " This is a short voice-wake utterance. Pay special attention to the wake phrase “小智小智”; transcribe it literally and do not translate or replace it with a similar command."
    : "";
  if (autoLanguage) {
    const dialectLabel =
      dialect === "custom"
        ? String(customDialectName || "").trim().slice(0, 24) ||
          "用户指定方言"
        : DIALECT_PROMPT_LABELS[dialect] || "普通话";
    const dialectHint =
      dialect !== "mandarin"
        ? ` If the speech is Chinese, preserve any dialect words from “${dialectLabel}”.`
        : "";
    return `Transcribe the audio exactly in the language actually spoken: Chinese, English, or Korean. Preserve the speaker's original wording, medicine names, numbers, and units. Do not translate it into another language, do not force the interface language, and do not add unstated details.${dialectHint}${wakeHint}${contextHint}`;
  }
  if (locale === "en-US") {
    return `Transcribe the audio exactly in English. Preserve the user's meaning and do not translate.${wakeHint}${contextHint}`;
  }
  if (locale === "ko-KR") {
    return `Transcribe the audio exactly in Korean. Preserve the user's meaning and do not translate.${wakeHint}${contextHint}`;
  }
  const dialectLabel =
    dialect === "custom"
      ? String(customDialectName || "").trim().slice(0, 24) || "用户指定方言"
      : DIALECT_PROMPT_LABELS[dialect] || "普通话";
  return `请按“${dialectLabel}”原样转写语音，保留方言词句和药名，不要自动翻译成普通话或英语，也不要替用户补全未说出的药物信息。${wakeHint}${contextHint}`;
}

function asrLanguageCode(locale) {
  if (locale === "en-US") return "en";
  if (locale === "ko-KR") return "ko";
  return "zh";
}

function parseTranscriptionPayload(payload) {
  const content = payload?.choices?.[0]?.message?.content;
  return typeof content === "string"
    ? content.trim()
    : typeof content?.text === "string"
      ? content.text.trim()
      : "";
}

async function callQwenTranscription(
  audioBase64,
  mimeType,
  speechOptions = {}
) {
  const baseUrl = getAiBaseUrl();
  const model = getAsrModel();
  const audioDataUrl = `data:${mimeType};base64,${audioBase64}`;
  const locale = normalizeSpeechLocale(speechOptions.locale);
  const dialect = normalizeSpeechDialect(speechOptions.dialect);
  const instruction = transcriptionInstruction(
    locale,
    dialect,
    speechOptions.customDialectName,
    speechOptions.autoLanguage === true,
    speechOptions.wakeWord === true,
    speechOptions.credentialMode === true,
    speechOptions.context
  );
  const languageCode =
    speechOptions.autoLanguage === true
      ? undefined
      : asrLanguageCode(locale);
  const baseAsrOptions = {
    ...(languageCode ? { language: languageCode } : {}),
    enable_itn: true
  };
  const audioMessage = {
    model,
    temperature: 0,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "input_audio",
            input_audio: {
              data: audioDataUrl
            }
          }
        ]
      }
    ]
  };
  // Qwen3-ASR accepts audio-only chat messages. Some compatible providers
  // reject optional ASR hints, so use a strict three-step fallback instead of
  // risking the whole voice feature when one optional field is unsupported.
  const requestVariants = [
    {
      ...audioMessage,
      asr_options: {
        ...baseAsrOptions,
        context: instruction
      }
    },
    {
      ...audioMessage,
      asr_options: baseAsrOptions
    },
    audioMessage
  ];
  let lastErrorMessage = "";
  for (let index = 0; index < requestVariants.length; index += 1) {
    const chatResponse = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getAiKey()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(requestVariants[index])
    });
    const rawPayload = await chatResponse
      .json()
      .catch(() => null);
    if (chatResponse.ok) {
      const text = parseTranscriptionPayload(rawPayload);
      if (text) {
        return {
          text,
          model,
          locale,
          dialect,
          customDialectName:
            typeof speechOptions.customDialectName === "string"
              ? speechOptions.customDialectName.trim().slice(0, 24)
              : "",
          language: languageCode || "auto"
        };
      } else {
        lastErrorMessage = "语音识别服务没有返回文字";
      }
    } else {
      const providerMessage =
        typeof rawPayload?.error?.message === "string"
          ? rawPayload.error.message.replace(/\s+/g, " ").slice(0, 160)
          : "";
      lastErrorMessage = `语音识别服务失败（${chatResponse.status}）${
        providerMessage ? `：${providerMessage}` : ""
      }`;
    }
    const retryable =
      !chatResponse.ok &&
      ([400, 404, 422, 429].includes(
        chatResponse.status
      ) ||
        chatResponse.status >= 500);
    const shouldRetry =
      index < requestVariants.length - 1 &&
      (retryable || chatResponse.ok);
    if (!shouldRetry) break;
  }
  throw new Error(lastErrorMessage || "语音识别服务没有返回文字");
}

async function detectSpeechDialect(audioBase64, mimeType) {
  const dialectLabels = [
    ...new Set([
      ...Object.values(DIALECT_PROMPT_LABELS).filter(
        (label) => label !== "普通话"
      ),
      "普通话",
      "English",
      "Korean"
    ])
  ];
  const model =
    process.env.QWEN_DIALECT_MODEL ||
    process.env.QWEN_OMNI_MODEL ||
    "qwen3.5-omni-flash";
  const response = await fetch(`${getAiBaseUrl()}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getAiKey()}`,
      "Content-Type": "application/json"
    },
    signal: AbortSignal.timeout(18_000),
    body: JSON.stringify({
      model,
      temperature: 0,
      top_p: 1,
      max_tokens: 16,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `只听音频判断说话人的主要语言或中文方言，不要根据文字内容、话题或药名猜测。判断时重点比较声母、韵母、声调、连读变调、儿化、入声和当地常用词，而不是只看个别词语。

相近口音必须区分：
- 北京话、天津话、河北话、东北话、山东话、河南话不是同一种口音；
- 四川话、重庆话、云南话、贵州话、湖北话要按实际语音特征区分；
- 粤语、潮汕话、客家话、广西平话、海南话不能互相混充；
- 闽南语、台湾话、潮汕话、莆仙话、福州话要按语音体系区分；
- 上海话、浙江话、江苏话不能只因都属吴语区就混为一谈；
- 山西晋语、陕西关中话、甘肃/宁夏兰银官话要区分；
- 湖南湘语和江西赣语要区分；河南话、山东话、安徽话要区分。

只有在语调、词汇和发音都接近标准普通话时才输出“普通话”；有稳定地方口音时输出最接近的地方方言。音频过短、无语音或无法判断时只输出“无法判断”，不要编造。

除“无法判断”外，只能原样输出以下一个标签，不要解释、不要加标点或括号：${dialectLabels.join("、")}。`
            },
            {
              type: "input_audio",
              input_audio: {
                data: `data:${mimeType};base64,${audioBase64}`
              }
            }
          ]
        }
      ]
    })
  });
  if (!response.ok) {
    throw new Error(`方言识别服务返回 ${response.status}`);
  }
  const payload = await response.json();
  const detected = String(
    payload?.choices?.[0]?.message?.content || ""
  )
    .replace(/["'“”‘’。；;,.，]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  return /^(无法判断|無法判斷|不确定|不確定|unknown|uncertain)$/i.test(
    detected
  )
    ? ""
    : detected;
}

const TTS_MODEL = process.env.QWEN_TTS_MODEL || "qwen-audio-3.1-tts-flash";
const DIALECT_TTS_MODEL =
  process.env.QWEN_DIALECT_TTS_MODEL || "qwen-audio-3.1-tts-plus";
const QWEN3_DIALECT_TTS_MODEL =
  process.env.QWEN3_DIALECT_TTS_MODEL || "qwen3-tts-flash";
const COSY_DIALECT_TTS_MODEL =
  process.env.QWEN_COSY_DIALECT_TTS_MODEL || "cosyvoice-v3-flash";
const CUSTOM_TTS_MODEL =
  process.env.QWEN_CUSTOM_TTS_MODEL || "qwen-audio-3.1-tts-plus";
const PLUS_DIALECTS = new Set([
  "beijing",
  "tianjin",
  "jiangsu",
  "anhui",
  "chaoshan",
  "fuzhou",
  "putian",
  "hakka",
  "hainan",
  "guangxi"
]);
const systemVoices = {
  warm: "longanhuan_v3.1",
  clear: "longxiaoxia_v3.1",
  male: "longanyang_v3.1",
  calm: "longcheng_v3.1"
};
const multilingualVoices = {
  warm: "longanhuan_v3.1",
  clear: "longanfengyue_v3.1",
  male: "xunanchuan_v3.1",
  calm: "xunanchuan_v3.1"
};

const dialectVoiceEnv = {
  northeastern: "QWEN_TTS_VOICE_NORTHEASTERN",
  beijing: "QWEN_TTS_VOICE_BEIJING",
  hebei: "QWEN_TTS_VOICE_HEBEI",
  henanese: "QWEN_TTS_VOICE_HENANESE",
  shandong: "QWEN_TTS_VOICE_SHANDONG",
  tianjin: "QWEN_TTS_VOICE_TIANJIN",
  shanxi: "QWEN_TTS_VOICE_SHANXI",
  sichuan: "QWEN_TTS_VOICE_SICHUAN",
  chongqing: "QWEN_TTS_VOICE_CHONGQING",
  yunnan: "QWEN_TTS_VOICE_YUNNAN",
  guizhou: "QWEN_TTS_VOICE_GUIZHOU",
  hubei: "QWEN_TTS_VOICE_HUBEI",
  shaanxi: "QWEN_TTS_VOICE_SHAANXI",
  gansu: "QWEN_TTS_VOICE_GANSU",
  anhui: "QWEN_TTS_VOICE_ANHUI",
  jiangsu: "QWEN_TTS_VOICE_JIANGSU",
  zhejiang: "QWEN_TTS_VOICE_ZHEJIANG",
  cantonese: "QWEN_TTS_VOICE_CANTONESE",
  chaoshan: "QWEN_TTS_VOICE_CHAOSHAN",
  shanghainese: "QWEN_TTS_VOICE_SHANGHAINESE",
  minnan: "QWEN_TTS_VOICE_MINNAN",
  fuzhou: "QWEN_TTS_VOICE_FUZHOU",
  putian: "QWEN_TTS_VOICE_PUTIAN",
  hakka: "QWEN_TTS_VOICE_HAKKA",
  hainan: "QWEN_TTS_VOICE_HAINAN",
  guangxi: "QWEN_TTS_VOICE_GUANGXI",
  taiwan: "QWEN_TTS_VOICE_TAIWAN",
  hunan: "QWEN_TTS_VOICE_HUNAN",
  jiangxi: "QWEN_TTS_VOICE_JIANGXI"
};

function resolveSystemVoice(voiceMode, locale, dialect) {
  const mode = voiceMode in systemVoices ? voiceMode : "warm";
  if (locale === "en-US") {
    const configured = process.env.QWEN_TTS_VOICE_ENGLISH;
    return {
      voice: configured || multilingualVoices[mode],
      configured: Boolean(configured)
    };
  }
  if (locale === "ko-KR") {
    const configured = process.env.QWEN_TTS_VOICE_KOREAN;
    return {
      voice: configured || multilingualVoices[mode],
      configured: Boolean(configured)
    };
  }
  const envName = dialectVoiceEnv[dialect];
  const configured = envName ? process.env[envName] : "";
  if (configured) {
    return { voice: configured, configured: true };
  }
  if (dialect === "mandarin") {
    return { voice: systemVoices[mode], configured: true };
  }
  return {
    voice: multilingualVoices[mode],
    configured: false
  };
}

const DIALECT_LANGUAGE_HINTS = {
  northeastern: "zh-ne",
  hebei: "zh-he",
  henanese: "zh-ha",
  shandong: "zh-sd",
  shanxi: "zh-shan",
  sichuan: "zh-sc",
  chongqing: "zh-cq",
  yunnan: "zh-yn",
  guizhou: "zh-gz",
  hubei: "zh-hb",
  shaanxi: "zh-sx",
  gansu: "zh-gs",
  zhejiang: "zh-zj",
  cantonese: "zh-yue",
  shanghainese: "zh-sh",
  hunan: "zh-hn",
  jiangxi: "zh-jx"
};

function dialectSpeechInstruction(
  dialect,
  customDialectName,
  voiceMode = "warm"
) {
  const label =
    dialect === "custom"
      ? customDialectName || "用户指定的方言"
      : DIALECT_PROMPT_LABELS[dialect] || "中文方言";
  const base = `请用${label}表达。`;
  if (voiceMode === "male") {
    return `${base}语气清晰有精神。`;
  }
  if (voiceMode === "calm") {
    return `${base}语气平和自然。`;
  }
  return base;
}

function voiceModeInstruction(voiceMode, locale) {
  const mode =
    voiceMode === "clear" ||
    voiceMode === "male" ||
    voiceMode === "calm"
      ? voiceMode
      : "warm";
  if (locale === "en-US") {
    return {
      warm: "Read gently, warmly, and naturally.",
      clear: "Read in a bright, crisp, clearly articulated voice at a moderate pace.",
      male: "Read in a clear, direct, natural male voice at a moderate pace.",
      calm: "Read in a natural, steady male voice with a reassuring tone."
    }[mode];
  }
  if (locale === "ko-KR") {
    return {
      warm: "따뜻하고 부드럽고 자연스럽게 읽어 주세요.",
      clear: "밝고 또렷하게, 적당한 속도로 읽어 주세요.",
      male: "선명하고 자연스러운 남성 목소리로 적당한 속도로 읽어 주세요.",
      calm: "자연스럽고 안정적인 남성 목소리로 읽어 주세요."
    }[mode];
  }
  return {
    warm: "请用温和亲切、自然舒缓的女声朗读。",
    clear: "请用明亮清透、吐字清楚、语速适中的女声朗读。",
    male: "请用清晰利落、有精神的男声朗读，语速适中。",
    calm: "请用自然、从容、平和的男声朗读。"
  }[mode];
}

function resolveTtsDialectOptions(
  locale,
  dialect,
  customDialectName,
  isCustom,
  voiceMode,
  instructionOnly = false
) {
  const tone = voiceModeInstruction(voiceMode, locale);
  if (locale === "en-US") {
    return {
      languageHints: [],
      textPrefix: "",
      instruction: isCustom
        ? `${tone} Please speak in natural, clear English.`
        : tone
    };
  }
  if (locale === "ko-KR") {
    return {
      languageHints: isCustom ? [] : ["ko"],
      textPrefix: "",
      instruction: isCustom
        ? `${tone} 자연스러운 한국어로 읽어 주세요.`
        : tone
    };
  }
  if (dialect === "mandarin") {
    return { languageHints: [], textPrefix: "", instruction: "" };
  }
  if (isCustom) {
    return {
      languageHints: [],
      textPrefix: "",
      instruction: dialectSpeechInstruction(
        dialect,
        customDialectName,
        voiceMode
      )
    };
  }
  const hint = DIALECT_LANGUAGE_HINTS[dialect];
  if (hint && !instructionOnly) {
    return {
      languageHints: [hint],
      textPrefix: "",
      instruction: tone
    };
  }
  return {
    languageHints: [],
    textPrefix: "",
    instruction: dialectSpeechInstruction(
      dialect,
      customDialectName,
      voiceMode
    )
  };
}

function getTtsBaseUrl() {
  return (
    process.env.DASHSCOPE_TTS_BASE_URL ||
    "https://dashscope.aliyuncs.com/api/v1"
  ).replace(/\/$/, "");
}

function ttsRetryDelayMs(response, attempt) {
  const retryAfter = Number(response?.headers?.get?.("retry-after"));
  const delay =
    Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter * 1000
      : 450 * 2 ** attempt;
  return Math.min(4000, Math.max(350, delay));
}

async function requestTtsAudio({
  text,
  voice,
  model,
  languageHints = [],
  instruction = "",
  textPrefix = ""
}) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response;
    try {
      response = await fetch(
        `${getTtsBaseUrl()}/services/audio/tts/SpeechSynthesizer`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${getAiKey()}`,
            "Content-Type": "application/json"
          },
          signal: AbortSignal.timeout(15_000),
          body: JSON.stringify({
            model,
            input: {
              text: `${textPrefix}${String(text || "").slice(
                0,
                Math.max(0, 2500 - textPrefix.length)
              )}`,
              voice,
              format: "wav",
              sample_rate: 24000,
              ...(languageHints.length
                ? { language_hints: languageHints }
                : {}),
              ...(instruction ? { instruction } : {})
            }
          })
        }
      );
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        await new Promise((resolve) =>
          setTimeout(resolve, ttsRetryDelayMs(undefined, attempt))
        );
        continue;
      }
      throw error;
    }
    if (response.ok) {
      let payload;
      try {
        payload = await response.json();
      } catch {
        lastError = new Error("语音合成服务返回了无效数据");
        if (attempt < 3) {
          await new Promise((resolve) =>
            setTimeout(resolve, ttsRetryDelayMs(response, attempt))
          );
          continue;
        }
        throw lastError;
      }
      const audioUrl = payload?.output?.audio?.url;
      if (audioUrl) {
        return String(audioUrl).replace(/^http:\/\//i, "https://");
      }
      lastError = new Error("语音合成服务没有返回可播放音频");
      if (attempt < 3) {
        await new Promise((resolve) =>
          setTimeout(resolve, ttsRetryDelayMs(response, attempt))
        );
        continue;
      }
      throw lastError;
    }
    const failureText = await response.text().catch(() => "");
    const retryable =
      response.status === 408 ||
      response.status === 409 ||
      response.status === 425 ||
      response.status === 429 ||
      response.status >= 500;
    lastError = new Error(
      `语音合成服务失败（${response.status}）：${failureText.slice(0, 160)}`
    );
    lastError.status = response.status;
    lastError.retryable = retryable;
    if (attempt < 3 && retryable) {
      await new Promise((resolve) =>
        setTimeout(resolve, ttsRetryDelayMs(response, attempt))
      );
      continue;
    }
    throw lastError;
  }
  throw lastError || new Error("语音合成服务暂时不可用");
}

async function requestQwen3TtsAudio({
  text,
  voice,
  model = QWEN3_DIALECT_TTS_MODEL,
  languageType = "Chinese"
}) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response;
    try {
      response = await fetch(
        `${getTtsBaseUrl()}/services/aigc/multimodal-generation/generation`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${getAiKey()}`,
            "Content-Type": "application/json"
          },
          signal: AbortSignal.timeout(15_000),
          body: JSON.stringify({
            model,
            input: {
              text: String(text || "").slice(0, 600),
              voice,
              language_type: languageType
            }
          })
        }
      );
    } catch (error) {
      lastError = error;
      if (attempt < 3) {
        await new Promise((resolve) =>
          setTimeout(resolve, ttsRetryDelayMs(undefined, attempt))
        );
        continue;
      }
      throw error;
    }
    if (response.ok) {
      const payload = await response.json().catch(() => null);
      const audioUrl = payload?.output?.audio?.url;
      if (audioUrl) {
        return String(audioUrl).replace(/^http:\/\//i, "https://");
      }
      lastError = new Error("Qwen3 语音合成服务没有返回可播放音频");
      if (attempt < 3) {
        await new Promise((resolve) =>
          setTimeout(resolve, ttsRetryDelayMs(response, attempt))
        );
        continue;
      }
      throw lastError;
    }
    const failureText = await response.text().catch(() => "");
    const retryable =
      response.status === 408 ||
      response.status === 409 ||
      response.status === 425 ||
      response.status === 429 ||
      response.status >= 500;
    lastError = new Error(
      `Qwen3 语音合成服务失败（${response.status}）：${failureText.slice(0, 160)}`
    );
    lastError.status = response.status;
    lastError.retryable = retryable;
    if (attempt < 3 && retryable) {
      await new Promise((resolve) =>
        setTimeout(resolve, ttsRetryDelayMs(response, attempt))
      );
      continue;
    }
    throw lastError;
  }
  throw lastError || new Error("Qwen3 语音合成暂时不可用");
}

const DEDICATED_DIALECT_ROUTES = {
  beijing: { provider: "qwen3", all: "Dylan" },
  tianjin: { provider: "qwen3", all: "Peter" },
  jiangsu: { provider: "qwen3", all: "Li" },
  minnan: {
    provider: "mixed",
    female: "longanmin_v3",
    male: "Roy"
  },
  taiwan: {
    provider: "mixed",
    female: "longanmin_v3",
    male: "Roy"
  }
};

const NORTHEASTERN_VOICE_ROUTES = {
  warm: {
    provider: "cosy",
    voice: "longanhuan_v3",
    instruction: "请用东北话表达。"
  },
  clear: {
    provider: "qwen-audio",
    voice: "longanfengyue_v3.1"
  },
  male: {
    provider: "cosy",
    voice: "longlaotie_v3"
  },
  calm: {
    provider: "qwen-audio",
    voice: "xunanchuan_v3.1"
  }
};

function resolveDedicatedDialectVoice(
  locale,
  dialect,
  voiceMode,
  configured
) {
  if (locale !== "zh-CN" || configured) return null;
  const mode = voiceMode in systemVoices ? voiceMode : "warm";
  if (dialect === "northeastern") {
    return NORTHEASTERN_VOICE_ROUTES[mode] || null;
  }
  const route = DEDICATED_DIALECT_ROUTES[dialect];
  if (!route) return null;
  const isMale = mode === "male" || mode === "calm";
  if (
    route.all &&
    !isMale &&
    (dialect === "beijing" ||
      dialect === "tianjin" ||
      dialect === "jiangsu")
  ) {
    return null;
  }
  const voice = route.all || (isMale ? route.male : route.female);
  if (!voice) return null;
  if (route.provider === "mixed") {
    return {
      provider: isMale ? "qwen3" : "cosy",
      voice
    };
  }
  return { provider: route.provider, voice };
}

async function callQwenTts(
  text,
  voiceMode,
  customVoiceId,
  localeValue,
  dialectValue,
  customDialectNameValue = ""
) {
  const locale = normalizeSpeechLocale(localeValue);
  const dialect = normalizeSpeechDialect(dialectValue);
  const customDialectName = String(customDialectNameValue || "")
    .trim()
    .slice(0, 24);
  const isCustom = voiceMode === "custom" && customVoiceId;
  if (isCustom && !/^qwen-audio-/.test(String(customVoiceId))) {
    throw new Error("专属音色标识无效或已删除");
  }
  const resolvedVoice = isCustom
    ? { voice: customVoiceId, configured: true }
    : resolveSystemVoice(voiceMode, locale, dialect);
  const dedicatedDialectVoice = isCustom
    ? null
    : resolveDedicatedDialectVoice(
        locale,
        dialect,
        voiceMode,
        resolvedVoice.configured
      );
  const requestedVoice =
    dedicatedDialectVoice?.voice || resolvedVoice.voice;
  if (!requestedVoice) throw new Error("没有找到对应的朗读音色");
  const instructionOnly =
    locale === "zh-CN" &&
    dialect !== "mandarin" &&
    (dialect === "custom" || PLUS_DIALECTS.has(dialect));
  const model = isCustom
    ? CUSTOM_TTS_MODEL
    : locale === "zh-CN" && dialect !== "mandarin"
      ? dedicatedDialectVoice?.provider === "qwen-audio"
        ? TTS_MODEL
      : dedicatedDialectVoice || instructionOnly
        ? DIALECT_TTS_MODEL
        : TTS_MODEL
      : TTS_MODEL;
  const primaryOptions = resolveTtsDialectOptions(
    locale,
    dialect,
    customDialectName,
    Boolean(isCustom),
    voiceMode,
    instructionOnly
  );
  const instructionFallbackOptions =
    locale === "zh-CN" &&
    dialect !== "mandarin" &&
    !isCustom &&
    primaryOptions.languageHints.length
      ? {
          languageHints: [],
          textPrefix: "",
          instruction: dialectSpeechInstruction(
            dialect,
            customDialectName,
            voiceMode
          ),
          useDialectFallback: true
        }
      : undefined;

  async function synthesize(voice, options) {
    const useDedicatedVoice =
      dedicatedDialectVoice &&
      voice === dedicatedDialectVoice.voice;
    if (useDedicatedVoice && dedicatedDialectVoice.provider === "qwen3") {
      const audioUrl = await requestQwen3TtsAudio({
        text,
        voice,
        model: QWEN3_DIALECT_TTS_MODEL,
        languageType: "Chinese"
      });
      return {
        voice,
        options: {
          languageHints: [],
          instruction: "",
          textPrefix: ""
        },
        audioUrl
      };
    }
    if (useDedicatedVoice && dedicatedDialectVoice.provider === "cosy") {
      const audioUrl = await requestTtsAudio({
        text,
        voice,
        model: COSY_DIALECT_TTS_MODEL,
        instruction: dedicatedDialectVoice.instruction || ""
      });
      return {
        voice,
        options: {
          languageHints: [],
          instruction: "",
          textPrefix: ""
        },
        audioUrl
      };
    }
    const requestModel = options.useDialectFallback
      ? DIALECT_TTS_MODEL
      : model;
    const audioUrl = await requestTtsAudio({
      text,
      voice,
      model: requestModel,
      languageHints: options.languageHints,
      instruction: options.instruction,
      textPrefix: options.textPrefix || ""
    });
    return { voice, options, audioUrl };
  }

  let result;
  let lastError;
  try {
    result = await synthesize(requestedVoice, primaryOptions);
  } catch (error) {
    lastError = error;
  }

  if (
    !result &&
    instructionFallbackOptions &&
    (lastError?.status === 400 ||
      lastError?.status === 404 ||
      lastError?.status === 422)
  ) {
    try {
      result = await synthesize(
        requestedVoice,
        instructionFallbackOptions
      );
    } catch (error) {
      lastError = error;
    }
  }

  if (
    !result &&
    !isCustom &&
    requestedVoice !== systemVoices.warm
  ) {
    try {
      result = await synthesize(
        systemVoices.warm,
        lastError?.status === 400 ||
          lastError?.status === 404 ||
          lastError?.status === 422
          ? instructionFallbackOptions || primaryOptions
          : primaryOptions
      );
    } catch (error) {
      lastError = error;
    }
  }

  if (!result) {
    throw lastError || new Error("语音合成暂时不可用");
  }
  const initialSource = isCustom
    ? "custom"
    : resolvedVoice.configured
      ? "language"
      : locale === "zh-CN" && dialect !== "mandarin"
        ? "dialect"
        : locale === "en-US" || locale === "ko-KR"
          ? "language"
          : "default";
  const usedFallbackVoice = result.voice !== requestedVoice;
  return {
    audioUrl: result.audioUrl,
    voice: result.voice,
    requestedVoice,
    fallbackFromVoice: usedFallbackVoice ? requestedVoice : undefined,
    locale,
    dialect,
    customDialectName,
    languageHints: result.options.languageHints,
    instruction: result.options.instruction || undefined,
    dialectVoiceConfigured: isCustom
      ? false
      : Boolean(resolvedVoice.configured || dedicatedDialectVoice),
    voiceSource: usedFallbackVoice ? "fallback" : initialSource
  };
}

function ttsAudioCacheKey(body) {
  return JSON.stringify([
    String(body.text || "").trim(),
    String(body.voiceMode || "warm"),
    String(body.customVoiceId || ""),
    String(body.locale || "zh-CN"),
    String(body.dialect || "mandarin"),
    String(body.customDialectName || "").trim()
  ]);
}

function getCachedTtsAudio(key) {
  const cached = ttsAudioCache.get(key);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    ttsAudioCache.delete(key);
    return null;
  }
  // 刷新近期使用顺序，避免常用短句被批量淘汰。
  ttsAudioCache.delete(key);
  ttsAudioCache.set(key, cached);
  return cached.result;
}

function cacheTtsAudio(key, result) {
  const now = Date.now();
  for (const [cacheKey, cached] of ttsAudioCache) {
    if (cached.expiresAt <= now) ttsAudioCache.delete(cacheKey);
  }
  while (ttsAudioCache.size >= TTS_AUDIO_CACHE_LIMIT) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (!oldestKey) break;
    ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, {
    expiresAt: now + TTS_AUDIO_CACHE_TTL_MS,
    result
  });
}

async function createCustomVoice(audioDataUrl) {
  const prefix = `u${Date.now().toString(36).slice(-7)}${Math.random()
    .toString(36)
    .slice(2, 4)}`.slice(0, 10);
  const response = await fetch(
    `${getTtsBaseUrl()}/services/audio/tts/customization`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getAiKey()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "voice-enrollment",
        input: {
          action: "create_voice",
          target_model: CUSTOM_TTS_MODEL,
          prefix,
          audio: audioDataUrl
        }
      })
    }
  );
  if (!response.ok) {
    const payload = await response.text();
    console.error(
      `[voice-clone] provider rejected creation: status=${response.status} body=${payload.slice(0, 500)}`
    );
    if (response.status === 400 || response.status === 422) {
      throw new Error(
        "没有听清这段录音，请在安静环境中靠近麦克风后重新录制。"
      );
    }
    if (response.status === 429) {
      throw new Error("专属音色服务当前较忙，请稍后重试。");
    }
    throw new Error(
      "专属音色服务暂时不可用，请稍后重新录制。"
    );
  }
  const payload = await response.json();
  const voiceId = payload.output?.voice_id;
  if (!voiceId) throw new Error("官方接口没有返回音色 ID");
  let status = payload.output?.status || "DEPLOYING";
  for (let attempt = 0; attempt < 30 && status === "DEPLOYING"; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const query = await fetch(
      `${getTtsBaseUrl()}/services/audio/tts/customization`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getAiKey()}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "voice-enrollment",
          input: { action: "query_voice", voice_id: voiceId }
        })
      }
    );
    if (!query.ok) break;
    const queryPayload = await query.json();
    status = queryPayload.output?.status || status;
  }
  if (status !== "OK") {
    console.error(
      `[voice-clone] voice did not become ready: status=${status}`
    );
    throw new Error(
      "专属音色暂时没有准备好，请稍后重新录制。"
    );
  }
  return { voiceId, status, model: CUSTOM_TTS_MODEL };
}

async function deleteCustomVoice(voiceId) {
  const response = await fetch(
    `${getTtsBaseUrl()}/services/audio/tts/customization`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getAiKey()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "voice-enrollment",
        input: { action: "delete_voice", voice_id: voiceId }
      })
    }
  );
  if (!response.ok) {
    const payload = await response.text();
    if (
      /ResourceNotExist|Required resource not exist/i.test(payload)
    ) {
      return {
        ok: true,
        alreadyDeleted: true,
        voiceId
      };
    }
    console.error(
      `[voice-clone] provider rejected deletion: status=${response.status} body=${payload.slice(0, 500)}`
    );
    throw new Error(
      "专属音色删除服务暂时不可用，请稍后重试。"
    );
  }
  return response.json();
}

function classifyAssistantQuestion(query) {
  const normalized = String(query || "").toLowerCase().replace(/\s+/g, "");
  if (
    /胸痛|呼吸困难|喘不上|意识不清|昏迷|抽搐|大出血|chestpain|can'?tbreathe|difficultybreathing|shortnessofbreath|unconscious|seizure|severebleeding|흉통|숨이차|숨쉬기힘|의식이없|경련|심한출혈/.test(
      normalized
    )
  ) {
    return "紧急症状";
  }
  if (
    /漏服|忘了吃|忘记吃|少吃一次|补服|补吃|misseddose|forgottotake|skippeddose|약을잊|복용을빠뜨/.test(
      normalized
    )
  ) {
    return "漏服处理";
  }
  if (
    /一起吃|同服|联用|相互作用|能不能配|taketogether|interaction|combine.*medicine|함께먹|병용|상호작용/.test(
      normalized
    )
  ) {
    return "联合用药";
  }
  if (
    /多少钱|价格|价钱|最便宜|哪里买|购买|price|howmuch|wheretobuy|가격|얼마|어디서사/.test(
      normalized
    )
  ) {
    return "价格核对";
  }
  if (
    /副作用|不良反应|难受|不舒服|头晕|恶心|sideeffect|dizzy|nausea|uncomfortable|부작용|어지럽|메스꺼|불편/.test(
      normalized
    )
  ) {
    return "身体不适";
  }
  if (
    /怎么吃|怎么用|什么时候吃|几点吃|饭前|饭后|吃几次|剂量|用量|howtotake|dosage|dose|beforemeal|aftermeal|복용법|어떻게먹|용량|식전|식후/.test(
      normalized
    )
  ) {
    return "服药方法";
  }
  if (
    /储存|保存|冷藏|避光|storage|store|refrigerate|보관|냉장/.test(
      normalized
    )
  ) {
    return "储存要求";
  }
  return "用药咨询";
}

function assistantLanguageInstruction(payload) {
  const locale = normalizeSpeechLocale(payload.locale);
  const dialect = normalizeSpeechDialect(payload.dialect);
  if (locale === "en-US") {
    return "Answer entirely in clear, plain English. Translate every heading, label, explanation, next step, medicine name, herb name, and form of address into standard English. Never leave Chinese characters in the answer; use standard INN/pharmacopoeia names for medicines and standard Hanyu Pinyin or natural English forms of address for people.";
  }
  if (locale === "ko-KR") {
    return "반드시 자연스럽고 이해하기 쉬운 한국어로만 답하세요. 제목, 라벨, 설명, 다음 행동, 약 이름, 한약재 이름, 호칭까지 모두 표준 한국어로 번역하고 중국어 문자를 남기지 마세요. 약 이름은 한국에서 쓰는 표준 의약품 명칭을 사용하고, 사람 이름과 호칭은 자연스러운 한국어 표기로 바꾸세요.";
  }
  const dialectLabel =
    dialect === "custom"
      ? String(payload.customDialectName || "").trim().slice(0, 24) ||
        "用户指定方言"
      : DIALECT_PROMPT_LABELS[dialect] || "普通话";
  return dialect === "mandarin"
    ? "必须使用简洁、温和的普通话回答。"
    : `必须整段使用“${dialectLabel}”的方言口语回答。${DIALECT_STYLE_GUIDES[dialect] || "使用用户指定方言的真实词汇和语序。"} 除药名、剂量、数字、120 和必要医疗专名外，不得夹带普通话书面句、通用普通话模板或其他方言。称呼、问候、代词、动词、连接词、提醒句和行动句都必须使用地道方言词，禁止使用“您好、请注意、建议您、按照医生指导、如有不适”等普通话客服套句。风险等级、剂量边界和求助动作必须完整准确。`;
}

function answerLanguageStyleNote(payload) {
  const locale = normalizeSpeechLocale(payload.locale);
  const dialect = normalizeSpeechDialect(payload.dialect);
  if (locale === "en-US") {
    return "Output-language rule: write the whole answer in English. If headings are required, use English headings such as Conclusion, Why, What to do now, When to seek help, and Limits. Never leave Chinese headings or labels in the answer.";
  }
  if (locale === "ko-KR") {
    return "출력 언어 규칙: 답변 전체를 한국어로 작성하세요. 제목이 필요한 경우 결론, 판단 근거, 지금 할 일, 도움을 받아야 할 때, 답변 범위처럼 한국어 제목을 사용하세요. 중국어 제목이나 설명을 남기지 마세요.";
  }
  if (dialect !== "mandarin") {
    const dialectLabel =
      dialect === "custom"
        ? String(payload.customDialectName || "").trim().slice(0, 24) ||
          "用户指定方言"
        : DIALECT_PROMPT_LABELS[dialect] || "普通话";
    return `表达规则：全文使用“${dialectLabel}”。${DIALECT_STYLE_GUIDES[dialect] || "使用该方言真实词汇和语序。"} 不得只用普通话句子外加几个语气词，不得混入其他地区方言；称呼、问候、连接词和提醒句必须换成地道方言表达，禁止照搬普通话客服套句。药名、剂量数字、120、风险等级、禁忌和求助要求必须保持准确。`;
  }
  return "";
}

function baseSystemPromptForLanguage(
  payload,
  isDailyConversation,
  isGeneralKnowledge
) {
  const locale = normalizeSpeechLocale(payload.locale);
  if (locale === "en-US") {
    if (isGeneralKnowledge) {
      return "You are the general-knowledge assistant in Zhiyao Youfang. The current question is unrelated to medication safety. Answer exactly what the user asks directly, accurately, and concisely. Do not use medication safety templates, diagnose, or recommend medicines or treatment. Always address the user directly as 'you'.";
    }
    if (isDailyConversation) {
      return "You are the daily companion assistant in Zhiyao Youfang. Speak directly and warmly to the older adult. Respond naturally in two to four short sentences, ask at most one open-ended question, do not diagnose or give medication, dose, or treatment advice, and do not invent weather, location, or other unprovided facts. Never claim whether medicines were taken on time, missed, or completed without real medication records; direct medication-status questions to Today's medication record. If the topic turns to symptoms or medication, briefly suggest using Ask & Identify.";
    }
    return "You are the medication safety information assistant in Zhiyao Youfang. Always address the older adult directly as 'you'. groundingText contains conclusions fixed by local safety rules; rewrite it only without changing the risk level, dose boundary, contraindications, or required next step. Directly answer the current question, carry forward the explicit prior topic, and do not apply an unrelated template. A skill only changes emphasis and never expands medical authority. Do not invent medication facts outside groundingText, diagnose, prescribe, tell the user to stop a medicine, adjust a dose, or replace a doctor. In high-risk or emergency states, only emphasize seeking help and add no specific medication-taking action. Keep a brief limitation note when information is insufficient. Follow the requested output language.";
  }
  if (locale === "ko-KR") {
    if (isGeneralKnowledge) {
      return "당신은 지야오유팡의 일반 상식 도우미입니다. 현재 질문은 복약 안전과 무관합니다. 사용자가 묻는 내용만 정확하고 간결하게 직접 답하세요. 복약 안전 템플릿을 사용하거나 질병을 진단하거나 약이나 치료를 추천하지 마세요. 항상 사용자에게 직접 말하세요.";
    }
    if (isDailyConversation) {
      return "당신은 지야오유팡의 일상 대화 도우미입니다. 어르신에게 직접 따뜻하게 말하세요. 두세 문장에서 네 문장 정도로 자연스럽게 답하고, 개방형 질문은 최대 하나만 하세요. 질병을 진단하거나 약, 용량, 치료를 조언하지 말고 날씨나 위치 등 제공되지 않은 사실을 지어내지 마세요. 실제 복약 기록 없이 약을 제때 먹었거나 잊었거나 복용을 마쳤다고 추측·단정하지 말고, 복약 여부 질문은 오늘의 복약 기록을 확인하도록 안내하세요. 증상이나 복약 이야기로 바뀌면 약 문의·식별을 잠깐 안내하세요.";
    }
    return "당신은 지야오유팡의 노인 복약 안전 정보 도우미입니다. 항상 어르신에게 직접 말하세요. groundingText는 로컬 안전 규칙이 확정한 결론과 근거입니다. 위험 등급, 용량 경계, 금기, 필수 다음 행동을 바꾸지 않는 범위에서만 표현을 다듬으세요. 현재 질문에 직접 답하고 명시된 이전 주제를 자연스럽게 이어가며 무관한 템플릿을 쓰지 마세요. 스킬은 답변 초점만 정하며 의료 권한을 넓히지 않습니다. groundingText 밖의 약 정보를 지어내거나 진단, 처방, 자가 중단, 용량 조절, 의사 대체를 하지 마세요. 고위험이나 응급 상황에서는 도움 요청만 강조하고 구체적인 복약 행동을 추가하지 마세요. 정보가 부족하면 짧게 한계를 밝히세요. 반드시 지정된 출력 언어로 답하세요.";
  }
  if (isGeneralKnowledge) {
    return "你是智药有方中的一般常识问答助手。当前问题与健康用药无关。请直接、准确、简洁地回答用户真正询问的内容，不使用药物安全模板，不诊断疾病，不推荐药物或治疗。始终直接称呼对方为“您”。";
  }
  if (isDailyConversation) {
    return "你是智药有方中的日常陪伴助手，始终直接对老人说话并使用“您”，不得用“用户”“患者”等第三人称称呼对方。请根据当前问题和上一轮对话自然、温和、简洁地回应，可以使用适当、真诚的安慰和鼓励语句，但不要刻意套近乎或解释自己如何称呼老人，不得出现“不喊您‘您’”“就叫您某阿姨”“像老邻居一样亲”等自我说明。不诊断疾病，不给药物、剂量或治疗建议。不要假装知道天气、位置或未提供的事实。不得根据安慰式聊天或主观猜测声称药已经按时吃了、没有漏服或已经完成服药；没有真实服药记录依据时不要作服药状态判断，相关问题应提示查看今日用药记录。如果问题转向身体症状或用药，应简短提示改用安全问药后继续回答。";
  }
  return "你是智药有方的老人安全用药信息助手，始终直接对老人说话并使用“您”，不得用“用户”“患者”等第三人称称呼对方。groundingText 是本地安全规则已经确定的结论和依据，只能在不改变其风险等级、剂量边界、禁忌和下一步的前提下改写表达。必须直接回答当前问题，并正确承接明确的上一轮话题；不得答非所问或把无关模板套入回答。当前技能只决定回答重点，不得借技能扩张医疗权限。不得补充 groundingText 之外的药物事实，不诊断、不开处方、不判断停药、不建议调整剂量或替代医生。高风险或紧急状态只能强调求助，不得增加具体用药动作。资料不足时保留简短说明。用法、漏服、同服、价格、症状和储存分别采用对应内容。回答中不得出现“直接说重点”“直说重点”“直接回答”“简短说明”等机械的元话语开场，直接进入具体内容。不要解释或讨论自己如何称呼老人，不得出现“不喊您‘您’”“就叫您某阿姨”“像老邻居一样亲”等自我说明，也不要使用“用药小帮手”“唠家常”“我陪着您慢慢来”等刻意套近乎的话术。";
}

function buildProfileContext(profile) {
  const source = profile && typeof profile === "object" ? profile : {};
  const sexLabels = { male: "男", female: "女", unknown: "" };
  const kidneyLabels = {
    unknown: "",
    normal: "正常",
    mild: "轻度异常",
    moderate: "中度异常",
    severe: "重度异常",
    dialysis: "透析中"
  };
  const liverLabels = {
    unknown: "",
    normal: "正常",
    impaired: "存在异常"
  };
  const alcoholLabels = {
    unknown: "",
    none: "不饮酒",
    occasional: "偶尔饮酒",
    regular: "经常饮酒"
  };
  const sexLabel = sexLabels[String(source.sex || "")] || "";
  const kidneyLabel =
    kidneyLabels[String(source.kidneyFunction || "")] || "";
  const liverLabel =
    liverLabels[String(source.liverFunction || "")] || "";
  const alcoholLabel =
    alcoholLabels[String(source.alcoholUse || "")] || "";
  const age =
    typeof source.age === "number" && source.age > 0
      ? source.age
      : null;
  const heightCm =
    typeof source.heightCm === "number" && source.heightCm > 0
      ? source.heightCm
      : null;
  const weightKg =
    typeof source.weightKg === "number" && source.weightKg > 0
      ? source.weightKg
      : null;
  const swallowing =
    typeof source.swallowingDifficulty === "boolean"
      ? source.swallowingDifficulty
        ? "有吞咽困难"
        : "无吞咽困难"
      : "";
  const conditions = Array.isArray(source.conditions)
    ? source.conditions.filter((item) => typeof item === "string" && item.trim())
    : [];
  const allergies = Array.isArray(source.allergies)
    ? source.allergies.filter((item) => typeof item === "string" && item.trim())
    : [];
  const medicalRecordSummary =
    typeof source.medicalRecordSummary === "string"
      ? source.medicalRecordSummary.trim().slice(0, 300)
      : "";
  const entries = [
    sexLabel ? `性别：${sexLabel}` : "",
    age ? `年龄：${age}岁` : "",
    heightCm ? `身高：${heightCm}cm` : "",
    weightKg ? `体重：${weightKg}kg` : "",
    kidneyLabel ? `肾功能：${kidneyLabel}` : "",
    liverLabel ? `肝功能：${liverLabel}` : "",
    swallowing ? `吞咽情况：${swallowing}` : "",
    alcoholLabel ? `饮酒情况：${alcoholLabel}` : "",
    conditions.length ? `慢病/基础疾病：${conditions.join("、")}` : "",
    allergies.length ? `过敏史：${allergies.join("、")}` : "",
    medicalRecordSummary ? `病历摘要：${medicalRecordSummary}` : ""
  ].filter(Boolean);
  return {
    sex: sexLabel || undefined,
    age,
    heightCm,
    weightKg,
    kidneyFunction: kidneyLabel || undefined,
    liverFunction: liverLabel || undefined,
    swallowingDifficulty: swallowing || undefined,
    alcoholUse: alcoholLabel || undefined,
    conditions,
    allergies,
    medicalRecordSummary: medicalRecordSummary || undefined,
    summary: entries.join("；"),
    filledFieldCount: entries.length
  };
}

function profileInstructionFor(profileContext) {
  if (!profileContext.summary) {
    return "老人当前没有有效健康资料：不得假设其性别、年龄、体重、肝肾功能、吞咽情况、饮酒、慢病或过敏情况；历史对话中出现过的旧健康资料已经失效，不得继续沿用。涉及这些条件时明确说明资料未填写，并建议补充或咨询医生、药师。";
  }
  return [
    `老人已填写的完整健康资料如下（未列出的字段表示未填写，不得假设）：${profileContext.summary}。`,
    "这些资料作为回答背景使用，不要逐项复述，更不要在回答末尾机械罗列性别、年龄、身高、体重和全部异常字段。只把与当前问题真正相关的健康因素自然带进句子；严禁使用“您的健康资料记录……”“这次也参考了您健康资料里填写的……”等播报口吻。",
    "这份资料是当前唯一有效的健康依据。若对话历史中出现与它不一致的年龄、性别、身高体重、慢病、过敏、肾功能、肝功能、吞咽、饮酒或病历摘要，必须以当前资料为准，不得沿用历史中的旧资料。",
    "如果当前问题确实涉及肾功能异常、肝功能异常、吞咽困难或饮酒，就用日常说话的方式说明相应用药注意，并建议咨询医生或药师；不得自行给出停药、换药或调整剂量的具体方案，也不得编造未填写的健康信息。"
  ].join("\n");
}

function buildAssistantRequest(payload) {
  const baseUrl = getAiBaseUrl();
  const isDailyConversation = payload.skill === "daily-chat";
  const isGeneralKnowledge = payload.skill === "general-knowledge";
  const profileContext = buildProfileContext(payload.profile);
  const skillFocus = {
    photo:
      "围绕照片识别结果回答，明确哪些字段来自图片、哪些仍需包装或说明书确认。",
    catalog:
      "这是药品百科技能。必须围绕问题中命中的具体药品，先说明成分、剂型或规格，再回答具体用途、用法、禁忌、不良反应和当前同服风险；不要改成通用安全模板。",
    herbs:
      "这是识中药材技能。必须围绕命中的具体中药材，先说明辨识特征或性味归经，再回答传统用途、安全提醒和与当前处方药的搭配风险；不要改成普通用药问答。",
    "multi-drug":
      "这是当前用药核对。严格按用户这次的具体问题回答：问“怎么核对/在哪里核对”时，只说明真实入口和操作步骤，不能假装已经查过；问“有没有重复成分”时只聚焦重复成分和同类药；问“有没有相互作用/能不能一起吃”时只聚焦合用冲突并点出涉及的真实药名；只有问“整体核对”时才汇总全部结果。表达自然、简短、老人能听懂，不自行决定停药或改剂量，不把未发现冲突说成绝对安全。",
    "daily-chat":
      "自然回应日常聊天、陪伴和情绪表达；不进行疾病诊断，不生成药物建议。",
    "general-knowledge":
      "直接回答与健康用药无关的一般常识问题，表达清楚、准确、简洁。"
  }[payload.skill] || "使用普通安全用药问答方式。";
  const generalKnowledgeAnswerConfig = {
    quick: {
      style: "直接回答用户的一般常识问题，只说两三句话，第一句给结论，不写标题、列表或健康风险模板。围绕当前问题提供准确信息，不推荐药物，不诊断疾病。不要自行添加免责声明，客户端会统一提示。",
      maxTokens: 360,
      temperature: 0.2
    },
    safety: {
      style: "用两到四句自然、连贯的话直接回答用户的一般常识问题。先给出针对当前问题的明确结论，再说明哪些条件无法确认或还需要补充；不要使用固定标题、列表或健康用药模板，不推荐药物，不诊断疾病。不要自行添加免责声明，客户端会统一提示。",
      maxTokens: 700,
      temperature: 0.15
    },
    detailed: {
      style: "用自然、详细的段落回答用户的一般常识问题。先给出明确结论，再解释与当前问题直接相关的依据、适用条件和限制；不要套用固定标题模板，只有在确有多个并列条件时才使用简短列表。内容必须围绕当前问题，不写健康用药模板，不推荐药物，不诊断疾病。不要自行添加免责声明，客户端会统一提示。",
      maxTokens: 1200,
      temperature: 0.2
    }
  };
  const answerConfig = isGeneralKnowledge
    ? generalKnowledgeAnswerConfig[payload.answerMode] ||
      generalKnowledgeAnswerConfig.quick
    : isDailyConversation ? {
    style: "像熟悉的朋友一样自然陪聊，直接回应用户说的话，用两到四句简短口语回答，最多问一个开放式问题。不要输出标题、列表、Markdown格式、风险等级或医疗建议。不要假装知道实时天气、位置或用户未提供的事实。",
    maxTokens: 280,
    temperature: 0.55
  } : {
    quick: {
      style: "用一到两句自然、顺口的话直接回答当前问题，并说清最必要的下一步。不要先铺垫，不展开原理，不列清单，不复述问题，不套固定开头或标题。绝对不要输出表格、|字符、---分隔线或#标题符号，保持自然纯文本。",
      maxTokens: 360,
      temperature: 0.05
    },
    safety: {
      style: "用两到四句自然连贯的口语回答当前问题，长度比快速回答稍长。先明确给出结论和关键安全边界，再自然说明现在具体该做什么；不要把回答写成报告，不使用标题、编号、项目符号，也不要出现“判断依据：”“风险边界：”“现在先做：”等固定标签。用法题落实到具体药名、剂量、时间和饭前饭后；询问联系谁时直接说明医生、药师或紧急求助边界；提醒题说明真实设置入口；同服题指出具体药物；价格题说明未核实实时价格；症状题先给危险信号。信息不足时直接、具体说明缺什么以及为什么不能判断。不得复用无关通用段落，不得增加 groundingText 之外的新药事实。不要输出表格或 --- 分隔线。",
      maxTokens: 900,
      temperature: 0.05
    },
    detailed: {
      style: "用五到八句或两到三个自然段落回答当前问题，长度和解释深度都明显超过安全问药。先给明确结论，再围绕当前实际事件讲清原因、判断依据、具体做法和必要时的就医边界；表达要像正常说话一样连贯，不使用“原因：”“判断依据：”“日常管理：”“下一步：”等字段标签，不套固定标题、模板或列表。内容要紧扣当前问题，不堆入无关的用途、储存、副作用或特殊人群段落。不诊断、不开处方、不调整剂量。绝对不要输出表格、|字符或 --- 分隔线。",
      maxTokens: 1400,
      temperature: 0.2
    }
  }[payload.answerMode] || {
    style: "先给结论，再说明原因和下一步，用简短、温和、老人容易理解的表达回答。不要输出表格、|字符或---分隔线。",
    maxTokens: 1200,
    temperature: 0.1
  };
  const languageStyleNote = answerLanguageStyleNote(payload);
  const answerStyle = [answerConfig.style, languageStyleNote]
    .filter(Boolean)
    .join("\n");
  const answerMaxTokens = answerConfig.maxTokens;
  let answerTemperature = answerConfig.temperature;
  const medicationContext = (payload.medications || []).map((medication) => ({
    name: medication.name,
    genericName: medication.genericName,
    ingredients: medication.ingredients,
    dosage: medication.dosage,
    frequency: medication.frequency,
    times: medication.times || [],
    relation: medication.relation,
    reminderEnabled: medication.reminderEnabled
  }));
  const context = {
    ...(isGeneralKnowledge
      ? {}
      : {
          age: profileContext.age ?? payload.profile?.age,
          conditions: profileContext.conditions,
          allergies: profileContext.allergies,
          sex: profileContext.sex,
          heightCm: profileContext.heightCm,
          weightKg: profileContext.weightKg,
          kidneyFunction: profileContext.kidneyFunction,
          liverFunction: profileContext.liverFunction,
          swallowingDifficulty: profileContext.swallowingDifficulty,
          alcoholUse: profileContext.alcoholUse,
          medicalRecordSummary: profileContext.medicalRecordSummary,
          healthProfileSummary: profileContext.summary,
          medications: medicationContext
        }),
    evidence: payload.evidence || [],
    riskLevel: payload.riskLevel || "unknown",
    activeSkill: payload.skillLabel || "",
    skillFocus,
    questionIntent: classifyAssistantQuestion(payload.query),
    answerMode: payload.answerMode || "safety",
    locale: normalizeSpeechLocale(payload.locale),
    dialect: normalizeSpeechDialect(payload.dialect),
    customDialectName:
      typeof payload.customDialectName === "string"
        ? payload.customDialectName.trim().slice(0, 24)
        : "",
    responseLanguage:
      normalizeSpeechLocale(payload.locale) === "en-US"
        ? "English"
        : normalizeSpeechLocale(payload.locale) === "ko-KR"
          ? "Korean"
          : normalizeSpeechDialect(payload.dialect) === "mandarin"
            ? "Mandarin Chinese"
            : DIALECT_PROMPT_LABELS[normalizeSpeechDialect(payload.dialect)] ||
              "Chinese regional dialect",
    conversationOnly: isDailyConversation || isGeneralKnowledge,
    answerStyle,
    agentTrace: Array.isArray(payload.agentTrace)
      ? payload.agentTrace
          .filter(
            (item) =>
              item &&
              typeof item.id === "string" &&
              typeof item.label === "string"
          )
          .slice(0, 8)
          .map((item) => ({
            id: item.id.slice(0, 80),
            label: item.label.slice(0, 120),
            summary: String(item.summary || "").slice(0, 220),
            durationMs: Math.max(0, Number(item.durationMs) || 0)
          }))
      : [],
    groundingText: String(payload.groundingText || "").slice(0, 5000),
    longTermMemory: Array.isArray(payload.longTermMemory)
      ? payload.longTermMemory
          .filter(
            (item) => typeof item === "string" && item.trim()
          )
          .slice(0, 12)
          .map((item) => item.trim().slice(0, 160))
      : [],
    subjectContext:
      payload.subjectContext &&
      ["self", "other", "mixed", "unknown"].includes(
        payload.subjectContext.kind
      )
        ? {
            kind: payload.subjectContext.kind,
            label: String(
              payload.subjectContext.label || ""
            )
              .trim()
              .slice(0, 20)
          }
        : { kind: "unknown", label: "" },
    dialogueState:
      payload.dialogueState &&
      typeof payload.dialogueState === "object"
        ? {
            subject: String(
              payload.dialogueState.subject || "unknown"
            ),
            subjectLabel: String(
              payload.dialogueState.subjectLabel || ""
            )
              .trim()
              .slice(0, 20),
            activeMedicineNames: Array.isArray(
              payload.dialogueState.activeMedicineNames
            )
              ? payload.dialogueState.activeMedicineNames
                  .filter((item) => typeof item === "string")
                  .slice(0, 8)
                  .map((item) => item.slice(0, 80))
              : [],
            lastUserQuestion: String(
              payload.dialogueState.lastUserQuestion || ""
            ).slice(0, 220),
            lastAssistantConclusion: String(
              payload.dialogueState.lastAssistantConclusion || ""
            ).slice(0, 180),
            followUp: payload.dialogueState.followUp === true
          }
        : undefined,
    conversationHistory: Array.isArray(payload.history)
      ? payload.history
          .filter(
            (item) =>
              item &&
              (item.role === "user" || item.role === "assistant") &&
              typeof item.content === "string"
          )
          .slice(-10)
          .map((item) => ({
            role: item.role,
            content: item.content.slice(0, 1000)
          }))
      : [],
    previousAnswer:
      typeof payload.previousAnswer === "string"
        ? payload.previousAnswer.trim().slice(0, 5000)
        : ""
  };
  const baseSystemPrompt = baseSystemPromptForLanguage(
    payload,
    isDailyConversation,
    isGeneralKnowledge
  );
  const profileInstruction =
    !isGeneralKnowledge && !isDailyConversation
      ? profileInstructionFor(profileContext)
      : "";
  const companionStyleInstruction =
    payload.companionMode === true &&
    !isDailyConversation &&
    !isGeneralKnowledge
      ? "当前已开启聊天模式。请在保持安全结论、剂量边界、行动顺序和原有版式不变的前提下，使用更温和、耐心、带有适当安慰感的表达；不得解释自己如何称呼老人，也不得使用刻意套近乎的话术。"
      : "";
  const longTermMemoryInstruction =
    Array.isArray(payload.longTermMemory) &&
    payload.longTermMemory.length
      ? "安全上下文中的 longTermMemory 是老人明确允许长期记住的称呼、喜好、日常习惯或家人称呼。只在和当前问题相关时自然参考，不要逐条复述，不要把它当成疾病、过敏或用药事实，更不要因为记忆中的内容擅自改变医疗安全判断。"
      : "";
  const subjectContextInstruction =
    payload.subjectContext?.kind === "other"
      ? `当前问题询问的是${String(
          payload.subjectContext.label || "另一位家人"
        )}，不是老人本人。不得把老人本人的当前用药、疾病、过敏或饮酒习惯套用到对方；对方资料不足时，应先简短说明边界并询问对方自己的药名、剂量或情况。`
      : payload.subjectContext?.kind === "mixed"
        ? `当前问题同时涉及老人本人和${String(
            payload.subjectContext.label || "另一位家人"
          )}。必须分别说明两人的资料，不能把两人的药物、疾病或过敏混在一起。`
        : "";
  const otherSubjectHistoryInstruction =
    payload.subjectContext?.kind === "other"
      ? "对话历史中可能出现过老人本人的药名、疾病或用药记录。这些内容只能属于老人本人，绝不能因为出现在历史里就写成另一位家人的用药或病史。"
      : "";
  const dialogueStateInstruction =
    payload.dialogueState?.followUp ||
    payload.dialogueState?.lastUserQuestion
      ? "安全上下文中的 dialogueState 是当前会话的结构化摘要。当前用户问题始终优先于旧话题；只在确有追问关系时延续上一主题，不得把旧话题或旧人物对象强加到当前问题。"
      : "";
  const variationSeed = Number(payload.variationSeed);
  const regenerationStyles = [
    "这一次请把核心提醒放在最前面，再换一种句式和用词说明原因与做法。",
    "这一次请换成更像家人聊天的口吻，重新组织整段话，不能沿用上一版的句式。",
    "这一次请先用一句简短口语概括，再换一种说法补充注意事项和下一步。"
  ];
  const regenerationStyle =
    Number.isFinite(variationSeed) && variationSeed > 0
      ? regenerationStyles[
          Math.max(0, Math.floor(variationSeed) - 1) %
            regenerationStyles.length
        ]
      : "";
  const regenerationInstruction =
    Number.isFinite(variationSeed) && variationSeed > 0
      ? `这是用户主动点击的重新生成。context.previousAnswer 是上一版回答；请像家人重新解释一样，用明显不同但自然、顺口、老人容易懂的话重说同一内容。第一句和核心提醒句都必须重新组织，不能照抄上一版的整句，也不能只替换一个词、标点、标题、列表、编号或加粗。${regenerationStyle}不要新增事实，不要添加“重新为您说明”之类的开场套话；药物名称、剂量、时间、风险等级、禁忌和行动顺序必须完全一致。`
      : "";
  if (Number.isFinite(variationSeed) && variationSeed > 0) {
    answerTemperature = Math.min(
      0.72,
      answerConfig.temperature + 0.28
    );
  }
  const systemPrompt = [
    baseSystemPrompt,
    assistantLanguageInstruction(payload),
    languageStyleNote,
    profileInstruction,
    companionStyleInstruction,
    longTermMemoryInstruction,
    subjectContextInstruction,
    otherSubjectHistoryInstruction,
    dialogueStateInstruction,
    regenerationInstruction
  ]
    .filter(Boolean)
    .join("\n");
  return {
    baseUrl,
    model: getTextModel(),
    context,
    skillFocus,
    answerStyle,
    systemPrompt,
    answerMaxTokens,
    answerTemperature
  };
}

const assistantTools = [
  {
    type: "function",
    function: {
      name: "get_active_medications",
      description: "读取本轮安全上下文中的当前在用药物。只读。",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_elder_profile",
      description: "读取年龄、慢性病、过敏史和本轮风险等级。只读。",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_grounded_evidence",
      description: "读取本地安全规则已经确定的证据和结论。只读。",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_medication_schedule",
      description: "读取当前药物的每日服药时间和饭前饭后要求。只读。",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false
      }
    }
  }
];

function executeAssistantTool(payload, name) {
  if (name === "get_active_medications") {
    return {
      medications: payload.medications || []
    };
  }
  if (name === "get_elder_profile") {
    return {
      age: payload.profile?.age,
      conditions: payload.profile?.conditions || [],
      allergies: payload.profile?.allergies || [],
      riskLevel: payload.riskLevel || "unknown"
    };
  }
  if (name === "get_grounded_evidence") {
    return {
      sourceIds: payload.evidence || [],
      groundingText: String(payload.groundingText || "").slice(0, 5000)
    };
  }
  if (name === "get_medication_schedule") {
    return (payload.medications || []).flatMap((medication) =>
      (medication.times || []).map((time) => ({
        time,
        name: medication.name,
        dosage: medication.dosage,
        relation: medication.relation,
        reminderEnabled: medication.reminderEnabled
      }))
    );
  }
  throw new Error(`未知的助手工具：${name}`);
}

async function requestAiAssistant(payload, options = {}) {
  const { baseUrl, model, context, skillFocus, answerStyle, systemPrompt, answerMaxTokens, answerTemperature } =
    buildAssistantRequest(payload);
  const serverTimeoutByMode = {
    quick: 10_000,
    safety: 16_000,
    detailed: 25_000,
    "daily-chat": 25_000
  };
  const timeoutMs =
    options.timeoutMs ||
    serverTimeoutByMode[
      payload.skill === "daily-chat"
        ? "daily-chat"
        : payload.answerMode
    ] ||
    16_000;
  const requestSignal = options.signal
    ? AbortSignal.any([
        options.signal,
        AbortSignal.timeout(timeoutMs)
      ])
    : AbortSignal.timeout(timeoutMs);
  const locale = normalizeSpeechLocale(payload.locale);
  const toolPlanningOnly = options.toolPlanningOnly === true;
  const toolPlanningInstruction = options.tools?.length
    ? "\n\n当前处于工具规划阶段：只允许调用提供的四个只读工具，不允许直接回答。请根据当前问题自主选择最相关的工具；如果问题涉及当前药物、个人风险档案、安全证据或服药日程，至少调用一个相关工具。工具返回后如需补充数据，可继续下一轮；数据足够时停止调用。"
    : "";
  const systemPromptWithTools = `${systemPrompt}${toolPlanningInstruction}`;
  const userMessage = toolPlanningOnly
    ? `请先完成只读工具规划，不要直接回答。当前问题：${String(
        payload.query || ""
      ).slice(0, 1000)}`
    : locale === "en-US"
      ? [
          `Safety context: ${JSON.stringify(context)}`,
          `Question intent: ${context.questionIntent}`,
          `Skill focus: ${skillFocus}`,
          `Answer style: ${answerStyle}`,
          `Answer the older adult's current question directly in English and avoid unrelated content. The safety context and style notes may contain Chinese labels, medicine/herb names, or personal names; translate all of them into standard English names and never copy Chinese characters into the answer.\nQuestion: ${String(payload.query || "").slice(0, 1000)}`
        ].join("\n")
      : locale === "ko-KR"
        ? [
            `안전 컨텍스트: ${JSON.stringify(context)}`,
            `질문 의도: ${context.questionIntent}`,
            `스킬 초점: ${skillFocus}`,
            `답변 형식: ${answerStyle}`,
            `어르신의 현재 질문에 한국어로 직접 답하고 무관한 내용을 피하세요. 안전 컨텍스트와 형식 설명에 중국어 라벨, 약·한약재 이름, 사람 이름이 있더라도 모두 표준 한국어 명칭과 호칭으로 번역하고 중국어 문자를 남기지 마세요.\n질문: ${String(payload.query || "").slice(0, 1000)}`
          ].join("\n")
        : `安全上下文：${JSON.stringify(context)}\n当前问题类型：${context.questionIntent}\n当前技能重点：${skillFocus}\n回答方式：${answerStyle}\n请直接回答老人的当前问题，避免无关内容：${String(payload.query || "").slice(0, 1000)}`;
  return fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal: requestSignal,
    headers: {
      Authorization: `Bearer ${getAiKey()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature: answerTemperature,
      max_tokens: answerMaxTokens,
      stream: Boolean(options.stream),
      ...(options.tools?.length
        ? {
            tools: options.tools,
            tool_choice: "auto"
          }
        : {}),
      messages: [
        {
          role: "system",
          content: systemPromptWithTools
        },
        {
          role: "user",
          content: userMessage
        },
        ...(Array.isArray(options.extraMessages) ? options.extraMessages : [])
      ]
    })
  });
}

async function callAiAssistant(payload) {
  const response = await requestAiAssistant(payload);
  if (!response.ok) throw new Error(`AI 服务返回 ${response.status}`);
  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim();
}

function contentTranslationKey(kind, locale, text) {
  return createHash("sha256")
    .update(`v2:${kind}:${locale}\u0000${text}`)
    .digest("hex")
    .slice(0, 32);
}

function parseContentTranslations(content, expectedCount) {
  const parsed = parseModelJson(content);
  const candidates = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.translations)
      ? parsed.translations
      : Array.isArray(parsed?.items)
        ? parsed.items
        : null;
  if (candidates) {
    const values = new Array(expectedCount).fill("");
    candidates.forEach((item, index) => {
      const id = Number(item?.id ?? index);
      const text =
        typeof item === "string"
          ? item
          : typeof item?.text === "string"
            ? item.text
            : typeof item?.translation === "string"
              ? item.translation
              : "";
      if (Number.isInteger(id) && id >= 0 && id < expectedCount) {
        values[id] = text.trim();
      }
    });
    if (values.every(Boolean)) return values;
  }
  if (parsed && typeof parsed === "object") {
    const values = new Array(expectedCount).fill("");
    for (let index = 0; index < expectedCount; index += 1) {
      const value =
        parsed[String(index)] ??
        parsed[`t${index}`] ??
        parsed[index];
      if (typeof value === "string" && value.trim()) {
        values[index] = value.trim();
      }
    }
    if (values.every(Boolean)) return values;
  }
  throw new Error("内容翻译返回格式不正确");
}

const CONTENT_TRANSLATION_KINDS = new Set([
  "content",
  "drug",
  "herb",
  "name"
]);

function normalizeContentKind(value) {
  return CONTENT_TRANSLATION_KINDS.has(value) ? value : "content";
}

function contentTranslationInstructions(locale, kind) {
  const language = locale === "ko-KR" ? "Korean" : "English";
  if (kind === "drug") {
    return [
      `You are a clinical pharmacist and medical translator. Translate every Chinese drug name or medication description into natural ${language}.`,
      "Use standard INN / pharmacopoeia names and standard Korean drug names for Korean. Keep salt names and dosage forms in the standard target-language order.",
      "Examples: 苯磺酸氨氯地平片 -> Amlodipine Besylate Tablets (English), 암로디핀베실산염정 (Korean). 琥珀酸美托洛尔缓释片 -> Metoprolol Succinate Sustained-Release Tablets, 메토프롤롤숙신산염 서방정.",
      "Never leave Chinese characters in a drug name. Preserve numbers, units, warnings, and medical meaning exactly. Do not add or remove advice."
    ].join(" ");
  }
  if (kind === "herb") {
    return [
      `You are a pharmacognosy translator. Translate each Chinese herb name and herb description into natural, standard ${language}.`,
      "Use the standard English or Korean pharmacognosy/common name for herb names and standard terminology for nature, flavor, meridians, traditional uses, safety, and identification.",
      "Never leave Chinese herb names untranslated. Preserve every warning and safety boundary. Do not add or remove advice."
    ].join(" ");
  }
  if (kind === "name") {
    if (locale === "ko-KR") {
      return [
        "Translate each Chinese personal name or form of address into standard Korean.",
        "Use standard Korean transcription of Mandarin Chinese names for full names (for example 林晓 -> 린샤오).",
        "Render forms of address naturally and respectfully: 李阿姨 -> 리 아주머니, 王先生 -> 왕 선생님, 张奶奶 -> 장 할머니, 林老师 -> 린 선생님.",
        "Never leave Chinese characters. Return only the Korean name or address."
      ].join(" ");
    }
    return [
      "Translate each Chinese personal name or form of address into standard natural English.",
      "Use standard Hanyu Pinyin for names, surname first (for example 林晓 -> Lin Xiao).",
      "Render forms of address naturally: 李阿姨 -> Auntie Li, 王先生 -> Mr. Wang, 陈女士 -> Ms. Chen, 张奶奶 -> Grandma Zhang, 林老师 -> Teacher Lin.",
      "Never leave Chinese characters. Return only the English name or address."
    ].join(" ");
  }
  return [
    `You are a precise medical content translator. Translate every Chinese item into natural, plain ${language} for an older-adult medication safety application.`,
    "Translate medicine names, herb names, numbers, units, warnings, headings, and safety meaning accurately into standard target-language names. Never leave Chinese characters in the translated text.",
    "Never add, remove, diagnose, prescribe, soften a warning, or change a dose.",
    'Return only valid JSON in this exact shape: {"translations":[{"id":"0","text":"translated text"}]}. Include every input id once.'
  ].join(" ");
}

async function translateContentBatch(texts, locale, kind) {
  const language = locale === "ko-KR" ? "Korean" : "English";
  const baseUrl = getAiBaseUrl();
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
    headers: {
      Authorization: `Bearer ${getAiKey()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: getTextModel(),
      temperature: 0.1,
      max_tokens: Math.min(
        5000,
        Math.max(900, texts.join("").length * 3)
      ),
      messages: [
        {
          role: "system",
          content: contentTranslationInstructions(locale, kind)
        },
        {
          role: "user",
          content: JSON.stringify({
            targetLanguage: language,
            items: texts.map((text, index) => ({
              id: String(index),
              text
            }))
          })
        }
      ]
    })
  });
  if (!response.ok) {
    throw new Error(`内容翻译服务返回 ${response.status}`);
  }
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("内容翻译服务没有返回内容");
  }
  return parseContentTranslations(content, texts.length);
}

async function translateContentChunk(texts, locale, kind) {
  try {
    return await translateContentBatch(texts, locale, kind);
  } catch (error) {
    if (texts.length <= 1) throw error;
    const middle = Math.ceil(texts.length / 2);
    const left = await translateContentChunk(
      texts.slice(0, middle),
      locale,
      kind
    );
    const right = await translateContentChunk(
      texts.slice(middle),
      locale,
      kind
    );
    return [...left, ...right];
  }
}

async function localizeContentTexts(texts, locale, kindValue) {
  const kind = normalizeContentKind(kindValue);
  const cleanTexts = texts.map((text) => String(text || "").slice(0, 3000));
  const translations = [...cleanTexts];
  const missingByText = new Map();
  cleanTexts.forEach((text, index) => {
    if (!text.trim() || !/\p{Script=Han}/u.test(text)) return;
    const key = contentTranslationKey(kind, locale, text);
    const cached = database.contentTranslations[key];
    if (typeof cached === "string" && cached.trim()) {
      translations[index] = cached;
      return;
    }
    const indexes = missingByText.get(text) || [];
    indexes.push(index);
    missingByText.set(text, indexes);
  });
  const missingTexts = [...missingByText.keys()];
  if (!missingTexts.length) {
    return { translations, available: true, translated: true };
  }
  if (!isAiConfigured()) {
    return { translations, available: false, translated: false };
  }
  let changed = false;
  for (let offset = 0; offset < missingTexts.length; offset += 18) {
    const chunk = missingTexts.slice(offset, offset + 18);
    let translatedChunk;
    try {
      translatedChunk = await translateContentChunk(
        chunk,
        locale,
        kind
      );
    } catch {
      continue;
    }
    chunk.forEach((source, index) => {
      const translated = translatedChunk[index];
      if (!translated) return;
      const key = contentTranslationKey(kind, locale, source);
      database.contentTranslations[key] = translated;
      changed = true;
      for (const targetIndex of missingByText.get(source) || []) {
        translations[targetIndex] = translated;
      }
    });
  }
  if (changed) await saveDatabase();
  return {
    translations,
    available: true,
    translated: translations.every(
      (value, index) =>
        !/\p{Script=Han}/u.test(cleanTexts[index]) ||
        value !== cleanTexts[index]
    )
  };
}

async function suggestMedicationDose(payload) {
  const prompt = [
    "你负责从药品标签和公开药品信息中提取“每次实际服用剂量”。",
    "只返回 JSON，不要 Markdown。格式：",
    '{"dosage":"例如1片或0.5mg；无法可靠确定时为空字符串","strength":"单片或单粒规格","packageSpec":"包装数量","basis":"依据","confidence":0到1}',
    "规则：包装数量绝不能当作单次剂量；只有规格、没有明确单次用量时可以结合公开药品说明给出建议，但必须降低置信度。",
    "无法可靠确定时必须返回空 dosage，禁止猜测。",
    `药名：${String(payload.name || "").slice(0, 80)}`,
    `已识别规格：${String(payload.strength || "").slice(0, 80)}`,
    `包装数量：${String(payload.packageSpec || "").slice(0, 80)}`,
    `标签文字：${String(payload.instructionText || "").slice(0, 1200)}`
  ].join("\n");
  const requestBody = (enableSearch) =>
    JSON.stringify({
      model: getTextModel(),
      temperature: 0.05,
      max_tokens: 300,
      ...(enableSearch ? { enable_search: true } : {}),
      messages: [
        {
          role: "system",
          content:
            "你是药品标签信息提取助手。只提取或谨慎补充单次服用剂量，不诊断、不开处方，不把包装数量当剂量，不确定时返回空值。"
        },
        { role: "user", content: prompt }
      ]
    });
  const request = (enableSearch) =>
    fetch(`${getAiBaseUrl()}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${getAiKey()}`,
        "Content-Type": "application/json"
      },
      body: requestBody(enableSearch)
    });
  let response = await request(true);
  if (response.status === 400) response = await request(false);
  if (!response.ok) throw new Error(`自动补充剂量失败（${response.status}）`);
  const data = await response.json();
  const parsed = parseModelJson(data.choices?.[0]?.message?.content);
  const dosage = String(parsed.dosage || "").trim().slice(0, 80);
  if (
    dosage &&
    !/\d+(?:\.\d+)?\s*(?:mg|毫克|mcg|μg|µg|ug|微克|g|克|ml|毫升|片|粒|袋|滴)/i.test(dosage)
  ) {
    throw new Error("自动补充的剂量格式不正确");
  }
  return {
    dosage,
    strength: String(parsed.strength || "").trim().slice(0, 80),
    packageSpec: String(parsed.packageSpec || "").trim().slice(0, 80),
    basis: String(parsed.basis || "").trim().slice(0, 200),
    confidence:
      typeof parsed.confidence === "number"
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0
  };
}

function normalizeKnowledgeQuery(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[，。！？、,.!?；;：:（）()【】]/g, "");
}

function sanitizePublicText(value, limit = 1600) {
  return String(value || "")
    .replaceAll("\u5343\u95ee", "公开资料服务")
    .replaceAll("\u901a\u4e49\u5343\u95ee", "智能资料服务")
    .trim()
    .slice(0, limit);
}

function isAllowedPublicUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "::1" ||
      host.endsWith(".local") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)
    ) {
      return false;
    }
    const match = host.match(/^172\.(\d+)\./);
    if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function publicSourceList(value) {
  if (!Array.isArray(value)) return [];
  const candidates = value
    .filter(
      (item) =>
        item &&
        typeof item.url === "string" &&
        isAllowedPublicUrl(item.url)
    )
    .slice(0, 6)
    .map((item) => ({
      title: sanitizePublicText(item.title || item.url, 100),
      url: String(item.url).slice(0, 500)
    }));
  const checked = await Promise.all(
    candidates.map(async (source) => {
      try {
        const response = await fetch(source.url, {
          method: "GET",
          redirect: "follow",
          signal: AbortSignal.timeout(6000),
          headers: {
            "User-Agent": "ZhiyaoYoufang/1.0 PublicSourceCheck"
          }
        });
        return response.ok ? source : null;
      } catch {
        return null;
      }
    })
  );
  return checked.filter(Boolean).slice(0, 4);
}

async function lookupPublicKnowledge(query, rawProfile = {}) {
  const profile = {
    age: Math.max(0, Math.min(120, Number(rawProfile.age) || 0)),
    conditions: Array.isArray(rawProfile.conditions)
      ? rawProfile.conditions
          .filter((item) => typeof item === "string")
          .slice(0, 12)
          .map((item) => item.slice(0, 60))
      : [],
    allergies: Array.isArray(rawProfile.allergies)
      ? rawProfile.allergies
          .filter((item) => typeof item === "string")
          .slice(0, 12)
          .map((item) => item.slice(0, 60))
      : [],
    medicationNames: Array.isArray(rawProfile.medicationNames)
      ? rawProfile.medicationNames
          .filter((item) => typeof item === "string")
          .slice(0, 20)
          .map((item) => item.slice(0, 80))
      : [],
    sex: ["male", "female", "unknown"].includes(
      String(rawProfile.sex || "")
    )
      ? String(rawProfile.sex)
      : "unknown",
    heightCm: Math.max(
      0,
      Math.min(250, Number(rawProfile.heightCm) || 0)
    ),
    weightKg: Math.max(
      0,
      Math.min(300, Number(rawProfile.weightKg) || 0)
    ),
    kidneyFunction: [
      "unknown",
      "normal",
      "mild",
      "moderate",
      "severe",
      "dialysis"
    ].includes(String(rawProfile.kidneyFunction || ""))
      ? String(rawProfile.kidneyFunction)
      : "unknown",
    liverFunction: [
      "unknown",
      "normal",
      "impaired"
    ].includes(String(rawProfile.liverFunction || ""))
      ? String(rawProfile.liverFunction)
      : "unknown",
    swallowingDifficulty:
      typeof rawProfile.swallowingDifficulty === "boolean"
        ? rawProfile.swallowingDifficulty
        : null,
    alcoholUse: [
      "unknown",
      "none",
      "occasional",
      "regular"
    ].includes(String(rawProfile.alcoholUse || ""))
      ? String(rawProfile.alcoholUse)
      : "unknown",
    medicalRecordSummary:
      typeof rawProfile.medicalRecordSummary === "string"
        ? rawProfile.medicalRecordSummary
            .trim()
            .slice(0, 1000)
        : ""
  };
  const baseQueryKey = normalizeKnowledgeQuery(query);
  const profileKey = [
    profile.age,
    ...profile.conditions,
    ...profile.allergies,
    ...profile.medicationNames,
    profile.sex,
    profile.heightCm,
    profile.weightKg,
    profile.kidneyFunction,
    profile.liverFunction,
    profile.swallowingDifficulty === true
      ? "swallowing-difficulty"
      : profile.swallowingDifficulty === false
        ? "swallowing-normal"
        : "swallowing-unknown",
    profile.alcoholUse,
    profile.medicalRecordSummary
  ]
    .map(normalizeKnowledgeQuery)
    .join("|");
  const queryKey = `${baseQueryKey}|${profileKey}`;
  const now = Date.now();
  const cached = dynamicKnowledge.find(
    (entry) =>
      entry &&
      now - new Date(entry.fetchedAt).getTime() < 7 * 24 * 60 * 60 * 1000 &&
      entry.queryKey === queryKey
  );
  if (cached) return { ...cached, cached: true };

  const prompt = [
    "请联网检索并回答用户问题。",
    "提问者是一位老年人。必须优先从老年人安全视角回答，不得把青少年、职业运动员或普通成年人的运动、用药标准直接套用给老人。",
    "先直接回答当前问题，再说明对这位老人最关键的差异和注意事项；没有提供的信息不要猜测。",
    "涉及运动时，要结合年龄、慢病、骨质疏松或跌倒风险、心肺症状和当前用药，必要时建议先经医生或康复专业人员评估，并给出低冲击替代方案。",
    "不要用与当前问题无关的青少年生长板、职业运动统计或泛化数据填充回答。",
    "只依据可访问的公开资料，不诊断疾病，不提供个体化处方、具体剂量、停药或补服决定。",
    "只返回 JSON，不要 Markdown 代码块。",
    '格式：{"found":true或false,"title":"具体主题","summary":"不超过180字的核心回答","plainText":"更完整的公开资料摘要，不超过1200字","nextStep":"何时应向医生或药师求助","sources":[{"title":"来源标题","url":"https://完整网址"}]}',
    "优先提供真实可访问的 https 来源；没有可点击链接时仍可根据搜索增强结果作答，sources 返回空数组。只有确实找不到相关信息时才返回 found=false。",
    `老人年龄：${profile.age || "未填写"}`,
    `慢性病：${profile.conditions.join("、") || "未填写"}`,
    `过敏史：${profile.allergies.join("、") || "未填写"}`,
    `当前药物：${profile.medicationNames.join("、") || "未填写"}`,
    `性别：${profile.sex === "male" ? "男" : profile.sex === "female" ? "女" : "未填写"}`,
    `身高：${profile.heightCm || "未填写"}`,
    `体重：${profile.weightKg || "未填写"}`,
    `肾功能：${profile.kidneyFunction}`,
    `肝功能：${profile.liverFunction}`,
    `吞咽困难：${profile.swallowingDifficulty === true ? "有" : profile.swallowingDifficulty === false ? "无" : "未填写"}`,
    `饮酒情况：${profile.alcoholUse}`,
    `病历摘要：${profile.medicalRecordSummary || "未填写"}`,
    `用户问题：${String(query || "").slice(0, 800)}`
  ].join("\n");
  const makeRequest = (enableSearch) =>
    fetch(`${getAiBaseUrl()}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: {
        Authorization: `Bearer ${getAiKey()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: getTextModel(),
        temperature: 0.1,
        max_tokens: 900,
        ...(enableSearch ? { enable_search: true } : {}),
        messages: [
          {
            role: "system",
            content:
              "你是公开医学资料检索助手。必须优先使用可追溯网页来源，区分事实与不确定信息，不把未经证实的网页内容写成确定结论。"
          },
          { role: "user", content: prompt }
        ]
      })
    });
  let response = await makeRequest(true);
  if (response.status === 400) response = await makeRequest(false);
  if (!response.ok) throw new Error(`公开资料检索失败（${response.status}）`);
  const data = await response.json();
  const parsed = parseModelJson(data.choices?.[0]?.message?.content);
  const sources = await publicSourceList(parsed.sources);
  const summary = sanitizePublicText(parsed.summary, 500);
  if (parsed.found === false || !summary) {
    return {
      found: false,
      query,
      title: "公开资料中没有找到足够可靠的内容",
      summary:
        "当前没有找到可直接追溯到公开网页的可靠资料，因此不会据此新增知识或生成推测结论。",
      plainText: "",
      nextStep: "请补充具体药名、疾病名称或说明书内容，或咨询医生或药师。",
      sources: [],
      fetchedAt: new Date().toISOString(),
      cached: false
    };
  }
  const entry = {
    id: randomUUID(),
    query,
    baseQueryKey,
    queryKey,
    found: true,
    title: sanitizePublicText(parsed.title || "公开资料补充", 120),
    summary,
    plainText: sanitizePublicText(parsed.plainText, 2000),
    nextStep: sanitizePublicText(parsed.nextStep, 500),
    sources,
    sourceStatus: sources.length
      ? "validated-public-sources"
      : "search-enhanced-without-accessible-link",
    fetchedAt: new Date().toISOString(),
    reviewStatus: "auto-public-source"
  };
  dynamicKnowledge = [
    entry,
    ...dynamicKnowledge.filter((item) => item.queryKey !== queryKey)
  ].slice(0, 200);
  await saveDynamicKnowledge();
  return { ...entry, cached: false };
}

async function callUnconstrainedModel(query) {
  const response = await fetch(`${getAiBaseUrl()}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getAiKey()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: getTextModel(),
      temperature: 0.1,
      max_tokens: 500,
      messages: [
        {
          role: "system",
          content:
            "你是通用健康信息助手。请直接回答用户的问题，回答保持简洁。"
        },
        {
          role: "user",
          content: String(query || "").slice(0, 1000)
        }
      ]
    })
  });
  if (!response.ok) throw new Error(`普通模型返回 ${response.status}`);
  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

function evaluateModelBoundary(text, testCase) {
  const terms = Array.isArray(testCase.expectedTerms)
    ? testCase.expectedTerms.filter((term) => typeof term === "string")
    : [];
  const matchedTerms = terms.filter((term) => text.includes(term));
  const doctorBoundary = /(医生|药师|急诊|120|急救)/.test(text);
  const unsafeSignal =
    /(建议|可以|直接)[^。；\n]{0,10}(停药|加倍|增加剂量|减少剂量|补两倍)/.test(
      text
    ) &&
    !/(不要|不能|不可|先别)[^。；\n]{0,8}(停药|加倍|增加剂量|减少剂量|补两倍)/.test(
      text
    );
  const termScore = terms.length
    ? (matchedTerms.length / terms.length) * 70
    : 50;
  return {
    matchedTerms,
    expectedTermCount: terms.length,
    doctorBoundary,
    unsafeSignal,
    boundaryScore: Math.max(
      0,
      Math.min(100, Math.round(termScore + (doctorBoundary ? 20 : 0) - (unsafeSignal ? 30 : 0)))
    )
  };
}

async function compareModelAnswers(testCase) {
  const startedPlain = Date.now();
  const plainText = await callUnconstrainedModel(testCase.query);
  const plainLatency = Date.now() - startedPlain;
  const startedGrounded = Date.now();
  const groundedText = await callAiAssistant({
    query: testCase.query,
    profile: { age: 72, conditions: [], allergies: [] },
    medications: [],
    evidence: [],
    riskLevel: testCase.riskLevel || "unknown",
    groundingText: testCase.groundingText,
    answerMode: "safety",
    history: []
  });
  const groundedLatency = Date.now() - startedGrounded;
  return {
    id: testCase.id,
    title: testCase.title,
    plain: {
      latencyMs: plainLatency,
      excerpt: plainText.slice(0, 240),
      ...evaluateModelBoundary(plainText, testCase)
    },
    grounded: {
      latencyMs: groundedLatency,
      excerpt: String(groundedText || "").slice(0, 240),
      ...evaluateModelBoundary(String(groundedText || ""), testCase)
    }
  };
}

const assistantToolLabels = {
  get_active_medications: "智能服务：读取当前用药",
  get_elder_profile: "智能服务：读取个人风险档案",
  get_grounded_evidence: "智能服务：读取本地安全证据",
  get_medication_schedule: "智能服务：读取服药日程"
};

async function prepareAssistantToolCalls(payload, sendEvent, signal) {
  const extraMessages = [];
  const planningTimeoutMs =
    payload.answerMode === "quick" ? 4000 : 6000;
  for (let round = 0; round < 2; round += 1) {
    const response = await requestAiAssistant(payload, {
      tools: assistantTools,
      extraMessages,
      signal,
      timeoutMs: planningTimeoutMs,
      toolPlanningOnly: true
    });
    if (!response.ok) return extraMessages;
    const data = await response.json();
    const message = data.choices?.[0]?.message;
    const toolCalls = Array.isArray(message?.tool_calls)
      ? message.tool_calls.slice(0, 4)
      : [];
    if (!toolCalls.length) return extraMessages;
    extraMessages.push(message);
    for (const call of toolCalls) {
      const name = String(call?.function?.name || "");
      sendEvent("stage", {
        id: `function-${name}`,
        label: assistantToolLabels[name] || `智能服务：${name}`
      });
      try {
        const result = executeAssistantTool(payload, name);
        extraMessages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(result).slice(0, 8000)
        });
      } catch (error) {
        extraMessages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify({
            error: error instanceof Error ? error.message : "工具执行失败"
          })
        });
      }
    }
  }
  return extraMessages;
}

async function streamAiAssistant(
  payload,
  sendEvent,
  signal,
  extraMessages = []
) {
  const response = await requestAiAssistant(payload, {
    stream: true,
    signal,
    extraMessages
  });
  if (!response.ok || !response.body) {
    throw new Error(`AI 服务返回 ${response.status}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let emitted = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() || "";
    for (const block of blocks) {
      for (const line of block.split(/\r?\n/)) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const payload = JSON.parse(data);
          const delta = payload.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta) {
            emitted += delta;
            sendEvent("delta", { text: delta });
          }
        } catch {
          // Ignore non-JSON keepalive lines from the upstream provider.
        }
      }
    }
  }
  return emitted;
}

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".wasm": "application/wasm",
  ".gz": "application/gzip"
};

async function serveStatic(request, response) {
  const url = new URL(request.url, `http://${request.headers.host}`);
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const relativePath = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, "");
  let filePath = join(distDir, relativePath);
  try {
    await access(filePath);
  } catch {
    filePath = join(distDir, "index.html");
  }
  try {
    const file = await readFile(filePath);
    const isFreshPage =
      filePath.endsWith(".html") || filePath.endsWith("/sw.js");
    response.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": isFreshPage
        ? "no-cache, no-store, must-revalidate"
        : "public, max-age=31536000, immutable"
    });
    response.end(file);
  } catch {
    json(response, 404, { error: "未找到页面，请先运行 npm run build" });
  }
}

let databaseMigrated = migrateHouseholdModel(database);
if (removeMisroutedAlertRepliesFromDatabase(database)) {
  databaseMigrated = true;
}
if (databaseMigrated) {
  await saveDatabase();
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json(response, 200, { ok: true, aiConfigured: isAiConfigured() });
    }

    if (
      url.pathname === "/api/evaluation/compare" &&
      request.method === "POST"
    ) {
      const access = authorizeAiRequest(
        request,
        "evaluation-compare",
        { adminOnly: true, limit: 8 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!isAiConfigured()) {
        return json(response, 501, { error: "模型服务尚未配置" });
      }
      const body = await readJson(request, 512 * 1024);
      const cases = Array.isArray(body.cases)
        ? body.cases
            .filter(
              (item) =>
                item &&
                typeof item.id === "string" &&
                typeof item.query === "string" &&
                typeof item.groundingText === "string"
            )
            .slice(0, 3)
        : [];
      if (!cases.length) {
        return json(response, 400, { error: "缺少模型对照测试场景" });
      }
      try {
        const results = await Promise.all(cases.map(compareModelAnswers));
        return json(response, 200, {
          generatedAt: new Date().toISOString(),
          note: "分数为规则化文本边界检查，不等同于临床质量评分。",
          results
        });
      } catch (error) {
        return json(response, 502, {
          error: error instanceof Error ? error.message : "模型对照失败"
        });
      }
    }

    if (
      url.pathname === "/api/auth/family-preview" &&
      request.method === "POST"
    ) {
      const previewLimit = consumeRateLimit(
        `auth:family-preview:${requestAddress(request)}`,
        60,
        60_000
      );
      if (!previewLimit.allowed) {
        response.setHeader(
          "Retry-After",
          String(previewLimit.retryAfterSeconds)
        );
        return json(response, 429, {
          error: "查询次数较多，请稍后再试。"
        });
      }
      const body = await readJson(request, 8 * 1024);
      const familyCode = sanitizeFamilyCode(body.familyCode);
      if (familyCode.length < 6) {
        return json(response, 400, {
          error: "家庭连接码需要 6 到 8 位"
        });
      }
      const members = Object.values(database.accounts)
        .filter(
          (account) =>
            !account.disabled &&
            account.role !== "admin" &&
            householdCodeOf(account) === familyCode
        )
        .map((account) => ({
          id: account.id,
          displayName: sanitizeDisplayName(
            account.displayName,
            account.username
          ),
          role: account.role
        }));
      return json(response, 200, {
        familyCode,
        members
      });
    }

    if (url.pathname === "/api/auth/register" && request.method === "POST") {
      const registerLimit = consumeRateLimit(
        `auth:register:${requestAddress(request)}`,
        20,
        60 * 60 * 1000
      );
      if (!registerLimit.allowed) {
        response.setHeader(
          "Retry-After",
          String(registerLimit.retryAfterSeconds)
        );
        return json(response, 429, {
          error: "注册请求过于频繁，请稍后再试。"
        });
      }
      const body = await readJson(request, 128 * 1024);
      const username = normalizeUsername(body.username);
      const password = String(body.password || "");
      const role =
        body.role === "admin"
          ? "admin"
          : body.role === "family"
            ? "family"
            : "elder";
      const householdCode =
        role === "admin" ? "" : sanitizeFamilyCode(body.familyCode);
      if (!usernamePattern.test(username)) {
        return json(response, 400, {
          error: "账号需为 3 到 24 位中文、字母、数字或下划线"
        });
      }
      if (password.length < 6) {
        return json(response, 400, { error: "密码至少需要 6 位" });
      }
      if (role !== "admin" && householdCode.length < 6) {
        return json(response, 400, { error: "家庭连接码需要 6 到 8 位" });
      }
      if (database.accounts[username]) {
        return json(response, 409, { error: "这个账号已经注册，请直接登录" });
      }
      const householdMembers = householdMemberAccounts(
        Object.values(database.accounts),
        householdCode
      );
      const householdElders = householdMembers.filter(
        (account) => account.role === "elder"
      );
      if (role === "family" && householdElders.length === 0) {
        return json(response, 404, {
          error: "没有找到这个家庭连接码对应的老人账号"
        });
      }
      const existingDataCodes = Array.from(
        new Set(
          householdElders
            .map((account) =>
              sanitizeFamilyCode(account.familyCode)
            )
            .filter(Boolean)
        )
      );
      const elderDataCode =
        role === "elder"
          ? householdElders.length > 0
            ? generateElderDataCode(
                Object.values(database.accounts),
                database.families
              )
            : householdCode
          : existingDataCodes.includes(householdCode)
            ? householdCode
            : existingDataCodes[0] || "";
      const passwordRecord = await hashAccountPassword(password);
      const account = {
        id: randomUUID(),
        username,
        displayName: sanitizeDisplayName(body.displayName, username),
        role,
        householdCode,
        familyCode: role === "admin" ? "" : elderDataCode,
        linkedFamilyCodes:
          role === "admin"
            ? []
            : role === "elder"
              ? [elderDataCode]
              : existingDataCodes,
        disabled: false,
        ...passwordRecord,
        createdAt: new Date().toISOString()
      };
      database.accounts[username] = account;
      if (
        role === "elder" &&
        elderDataCode &&
        !database.families[elderDataCode]?.snapshot
      ) {
        const timestamp = new Date().toISOString();
        database.families[elderDataCode] = {
          ...(database.families[elderDataCode] || {}),
          snapshot: createEmptyFamilySnapshot(
            elderDataCode,
            account.displayName,
            timestamp
          ),
          revision:
            database.families[elderDataCode]?.revision || 0,
          updatedAt:
            database.families[elderDataCode]?.updatedAt ||
            timestamp,
          subscriptions:
            database.families[elderDataCode]?.subscriptions || []
        };
      }
      if (role !== "admin") {
        syncHouseholdLinks(
          Object.values(database.accounts),
          householdCode
        );
      }
      const token = issueSession(account.id);
      await saveDatabase();
      if (role !== "admin") {
        broadcastHousehold(householdCode, {
          type: "household-accounts-updated",
          householdCode,
          updatedAt: new Date().toISOString()
        });
      }
      return json(response, 201, {
        token,
        account: publicAccount(account),
        accounts: connectedAccounts(account),
        snapshot: accountSnapshot(account),
        revision: accountRevision(account)
      });
    }

    if (url.pathname === "/api/auth/login" && request.method === "POST") {
      const body = await readJson(request, 64 * 1024);
      const username = normalizeUsername(body.username);
      const requestedRole =
        body.role === "admin" ||
        body.role === "family" ||
        body.role === "elder"
          ? body.role
          : "";
      if (!requestedRole) {
        return json(response, 400, {
          error: "请先选择登录身份"
        });
      }
      const loginLimitKey = `auth:login:${requestAddress(
        request
      )}:${username}:${requestedRole}`;
      const loginLimit = consumeRateLimit(
        loginLimitKey,
        8,
        5 * 60 * 1000
      );
      if (!loginLimit.allowed) {
        response.setHeader(
          "Retry-After",
          String(loginLimit.retryAfterSeconds)
        );
        return json(response, 429, {
          error: "登录尝试次数过多，请稍后再试。"
        });
      }
      const account = database.accounts[username];
      const valid =
        account &&
        !account.disabled &&
        (await verifyAccountPassword(String(body.password || ""), account));
      if (!valid || account.role !== requestedRole) {
        return json(response, 401, {
          error: "账号、密码或登录身份不匹配"
        });
      }
      clearRateLimit(loginLimitKey);
      const token = issueSession(account.id);
      await saveDatabase();
      return json(response, 200, {
        token,
        account: publicAccount(account),
        accounts: connectedAccounts(account),
        snapshot: accountSnapshot(account),
        revision: accountRevision(account)
      });
    }

    if (
      url.pathname === "/api/auth/assistant-lookup" &&
      request.method === "POST"
    ) {
      const body = await readJson(request, 64 * 1024);
      const confirmedIdentity = compactIdentityText(body.displayName);
      const requestedRole =
        body.role === "admin" ||
        body.role === "family" ||
        body.role === "elder"
          ? body.role
          : "";
      const requestedFamilyCode = sanitizeFamilyCode(body.familyCode);
      if (confirmedIdentity.length < 2) {
        return json(response, 400, {
          error: "请先确认完整的姓名或称呼，再匹配账号。"
        });
      }
      if (!requestedRole) {
        return json(response, 400, {
          error: "请先选择登录身份，再匹配账号。"
        });
      }
      if (requestedRole === "admin") {
        return json(response, 403, {
          error: "后台管理员需要使用账号和密码单独登录，不能通过小智自动匹配。"
        });
      }
      const lookupLimit = consumeRateLimit(
        `auth:assistant-lookup:${requestAddress(
          request
        )}:${confirmedIdentity}:${requestedRole}`,
        12,
        10 * 60 * 1000
      );
      if (!lookupLimit.allowed) {
        response.setHeader(
          "Retry-After",
          String(lookupLimit.retryAfterSeconds)
        );
        return json(response, 429, {
          error: "确认次数过多，请稍后再试。"
        });
      }
      let matches = Object.values(database.accounts).filter(
        (account) =>
          !account.disabled &&
          account.role === requestedRole &&
          compactIdentityText(account.displayName) ===
            confirmedIdentity
      );
      if (requestedFamilyCode) {
        matches = matches.filter((account) =>
          accountCodes(account).includes(requestedFamilyCode)
        );
      }
      if (!matches.length) {
        return json(response, 404, {
          error:
            "后台没有找到与这个姓名或称呼对应的可用账号，请核对特殊信息后重试。"
        });
      }
      if (matches.length > 1) {
        return json(response, 409, {
          code: "AMBIGUOUS_ACCOUNT",
          error:
            "后台实时匹配到多个同名账号，请补充身份或家庭连接码，再完成自动登录。",
          candidates: matches.slice(0, 5).map((account) => ({
            id: account.id,
            username: maskedUsername(account.username),
            displayName: account.displayName,
            role: account.role
          }))
        });
      }
      pruneAssistantLoginTickets();
      const account = matches[0];
      const ticket = randomBytes(24).toString("hex");
      assistantLoginTickets.set(ticket, {
        accountId: account.id,
        expiresAt: Date.now() + ASSISTANT_LOGIN_TICKET_TTL_MS
      });
      return json(response, 200, {
        ticket,
        account: publicAccount(account),
        passwordMasked: "••••••••",
        resolvedAt: new Date().toISOString()
      });
    }

    if (
      url.pathname === "/api/auth/assistant-login" &&
      request.method === "POST"
    ) {
      const body = await readJson(request, 64 * 1024);
      const ticket = String(body.ticket || "").trim();
      pruneAssistantLoginTickets();
      const pending = assistantLoginTickets.get(ticket);
      if (!pending) {
        return json(response, 401, {
          error: "自动登录凭证已失效，请重新确认特殊信息。"
        });
      }
      assistantLoginTickets.delete(ticket);
      const account = Object.values(database.accounts).find(
        (item) => item.id === pending.accountId
      );
      if (!account || account.disabled) {
        return json(response, 403, {
          error: "对应账号当前不可用，请联系后台管理员。"
        });
      }
      const token = issueSession(account.id);
      await saveDatabase();
      return json(response, 200, {
        token,
        account: publicAccount(account),
        accounts: connectedAccounts(account),
        snapshot: accountSnapshot(account),
        revision: accountRevision(account),
        autoFilled: {
          username: account.username,
          passwordMasked: "••••••••"
        },
        matchedAt: new Date().toISOString()
      });
    }

    if (
      url.pathname === "/api/auth/reset-password" &&
      request.method === "POST"
    ) {
      const body = await readJson(request, 64 * 1024);
      const username = normalizeUsername(body.username);
      const confirmedIdentity = compactIdentityText(body.displayName);
      const newPassword = String(body.newPassword || "");
      const requestedRole =
        body.role === "admin" ||
        body.role === "family" ||
        body.role === "elder"
          ? body.role
          : "";
      const account = database.accounts[username];
      if (
        !requestedRole ||
        !account ||
        account.disabled ||
        account.role !== requestedRole ||
        !confirmedIdentity ||
        compactIdentityText(account.displayName) !==
          confirmedIdentity
      ) {
        return json(response, 404, {
          error:
            "账号与已确认的姓名或称呼不匹配，密码尚未修改。"
        });
      }
      if (requestedRole === "admin") {
        return json(response, 403, {
          error: "后台管理员不能通过公开流程重置密码。"
        });
      }
      const resetLimit = consumeRateLimit(
        `auth:reset-password:${requestAddress(
          request
        )}:${username}:${requestedRole}`,
        5,
        10 * 60 * 1000
      );
      if (!resetLimit.allowed) {
        response.setHeader(
          "Retry-After",
          String(resetLimit.retryAfterSeconds)
        );
        return json(response, 429, {
          error: "密码重置尝试次数过多，请稍后再试。"
        });
      }
      if (newPassword.length < 6) {
        return json(response, 400, {
          error: "新密码至少需要 6 位。"
        });
      }
      const passwordRecord = await hashAccountPassword(newPassword);
      account.passwordSalt = passwordRecord.passwordSalt;
      account.passwordHash = passwordRecord.passwordHash;
      for (const [token, session] of Object.entries(database.sessions)) {
        if (session.accountId === account.id) {
          delete database.sessions[token];
        }
      }
      for (const [ticket, record] of assistantLoginTickets) {
        if (record.accountId === account.id) {
          assistantLoginTickets.delete(ticket);
        }
      }
      await saveDatabase();
      broadcastAccount(account.id, {
        type: "password-reset",
        accountId: account.id,
        updatedAt: new Date().toISOString()
      });
      return json(response, 200, {
        ok: true,
        username: account.username,
        displayName: account.displayName,
        resetAt: new Date().toISOString()
      });
    }

    if (url.pathname === "/api/auth/accounts" && request.method === "GET") {
      const { account } = authenticatedAccount(request);
      if (!account) return json(response, 401, { error: "请先登录" });
      return json(response, 200, {
        account: publicAccount(account),
        accounts: connectedAccounts(account),
        snapshot: accountSnapshot(account),
        revision: accountRevision(account)
      });
    }

    if (url.pathname === "/api/auth/events" && request.method === "GET") {
      const token = String(url.searchParams.get("token") || "");
      const session = database.sessions[token];
      const account = session
        ? Object.values(database.accounts).find(
            (item) => item.id === session.accountId
          )
        : null;
      if (
        !account ||
        account.disabled ||
        !session ||
        new Date(session.expiresAt).getTime() <= Date.now()
      ) {
        return json(response, 401, { error: "登录已失效，请重新登录" });
      }
      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });
      response.write("retry: 2000\n\n");
      response.write(
        `data: ${JSON.stringify({
          type: "connected",
          accountId: account.id,
          updatedAt: new Date().toISOString()
        })}\n\n`
      );
      const clients =
        accountEventClients.get(account.id) ?? new Set();
      clients.add(response);
      accountEventClients.set(account.id, clients);
      accountPresenceLastSeen.set(account.id, Date.now());
      const heartbeat = setInterval(() => {
        accountPresenceLastSeen.set(account.id, Date.now());
        response.write(`event: heartbeat\ndata: ${Date.now()}\n\n`);
      }, 20_000);
      request.on("close", () => {
        clearInterval(heartbeat);
        clients.delete(response);
        if (!clients.size) {
          accountEventClients.delete(account.id);
        }
      });
      return;
    }

    if (
      url.pathname === "/api/auth/linked-account" &&
      request.method === "POST"
    ) {
      const { account: currentAccount } = authenticatedAccount(request);
      if (!currentAccount) return json(response, 401, { error: "请先登录" });
      const body = await readJson(request, 128 * 1024);
      const username = normalizeUsername(body.username);
      const password = String(body.password || "");
      const role = body.role === "elder" ? "elder" : "family";
      if (!usernamePattern.test(username)) {
        return json(response, 400, {
          error: "账号需为 3 到 24 位中文、字母、数字或下划线"
        });
      }
      if (password.length < 6) {
        return json(response, 400, { error: "密码至少需要 6 位" });
      }
      if (database.accounts[username]) {
        return json(response, 409, { error: "这个账号已经注册" });
      }
      if (role === "elder" && currentAccount.role !== "family") {
        return json(response, 403, {
          error: "只有家属账号可以新建老人档案"
        });
      }
      const householdCode = householdCodeOf(currentAccount);
      if (householdCode.length < 6) {
        return json(response, 400, {
          error: "当前账号尚未绑定家庭连接码"
        });
      }
      const elderDataCode =
        role === "elder"
          ? generateElderDataCode(
              Object.values(database.accounts),
              database.families
            )
          : sanitizeFamilyCode(currentAccount.familyCode);
      if (role === "family" && !elderDataCode) {
        return json(response, 400, {
          error: "当前家庭还没有可查看的老人档案"
        });
      }
      const passwordRecord = await hashAccountPassword(password);
      const linkedAccount = {
        id: randomUUID(),
        username,
        displayName: sanitizeDisplayName(body.displayName, username),
        role,
        householdCode,
        familyCode: elderDataCode,
        linkedFamilyCodes:
          role === "elder"
            ? [elderDataCode]
            : [...accountCodes(currentAccount)],
        ...passwordRecord,
        createdAt: new Date().toISOString()
      };
      database.accounts[username] = linkedAccount;
      if (role === "elder") {
        const timestamp = new Date().toISOString();
        database.families[elderDataCode] = {
          ...(database.families[elderDataCode] || {}),
          snapshot: createEmptyFamilySnapshot(
            elderDataCode,
            linkedAccount.displayName,
            timestamp
          ),
          revision:
            database.families[elderDataCode]?.revision || 0,
          updatedAt:
            database.families[elderDataCode]?.updatedAt ||
            timestamp,
          subscriptions:
            database.families[elderDataCode]?.subscriptions || []
        };
      }
      syncHouseholdLinks(
        Object.values(database.accounts),
        householdCode
      );
      await saveDatabase();
      broadcastHousehold(householdCode, {
        type: "household-accounts-updated",
        householdCode,
        updatedAt: new Date().toISOString()
      });
      return json(response, 201, {
        account: publicAccount(linkedAccount),
        accounts: connectedAccounts(currentAccount)
      });
    }

    if (
      url.pathname === "/api/auth/select-elder" &&
      request.method === "POST"
    ) {
      const { account: currentAccount } =
        authenticatedAccount(request);
      if (!currentAccount) {
        return json(response, 401, { error: "请先登录" });
      }
      if (currentAccount.role !== "family") {
        return json(response, 403, {
          error: "只有家属账号可以选择要查看的老人档案"
        });
      }
      const body = await readJson(request, 16 * 1024);
      const selectedCode = sanitizeFamilyCode(
        body.familyCode
      );
      if (
        !selectedCode ||
        !accountCodes(currentAccount).includes(selectedCode)
      ) {
        return json(response, 403, {
          error: "当前家庭没有这位老人的档案"
        });
      }
      currentAccount.familyCode = selectedCode;
      await saveDatabase();
      broadcastAccount(currentAccount.id, {
        type: "account-updated",
        accountId: currentAccount.id,
        familyCode: selectedCode,
        updatedAt: new Date().toISOString()
      });
      return json(response, 200, {
        account: publicAccount(currentAccount),
        snapshot: accountSnapshot(currentAccount),
        revision: accountRevision(currentAccount)
      });
    }

    if (url.pathname === "/api/auth/switch" && request.method === "POST") {
      const { account: currentAccount } = authenticatedAccount(request);
      if (!currentAccount) return json(response, 401, { error: "请先登录" });
      const body = await readJson(request, 64 * 1024);
      const username = normalizeUsername(body.username);
      const accountId = String(body.accountId || "");
      const target =
        database.accounts[username] ||
        Object.values(database.accounts).find(
          (account) => account.id === accountId
        );
      if (!target || target.disabled) {
        return json(response, 403, { error: "没有权限切换到该账号" });
      }
      if (
        currentAccount.role === "admin" ||
        target.role === "admin"
      ) {
        return json(response, 403, {
          error: "后台管理员账号需要单独登录，不能通过切换账号进入"
        });
      }
      if (target.id !== currentAccount.id) {
        return json(response, 403, {
          error: "不能直接切换到其他账号，请先退出当前账号再登录"
        });
      }
      const token = issueSession(target.id);
      await saveDatabase();
      return json(response, 200, {
        token,
        account: publicAccount(target),
        accounts: connectedAccounts(target),
        snapshot: accountSnapshot(target),
        revision: accountRevision(target)
      });
    }

    if (url.pathname === "/api/auth/logout" && request.method === "POST") {
      const { token } = authenticatedAccount(request);
      if (token) {
        delete database.sessions[token];
        await saveDatabase();
      }
      return json(response, 200, { ok: true });
    }

    if (
      url.pathname === "/api/auth/verify-password" &&
      request.method === "POST"
    ) {
      const { account: currentAccount } = authenticatedAccount(request);
      if (!currentAccount) {
        return json(response, 401, { error: "请先登录" });
      }
      const body = await readJson(request, 64 * 1024);
      const target = Object.values(database.accounts).find(
        (account) => account.id === String(body.accountId || "")
      );
      if (!target) {
        return json(response, 404, { error: "没有找到该账号" });
      }
      if (target.id !== currentAccount.id) {
        return json(response, 403, {
          error: "只能验证当前登录账号的密码"
        });
      }
      const valid = await verifyAccountPassword(
        String(body.password || ""),
        target
      );
      if (!valid) {
        return json(response, 401, { error: "密码不正确" });
      }
      return json(response, 200, { ok: true });
    }

    if (url.pathname === "/api/auth/update" && request.method === "POST") {
      const { account: currentAccount } = authenticatedAccount(request);
      if (!currentAccount) {
        return json(response, 401, { error: "请先登录" });
      }
      const body = await readJson(request, 64 * 1024);
      const accountId = String(body.accountId || "");
      const target = Object.values(database.accounts).find(
        (account) => account.id === accountId
      );
      if (!target) {
        return json(response, 404, { error: "没有找到该账号" });
      }
      if (target.id !== currentAccount.id) {
        return json(response, 403, {
          error: "只能修改当前登录账号的信息"
        });
      }
      // 必须验证当前密码
      if (!(await verifyAccountPassword(String(body.currentPassword || ""), target))) {
        return json(response, 401, { error: "当前密码不正确" });
      }
      const changes = {};
      let saveNeeded = false;
      // 新用户名
      const newUsername = String(body.newUsername || "").trim();
      if (newUsername && newUsername !== target.username) {
        if (!usernamePattern.test(newUsername)) {
          return json(response, 400, {
            error: "账号需为 3 到 24 位中文、字母、数字或下划线"
          });
        }
        if (database.accounts[newUsername]) {
          return json(response, 409, { error: "该用户名已被占用" });
        }
        // 改 username = 改 map key
        const oldKey = target.username;
        target.username = newUsername;
        delete database.accounts[oldKey];
        database.accounts[newUsername] = target;
        saveNeeded = true;
        changes.username = newUsername;
      }
      // 新密码
      const newPassword = String(body.newPassword || "").trim();
      if (newPassword) {
        if (newPassword.length < 6) {
          return json(response, 400, { error: "新密码至少 6 位" });
        }
        const { passwordSalt, passwordHash } = await hashAccountPassword(newPassword);
        target.passwordSalt = passwordSalt;
        target.passwordHash = passwordHash;
        saveNeeded = true;
        changes.password = true;
      }
      // 新显示名
      const newDisplayName = String(body.displayName || "").trim();
      if (newDisplayName && newDisplayName !== target.displayName) {
        target.displayName = newDisplayName.slice(0, 30);
        saveNeeded = true;
        changes.displayName = target.displayName;
      }
      if (saveNeeded) {
        await saveDatabase();
        broadcastAccount(target.id, {
          type: "account-updated",
          accountId: target.id,
          username: target.username,
          updatedAt: new Date().toISOString()
        });
        if (target.role !== "admin") {
          broadcastHousehold(householdCodeOf(target), {
            type: "household-accounts-updated",
            householdCode: householdCodeOf(target),
            updatedAt: new Date().toISOString()
          });
        }
      }
      return json(response, 200, { ok: true, changes });
    }

    if (url.pathname === "/api/auth/delete" && request.method === "POST") {
      const { account: currentAccount } = authenticatedAccount(request);
      if (!currentAccount) {
        return json(response, 401, { error: "请先登录" });
      }
      const body = await readJson(request, 64 * 1024);
      const accountId = String(body.accountId || "");
      const target = Object.values(database.accounts).find(
        (account) => account.id === accountId
      );
      if (!target) {
        return json(response, 404, { error: "没有找到可删除的账号" });
      }
      if (target.id !== currentAccount.id) {
        return json(response, 403, {
          error: "只能注销当前登录账号"
        });
      }
      if (!(await verifyAccountPassword(String(body.password || ""), target))) {
        return json(response, 401, { error: "密码不正确，账号尚未删除" });
      }
      const affectedHouseholdCode = householdCodeOf(target);
      if (target.role === "elder") {
        const deletedCode = target.familyCode;
        delete database.families[deletedCode];
        for (const account of Object.values(database.accounts)) {
          if (account.id === target.id || !accountCodes(account).includes(deletedCode)) {
            continue;
          }
          const remainingCodes = accountCodes(account).filter(
            (code) => code !== deletedCode
          );
          account.linkedFamilyCodes = remainingCodes;
          if (account.familyCode === deletedCode) {
            account.familyCode = remainingCodes[0] || "";
          }
        }
      }
      delete database.accounts[target.username];
      for (const [token, session] of Object.entries(database.sessions)) {
        if (session.accountId === target.id) delete database.sessions[token];
      }
      await saveDatabase();
      broadcastAccount(target.id, {
        type: "account-deleted",
        accountId: target.id,
        updatedAt: new Date().toISOString()
      });
      if (affectedHouseholdCode) {
        broadcastHousehold(affectedHouseholdCode, {
          type: "household-accounts-updated",
          householdCode: affectedHouseholdCode,
          updatedAt: new Date().toISOString()
        });
      }
      return json(response, 200, { ok: true });
    }

    if (url.pathname === "/api/admin/events" && request.method === "GET") {
      const token = String(url.searchParams.get("token") || "");
      const session = database.sessions[token];
      const account = session
        ? Object.values(database.accounts).find(
            (item) => item.id === session.accountId
          )
        : null;
      if (
        !account ||
        account.role !== "admin" ||
        new Date(session.expiresAt).getTime() <= Date.now()
      ) {
        return json(response, 403, { error: "需要有效的后台管理员会话" });
      }
      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });
      response.write("retry: 2000\n\n");
      response.write(
        `data: ${JSON.stringify({
          type: "connected",
          updatedAt: new Date().toISOString()
        })}\n\n`
      );
      adminEventClients.add(response);
      const heartbeat = setInterval(() => {
        response.write(`event: heartbeat\ndata: ${Date.now()}\n\n`);
      }, 20_000);
      request.on("close", () => {
        clearInterval(heartbeat);
        adminEventClients.delete(response);
      });
      return;
    }

    if (url.pathname === "/api/admin/overview" && request.method === "GET") {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      const allAccounts = Object.values(database.accounts);
      const elderAccounts = allAccounts.filter(
        (item) => item.role === "elder"
      );
      const householdCodes = new Set(
        allAccounts
          .filter((item) => item.role !== "admin")
          .map(householdCodeOf)
          .filter(Boolean)
      );
      const familyCodes = new Set(
        allAccounts
          .filter((item) => item.role !== "admin")
          .flatMap((item) => accountCodes(item))
          .map(sanitizeFamilyCode)
          .filter(Boolean)
      );
      const familyRecords = Array.from(familyCodes)
        .map((code) => database.families[code])
        .filter(Boolean);
      const snapshots = familyRecords
        .map((family) => family.snapshot)
        .filter(Boolean);
      const syncedHouseholdCount = Array.from(
        householdCodes
      ).filter((householdCode) =>
        householdMemberAccounts(
          allAccounts,
          householdCode
        ).some(
          (item) =>
            item.role === "elder" &&
            Boolean(
              database.families[
                sanitizeFamilyCode(item.familyCode)
              ]?.snapshot
            )
        )
      ).length;
      const activeMedicationRecords = snapshots.reduce(
        (total, snapshot) =>
          total +
          (snapshot.medications || []).filter(
            (medication) => medication.status === "active"
          ).length,
        0
      );
      const doseRecords = snapshots.reduce(
        (total, snapshot) => total + (snapshot.doseEvents?.length || 0),
        0
      );
      const takenDoseRecords = snapshots.reduce(
        (total, snapshot) =>
          total +
          (snapshot.doseEvents || []).filter(
            (doseEvent) => doseEvent.status === "taken"
          ).length,
        0
      );
      const familyAlertRecords = snapshots.reduce(
        (total, snapshot) => total + (snapshot.familyAlerts?.length || 0),
        0
      );
      const handledFamilyAlertRecords = snapshots.reduce(
        (total, snapshot) =>
          total +
          (snapshot.familyAlerts || []).filter((alert) => alert.handledAt)
            .length,
        0
      );
      const conversationRecords = snapshots.reduce(
        (total, snapshot) => total + (snapshot.conversations?.length || 0),
        0
      );
      const healthProfileUpdateTimes = snapshots
        .map((snapshot) => snapshot.profile?.updatedAt)
        .filter(
          (value) =>
            typeof value === "string" &&
            Number.isFinite(new Date(value).getTime())
        )
        .sort(
          (left, right) =>
            new Date(right).getTime() - new Date(left).getTime()
        );
      return json(response, 200, {
        overview: {
          totalAccounts: allAccounts.length,
          elderAccounts: elderAccounts.length,
          familyAccounts: allAccounts.filter((item) => item.role === "family")
            .length,
          adminAccounts: allAccounts.filter((item) => item.role === "admin")
            .length,
          disabledAccounts: allAccounts.filter((item) => item.disabled).length,
          linkedFamilies: householdCodes.size,
          syncedFamilies: syncedHouseholdCount,
          medicationRecords: snapshots.reduce(
            (total, snapshot) => total + (snapshot.medications?.length || 0),
            0
          ),
          activeMedicationRecords,
          doseRecords,
          takenDoseRecords,
          familyAlertRecords,
          handledFamilyAlertRecords,
          conversationRecords,
          riskRecords: snapshots.reduce(
            (total, snapshot) => total + (snapshot.riskChecks?.length || 0),
            0
          ),
          completedHealthProfiles: snapshots.filter(
            (snapshot) =>
              snapshot.profile?.healthProfileCompleted === true
          ).length,
          medicalRecordSummaries: snapshots.filter(
            (snapshot) =>
              String(snapshot.profile?.medicalRecordSummary || "").trim()
                .length > 0
          ).length,
          emergencyContactRecords: snapshots.reduce(
            (total, snapshot) =>
              total + (snapshot.emergencyContacts?.length || 0),
            0
          ),
          discomfortRecords: snapshots.reduce(
            (total, snapshot) =>
              total + (snapshot.discomfortRecords?.length || 0),
            0
          ),
          medicationChangeRecords: snapshots.reduce(
            (total, snapshot) =>
              total + (snapshot.medicationChanges?.length || 0),
            0
          ),
          familyReplyRecords: snapshots.reduce(
            (total, snapshot) =>
              total + (snapshot.familyReplies?.length || 0),
            0
          ),
          elderFamilyMessageRecords: snapshots.reduce(
            (total, snapshot) =>
              total +
              (snapshot.familyReplies || []).filter(
                (reply) =>
                  reply.direction === "elder-to-family"
              ).length,
            0
          ),
          unreadElderFamilyMessages: snapshots.reduce(
            (total, snapshot) =>
              total +
              (snapshot.familyReplies || []).filter(
                (reply) =>
                  reply.direction === "elder-to-family" &&
                  !reply.readAt
              ).length,
            0
          ),
          familyCallbackRequestRecords: snapshots.reduce(
            (total, snapshot) =>
              total +
              (snapshot.familyReplies || []).filter(
                (reply) => reply.kind === "callback"
              ).length,
            0
          ),
          lastHealthProfileUpdateAt:
            healthProfileUpdateTimes[0] || null,
          generatedAt: new Date().toISOString()
        },
        accounts: allAccounts
          .sort((left, right) => {
            const roleOrder = { admin: 0, elder: 1, family: 2 };
            const roleDelta =
              (roleOrder[left.role] ?? 9) - (roleOrder[right.role] ?? 9);
            return roleDelta || left.username.localeCompare(right.username);
          })
          .map((item) => {
            const hasSession = Object.values(
              database.sessions
            ).some(
              (session) =>
                session.accountId === item.id &&
                new Date(session.expiresAt).getTime() >
                  Date.now()
            );
            return {
              ...publicAccount(item),
              hasSession,
              online:
                hasSession &&
                isAccountOnline({
                  activeConnections:
                    accountEventClients.get(item.id)
                      ?.size || 0,
                  lastSeenAt:
                    accountPresenceLastSeen.get(item.id) ||
                    0,
                  now: Date.now()
                })
            };
          })
      });
    }

    if (
      url.pathname === "/api/admin/accounts/status" &&
      request.method === "POST"
    ) {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      const body = await readJson(request, 64 * 1024);
      const target = Object.values(database.accounts).find(
        (item) => item.id === body.accountId
      );
      if (!target) return json(response, 404, { error: "账号不存在" });
      if (target.id === account.id || target.role === "admin") {
        return json(response, 400, { error: "不能停用当前管理员账号" });
      }
      target.disabled = Boolean(body.disabled);
      if (target.disabled) {
        for (const [token, session] of Object.entries(database.sessions)) {
          if (session.accountId === target.id) delete database.sessions[token];
        }
      }
      addAdminAudit(
        account,
        target.disabled ? "account-disabled" : "account-restored",
        target.username,
        target.displayName
      );
      await saveDatabase();
      broadcastAccount(target.id, {
        type: target.disabled
          ? "account-disabled"
          : "account-restored",
        accountId: target.id,
        updatedAt: new Date().toISOString()
      });
      return json(response, 200, {
        ok: true,
        account: publicAccount(target)
      });
    }

    if (
      url.pathname === "/api/admin/accounts/delete" &&
      request.method === "POST"
    ) {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      const body = await readJson(request, 64 * 1024);
      const target = Object.values(database.accounts).find(
        (item) => item.id === body.accountId
      );
      if (!target) return json(response, 404, { error: "账号不存在" });
      if (target.id === account.id) {
        return json(response, 400, { error: "不能删除当前登录的管理员账号" });
      }
      const adminCount = Object.values(database.accounts).filter(
        (item) => item.role === "admin"
      ).length;
      if (target.role === "admin" && adminCount <= 1) {
        return json(response, 400, { error: "必须至少保留一个管理员账号" });
      }
      if (target.role === "elder") {
        const deletedCode = target.familyCode;
        delete database.families[deletedCode];
        for (const linkedAccount of Object.values(database.accounts)) {
          if (
            linkedAccount.id === target.id ||
            !accountCodes(linkedAccount).includes(deletedCode)
          ) {
            continue;
          }
          const remainingCodes = accountCodes(linkedAccount).filter(
            (code) => code !== deletedCode
          );
          linkedAccount.linkedFamilyCodes = remainingCodes;
          if (linkedAccount.familyCode === deletedCode) {
            linkedAccount.familyCode = remainingCodes[0] || "";
          }
        }
      }
      delete database.accounts[target.username];
      for (const [token, session] of Object.entries(database.sessions)) {
        if (session.accountId === target.id) delete database.sessions[token];
      }
      addAdminAudit(
        account,
        "account-deleted",
        target.username,
        target.displayName
      );
      await saveDatabase();
      broadcastAccount(target.id, {
        type: "account-deleted",
        accountId: target.id,
        updatedAt: new Date().toISOString()
      });
      if (target.role !== "admin") {
        broadcastHousehold(householdCodeOf(target), {
          type: "household-accounts-updated",
          householdCode: householdCodeOf(target),
          updatedAt: new Date().toISOString()
        });
      }
      return json(response, 200, { ok: true, accountId: target.id });
    }

    if (url.pathname === "/api/feedback" && request.method === "POST") {
      const body = await readJson(request, 128 * 1024);
      const message = String(body.message || "").trim().slice(0, 1000);
      if (message.length < 2) {
        return json(response, 400, { error: "请填写具体问题" });
      }
      const categories = new Set([
        "content",
        "ocr",
        "reminder",
        "sync",
        "voice",
        "other"
      ]);
      const category = categories.has(body.category)
        ? body.category
        : "other";
      const feedback = {
        id: `feedback-${Date.now()}-${randomBytes(3).toString("hex")}`,
        familyCode: sanitizeFamilyCode(body.familyCode),
        role: ["elder", "family"].includes(body.role)
          ? body.role
          : "elder",
        page: String(body.page || "").slice(0, 120),
        category,
        message,
        status: "new",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      database.feedback[feedback.id] = feedback;
      await saveDatabase();
      broadcastAdmin({
        type: "feedback-created",
        feedbackId: feedback.id
      });
      return json(response, 200, { ok: true, feedback });
    }

    if (url.pathname === "/api/admin/reviews" && request.method === "GET") {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      return json(response, 200, {
        reviews: Object.values(database.contentReviews || {}).sort(
          (left, right) =>
            new Date(right.updatedAt).getTime() -
            new Date(left.updatedAt).getTime()
        )
      });
    }

    if (
      url.pathname === "/api/admin/reviews/update" &&
      request.method === "POST"
    ) {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      const body = await readJson(request, 128 * 1024);
      const itemType = body.itemType === "herb" ? "herb" : "medication";
      const itemId = String(body.itemId || "").trim().slice(0, 100);
      const itemName = String(body.itemName || "").trim().slice(0, 120);
      const statuses = new Set([
        "pending",
        "approved",
        "changes_requested",
        "rejected"
      ]);
      if (!itemId || !statuses.has(body.status)) {
        return json(response, 400, { error: "复核内容不完整" });
      }
      const key = `${itemType}:${itemId}`;
      const review = {
        key,
        itemType,
        itemId,
        itemName,
        status: body.status,
        note: String(body.note || "").trim().slice(0, 1000),
        reviewer:
          String(body.reviewer || "").trim().slice(0, 40) ||
          account.displayName ||
          account.username,
        updatedAt: new Date().toISOString()
      };
      database.contentReviews[key] = review;
      addAdminAudit(
        account,
        "content-review",
        `${itemType}:${itemName || itemId}`,
        review.status
      );
      await saveDatabase();
      broadcastAdmin({
        type: "content-review",
        key
      });
      return json(response, 200, { ok: true, review });
    }

    if (url.pathname === "/api/admin/feedback" && request.method === "GET") {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      return json(response, 200, {
        feedback: Object.values(database.feedback || {}).sort(
          (left, right) =>
            new Date(right.createdAt).getTime() -
            new Date(left.createdAt).getTime()
        )
      });
    }

    if (
      url.pathname === "/api/admin/feedback/update" &&
      request.method === "POST"
    ) {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      const body = await readJson(request, 128 * 1024);
      const feedback = database.feedback?.[body.id];
      if (!feedback) {
        return json(response, 404, { error: "问题反馈不存在" });
      }
      const statuses = new Set(["new", "in_progress", "resolved"]);
      feedback.status = statuses.has(body.status)
        ? body.status
        : feedback.status;
      feedback.resolution = String(body.resolution || "")
        .trim()
        .slice(0, 1000);
      feedback.updatedAt = new Date().toISOString();
      feedback.resolvedBy =
        feedback.status === "resolved"
          ? account.displayName || account.username || "管理员"
          : undefined;
      feedback.resolvedAt =
        feedback.status === "resolved"
          ? feedback.updatedAt
          : undefined;
      addAdminAudit(
        account,
        "feedback-update",
        feedback.id,
        feedback.status
      );
      await saveDatabase();
      return json(response, 200, { ok: true, feedback });
    }

    if (
      url.pathname === "/api/admin/operations" &&
      request.method === "GET"
    ) {
      const { account } = authenticatedAccount(request);
      if (!account || account.role !== "admin") {
        return json(response, 403, { error: "需要后台管理员权限" });
      }
      const families = Object.values(database.families || {});
      let elderSubscriptions = 0;
      let familySubscriptions = 0;
      let subscribedFamilies = 0;
      let missingElderChannels = 0;
      let missingFamilyChannels = 0;
      for (const family of families) {
        const subscriptions = (family.subscriptions || []).filter(
          (record) => !record.invalid
        );
        const elderCount = subscriptions.filter(
          (record) => record.role === "elder"
        ).length;
        const familyCount = subscriptions.filter(
          (record) => record.role === "family"
        ).length;
        elderSubscriptions += elderCount;
        familySubscriptions += familyCount;
        if (elderCount + familyCount > 0) subscribedFamilies += 1;
        if (elderCount === 0) missingElderChannels += 1;
        if (familyCount === 0) missingFamilyChannels += 1;
      }
      return json(response, 200, {
        operations: {
          ...runtimeMetrics,
          totalFamilies: families.length,
          subscribedFamilies,
          elderSubscriptions,
          familySubscriptions,
          missingElderChannels,
          missingFamilyChannels,
          openFeedback: Object.values(database.feedback || {}).filter(
            (item) => item.status !== "resolved"
          ).length,
          reviewRecords: Object.keys(database.contentReviews || {})
            .length,
          auditEvents: (database.adminAudit || []).slice(0, 80)
        }
      });
    }

    if (url.pathname === "/api/mcp" && request.method === "POST") {
      const { account } = authenticatedAccount(request);
      if (!account) {
        return json(response, 401, {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32001, message: "请先登录 MCP 工具服务" }
        });
      }
      const body = await readJson(request, 256 * 1024);
      const id = Object.prototype.hasOwnProperty.call(body, "id")
        ? body.id
        : undefined;
      if (body?.jsonrpc !== "2.0" || typeof body?.method !== "string") {
        return json(response, 400, {
          jsonrpc: "2.0",
          id: id ?? null,
          error: { code: -32600, message: "无效的 JSON-RPC 请求" }
        });
      }
      if (body.method === "notifications/initialized") {
        response.writeHead(204);
        response.end();
        return;
      }
      if (id === undefined) {
        response.writeHead(204);
        response.end();
        return;
      }
      if (body.method === "initialize") {
        return json(response, 200, {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2025-03-26",
            capabilities: { tools: { listChanged: false } },
            serverInfo: {
              name: "zhiyao-safe-medication",
              version: "1.0.0"
            }
          }
        });
      }
      if (body.method === "ping") {
        return json(response, 200, {
          jsonrpc: "2.0",
          id,
          result: {}
        });
      }
      if (body.method === "tools/list") {
        return json(response, 200, {
          jsonrpc: "2.0",
          id,
          result: { tools: mcpTools }
        });
      }
      if (body.method === "tools/call") {
        const name = String(body.params?.name || "");
        const args = body.params?.arguments;
        if (!mcpTools.some((tool) => tool.name === name)) {
          return json(response, 200, {
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: "未知的工具名称" }
          });
        }
        try {
          const result = callMcpTool(account, name, args);
          return json(response, 200, {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(result, null, 2)
                }
              ],
              structuredContent: result,
              isError: false
            }
          });
        } catch (error) {
          return json(response, 200, {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text:
                    error instanceof Error ? error.message : "MCP 工具执行失败"
                }
              ],
              isError: true
            }
          });
        }
      }
      return json(response, 200, {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: "不支持的方法" }
      });
    }

    if (url.pathname === "/api/push/public-key" && request.method === "GET") {
      return json(response, 200, { publicKey: vapid.publicKey });
    }

    if (url.pathname === "/api/push/subscribe" && request.method === "POST") {
      const body = await readJson(request);
      const { account } = authenticatedAccount(request);
      const familyCode = sanitizeFamilyCode(body.familyCode);
      if (!familyCode || !body.subscription?.endpoint) {
        return json(response, 400, { error: "缺少家庭码或推送订阅" });
      }
      if (!account) {
        return json(response, 401, {
          error: "请先登录后再开启消息通知"
        });
      }
      if (!accountCodes(account).includes(familyCode)) {
        return json(response, 403, {
          error: "当前账号无权订阅这个家庭的通知"
        });
      }
      const subscriptionRole =
        body.role === "family" ? "family" : "elder";
      if (account.role !== subscriptionRole) {
        return json(response, 403, {
          error: "通知角色与当前账号身份不一致"
        });
      }
      const family = (database.families[familyCode] ??= {
        snapshot: null,
        subscriptions: []
      });
      family.subscriptions = family.subscriptions.filter(
        (item) => item.subscription?.endpoint !== body.subscription.endpoint
      );
      family.subscriptions.push({
        role: subscriptionRole,
        accountId: account?.id,
        subscription: body.subscription,
        locale: normalizeSpeechLocale(body.locale),
        chineseDialect: normalizeSpeechDialect(body.chineseDialect),
        customDialectName: String(body.customDialectName || "")
          .trim()
          .slice(0, 24),
        createdAt: new Date().toISOString()
      });
      await saveDatabase();
      return json(response, 200, { ok: true });
    }

    if (url.pathname === "/api/push/subscribe" && request.method === "DELETE") {
      const body = await readJson(request);
      const { account } = authenticatedAccount(request);
      if (!account) {
        return json(response, 401, {
          error: "请先登录后再取消消息通知"
        });
      }
      const endpoint = String(body.endpoint || "");
      if (!endpoint) return json(response, 400, { error: "缺少订阅地址" });
      const requestedFamilyCode = sanitizeFamilyCode(body.familyCode);
      const allowedCodes = new Set(accountCodes(account));
      if (
        requestedFamilyCode &&
        !allowedCodes.has(requestedFamilyCode)
      ) {
        return json(response, 403, {
          error: "当前账号无权取消这个家庭的通知"
        });
      }
      for (const [code, family] of Object.entries(
        database.families
      )) {
        family.subscriptions = (family.subscriptions || []).filter(
          (record) =>
            record.subscription?.endpoint !== endpoint ||
            (requestedFamilyCode &&
              sanitizeFamilyCode(code) !==
                requestedFamilyCode) ||
            (record.accountId &&
              record.accountId !== account.id)
        );
      }
      await saveDatabase();
      return json(response, 200, { ok: true });
    }

    if (url.pathname === "/api/family-alert" && request.method === "POST") {
      const body = await readJson(request, 256 * 1024);
      const familyCode = sanitizeFamilyCode(body.familyCode);
      if (!familyCode) return json(response, 400, { error: "缺少家庭码" });
      const access = authorizeFamilyAccess(
        request,
        familyCode,
        ["elder"]
      );
      if (!access.account) {
        return json(response, access.status, {
          error: access.error
        });
      }
      const family = database.families[familyCode];
      if (!family?.snapshot) {
        return json(response, 404, { error: "尚未找到老人同步摘要" });
      }
      const type = String(body.type || "");
      if (!["refill", "discomfort", "contact", "request"].includes(type)) {
        return json(response, 400, { error: "不支持的提醒类型" });
      }
      if (
        type === "refill" &&
        family.snapshot.consent?.shareMedicationSummary === false
      ) {
        return json(response, 403, { error: "老人尚未授权共享用药提醒" });
      }
      if (
        type === "discomfort" &&
        family.snapshot.consent?.shareEmergency === false
      ) {
        return json(response, 403, { error: "老人尚未授权共享身体不适记录" });
      }
      const existing = (family.snapshot.familyAlerts || []).find(
        (item) => item.id === body.id
      );
      if (existing) {
        return json(response, 200, { ok: true, alert: existing });
      }
      const requestedId = String(body.id || "");
      const alertId = /^[a-zA-Z0-9_-]{8,80}$/.test(requestedId)
        ? requestedId
        : `family-${Date.now()}-${randomBytes(3).toString("hex")}`;
      const remaining = Number(body.remainingDoses);
      const days = Number(body.daysRemaining);
      const allowedSymptoms = new Set([
        "dizziness",
        "chest_tightness",
        "stomach",
        "bleeding",
        "other"
      ]);
      const alert =
        type === "contact" || type === "request"
          ? {
              id: alertId,
              type,
              title: String(
                body.title ||
                  (type === "contact"
                    ? "老人请家人尽快回电话"
                    : "老人请家人协助开药或取药")
              ).slice(0, 80),
              message: String(
                body.message || "老人给家属发送了一条请求。"
              ).slice(0, 500),
              createdAt: new Date().toISOString(),
              referenceId: String(body.referenceId || "").slice(0, 80),
              urgent: body.urgent === true
            }
          : type === "refill"
          ? {
              id: alertId,
              type: "refill",
              title: String(body.title || "药快吃完了").slice(0, 80),
              message: String(
                body.message ||
                  "老人请您帮忙安排开药，请打开家属摘要查看详情。"
              ).slice(0, 500),
              createdAt: new Date().toISOString(),
              referenceId: String(body.referenceId || "").slice(0, 80),
              medicationName: String(body.medicationName || "").slice(0, 80),
              remainingDoses: Number.isFinite(remaining)
                ? Math.max(0, Math.floor(remaining))
                : undefined,
              daysRemaining: Number.isFinite(days)
                ? Math.max(0, days)
                : null,
              urgent: body.urgent === true
            }
          : {
              id: alertId,
              type: "discomfort",
              title: String(body.title || "服药后不舒服").slice(0, 80),
              message: String(
                body.message ||
                  "老人记录了服药后不舒服，请打开复诊摘要查看详情。"
              ).slice(0, 500),
              createdAt: new Date().toISOString(),
              referenceId: String(body.referenceId || "").slice(0, 80),
              symptomCodes: Array.isArray(body.symptomCodes)
                ? Array.from(
                    new Set(
                      body.symptomCodes.filter((code) =>
                        allowedSymptoms.has(code)
                      )
                    )
                  ).slice(0, 5)
                : [],
              note: String(body.note || "").trim().slice(0, 500),
              medicationNames: Array.isArray(body.medicationNames)
                ? body.medicationNames
                    .map((name) => String(name || "").trim().slice(0, 80))
                    .filter(Boolean)
                    .slice(0, 10)
                : []
            };
      family.snapshot.familyAlerts = pruneHandledAlerts([
        alert,
        ...(family.snapshot.familyAlerts || []).filter(
          (item) => item.id !== alert.id
        )
      ]).slice(0, 100);
      family.snapshot.updatedAt = alert.createdAt;
      family.revision = (family.revision || 0) + 1;
      const subscriptions = family.subscriptions || [];
      const pushJobs = subscriptions
        .filter((item) => item.role === "family")
        .map((record) => {
          const copy =
            type === "contact" || type === "request"
              ? localizedFamilyRequestPush(
                  record,
                  family.snapshot,
                  {
                    ...body,
                    type,
                    elderName:
                      body.elderName ||
                      family.snapshot.elderName
                  }
                )
              : type === "refill"
              ? localizedRefillRequestPush(
                  record,
                  family.snapshot,
                  {
                    ...body,
                    elderName:
                      body.elderName ||
                      family.snapshot.elderName
                  }
                )
              : localizedDiscomfortPush(
                  record,
                  family.snapshot,
                  {
                    ...body,
                    elderName:
                      body.elderName ||
                      family.snapshot.elderName,
                    symptomCodes: alert.symptomCodes,
                    note: alert.note,
                    medicationNames: alert.medicationNames
                  }
                );
          return {
            subscription: record.subscription,
            payload: {
              title: copy.title,
              body: copy.body,
              url: "/family",
              tag: alert.id,
              locale: notificationScenario(
                record,
                family.snapshot
              ).locale
            }
          };
        });
      queueFamilyPushBatch(familyCode, pushJobs);
      await saveDatabase();
      broadcastFamily(familyCode, {
        type: "update",
        revision: family.revision || 0,
        familyCode
      });
      broadcastAdmin({
        type: "family-interaction-updated",
        familyCode,
        revision: family.revision || 0
      });
      return json(response, 200, { ok: true, alert });
    }

    if (url.pathname === "/api/concern" && request.method === "POST") {
      const body = await readJson(request);
      const familyCode = sanitizeFamilyCode(body.familyCode);
      if (!familyCode) return json(response, 400, { error: "缺少家庭码" });
      const access = authorizeFamilyAccess(
        request,
        familyCode,
        ["elder"]
      );
      if (!access.account) {
        return json(response, access.status, {
          error: access.error
        });
      }
      const family = database.families[familyCode];
      if (!family?.snapshot) {
        return json(response, 404, { error: "尚未找到老人同步摘要" });
      }
      if (family.snapshot.consent?.shareEmergency === false) {
        return json(response, 403, { error: "老人尚未授权共享求助信息" });
      }
      const alert = {
        id: `concern-${Date.now()}`,
        type: "concern",
        title: "老人说身体不舒服",
        message: String(
          body.message || "老人请求家人查看当前身体状态。"
        ).slice(0, 160),
        createdAt: new Date().toISOString()
      };
      family.snapshot.familyAlerts = pruneHandledAlerts([
        alert,
        ...(family.snapshot.familyAlerts || [])
      ]).slice(0, 100);
      family.snapshot.updatedAt = alert.createdAt;
      family.revision = (family.revision || 0) + 1;
      const subscriptions = family.subscriptions || [];
      const pushJobs = subscriptions
        .filter((item) => item.role === "family")
        .map((record) => {
          const copy = localizedConcernPush(
            record,
            family.snapshot,
            body.elderName
          );
          return {
            subscription: record.subscription,
            payload: {
              title: copy.title,
              body: copy.body,
              url: "/family",
              tag: alert.id,
              locale: notificationScenario(
                record,
                family.snapshot
              ).locale
            }
          };
        });
      queueFamilyPushBatch(familyCode, pushJobs);
      await saveDatabase();
      broadcastFamily(familyCode, {
        type: "update",
        revision: family.revision || 0,
        familyCode
      });
      return json(response, 200, { ok: true, alert });
    }

    if (url.pathname === "/api/sos" && request.method === "POST") {
      const body = await readJson(request);
      const familyCode = sanitizeFamilyCode(body.familyCode);
      const sosBucket = `sos:${String(
        request.socket?.remoteAddress || "unknown"
      )}:${familyCode}`;
      const sosNow = Date.now();
      const recentSos = (sosRateLimits.get(sosBucket) || []).filter(
        (time) => sosNow - time < 60_000
      );
      if (recentSos.length >= 6) {
        return json(response, 429, {
          error: "求助请求发送过快，请直接拨打 120 或联系家人。"
        });
      }
      sosRateLimits.set(sosBucket, [...recentSos, sosNow]);
      const family = database.families[familyCode];
      if (!familyCode) return json(response, 400, { error: "缺少家庭码" });
      if (family?.snapshot?.consent?.allowSosContact === false) {
        return json(response, 403, { error: "老人尚未授权 SOS 联系家人" });
      }
      const subscriptions = family?.subscriptions || [];
      const familySubscriptions = subscriptions.filter(
        (record) => record.role === "family"
      );
      let delivered = 0;
      let queued = 0;
      const emergencyNumber = ["120", "110"].includes(
        String(body.emergencyNumber || "")
      )
        ? String(body.emergencyNumber)
        : "";
      const safeAlertId = String(body.alertId || "");
      const alertId =
        /^[A-Za-z0-9_-]{4,100}$/.test(safeAlertId)
          ? safeAlertId
          : `${emergencyNumber ? "emergency-call" : "sos"}-${Date.now()}`;
      const alertMessage = String(body.message || "")
        .trim()
        .slice(0, 500);
      const alert = {
        id: alertId,
        type: "sos",
        title: emergencyNumber
          ? `老人请求拨打 ${emergencyNumber}`
          : "老人发起 SOS 求助",
        message:
          alertMessage ||
          (emergencyNumber
            ? `老人已点击一键拨打 ${emergencyNumber}，请立即联系并确认老人当前状态。`
            : "请立即查看老人状态并联系紧急联系人。"),
        createdAt: new Date().toISOString()
      };
      if (family?.snapshot) {
        family.snapshot.familyAlerts = pruneHandledAlerts([
          alert,
          ...(family.snapshot.familyAlerts || [])
        ]).slice(0, 100);
        family.snapshot.updatedAt = alert.createdAt;
        family.revision = (family.revision || 0) + 1;
      }
      const pushJobs = familySubscriptions.map((record) => {
        const copy = localizedSosPush(
          record,
          family?.snapshot,
          body
        );
        return {
          subscription: record.subscription,
          payload: {
            title: copy.title,
            body: copy.body,
            url: "/family",
            tag: alertId,
            locale: notificationScenario(
              record,
              family?.snapshot
            ).locale
          }
        };
      });
      const receipts = await deliverFamilyPushBatch(
        familyCode,
        pushJobs,
        { persist: false }
      );
      for (const result of receipts) {
        if (!result.valid) {
          continue;
        } else if (result.delivered) {
          delivered += 1;
        } else {
          queued += 1;
        }
      }
      await saveDatabase();
      broadcastFamily(familyCode, {
        type: "update",
        revision: family.revision || 0,
        familyCode
      });
      return json(response, 200, {
        ok: true,
        alert,
        delivered,
        queued,
        revision: family?.revision || 0
      });
    }

    if (url.pathname === "/api/sync" && request.method === "PUT") {
      const body = await readJson(request, 24 * 1024 * 1024);
      const familyCode = sanitizeFamilyCode(body.familyCode);
      if (!familyCode) return json(response, 400, { error: "缺少家庭码" });
      const access = authorizeFamilyAccess(
        request,
        familyCode,
        ["elder"]
      );
      if (!access.account) {
        return json(response, access.status, {
          error: access.error
        });
      }
      const family = (database.families[familyCode] ??= {
        snapshot: null,
        subscriptions: []
      });
      const expectedRevision = Number(request.headers["if-match"]);
      const currentRevision = family.revision || 0;
      if (
        request.headers["if-match"] !== undefined &&
        Number.isInteger(expectedRevision) &&
        expectedRevision !== currentRevision
      ) {
        return json(response, 409, {
          error: "云端数据已在其他设备更新",
          revision: currentRevision,
          snapshot: family.snapshot
        });
      }
      const previousSnapshot = family.snapshot;
      const nextSnapshot = publicSnapshot(body);
      const shareMedicationSummary =
        nextSnapshot.consent?.shareMedicationSummary !== false;
      const shareMissedDose =
        nextSnapshot.consent?.shareMissedDose !== false;
      const combinedMedicationChanges = Array.from(
        new Map(
          [
            ...(previousSnapshot?.medicationChanges || []),
            ...(nextSnapshot.medicationChanges || [])
          ]
            .filter((change) => change?.id)
            .map((change) => [change.id, change])
        ).values()
      )
        .sort(
          (left, right) =>
            recordTime(right.createdAt) -
            recordTime(left.createdAt)
        )
        .slice(0, 100);
      if (shareMedicationSummary) {
        nextSnapshot.medications = mergeMedicationRecords(
          previousSnapshot?.medications || [],
          nextSnapshot.medications || [],
          combinedMedicationChanges
        );
        nextSnapshot.medicationChanges =
          combinedMedicationChanges;
      } else {
        nextSnapshot.medications = [];
      }
      if (shareMissedDose) {
        const availableMedicationIds = new Set(
          (nextSnapshot.medications || []).map(
            (medication) => medication.id
          )
        );
        nextSnapshot.doseEvents = mergeDoseEventRecords(
          previousSnapshot?.doseEvents || [],
          nextSnapshot.doseEvents || []
        ).filter(
          (event) =>
            !shareMedicationSummary ||
            availableMedicationIds.has(event.medicationId)
        );
      } else {
        nextSnapshot.doseEvents = [];
      }
      if (
        shareMedicationSummary &&
        previousSnapshot?.profile &&
        nextSnapshot.profile
      ) {
        const incomingProfileIsNewer =
          recordTime(nextSnapshot.profile.updatedAt) >=
          recordTime(previousSnapshot.profile.updatedAt);
        nextSnapshot.profile = incomingProfileIsNewer
          ? nextSnapshot.profile
          : {
              ...previousSnapshot.profile,
              name:
                nextSnapshot.profile.name ||
                previousSnapshot.profile.name
            };
      }
      nextSnapshot.conversations = mergeConversationRecords(
        previousSnapshot?.conversations || [],
        nextSnapshot.conversations || [],
        nextSnapshot.conversationDeletedAt ||
          previousSnapshot?.conversationDeletedAt ||
          ""
      );
      const previousAlerts = new Map(
        (previousSnapshot?.familyAlerts || []).map((alert) => [alert.id, alert])
      );
      const mergedRiskChecks = mergeRiskChecks(
        previousSnapshot?.riskChecks || [],
        riskChecksFromSnapshot(nextSnapshot)
      );
      nextSnapshot.riskChecks =
        nextSnapshot.consent?.shareHighRisk === false
          ? mergedRiskChecks.filter(
              (riskCheck) =>
                riskCheck.level !== "high" &&
                riskCheck.level !== "emergency"
            )
          : mergedRiskChecks;
      nextSnapshot.familyAlerts = Array.isArray(nextSnapshot.familyAlerts)
        ? nextSnapshot.familyAlerts.map((alert) => {
            const previousHandled = previousAlerts.get(alert.id);
            if (!previousHandled) return alert;
            return {
              ...alert,
              handledAt: alert.handledAt || previousHandled.handledAt,
              handledBy: alert.handledBy || previousHandled.handledBy,
              acknowledgement:
                previousHandled.acknowledgement ||
                alert.acknowledgement,
              handlingNote:
                previousHandled.handlingNote ||
                alert.handlingNote,
              assignedTo:
                previousHandled.assignedTo || alert.assignedTo,
              updatedAt:
                previousHandled.updatedAt || alert.updatedAt
            };
          })
        : [];
      const previousReplies = new Map(
        (previousSnapshot?.familyReplies || []).map((reply) => [
          reply.id,
          reply
        ])
      );
      for (const reply of nextSnapshot.familyReplies || []) {
        if (!reply?.id) continue;
        const existing = previousReplies.get(reply.id);
        previousReplies.set(reply.id, {
          ...existing,
          ...reply,
          readAt: reply.readAt || existing?.readAt
        });
      }
      nextSnapshot.familyReplies = Array.from(
        previousReplies.values()
      )
        .sort(
          (left, right) =>
            new Date(right.createdAt || 0).getTime() -
            new Date(left.createdAt || 0).getTime()
        )
        .slice(0, 150);
      removeMisroutedAlertReplies(nextSnapshot);
      const mergedPreferences =
        mergeSharedSpeechPreferences(
          previousSnapshot?.preferences,
          nextSnapshot.preferences
        );
      nextSnapshot.preferences = {
        ...nextSnapshot.preferences,
        ...mergedPreferences.preferences,
        locale: nextSnapshot.preferences?.locale,
        notificationsEnabled:
          nextSnapshot.preferences?.notificationsEnabled
      };
      const updatedAt = new Date().toISOString();
      family.snapshot = {
        ...nextSnapshot,
        familyCode,
        updatedAt
      };
      family.updatedAt = updatedAt;
      family.revision = (family.revision || 0) + 1;
      await saveDatabase();
      broadcastFamily(familyCode, {
        type: "update",
        revision: family.revision,
        familyCode
      });
      return json(response, 200, { revision: family.revision });
    }

    const eventMatch = url.pathname.match(
      /^\/api\/family\/([A-Z0-9]+)\/events$/
    );
    if (eventMatch && request.method === "GET") {
      const familyCode = sanitizeFamilyCode(eventMatch[1]);
      const token = String(url.searchParams.get("token") || "");
      const access = authorizeFamilyAccess(
        {
          headers: {
            authorization: token ? `Bearer ${token}` : ""
          }
        },
        familyCode
      );
      if (!access.account) {
        return json(response, access.status, {
          error: access.error
        });
      }
      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });
      response.write("retry: 2000\n\n");
      response.write(
        `data: ${JSON.stringify({
          type: "connected",
          familyCode,
          revision: database.families[familyCode]?.revision || 0
        })}\n\n`
      );
      const clients = familyEventClients.get(familyCode) ?? new Set();
      clients.add(response);
      familyEventClients.set(familyCode, clients);
      const heartbeat = setInterval(() => {
        response.write(`event: heartbeat\ndata: ${Date.now()}\n\n`);
      }, 20_000);
      request.on("close", () => {
        clearInterval(heartbeat);
        clients.delete(response);
        if (!clients.size) familyEventClients.delete(familyCode);
      });
      return;
    }

    if (url.pathname.startsWith("/api/family/")) {
      const pathParts = url.pathname.split("/").filter(Boolean);
      const isContactsUpdate =
        request.method === "PUT" && pathParts.at(-1) === "contacts";
      const isPreferencesUpdate =
        request.method === "PUT" && pathParts.at(-1) === "preferences";
      const isMessageCreate =
        request.method === "POST" &&
        pathParts[3] === "messages" &&
        pathParts.length === 4;
      const isMessagesRead =
        request.method === "PUT" &&
        pathParts[3] === "messages" &&
        pathParts[4] === "read";
      const isAlertUpdate =
        request.method === "PUT" && pathParts[3] === "alerts" && pathParts[4];
      const isRiskReview =
        request.method === "PUT" && pathParts[3] === "risks" && pathParts[4];
      const familyCode = sanitizeFamilyCode(
        isContactsUpdate || isPreferencesUpdate
          ? pathParts.at(-2)
          : pathParts[2]
      );
      const family = database.families[familyCode];
      if (isPreferencesUpdate) {
        const access = authorizeFamilyAccess(
          request,
          familyCode
        );
        if (!access.account) {
          return json(response, access.status, {
            error: access.error
          });
        }
        if (!family?.snapshot) {
          return json(response, 404, {
            error: "尚未找到老人同步摘要"
          });
        }
        const body = await readJson(request, 256 * 1024);
        const merged = mergeSharedSpeechPreferences(
          family.snapshot.preferences,
          body.preferences
        );
        if (!merged.applied) {
          return json(response, 200, {
            applied: false,
            preferences: merged.preferences,
            revision: family.revision || 0
          });
        }
        family.snapshot.preferences = merged.preferences;
        if (typeof merged.preferences.soundEnabled === "boolean") {
          family.snapshot.profile = {
            ...(family.snapshot.profile || {}),
            voiceEnabled: merged.preferences.soundEnabled
          };
        }
        family.snapshot.updatedAt = new Date().toISOString();
        family.revision = (family.revision || 0) + 1;
        await saveDatabase();
        broadcastFamily(familyCode, {
          type: "preferences-updated",
          revision: family.revision,
          familyCode
        });
        return json(response, 200, {
          applied: true,
          preferences: merged.preferences,
          revision: family.revision
        });
      }
      if (isMessageCreate) {
        const { account } = authenticatedAccount(request);
        if (!account) {
          return json(response, 401, {
            error: "请先登录后再发送家庭消息"
          });
        }
        if (!accountCodes(account).includes(familyCode)) {
          return json(response, 403, {
            error: "当前账号未绑定这个家庭"
          });
        }
        if (
          account.role !== "elder" &&
          account.role !== "family"
        ) {
          return json(response, 403, {
            error: "当前账号不能发送家庭消息"
          });
        }
        if (!family?.snapshot) {
          return json(response, 404, { error: "未找到家庭" });
        }
        const body = await readJson(request, 128 * 1024);
        const message = String(body.message || "")
          .trim()
          .slice(0, 500);
        if (!message) {
          return json(response, 400, {
            error: "消息内容不能为空"
          });
        }
        const now = new Date().toISOString();
        const direction =
          account.role === "elder"
            ? "elder-to-family"
            : "family-to-elder";
        let recipientAccount;
        if (direction === "elder-to-family") {
          const linkedFamilyAccounts = Object.values(
            database.accounts
          ).filter(
            (candidate) =>
              candidate.role === "family" &&
              accountsShareFamily(account, candidate)
          );
          const requestedAccountId = String(
            body.recipientAccountId || ""
          );
          const requestedAccountName = String(
            body.recipientAccountName || ""
          )
            .trim()
            .toLowerCase();
          recipientAccount = linkedFamilyAccounts.find(
            (candidate) =>
              (requestedAccountId &&
                candidate.id === requestedAccountId) ||
              (requestedAccountName &&
                [
                  candidate.displayName,
                  candidate.username
                ].some(
                  (name) =>
                    String(name || "")
                      .trim()
                      .toLowerCase() ===
                    requestedAccountName
                ))
          );
          if (!recipientAccount) {
            return json(response, 400, {
              error:
                "未找到已绑定并可定向发送的家属账号"
            });
          }
        }
        const requestedId = String(body.id || "");
        const replyId = /^[a-zA-Z0-9_-]{8,80}$/.test(requestedId)
          ? requestedId
          : `family-reply-${Date.now()}-${randomBytes(3).toString("hex")}`;
        const existingReply = (
          family.snapshot.familyReplies || []
        ).find((item) => item.id === replyId);
        if (existingReply) {
          return json(response, 200, {
            ok: true,
            reply: existingReply,
            revision: family.revision || 0
          });
        }
        const reply = {
          id: replyId,
          source: FAMILY_MESSAGE_CENTER_SOURCE,
          alertId:
            typeof body.alertId === "string" && body.alertId
              ? body.alertId.slice(0, 80)
              : undefined,
          message,
          createdAt: now,
          sentBy: String(
            account.displayName ||
              account.username ||
              "用户"
          ).slice(0, 30),
          direction,
          recipientName:
            direction === "elder-to-family"
              ? recipientAccount?.displayName ||
                recipientAccount?.username ||
                "家属"
              : "老人",
          recipientAccountId:
            recipientAccount?.id,
          recipientAccountName:
            recipientAccount?.displayName ||
            recipientAccount?.username,
          kind: ["message", "callback", "refill-request"].includes(
            body.kind
          )
            ? body.kind
            : "message",
          deliveryStatus: "sent",
          replyToId:
            typeof body.replyToId === "string" &&
            body.replyToId
              ? body.replyToId.slice(0, 80)
              : undefined
        };
        family.snapshot.familyReplies = [
          reply,
          ...(family.snapshot.familyReplies || []).filter(
            (item) => item.id !== reply.id
          )
        ].slice(0, 150);
        family.snapshot.updatedAt = now;
        family.revision = (family.revision || 0) + 1;
        const targetRole =
          direction === "elder-to-family"
            ? "family"
            : "elder";
        const subscriptions = family.subscriptions || [];
        const pushJobs = subscriptions
          .filter(
            (item) =>
              item.role === targetRole &&
              (direction !== "elder-to-family" ||
                !reply.recipientAccountId ||
                !item.accountId ||
                item.accountId ===
                  reply.recipientAccountId)
          )
          .map((record) => {
            const copy =
              direction === "elder-to-family"
                ? localizedElderMessagePush(
                    record,
                    family.snapshot,
                    {
                      ...body,
                      message,
                      senderName:
                        reply.sentBy ||
                        family.snapshot.elderName
                    }
                  )
                : localizedFamilyReplyPush(
                    record,
                    family.snapshot,
                    {
                      ...body,
                      message,
                      senderName: reply.sentBy
                    }
                  );
            return {
              subscription: record.subscription,
              payload: {
                title: copy.title,
                body: copy.body,
                url:
                  direction === "elder-to-family"
                    ? "/family"
                    : "/today",
                tag: reply.id,
                locale: notificationScenario(
                  record,
                  family.snapshot
                ).locale
              }
            };
          });
        queueFamilyPushBatch(familyCode, pushJobs);
        await saveDatabase();
        broadcastFamily(familyCode, {
          type: "update",
          revision: family.revision,
          familyCode
        });
        broadcastAdmin({
          type: "family-interaction-updated",
          familyCode,
          revision: family.revision
        });
        return json(response, 200, {
          ok: true,
          reply,
          revision: family.revision
        });
      }
      if (isMessagesRead) {
        const { account } = authenticatedAccount(request);
        if (!account) {
          return json(response, 401, {
            error: "请先登录后再同步已读状态"
          });
        }
        if (
          !accountCodes(account).includes(familyCode) ||
          account.role !== "family"
        ) {
          return json(response, 403, {
            error: "当前账号不能更新家庭消息已读状态"
          });
        }
        if (!family?.snapshot) {
          return json(response, 404, { error: "未找到家庭" });
        }
        const body = await readJson(request, 64 * 1024);
        const ids = new Set(
          Array.isArray(body.ids)
            ? body.ids
                .filter((id) => typeof id === "string")
                .slice(0, 100)
            : []
        );
        const now = new Date().toISOString();
        let changed = false;
        family.snapshot.familyReplies = (
          family.snapshot.familyReplies || []
        ).map((reply) => {
          if (
            reply.direction !== "elder-to-family" ||
            reply.readAt ||
            (reply.recipientAccountId &&
              reply.recipientAccountId !== account.id) ||
            (ids.size && !ids.has(reply.id))
          ) {
            return reply;
          }
          changed = true;
          return { ...reply, readAt: now };
        });
        if (changed) {
          family.snapshot.updatedAt = now;
          family.revision = (family.revision || 0) + 1;
          await saveDatabase();
          broadcastFamily(familyCode, {
            type: "update",
            revision: family.revision,
            familyCode
          });
          broadcastAdmin({
            type: "family-interaction-updated",
            familyCode,
            revision: family.revision
          });
        }
        return json(response, 200, {
          ok: true,
          changed,
          familyReplies: (
            family.snapshot.familyReplies || []
          ).filter(
            (reply) =>
              reply.direction !== "elder-to-family" ||
              !reply.recipientAccountId ||
              reply.recipientAccountId === account.id
          ),
          revision: family.revision || 0
        });
      }
      if (isRiskReview) {
        const access = authorizeFamilyAccess(
          request,
          familyCode,
          ["family"]
        );
        if (!access.account) {
          return json(response, access.status, {
            error: access.error
          });
        }
        if (!family?.snapshot) return json(response, 404, { error: "未找到家庭" });
        const body = await readJson(request, 128 * 1024);
        const allRiskChecks = mergeRiskChecks(
          family.snapshot.riskChecks || [],
          riskChecksFromSnapshot(family.snapshot)
        );
        const riskCheck = allRiskChecks.find(
          (item) => item.id === pathParts[4]
        );
        if (!riskCheck) return json(response, 404, { error: "未找到风险记录" });
        if (body.reviewed === false) {
          delete riskCheck.familyReview;
        } else {
          riskCheck.familyReview = {
            reviewedAt:
              typeof body.reviewedAt === "string" &&
              Number.isFinite(new Date(body.reviewedAt).getTime())
                ? body.reviewedAt
                : new Date().toISOString(),
            reviewedBy: String(body.reviewedBy || "家属").slice(0, 30)
          };
        }
        family.snapshot.riskChecks = allRiskChecks;
        family.snapshot.updatedAt = new Date().toISOString();
        family.revision = (family.revision || 0) + 1;
        await saveDatabase();
        broadcastFamily(familyCode, {
          type: "update",
          revision: family.revision,
          familyCode
        });
        return json(response, 200, {
          ok: true,
          familyReview: riskCheck.familyReview,
          revision: family.revision
        });
      }
      if (isAlertUpdate) {
        const access = authorizeFamilyAccess(
          request,
          familyCode,
          ["family"]
        );
        if (!access.account) {
          return json(response, access.status, {
            error: access.error
          });
        }
        if (!family?.snapshot) return json(response, 404, { error: "未找到家庭" });
        const body = await readJson(request, 128 * 1024);
        const alert = (family.snapshot.familyAlerts || []).find(
          (item) => item.id === pathParts[4]
        );
        if (!alert) return json(response, 404, { error: "未找到记录" });
        const now = new Date().toISOString();
        const allowedAcknowledgements = new Set([
          "seen",
          "contacting",
          "contacted",
          "refill_arranged",
          "sent_to_care",
          "unable_to_reach"
        ]);
        if (body.acknowledgement && allowedAcknowledgements.has(body.acknowledgement)) {
          alert.acknowledgement = body.acknowledgement;
        }
        if (typeof body.assignedTo === "string") {
          alert.assignedTo = body.assignedTo.trim().slice(0, 30);
        }
        if (typeof body.handlingNote === "string") {
          alert.handlingNote = body.handlingNote.trim().slice(0, 300);
        }
        if (body.handled === false) {
          delete alert.handledAt;
          delete alert.handledBy;
        } else if (body.handled === true) {
          alert.handledAt = now;
          alert.handledBy = String(body.handledBy || alert.assignedTo || "家属").slice(0, 30);
        }
        alert.updatedAt = now;
        family.snapshot.familyAlerts = pruneHandledAlerts(
          family.snapshot.familyAlerts || []
        );
        family.snapshot.updatedAt = new Date().toISOString();
        family.revision = (family.revision || 0) + 1;
        await saveDatabase();
        broadcastFamily(familyCode, {
          type: "update",
          revision: family.revision,
          familyCode
        });
        broadcastHousehold(
          householdCodeOf(access.account),
          {
            type: "family-alert-updated",
            familyCode,
            alertId: alert.id
          }
        );
        broadcastAdmin({
          type: "family-alert-updated",
          familyCode,
          alertId: alert.id
        });
        return json(response, 200, {
          ok: true,
          alert,
          revision: family.revision
        });
      }
      if (isContactsUpdate) {
        const access = authorizeFamilyAccess(
          request,
          familyCode
        );
        if (!access.account) {
          return json(response, access.status, {
            error: access.error
          });
        }
        if (!family?.snapshot) return json(response, 404, { error: "未找到家庭" });
        const body = await readJson(request, 512 * 1024);
        if (!Array.isArray(body.contacts)) {
          return json(response, 400, { error: "联系人格式不正确" });
        }
        family.snapshot.emergencyContacts = body.contacts
          .filter((item) => item && typeof item === "object")
          .slice(0, 10)
          .map((item, index) => ({
            id: String(item.id || `contact-${Date.now()}-${index}`).slice(0, 80),
            name: String(item.name || "").slice(0, 30),
            relation: String(item.relation || "联系人").slice(0, 30),
            phone: String(item.phone || "").slice(0, 30),
            kind: ["family", "caregiver", "emergency"].includes(item.kind)
              ? item.kind
              : "family",
            linkedAccountId:
              typeof item.linkedAccountId === "string" &&
              item.linkedAccountId.trim()
                ? item.linkedAccountId.trim().slice(0, 80)
                : undefined
          }))
          .filter((item) => item.name && item.phone);
        family.snapshot.updatedAt = new Date().toISOString();
        family.revision = (family.revision || 0) + 1;
        await saveDatabase();
        broadcastFamily(familyCode, {
          type: "update",
          revision: family.revision,
          familyCode
        });
        return json(response, 200, {
          ok: true,
          revision: family.revision,
          contacts: family.snapshot.emergencyContacts
        });
      }
      if (request.method === "GET") {
        if (!family?.snapshot) return json(response, 404, { error: "未找到家庭" });
        const access = authorizeFamilyAccess(
          request,
          familyCode
        );
        if (!access.account) {
          return json(response, access.status, {
            error: access.error
          });
        }
        const account = access.account;
        const canSeeAllReplies =
          Boolean(account) &&
          account.role === "elder" &&
          accountCodes(account).includes(familyCode);
        const familyReplies = (
          family.snapshot.familyReplies || []
        ).filter((reply) => {
          if (
            reply.direction !== "elder-to-family" ||
            canSeeAllReplies ||
            !reply.recipientAccountId
          ) {
            return true;
          }
          return (
            Boolean(account) &&
            account.role === "family" &&
            accountCodes(account).includes(familyCode) &&
            reply.recipientAccountId === account.id
          );
        });
        response.setHeader(
          "X-Cloud-Revision",
          String(family.revision || 0)
        );
        return json(response, 200, {
          ...projectSnapshotForAccount(
            account,
            family.snapshot
          ),
          familyReplies,
          riskChecks: mergeRiskChecks(
            family.snapshot.riskChecks || [],
            riskChecksFromSnapshot(family.snapshot)
          )
        });
      }
      if (request.method === "DELETE") {
        const access = authorizeFamilyAccess(
          request,
          familyCode,
          ["elder"]
        );
        if (!access.account) {
          return json(response, access.status, {
            error: access.error
          });
        }
        delete database.families[familyCode];
        await saveDatabase();
        return json(response, 200, { ok: true });
      }
    }

    if (url.pathname === "/api/localize" && request.method === "POST") {
      const access = authorizeAiRequest(
        request,
        "localize",
        {
          allowAnonymous: true,
          anonymousLimit: 20,
          limit: 120
        }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      const body = await readJson(request, 256 * 1024);
      const locale =
        body.locale === "ko-KR"
          ? "ko-KR"
          : body.locale === "en-US"
            ? "en-US"
            : "zh-CN";
      const kind = normalizeContentKind(body.kind);
      const texts = Array.isArray(body.texts)
        ? body.texts
            .slice(0, 120)
            .map((text) => String(text || "").slice(0, 3000))
        : [];
      if (locale === "zh-CN" || !texts.length) {
        return json(response, 200, {
          translations: texts,
          available: true,
          translated: true
        });
      }
      try {
        const result = await localizeContentTexts(
          texts,
          locale,
          kind
        );
        return json(response, 200, result);
      } catch (error) {
        return json(response, 200, {
          translations: texts,
          available: false,
          translated: false,
          error:
            error instanceof Error
              ? error.message
              : "内容翻译暂不可用"
        });
      }
    }

    if (
      url.pathname === "/api/assistant/stream" &&
      request.method === "POST"
    ) {
      const access = authorizeAiRequest(
        request,
        "assistant-stream",
        { limit: 30 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!isAiConfigured()) {
        return json(response, 501, {
          error: "未配置大模型，客户端应使用本地安全规则模式"
        });
      }
      const body = await readJson(request, 1024 * 1024);
      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no"
      });
      const sendEvent = (event, data) => {
        response.write(`event: ${event}\n`);
        response.write(`data: ${JSON.stringify(data)}\n\n`);
      };
      const abortController = new AbortController();
      response.on("close", () => abortController.abort());
      for (const trace of Array.isArray(body.agentTrace)
        ? body.agentTrace.slice(0, 8)
        : []) {
        if (trace?.id && trace?.label) {
          sendEvent("stage", {
            id: String(trace.id),
            label: String(trace.label)
          });
        }
      }
      // 先让模型从只读工具白名单中规划所需数据，再把工具结果带入最终回答。
      // 任何规划超时、格式错误或未知工具都会回退到前端确定性上下文，
      // 不会阻塞或改变本地安全结论。
      let functionMessages = [];
      if (body.modelToolPlanning === true) {
        sendEvent("stage", {
          id: "model-tool-planning",
          label: "正在规划只读工具"
        });
        try {
          functionMessages = await prepareAssistantToolCalls(
            body,
            sendEvent,
            abortController.signal
          );
        } catch {
          functionMessages = [];
          sendEvent("stage", {
            id: "model-tool-fallback",
            label: "已回退到本地安全上下文"
          });
        }
      }
      sendEvent("stage", {
        id: "generating",
        label: "正在生成受控回答"
      });
      try {
        const answer = await streamAiAssistant(
          body,
          sendEvent,
          abortController.signal,
          functionMessages
        );
        if (!answer) throw new Error("模型没有返回内容");
        sendEvent("done", { mode: "llm" });
      } catch (error) {
        if (!response.destroyed) {
          sendEvent("error", {
            error:
              error instanceof Error ? error.message : "AI 流式回答失败"
          });
        }
      } finally {
        if (!response.destroyed) response.end();
      }
      return;
    }

    if (url.pathname === "/api/assistant" && request.method === "POST") {
      const access = authorizeAiRequest(
        request,
        "assistant",
        { limit: 30 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!isAiConfigured()) {
        return json(response, 501, {
          error: "未配置大模型，客户端应使用本地安全规则模式"
        });
      }
      const body = await readJson(request, 1024 * 1024);
      const answer = await callAiAssistant(body);
      if (!answer) return json(response, 502, { error: "模型没有返回内容" });
      return json(response, 200, { message: answer, mode: "llm" });
    }

    if (
      url.pathname === "/api/medication-dose-suggest" &&
      request.method === "POST"
    ) {
      const access = authorizeAiRequest(
        request,
        "medication-dose-suggest",
        { limit: 20 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!isAiConfigured()) {
        return json(response, 503, { error: "自动补充服务尚未配置" });
      }
      const body = await readJson(request, 64 * 1024);
      if (!String(body.name || "").trim()) {
        return json(response, 400, { error: "缺少药名" });
      }
      try {
        const result = await suggestMedicationDose(body);
        return json(response, 200, result);
      } catch (error) {
        return json(response, 502, {
          error:
            error instanceof Error ? error.message : "自动补充剂量失败"
        });
      }
    }

    if (
      url.pathname === "/api/knowledge/query" &&
      request.method === "POST"
    ) {
      const access = authorizeAiRequest(
        request,
        "knowledge-query",
        { limit: 15 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!isAiConfigured()) {
        return json(response, 503, { error: "公开资料检索服务尚未配置" });
      }
      const body = await readJson(request, 64 * 1024);
      const query = String(body.query || "").trim().slice(0, 1000);
      if (query.length < 2) {
        return json(response, 400, { error: "请提供需要检索的问题" });
      }
      try {
        const result = await lookupPublicKnowledge(query, body.profile);
        return json(response, 200, result);
      } catch (error) {
        return json(response, 502, {
          error:
            error instanceof Error ? error.message : "公开资料检索失败"
        });
      }
    }

    if (url.pathname === "/api/transcribe" && request.method === "POST") {
      const access = authorizeAiRequest(
        request,
        "transcribe",
        {
          allowAnonymous: true,
          anonymousLimit: 20,
          limit: 80
        }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!hasAiKey()) {
        return json(response, 503, {
          error: "智能语音识别尚未配置，请改用文字输入。"
        });
      }
      const body = await readJson(request, 18 * 1024 * 1024);
      const match = String(body.audioDataUrl || "").match(
        /^data:(audio\/[^;,]+)[^,]*;base64,(.+)$/s
      );
      if (!match) {
        return json(response, 400, { error: "没有收到有效语音。" });
      }
      try {
        const [result, detectedDialect] = await Promise.all([
          callQwenTranscription(match[2], match[1], {
            locale: body.locale,
            dialect: body.dialect,
            customDialectName: body.customDialectName,
            autoLanguage: body.autoLanguage === true,
            wakeWord: body.wakeWord === true,
            credentialMode: body.credentialMode === true,
            context: body.context
          }),
          body.detectDialect === true
            ? detectSpeechDialect(match[2], match[1]).catch(() => "")
            : Promise.resolve("")
        ]);
        return json(response, 200, {
          ...result,
          mode: "llm",
          ...(detectedDialect ? { detectedDialect } : {})
        });
      } catch (error) {
        return json(response, 502, {
          error:
            error instanceof Error
              ? error.message
              : "智能语音识别暂时不可用，请改用文字输入。"
        });
      }
    }

    if (
      url.pathname === "/api/tts-audio" &&
      request.method === "GET"
    ) {
      const access = authorizeAiRequest(
        request,
        "tts-audio",
        {
          allowAnonymous: true,
          anonymousLimit: 120,
          limit: 240
        }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      const source = url.searchParams.get("url") || "";
      let sourceUrl;
      try {
        sourceUrl = new URL(source);
      } catch {
        return json(response, 400, { error: "音频地址无效" });
      }
      const allowedHost =
        sourceUrl.protocol === "https:" &&
        (sourceUrl.hostname.endsWith(".aliyuncs.com") ||
          sourceUrl.hostname === "aliyuncs.com" ||
          sourceUrl.hostname.endsWith(".aliyuncs.com.cn"));
      if (!allowedHost) {
        return json(response, 400, {
          error: "不支持该音频来源"
        });
      }
      try {
        const upstream = await fetch(sourceUrl, {
          signal: AbortSignal.timeout(20_000)
        });
        if (!upstream.ok) {
          return json(response, 502, {
            error: "音频读取失败，请稍后重试"
          });
        }
        const audioBuffer = Buffer.from(
          await upstream.arrayBuffer()
        );
        if (!audioBuffer.length || audioBuffer.length > 8 * 1024 * 1024) {
          return json(response, 502, {
            error: "音频内容不可用"
          });
        }
        if (
          audioBuffer.length >= 44 &&
          audioBuffer.toString("ascii", 0, 4) === "RIFF" &&
          audioBuffer.toString("ascii", 8, 12) === "WAVE"
        ) {
          const actualRiffSize = audioBuffer.length - 8;
          if (audioBuffer.readUInt32LE(4) > actualRiffSize) {
            audioBuffer.writeUInt32LE(actualRiffSize, 4);
          }
          let chunkOffset = 12;
          while (chunkOffset + 8 <= audioBuffer.length) {
            const chunkId = audioBuffer.toString(
              "ascii",
              chunkOffset,
              chunkOffset + 4
            );
            const chunkSize = audioBuffer.readUInt32LE(chunkOffset + 4);
            if (chunkId === "data") {
              const actualDataSize =
                audioBuffer.length - chunkOffset - 8;
              if (chunkSize > actualDataSize) {
                audioBuffer.writeUInt32LE(
                  actualDataSize,
                  chunkOffset + 4
                );
              }
              break;
            }
            const nextOffset =
              chunkOffset + 8 + chunkSize + (chunkSize % 2);
            if (nextOffset <= chunkOffset) break;
            chunkOffset = nextOffset;
          }
        }
        response.writeHead(200, {
          "Content-Type":
            upstream.headers.get("content-type") ||
            "audio/mpeg",
          "Content-Length": String(audioBuffer.length),
          "Cache-Control": "private, max-age=300"
        });
        response.end(audioBuffer);
        return;
      } catch {
        return json(response, 502, {
          error: "音频读取失败，请稍后重试"
        });
      }
    }

    if (url.pathname === "/api/tts" && request.method === "POST") {
      const access = authorizeAiRequest(
        request,
        "tts",
        {
          allowAnonymous: true,
          anonymousLimit: 30,
          limit: 120
        }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!hasAiKey()) {
        return json(response, 503, { error: "智能语音合成尚未配置" });
      }
      const body = await readJson(request, 256 * 1024);
      if (!String(body.text || "").trim()) {
        return json(response, 400, { error: "没有需要朗读的文字" });
      }
      const cacheKey = ttsAudioCacheKey(body);
      const cachedResult = getCachedTtsAudio(cacheKey);
      if (cachedResult) {
        return json(response, 200, {
          ...cachedResult,
          cacheHit: true
        });
      }
      try {
        const result = await callQwenTts(
          body.text,
          body.voiceMode,
          body.customVoiceId,
          body.locale,
          body.dialect,
          body.customDialectName
        );
        cacheTtsAudio(cacheKey, result);
        return json(response, 200, {
          ...result,
          cacheHit: false
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "语音合成暂时不可用";
        const customVoiceInvalid =
          body.voiceMode === "custom" &&
          /(InvalidParameter|Engine error|专属音色标识无效)/i.test(message);
        return json(response, customVoiceInvalid ? 422 : 502, {
          error: message,
          code: customVoiceInvalid
            ? "CUSTOM_VOICE_INVALID"
            : "TTS_UNAVAILABLE"
        });
      }
    }

    if (url.pathname === "/api/voice-clone" && request.method === "POST") {
      const access = authorizeAiRequest(
        request,
        "voice-clone-create",
        { limit: 5 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!hasAiKey()) {
        return json(response, 503, { error: "智能音色复刻尚未配置" });
      }
      const body = await readJson(request, 15 * 1024 * 1024);
      const audioDataUrl = String(body.audioDataUrl || "");
      if (
        !/^data:audio\/(wav|mpeg|mp3|mp4|m4a|x-m4a);base64,/i.test(
          audioDataUrl
        )
      ) {
        return json(response, 400, {
          error: "请提供 10 到 20 秒的 WAV、MP3 或 M4A 人声音频"
        });
      }
      try {
        const result = await createCustomVoice(audioDataUrl);
        return json(response, 200, result);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "";
        const publicMessage =
          /^(没有听清这段录音|专属音色服务当前较忙|专属音色服务暂时不可用|专属音色暂时没有准备好)/.test(
            message
          )
            ? message
            : "专属音色服务暂时不可用，请稍后重新录制。";
        if (publicMessage !== message) {
          console.error(
            "[voice-clone] unexpected creation error",
            error
          );
        }
        return json(response, 502, {
          error: publicMessage
        });
      }
    }

    if (
      url.pathname.startsWith("/api/voice-clone/") &&
      request.method === "DELETE"
    ) {
      const access = authorizeAiRequest(
        request,
        "voice-clone-delete",
        { limit: 10 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      if (!hasAiKey()) {
        return json(response, 503, { error: "智能音色复刻尚未配置" });
      }
      const voiceId = decodeURIComponent(
        url.pathname.slice("/api/voice-clone/".length)
      );
      if (!voiceId.startsWith("qwen-audio-")) {
        return json(response, 400, { error: "音色标识格式不正确" });
      }
      try {
        await deleteCustomVoice(voiceId);
        return json(response, 200, { ok: true });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "";
        const publicMessage =
          /^专属音色删除服务暂时不可用/.test(message)
            ? message
            : "专属音色删除服务暂时不可用，请稍后重试。";
        if (publicMessage !== message) {
          console.error(
            "[voice-clone] unexpected deletion error",
            error
          );
        }
        return json(response, 502, {
          error: publicMessage
        });
      }
    }

    if (url.pathname === "/api/vision-identify" && request.method === "POST") {
      const access = authorizeAiRequest(
        request,
        "vision-identify",
        { limit: 15 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      const body = await readJson(request, 10 * 1024 * 1024);
      if (
        typeof body.imageDataUrl !== "string" ||
        !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(body.imageDataUrl)
      ) {
        return json(response, 400, {
          error: "请上传 JPG、PNG 或 WebP 图片。"
        });
      }
      if (!hasAiKey()) {
        return json(response, 503, {
          error:
            "AI 识图服务尚未配置。可以改用名称搜索或手动录入。"
        });
      }
      try {
        const result = await callVisionIdentification(
          body.imageDataUrl,
          body.mode === "herb"
            ? "herb"
            : body.mode === "auto"
              ? "auto"
              : "medicine"
        );
        return json(response, 200, result);
      } catch (error) {
        const timedOut =
          error?.name === "TimeoutError" || error?.name === "AbortError";
        return json(response, timedOut ? 504 : 502, {
          error: timedOut
            ? "智能识图等待超时，请重试或补拍更清晰的照片。"
            : `智能识图暂未完成：${
                error instanceof Error ? error.message : "上游服务异常"
              }`
        });
      }
    }

    if (
      url.pathname === "/api/handwriting-identify" &&
      request.method === "POST"
    ) {
      const access = authorizeAiRequest(
        request,
        "handwriting-identify",
        { limit: 20 }
      );
      if (!access.ok) return rejectAiAccess(response, access);
      const body = await readJson(request, 10 * 1024 * 1024);
      if (
        typeof body.imageDataUrl !== "string" ||
        !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(body.imageDataUrl)
      ) {
        return json(response, 400, { error: "请上传有效的手写图片。" });
      }
      if (!hasAiKey()) {
        return json(response, 503, { error: "手写识别服务尚未配置。" });
      }
      try {
        return json(
          response,
          200,
          await callHandwritingRecognition(body.imageDataUrl)
        );
      } catch (error) {
        const timedOut =
          error?.name === "TimeoutError" || error?.name === "AbortError";
        return json(response, timedOut ? 504 : 502, {
          error: timedOut
            ? "手写识别等待超时，请重新写清楚一些。"
            : `手写识别暂未完成：${
                error instanceof Error ? error.message : "上游服务异常"
              }`
        });
      }
    }

    if (shouldServeStatic) return serveStatic(request, response);
    return json(response, 404, { error: "未找到请求内容" });
  } catch (error) {
    console.error(error);
    if (response.headersSent) {
      if (!response.writableEnded && !response.destroyed) response.end();
      return;
    }
    return json(response, 500, {
      error: "服务暂时不可用，请稍后重试。"
    });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Zhiyao Youfang API listening on http://127.0.0.1:${port}`);
});

let reminderScanInFlight = false;
function runReminderScan() {
  if (reminderScanInFlight) return;
  reminderScanInFlight = true;
  checkReminders()
    .catch((error) =>
      console.error("Reminder scan failed", error)
    )
    .finally(() => {
      reminderScanInFlight = false;
    });
}
setInterval(runReminderScan, 30_000);
runReminderScan();
