import {
  BellOff,
  BellRing,
  Brain,
  Camera,
  Check,
  Copy,
  Download,
  Eye,
  History,
  KeyRound,
  Languages,
  LockKeyhole,
  LoaderCircle,
  LogOut,
  Pause,
  Pencil,
  Play,
  Phone,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Type,
  UserRound,
  Volume2,
  UsersRound,
  X
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  deleteCloudFamily,
  subscribeToPush,
  syncCloudSnapshot,
  unsubscribeFromPush,
  updateFamilyEmergencyContacts
} from "../lib/cloud";
import {
  getSpeechPlaybackState,
  getSpeechStatus,
  deleteCustomVoiceRemote,
  pauseSpeaking,
  resumeSpeaking,
  speakText,
  stopSpeaking,
  testVoiceMode,
  type SpeechStatus,
  type VoiceMode
} from "../lib/speech";
import { VoiceCloneRecorder } from "../components/VoiceCloneRecorder";
import { LinkedAccountManager } from "../components/LinkedAccountManager";
import { CameraCaptureModal } from "../components/CameraCaptureModal";
import { FeedbackForm } from "../components/FeedbackForm";
import { DiscomfortRecordCard } from "../components/DiscomfortRecordCard";
import { MedicationAdherenceCard } from "../components/MedicationAdherenceCard";
import { MedicationChangeList } from "../components/MedicationChangeList";
import { buildAdherenceReport } from "../lib/adherence";
import { useAppStore } from "../store/useAppStore";
import { toChineseErrorMessage } from "../lib/userMessage";
import { formatTimeZoneLabel } from "../lib/time";
import { resolveEmergencyContactDisplayName } from "../lib/familyCare";
import { DEFAULT_VOICE_MODE } from "../lib/voiceDefaults";
import {
  handleLongTermMemoryRequest,
  nextLongTermMemoryTimestamp,
  normalizeLongTermMemories,
  normalizeLongTermMemoryTombstones,
  removeLongTermMemoryItem,
  updateLongTermMemoryItem
} from "../lib/longTermMemory";
import { deviceLanguageLabel } from "../lib/deviceLocale";
import {
  accountsShareHousehold,
  getHouseholdCode
} from "../lib/workspaces";
import { AUTO_DISMISS_DURATION_MS } from "../lib/useAutoDismissValue";
import {
  CHINESE_DIALECTS,
  SELECTABLE_CHINESE_DIALECTS,
  dialectDisplayLabel,
  getAppLocale,
  listSeparator,
  translateDynamicText,
  type ChineseDialect,
  tr
} from "../lib/i18n";
import { recognizeMedicalRecordImage } from "../lib/ocr";
import { useLocalizedTexts } from "../lib/contentTranslation";
import { canonicalizeHealthTerm } from "../lib/healthTerms";
import {
  mergeCommaList,
  parseMedicalRecord
} from "../lib/medicalRecord";
import { useLocalizedPersonNames } from "../lib/nameLocalization";
import {
  removeLearnedDialect,
  renameLearnedDialect
} from "../lib/learnedDialects";
import { useDialogFocus } from "../lib/useDialogFocus";
import type {
  AlcoholUseStatus,
  AppPreferences,
  AssistantMemoryItem,
  ElderSex,
  EmergencyContact,
  KidneyFunctionStatus,
  LiverFunctionStatus
} from "../types";

const voiceOptions: Array<{ value: VoiceMode; label: string }> = [
  { value: "warm", label: "温和女声" },
  { value: "clear", label: "明亮女声" },
  { value: "male", label: "清晰男声" },
  { value: "calm", label: "沉稳男声" }
];

const sexLabels: Record<ElderSex, string> = {
  unknown: "未填写",
  male: "男",
  female: "女"
};

const kidneyFunctionLabels: Record<KidneyFunctionStatus, string> = {
  unknown: "未填写",
  normal: "正常",
  mild: "轻度异常",
  moderate: "中度异常",
  severe: "重度异常",
  dialysis: "正在透析"
};

const liverFunctionLabels: Record<LiverFunctionStatus, string> = {
  unknown: "未填写",
  normal: "正常",
  impaired: "存在异常"
};

const alcoholUseLabels: Record<AlcoholUseStatus, string> = {
  unknown: "未填写",
  none: "不饮酒",
  occasional: "偶尔饮酒",
  regular: "长期或经常饮酒"
};

export function ProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const role = useAppStore((state) => state.role);
  const familyCode = useAppStore((state) => state.familyCode);
  const accounts = useAppStore((state) => state.accounts);
  const sessionAccountId = useAppStore((state) => state.sessionAccountId);
  const currentAccount = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const currentSessionToken = currentAccount?.sessionToken;
  const householdCode = currentAccount
    ? getHouseholdCode(currentAccount)
    : familyCode;
  const profile = useAppStore((state) => state.profile);
  const medications = useAppStore((state) => state.medications);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const preferences = useAppStore((state) => state.preferences);
  const consent = useAppStore((state) => state.consent);
  const contacts = useAppStore((state) => state.emergencyContacts);
  const resolvedContactNames = contacts.map((contact) =>
    resolveEmergencyContactDisplayName(contact, accounts)
  );
  const auditEvents = useAppStore((state) => state.auditEvents);
  const updateProfile = useAppStore((state) => state.updateProfile);
  const updateConsent = useAppStore((state) => state.updateConsent);
  const setAutomaticSpeechEnabled = useAppStore(
    (state) => state.setAutomaticSpeechEnabled
  );
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const updateEmergencyContacts = useAppStore(
    (state) => state.updateEmergencyContacts
  );
  const logoutAccount = useAppStore((state) => state.logoutAccount);
  const verifyCurrentPassword = useAppStore(
    (state) => state.verifyCurrentPassword
  );
  const deleteLinkedAccount = useAppStore(
    (state) => state.deleteLinkedAccount
  );
  const exportSnapshot = useAppStore((state) => state.exportSnapshot);
  const addAuditEvent = useAppStore((state) => state.addAuditEvent);
  const [profileFeedback, setProfileFeedback] = useState<{
    message: string;
    tone: "status" | "warning";
  } | null>(null);
  const [cancelAccountOpen, setCancelAccountOpen] = useState(false);
  const [cancelPassword, setCancelPassword] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const cancelDialogRef = useDialogFocus<HTMLElement>(
    cancelAccountOpen,
    () => setCancelAccountOpen(false)
  );
  const [speechPlayback, setSpeechPlayback] =
    useState<SpeechStatus>("idle");
  const [speechLoading, setSpeechLoading] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState("");
  const [editingMemoryId, setEditingMemoryId] = useState("");
  const [editingMemoryText, setEditingMemoryText] =
    useState("");
  const voicePreviewVersionRef = useRef(0);
  const voicePreviewTimerRef = useRef<number | undefined>(undefined);
  const [notificationState, setNotificationState] = useState<
    "idle" | "loading" | "granted" | "denied"
  >("idle");
  const [editingHealth, setEditingHealth] = useState(false);
  const [showMoreHealth, setShowMoreHealth] = useState(false);
  const [medicalRecordCameraOpen, setMedicalRecordCameraOpen] = useState(false);
  const [medicalRecordBusy, setMedicalRecordBusy] = useState(false);
  const [medicalRecordProgress, setMedicalRecordProgress] = useState("");
  const [editingContacts, setEditingContacts] = useState(false);
  const [contactDraft, setContactDraft] = useState<EmergencyContact[]>(contacts);
  const linkedFamilyAccounts = accounts.filter(
    (account) =>
      account.role === "family" &&
      currentAccount !== undefined &&
      accountsShareHousehold(currentAccount, account)
  );
  const [healthDraft, setHealthDraft] = useState({
    name: profile.name,
    age: String(profile.age),
    conditions: profile.conditions.join(listSeparator()),
    allergies: profile.allergies.join(listSeparator()),
    sex: profile.sex ?? ("unknown" as ElderSex),
    heightCm: profile.heightCm ? String(profile.heightCm) : "",
    weightKg: profile.weightKg ? String(profile.weightKg) : "",
    kidneyFunction:
      profile.kidneyFunction ?? ("unknown" as KidneyFunctionStatus),
    liverFunction:
      profile.liverFunction ?? ("unknown" as LiverFunctionStatus),
    swallowingDifficulty:
      profile.swallowingDifficulty === true
        ? "yes"
        : profile.swallowingDifficulty === false
          ? "no"
          : "",
    alcoholUse: profile.alcoholUse ?? ("unknown" as AlcoholUseStatus),
    medicalRecordSummary: profile.medicalRecordSummary ?? ""
  });
  const localizedPeople = useLocalizedPersonNames([
    profile.name,
    ...resolvedContactNames
  ]);
  const displayProfileName =
    getAppLocale() === "zh-CN"
      ? profile.name
      : localizedPeople.values[0] || "…";
  const displayContactName = (index: number) =>
    getAppLocale() === "zh-CN"
      ? resolvedContactNames[index] || ""
      : localizedPeople.values[index + 1] || "…";
  const localizedAuditSummaries = useLocalizedTexts(
    auditEvents
      .slice(0, 10)
      .map((event) => translateDynamicText(event.summary)),
    getAppLocale(),
    "content"
  );
  const localizedHealthTerms = useLocalizedTexts(
    [...profile.conditions, ...profile.allergies],
    getAppLocale(),
    "content"
  );
  const localizedMedicalRecordSummary = useLocalizedTexts(
    profile.medicalRecordSummary
      ? [profile.medicalRecordSummary]
      : [],
    getAppLocale(),
    "content"
  );
  const displayConditionValues = profile.conditions.map(
    (condition, index) =>
      getAppLocale() === "zh-CN"
        ? condition
        : localizedHealthTerms.values[index] || condition
  );
  const displayAllergyValues = profile.allergies.map(
    (allergy, index) =>
      getAppLocale() === "zh-CN"
        ? allergy
        : localizedHealthTerms.values[
            profile.conditions.length + index
          ] || allergy
  );
  const displayMedicalRecordSummary =
    getAppLocale() === "zh-CN"
      ? profile.medicalRecordSummary || ""
      : localizedMedicalRecordSummary.values[0] ||
        profile.medicalRecordSummary ||
        "";
  const activeLocale = getAppLocale();
  const learnedDialects = preferences.learnedDialects ?? [];
  const selectedDialectValue =
    preferences.activeLearnedDialectId &&
    learnedDialects.some(
      (entry) => entry.id === preferences.activeLearnedDialectId
    )
      ? preferences.activeLearnedDialectId
      : preferences.chineseDialect ?? "mandarin";
  const selectedLearnedDialect = learnedDialects.find(
    (entry) => entry.id === selectedDialectValue
  );
  const selectedDialectDefinition = CHINESE_DIALECTS.find(
    (dialect) => dialect.id === selectedDialectValue
  );
  const currentDialectLabel =
    selectedLearnedDialect?.name ||
    (selectedDialectValue === "custom"
      ? preferences.customDialectName?.trim() ||
        tr("自定义方言")
      : selectedDialectDefinition
        ? dialectDisplayLabel(selectedDialectDefinition)
        : tr("普通话"));

  function selectDialect(value: string) {
    if (value.startsWith("learned:")) {
      const entry = learnedDialects.find((item) => item.id === value);
      if (!entry) return;
      updatePreferences({
        chineseDialect: entry.baseDialect,
        activeLearnedDialectId: entry.id,
        customDialectName:
          entry.baseDialect === "custom" ? entry.name : undefined
      });
      return;
    }
    updatePreferences({
      chineseDialect: value as ChineseDialect,
      activeLearnedDialectId: undefined,
      ...(value === "custom"
        ? {}
        : { customDialectName: undefined })
    });
  }

  function updateLearnedDialectName(id: string, name: string) {
    const next = renameLearnedDialect(learnedDialects, id, name);
    const renamed = next.find((entry) => entry.id === id);
    if (!renamed) return;
    updatePreferences({
      learnedDialects: next,
      ...(preferences.activeLearnedDialectId === id &&
      renamed.baseDialect === "custom"
        ? { customDialectName: renamed.name }
        : {})
    });
  }

  function deleteLearnedDialect(id: string) {
    const entry = learnedDialects.find((item) => item.id === id);
    if (!entry) return;
    if (
      !window.confirm(
        tr("确定删除学习方言“{name}”吗？", { name: entry.name })
      )
    ) {
      return;
    }
    const next = removeLearnedDialect(learnedDialects, id);
    const deletingActive =
      preferences.activeLearnedDialectId === id ||
      selectedDialectValue === id;
    updatePreferences({
      learnedDialects: next,
      ...(deletingActive
        ? {
            activeLearnedDialectId: undefined,
            chineseDialect: "mandarin",
            customDialectName: undefined
          }
        : {})
    });
    if (deletingActive) {
      const message = tr(
        "{name}已删除，已切换到普通话。如果想重新添加，请用家乡话再说几句话。",
        { name: entry.name }
      );
      if (preferences.soundEnabled && profile.voiceEnabled) {
        void speakText(
          message,
          true,
          preferences.voiceMode,
          preferences.customVoiceId,
          activeLocale === "zh-CN"
            ? {
                locale: "zh-CN",
                dialect: "mandarin",
                allowBrowserFallback: true
              }
            : {
                locale: activeLocale,
                allowBrowserFallback: true
              }
        ).catch(() => undefined);
      }
    }
  }

  const dialectEditor = (
    <div className="dialect-editor">
      <p className="field-hint" style={{ marginTop: "var(--space-compact)" }}>
        {tr(
          "方言只影响中文语音输入和中文朗读；界面语言跟随设备，对话语言跟随每次输入。"
        )}
      </p>
      <div className="form-grid" style={{ marginTop: "var(--space-field)" }}>
        <label className="field full">
          <span className="field-label">
            {tr("老人语音场景")}
          </span>
          <select
            className="select"
            value={selectedDialectValue}
            onChange={(event) => selectDialect(event.target.value)}
          >
            <optgroup label={tr("已收录方言")}>
              {SELECTABLE_CHINESE_DIALECTS.map((dialect) => (
                <option value={dialect.id} key={dialect.id}>
                  {dialectDisplayLabel(dialect)}
                </option>
              ))}
            </optgroup>
            {learnedDialects.length ? (
              <optgroup label={tr("我的方言")}>
                {learnedDialects.map((entry) => (
                  <option value={entry.id} key={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </label>
        {role === "elder" ? (
          <div className="dialect-learn-card full">
            <span className="dialect-learn-copy">
              <strong>
                {tr("没有找到您说的方言？")}
              </strong>
              <span>
                {tr(
                  "用家乡话直接说几句，识别后加入“我的方言”。"
                )}
              </span>
            </span>
            <button
              type="button"
              className="btn"
              onClick={() =>
                navigate(
                  "/chat?group=assistant&learnDialect=1"
                )
              }
            >
              {tr("去录入方言")}
            </button>
          </div>
        ) : (
          <p className="field-hint full">
            {tr(
              "新增方言请由老人端使用语音输入，识别后会同步到这里。"
            )}
          </p>
        )}
        {learnedDialects.length ? (
          <div className="learned-dialect-editor full">
            <p className="field-hint">
              {tr(
                "这些方言来自您的语音输入，可以修改名称、设为当前方言或删除。"
              )}
            </p>
            {learnedDialects.map((entry) => {
              const selected = selectedDialectValue === entry.id;
              return (
                <div
                  className="learned-dialect-row"
                  key={entry.id}
                >
                  <label className="field">
                    <span className="field-label">
                      {tr("方言名称")}
                    </span>
                    <input
                      className="input"
                      value={entry.name}
                      maxLength={24}
                      aria-label={tr("修改方言名称")}
                      onChange={(event) =>
                        updateLearnedDialectName(
                          entry.id,
                          event.target.value
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className={`btn learned-dialect-use-btn ${
                      selected ? "btn-primary" : ""
                    }`}
                    onClick={() => selectDialect(entry.id)}
                  >
                    {selected
                      ? tr("当前方言")
                      : tr("使用该方言")}
                  </button>
                  <button
                    type="button"
                    className="btn learned-dialect-delete-btn"
                    aria-label={tr("删除学习方言：{name}", {
                      name: entry.name
                    })}
                    onClick={() => deleteLearnedDialect(entry.id)}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                    {tr("删除")}
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
      <p className="field-hint">
        {tr(
          "收录 {count} 种中文方言与口音；识别出的家乡话会保存在“我的方言”。",
          { count: SELECTABLE_CHINESE_DIALECTS.length }
        )}
      </p>
    </div>
  );

  const dialectSettingsPanel = (
    <details className="elder-more advanced-dialect-panel">
      <summary>
        <Languages
          size={18}
          aria-hidden="true"
          style={{ verticalAlign: "middle", marginRight: 8 }}
        />
        {tr("方言设置")}
      </summary>
      {dialectEditor}
    </details>
  );

  function splitHealthTerms(value: string): string[] {
    return value
      .split(/[、,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function restoreHealthTerms(
    value: string,
    originals: string[],
    localizedValues: string[]
  ): string[] {
    return splitHealthTerms(value).map((term) => {
      const matchedIndex = localizedValues.findIndex(
        (localized) => localized === term
      );
      return matchedIndex >= 0
        ? originals[matchedIndex]
        : canonicalizeHealthTerm(term);
    });
  }

  useEffect(() => {
    if (!profileFeedback) return;
    const timer = window.setTimeout(
      () => setProfileFeedback(null),
      AUTO_DISMISS_DURATION_MS
    );
    return () => window.clearTimeout(timer);
  }, [profileFeedback]);

  useEffect(() => {
    if (preferences.notificationsEnabled) {
      setNotificationState("granted");
    }
  }, [preferences.notificationsEnabled]);

  useEffect(() => {
    setContactDraft(contacts.map((contact) => ({ ...contact })));
  }, [contacts]);

  useEffect(() => {
    if (!preferences.soundEnabled) {
      setSpeechPlayback("idle");
      return;
    }
    const syncPlayback = () =>
      setSpeechPlayback(getSpeechStatus());
    syncPlayback();
    window.addEventListener("speech-state-change", syncPlayback);
    return () =>
      window.removeEventListener("speech-state-change", syncPlayback);
  }, [preferences.soundEnabled]);

  useEffect(
    () => () => {
      voicePreviewVersionRef.current += 1;
      if (voicePreviewTimerRef.current) {
        window.clearTimeout(voicePreviewTimerRef.current);
      }
      stopSpeaking();
    },
    []
  );

  useEffect(() => {
    const editHealthRequested =
      new URLSearchParams(location.search).get("edit") ===
      "health";
    const hash = location.hash || window.location.hash;
    const sectionId = [
      "health-profile",
      "assistant-memory",
      "family-connection",
      "emergency-contacts",
      "health-records"
    ].find((id) => hash === `#${id}`);
    if (
      !sectionId &&
      !editHealthRequested
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      const section = document.getElementById(
        sectionId || "health-profile"
      );
      const detailsSection =
        section instanceof HTMLDetailsElement
          ? section
          : section?.closest("details");
      if (
        detailsSection instanceof HTMLDetailsElement &&
        role === "elder"
      ) {
        detailsSection.open = true;
      }
      if (editHealthRequested && role === "elder") {
        openHealthEditor();
      }
      section?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [location.hash, location.search, role]);

  function showProfileFeedback(
    message: string,
    options: {
      tone?: "status" | "warning";
      speak?: string;
    } = {}
  ) {
    const displayMessage = tr(message);
    setProfileFeedback({
      message: displayMessage,
      tone: options.tone || "status"
    });
    if (!options.speak) return;
    const state = useAppStore.getState();
    if (
      !state.preferences.soundEnabled ||
      !state.profile.voiceEnabled
    ) {
      return;
    }
    const locale = getAppLocale();
    void speakText(
      tr(options.speak),
      true,
      state.preferences.voiceMode,
      state.preferences.customVoiceId,
      locale === "zh-CN"
        ? {
            locale,
            dialect:
              state.preferences.chineseDialect ||
              "mandarin",
            customDialectName:
              state.preferences.customDialectName,
            allowBrowserFallback: true
          }
        : {
            locale,
            allowBrowserFallback: true
          }
    );
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(householdCode);
      showProfileFeedback("家庭连接码已复制", {
        speak: "家庭连接码已经复制。"
      });
    } catch {
      showProfileFeedback(
        tr("家庭连接码：{code}", { code: householdCode }),
        {
          tone: "warning",
          speak: tr("没能自动复制，家庭连接码是{code}。", {
            code: householdCode
          })
        }
      );
    }
  }

  async function enableNotifications() {
    if (role === "admin") return;
    setNotificationState("loading");
    try {
      const granted = await subscribeToPush(
        familyCode,
        role,
        currentAccount?.sessionToken
      );
      updatePreferences({ notificationsEnabled: granted });
      setNotificationState(granted ? "granted" : "denied");
      showProfileFeedback(
        granted
          ? "系统通知已开启；部署到 HTTPS 后可接收页面关闭时的提醒"
          : "没有获得通知权限，请检查浏览器设置",
        {
          tone: granted ? "status" : "warning",
          speak: granted
            ? "系统通知已经开启。"
            : "没有获得通知权限，请检查浏览器设置。"
        }
      );
    } catch {
      setNotificationState("denied");
      showProfileFeedback(
        "通知订阅未完成，请确认使用本地预览或 HTTPS 环境",
        {
          tone: "warning",
          speak: "通知没有订阅成功，请检查浏览器设置后再试。"
        }
      );
    }
  }

  async function toggleReminders() {
    const next = !preferences.remindersEnabled;
    updatePreferences({ remindersEnabled: next });
    if (next) {
      await enableNotifications();
    } else {
      await unsubscribeFromPush(
        familyCode,
        currentSessionToken
      ).catch(() => undefined);
      updatePreferences({ notificationsEnabled: false });
      setNotificationState("idle");
      showProfileFeedback("已关闭吃药提醒", {
        speak: "吃药提醒已经关闭。"
      });
    }
  }

  async function toggleSystemNotifications() {
    if (preferences.notificationsEnabled || notificationState === "granted") {
      await unsubscribeFromPush(
        familyCode,
        currentSessionToken
      ).catch(() => undefined);
      updatePreferences({ notificationsEnabled: false });
      setNotificationState("idle");
      showProfileFeedback("已取消系统通知订阅", {
        speak: "系统通知已经取消。"
      });
    } else {
      await enableNotifications();
    }
  }

  function downloadData() {
    const payload = exportSnapshot();
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `智药有方-用药档案-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    addAuditEvent("data-exported", "导出本地用药档案");
    showProfileFeedback("档案已经导出", {
      speak: "用药档案已经导出。"
    });
  }

  async function cancelAccount() {
    setCancelError("");
    if (!cancelPassword) {
      setCancelError("请输入当前家属账号的密码");
      return;
    }
    setCancelBusy(true);
    const valid = await verifyCurrentPassword(cancelPassword);
    if (!valid) {
      setCancelBusy(false);
      setCancelError("密码不正确，账号尚未注销");
      return;
    }
    if (role === "elder") {
      try {
        await deleteCloudFamily(
          familyCode,
          currentSessionToken
        );
      } catch {
        setCancelBusy(false);
        setCancelError("云端老人数据删除失败，请检查连接后重试");
        return;
      }
    } else {
      await unsubscribeFromPush(
        familyCode,
        currentSessionToken
      ).catch(() => undefined);
    }
    if (!sessionAccountId) {
      setCancelBusy(false);
      setCancelError("当前账号状态异常，请重新登录后重试");
      return;
    }
    const deletion = await deleteLinkedAccount(
      sessionAccountId,
      cancelPassword
    );
    if (!deletion.ok) {
      setCancelBusy(false);
      setCancelError(
        toChineseErrorMessage(
          deletion.error,
          "账号删除失败，请稍后重试"
        )
      );
      return;
    }
    setCancelPassword("");
    setCancelBusy(false);
    setCancelAccountOpen(false);
    navigate("/");
  }

  function logout() {
    if (
      !window.confirm(
        tr("退出当前账号？本地用药和对话记录会继续保留。")
      )
    ) {
      return;
    }
    logoutAccount();
    navigate("/");
  }

  async function toggleSpeechPlayback() {
    if (!preferences.soundEnabled) {
      showProfileFeedback("请先打开语音朗读", {
        tone: "warning"
      });
      return;
    }
    if (speechLoading || speechPlayback === "loading") {
      voicePreviewVersionRef.current += 1;
      if (voicePreviewTimerRef.current) {
        window.clearTimeout(voicePreviewTimerRef.current);
        voicePreviewTimerRef.current = undefined;
      }
      stopSpeaking();
      setSpeechLoading(false);
      setSpeechPlayback("idle");
      return;
    }
    if (speechPlayback === "speaking") {
      const paused = pauseSpeaking();
      setSpeechPlayback(
        paused ? "paused" : getSpeechPlaybackState()
      );
      return;
    }
    if (speechPlayback === "paused") {
      const resumed = await resumeSpeaking();
      setSpeechPlayback(resumed ? "speaking" : "idle");
      if (!resumed) {
        showProfileFeedback(
          "当前音色暂时不可用，请稍后重试或切换其他音色",
          { tone: "warning" }
        );
      }
      return;
    }
    await previewVoice(preferences.voiceMode, preferences.customVoiceId);
  }

  function setVoiceReadingEnabled(enabled: boolean) {
    if (!enabled) {
      voicePreviewVersionRef.current += 1;
      if (voicePreviewTimerRef.current) {
        window.clearTimeout(voicePreviewTimerRef.current);
        voicePreviewTimerRef.current = undefined;
      }
      setSpeechLoading(false);
      stopSpeaking();
      setSpeechPlayback("idle");
    }
    setAutomaticSpeechEnabled(enabled);
    if (enabled) {
      void previewVoice(
        preferences.voiceMode,
        preferences.customVoiceId
      );
    }
  }

  function saveAssistantMemories(
    items: NonNullable<AppPreferences["assistantMemories"]>,
    message: string,
    removedIds: string[] = []
  ) {
    const timestamp = nextLongTermMemoryTimestamp(
      preferences.assistantMemoryUpdatedAt
    );
    const tombstones = {
      ...normalizeLongTermMemoryTombstones(
        preferences.assistantMemoryTombstones
      )
    };
    for (const id of removedIds) {
      tombstones[id] = timestamp;
    }
    updatePreferences({
      assistantMemories: normalizeLongTermMemories(items),
      assistantMemoryUpdatedAt: timestamp,
      assistantMemoryTombstones: tombstones
    });
    showProfileFeedback(message);
  }

  function addAssistantMemory() {
    const content = memoryDraft.trim();
    if (!content) return;
    const reply = handleLongTermMemoryRequest(
      preferences.assistantMemories ?? [],
      /^(?:请记住|记住|请记一下|remember|기억해)/i.test(
        content
      )
        ? content
        : `请记住，${content}`,
      profile.name,
      getAppLocale()
    );
    if (reply?.changed && reply.items) {
      saveAssistantMemories(
        reply.items,
        "已添加长期记忆"
      );
      setMemoryDraft("");
      return;
    }
    if (reply?.message) {
      showProfileFeedback(reply.message, {
        tone: "warning"
      });
    }
  }

  function beginAssistantMemoryEdit(
    item: AssistantMemoryItem
  ) {
    setEditingMemoryId(item.id);
    setEditingMemoryText(item.content);
  }

  function saveAssistantMemoryEdit() {
    const current = normalizeLongTermMemories(
      preferences.assistantMemories
    );
    const next = updateLongTermMemoryItem(
      current,
      editingMemoryId,
      editingMemoryText,
      getAppLocale()
    );
    if (
      JSON.stringify(next) === JSON.stringify(current)
    ) {
      showProfileFeedback(
        "这条内容不能保存，请避免密码、验证码或健康隐私信息",
        { tone: "warning" }
      );
      return;
    }
    saveAssistantMemories(next, "已修改长期记忆");
    setEditingMemoryId("");
    setEditingMemoryText("");
  }

  function deleteAssistantMemory(id: string) {
    saveAssistantMemories(
      removeLongTermMemoryItem(
        preferences.assistantMemories ?? [],
        id
      ),
      "已删除这条长期记忆",
      [id]
    );
    if (editingMemoryId === id) {
      setEditingMemoryId("");
      setEditingMemoryText("");
    }
  }

  function clearAssistantMemories() {
    if (
      !window.confirm(
        tr("确定清空全部长期记忆吗？清空后小智不会再参考这些内容。")
      )
    ) {
      return;
    }
    saveAssistantMemories(
      [],
      "已清空长期记忆",
      normalizeLongTermMemories(
        preferences.assistantMemories
      ).map((item) => item.id)
    );
    setEditingMemoryId("");
    setEditingMemoryText("");
  }

  async function previewVoice(
    mode: VoiceMode,
    customVoiceId?: string,
    delayMs = 0
  ) {
    const requestVersion = ++voicePreviewVersionRef.current;
    if (voicePreviewTimerRef.current) {
      window.clearTimeout(voicePreviewTimerRef.current);
      voicePreviewTimerRef.current = undefined;
    }
    stopSpeaking();
    setSpeechPlayback("idle");
    setSpeechLoading(true);
    const startPreview = async () => {
      voicePreviewTimerRef.current = undefined;
      if (requestVersion !== voicePreviewVersionRef.current) return;
      try {
        const started = await testVoiceMode(mode, customVoiceId);
        if (requestVersion !== voicePreviewVersionRef.current) return;
        if (!started) {
          showProfileFeedback(
            "当前音色暂时不可用，请稍后重试或切换其他音色",
            { tone: "warning" }
          );
          return;
        }
        setSpeechPlayback("speaking");
      } catch {
        stopSpeaking();
        if (requestVersion === voicePreviewVersionRef.current) {
          setSpeechPlayback("idle");
          showProfileFeedback(
            "当前音色暂时不可用，请稍后重试或切换其他音色",
            { tone: "warning" }
          );
        }
      } finally {
        if (requestVersion === voicePreviewVersionRef.current) {
          setSpeechLoading(false);
        }
      }
    };
    if (delayMs > 0) {
      voicePreviewTimerRef.current = window.setTimeout(() => {
        void startPreview();
      }, delayMs);
      return;
    }
    await startPreview();
  }

  function selectSystemVoice(mode: VoiceMode) {
    updatePreferences({ voiceMode: mode });
    void previewVoice(mode, undefined, 160);
  }

  function addCustomVoice(voiceId: string, voiceName: string) {
    const latestPreferences =
      useAppStore.getState().preferences;
    const customVoices = [
      ...latestPreferences.customVoices.filter(
        (voice) => voice.id !== voiceId
      ),
      { id: voiceId, name: voiceName, createdAt: new Date().toISOString() }
    ];
    updatePreferences({
      customVoices,
      customVoiceId: voiceId,
      customVoiceName: voiceName,
      voiceMode: "custom"
    });
    showProfileFeedback("专属音色已创建并启用");
    void previewVoice("custom", voiceId);
  }

  function renameCustomVoice(voiceId: string, voiceName: string) {
    const cleanName = voiceName.trim();
    if (!cleanName) return;
    const latestPreferences =
      useAppStore.getState().preferences;
    updatePreferences({
      customVoices: latestPreferences.customVoices.map((voice) =>
        voice.id === voiceId ? { ...voice, name: cleanName } : voice
      ),
      ...(latestPreferences.customVoiceId === voiceId
        ? { customVoiceName: cleanName }
        : {})
    });
    showProfileFeedback("专属音色名称已更新");
  }

  async function deleteCustomVoice(voiceId: string) {
    if (
      !window.confirm(
        tr("确定删除这个专属音色吗？删除后需要重新录制。")
      )
    ) {
      return;
    }
    try {
      await deleteCustomVoiceRemote(voiceId);
      const latestPreferences =
        useAppStore.getState().preferences;
      const customVoices = latestPreferences.customVoices.filter(
        (voice) => voice.id !== voiceId
      );
      const wasSelected =
        latestPreferences.voiceMode === "custom" &&
        latestPreferences.customVoiceId === voiceId;
      const next = customVoices[0];
      if (wasSelected) stopSpeaking();
      updatePreferences({
        customVoices,
        customVoiceId: wasSelected
          ? next?.id
          : latestPreferences.customVoiceId,
        customVoiceName: wasSelected
          ? next?.name
          : latestPreferences.customVoiceName,
        voiceMode: wasSelected
          ? next
            ? "custom"
            : "warm"
          : latestPreferences.voiceMode
      });
      setSpeechPlayback("idle");
      showProfileFeedback("专属音色已删除");
    } catch (deleteError) {
      showProfileFeedback(
        toChineseErrorMessage(
          deleteError,
          "专属音色删除失败，请稍后重试。"
        ),
        { tone: "warning" }
      );
    }
  }

  function saveHealthProfile() {
    const age = Number(healthDraft.age);
    if (!healthDraft.name.trim()) {
      showProfileFeedback("请填写称呼", {
        tone: "warning",
        speak: "请填写称呼。"
      });
      return;
    }
    if (!Number.isFinite(age) || age < 1 || age > 120) {
      showProfileFeedback(
        "年龄需要填写在 1 到 120 岁之间",
        {
          tone: "warning",
          speak: "年龄请填写一到一百二十岁之间。"
        }
      );
      return;
    }
    const heightCm = healthDraft.heightCm.trim()
      ? Number(healthDraft.heightCm)
      : undefined;
    const weightKg = healthDraft.weightKg.trim()
      ? Number(healthDraft.weightKg)
      : undefined;
    if (
      heightCm !== undefined &&
      (!Number.isFinite(heightCm) || heightCm < 50 || heightCm > 250)
    ) {
      showProfileFeedback(
        "身高需要填写在 50 到 250 厘米之间",
        {
          tone: "warning",
          speak: "身高请填写五十到二百五十厘米之间。"
        }
      );
      return;
    }
    if (
      weightKg !== undefined &&
      (!Number.isFinite(weightKg) || weightKg < 15 || weightKg > 300)
    ) {
      showProfileFeedback(
        "体重需要填写在 15 到 300 公斤之间",
        {
          tone: "warning",
          speak: "体重请填写十五到三百公斤之间。"
        }
      );
      return;
    }
    const submittedSummary = healthDraft.medicalRecordSummary
      .trim()
      .slice(0, 2000);
    const preserveSummary =
      getAppLocale() !== "zh-CN" &&
      submittedSummary === displayMedicalRecordSummary;
    updateProfile({
      name:
        getAppLocale() !== "zh-CN" &&
        healthDraft.name.trim() === displayProfileName
          ? profile.name
          : healthDraft.name.trim(),
      age,
      healthProfileCompleted: true,
      healthProfilePromptSeen: true,
      conditions: restoreHealthTerms(
        healthDraft.conditions,
        profile.conditions,
        displayConditionValues
      ),
      allergies: restoreHealthTerms(
        healthDraft.allergies,
        profile.allergies,
        displayAllergyValues
      ),
      sex: healthDraft.sex,
      heightCm,
      weightKg,
      kidneyFunction: healthDraft.kidneyFunction,
      liverFunction: healthDraft.liverFunction,
      swallowingDifficulty:
        healthDraft.swallowingDifficulty === "yes"
          ? true
          : healthDraft.swallowingDifficulty === "no"
            ? false
            : undefined,
      alcoholUse: healthDraft.alcoholUse,
      medicalRecordSummary:
        (preserveSummary
          ? profile.medicalRecordSummary || ""
          : submittedSummary
        ).trim() || undefined
    });
    setEditingHealth(false);
    showProfileFeedback("健康资料已经保存", {
      speak: "健康资料已经保存。"
    });
  }

  function openHealthEditor() {
    setHealthDraft({
      name: displayProfileName,
      age: String(profile.age),
      conditions: displayConditionValues.join(listSeparator()),
      allergies: displayAllergyValues.join(listSeparator()),
      sex: profile.sex ?? "unknown",
      heightCm: profile.heightCm ? String(profile.heightCm) : "",
      weightKg: profile.weightKg ? String(profile.weightKg) : "",
      kidneyFunction: profile.kidneyFunction ?? "unknown",
      liverFunction: profile.liverFunction ?? "unknown",
      swallowingDifficulty:
        profile.swallowingDifficulty === true
          ? "yes"
          : profile.swallowingDifficulty === false
            ? "no"
            : "",
      alcoholUse: profile.alcoholUse ?? "unknown",
      medicalRecordSummary: displayMedicalRecordSummary
    });
    setEditingHealth(true);
  }

  async function recognizeHealthRecord(imageDataUrl: string) {
    setMedicalRecordCameraOpen(false);
    setMedicalRecordBusy(true);
    setMedicalRecordProgress("正在准备识别病例图片");
    try {
      const recognized = await recognizeMedicalRecordImage(
        imageDataUrl,
        (_progress, label) => setMedicalRecordProgress(label)
      );
      if (!recognized.text.trim()) {
        showProfileFeedback(
          "没有识别到清晰文字，请重新拍摄完整病例",
          {
            tone: "warning",
            speak: "没有识别到清晰文字，请重新拍摄完整病例。"
          }
        );
        return;
      }
      const extracted = parseMedicalRecord(recognized.text);
      setHealthDraft((current) => ({
        ...current,
        name: extracted.name || current.name,
        age: extracted.age ? String(extracted.age) : current.age,
        sex: extracted.sex !== "unknown" ? extracted.sex : current.sex,
        heightCm: extracted.heightCm
          ? String(extracted.heightCm)
          : current.heightCm,
        weightKg: extracted.weightKg
          ? String(extracted.weightKg)
          : current.weightKg,
        conditions: mergeCommaList(
          current.conditions,
          extracted.conditions
        ),
        allergies: mergeCommaList(current.allergies, extracted.allergies),
        kidneyFunction:
          extracted.kidneyFunction !== "unknown"
            ? extracted.kidneyFunction
            : current.kidneyFunction,
        liverFunction:
          extracted.liverFunction !== "unknown"
            ? extracted.liverFunction
            : current.liverFunction,
        swallowingDifficulty:
          extracted.swallowingDifficulty === true
            ? "yes"
            : current.swallowingDifficulty,
        alcoholUse:
          extracted.alcoholUse !== "unknown"
            ? extracted.alcoholUse
            : current.alcoholUse,
        medicalRecordSummary: extracted.summary
      }));
      setEditingHealth(true);
      showProfileFeedback(
        "病例文字已识别，请核对后保存",
        {
          speak: "病例文字已经识别，请核对后保存。"
        }
      );
    } catch (recordError) {
      showProfileFeedback(
        toChineseErrorMessage(
          recordError,
          "病例识别未完成，请换一张清晰完整的病历或检查单照片。"
        ),
        {
          tone: "warning",
          speak: "病例识别没有完成，请换一张清晰完整的照片再试。"
        }
      );
    } finally {
      setMedicalRecordBusy(false);
      setMedicalRecordProgress("");
    }
  }

  function startEditingContacts() {
    setContactDraft(contacts.map((contact) => ({ ...contact })));
    setEditingContacts(true);
  }

  async function saveContacts() {
    const cleaned = contactDraft
      .map((contact) => ({
        ...contact,
        name: contact.name.trim(),
        relation: contact.relation.trim(),
        phone: contact.phone.trim()
      }))
      .filter((contact) => contact.name && contact.phone);
    if (!cleaned.length) {
      showProfileFeedback(
        "请至少填写一位紧急联系人和电话号码",
        {
          tone: "warning",
          speak: "请至少填写一位紧急联系人和电话号码。"
        }
      );
      return;
    }
    if (
      cleaned.some(
        (contact) => !/^[+\d][\d+\-\s]{5,19}$/.test(contact.phone)
      )
    ) {
      showProfileFeedback(
        "电话号码格式不正确，请填写 6 到 20 位数字",
        {
          tone: "warning",
          speak: "电话号码格式不正确，请填写六到二十位数字。"
        }
      );
      return;
    }
    updateEmergencyContacts(cleaned);
    try {
      if (role === "family") {
        await updateFamilyEmergencyContacts(
          familyCode,
          cleaned,
          currentSessionToken
        );
      } else {
        const state = useAppStore.getState();
        await syncCloudSnapshot(
          state.getCloudSnapshot(),
          state.cloudRevision,
          currentSessionToken
        );
      }
    } catch {
      showProfileFeedback(
        "联系人已保存在本机，但家庭端同步暂时失败，请检查连接",
        {
          tone: "warning",
          speak: "联系人已经保存在本机，但暂时没有同步。"
        }
      );
      setEditingContacts(false);
      return;
    }
    setEditingContacts(false);
    showProfileFeedback("紧急联系人已更新并同步", {
      speak: "紧急联系人已经更新并同步。"
    });
  }

  const emergencyContactEditor = (
    <>
      <div className="section-heading">
        <div>
          <h2>紧急联系人</h2>
          <p>紧急联系人会在老人端和已授权家属端之间实时同步。</p>
        </div>
        <Phone size={22} color="var(--primary)" aria-hidden="true" />
      </div>
      {editingContacts ? (
        <div className="emergency-contact-editor">
          {contactDraft.map((contact, index) => (
            <div className="emergency-contact-row" key={contact.id}>
              <input
                className="input"
                value={contact.name}
                placeholder="姓名"
                aria-label={tr("联系人 {index} 姓名", {
                  index: index + 1
                })}
                onChange={(event) =>
                  setContactDraft((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index
                        ? { ...item, name: event.target.value }
                        : item
                    )
                  )
                }
              />
              <input
                className="input"
                value={contact.relation}
                placeholder="关系"
                aria-label={tr("联系人 {index} 关系", {
                  index: index + 1
                })}
                onChange={(event) =>
                  setContactDraft((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index
                        ? { ...item, relation: event.target.value }
                        : item
                    )
                  )
                }
              />
              <input
                className="input"
                type="tel"
                value={contact.phone}
                placeholder="电话号码"
                aria-label={tr("联系人 {index} 电话", {
                  index: index + 1
                })}
                onChange={(event) =>
                  setContactDraft((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index
                        ? { ...item, phone: event.target.value }
                        : item
                    )
                  )
                }
              />
              <select
                className="select"
                value={contact.kind}
                aria-label={tr("联系人 {index} 类型", {
                  index: index + 1
                })}
                onChange={(event) =>
                  setContactDraft((current) =>
                    current.map((item, itemIndex) =>
                      itemIndex === index
                        ? {
                            ...item,
                            kind: event.target.value as EmergencyContact["kind"]
                          }
                        : item
                    )
                  )
                }
              >
                <option value="family">家属</option>
                <option value="caregiver">照护者</option>
                <option value="emergency">紧急联系人</option>
              </select>
              {contact.kind === "family" ? (
                <select
                  className="select"
                  value={contact.linkedAccountId || ""}
                  aria-label={tr(
                    "绑定家属账号 {index}",
                    { index: index + 1 }
                  )}
                  onChange={(event) =>
                    setContactDraft((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index
                          ? {
                              ...item,
                              linkedAccountId:
                                event.target.value ||
                                undefined
                            }
                          : item
                      )
                    )
                  }
                >
                  <option value="">
                    {tr("不绑定具体家属账号")}
                  </option>
                  {linkedFamilyAccounts.map((account) => (
                    <option
                      key={account.id}
                      value={
                        account.serverAccountId ||
                        account.id
                      }
                    >
                      {account.displayName || account.username}
                    </option>
                  ))}
                </select>
              ) : (
                <span aria-hidden="true" />
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label={tr("删除联系人 {name}", {
                  name: contact.name || index + 1
                })}
                onClick={() =>
                  setContactDraft((current) =>
                    current.filter((_, itemIndex) => itemIndex !== index)
                  )
                }
              >
                <Trash2 size={19} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            className="btn"
            type="button"
            onClick={() =>
              setContactDraft((current) => [
                ...current,
                {
                  id: `contact-${Date.now()}`,
                  name: "",
                  relation: "",
                  phone: "",
                  kind: "family"
                }
              ])
            }
          >
            <Plus size={18} aria-hidden="true" />
            添加联系人
          </button>
          <div className="header-actions">
            <button className="btn btn-primary" type="button" onClick={saveContacts}>
              <Save size={18} aria-hidden="true" />
              保存并同步
            </button>
            <button className="btn" type="button" onClick={() => setEditingContacts(false)}>
              取消
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="emergency-contact-list">
            {contacts.map((contact, index) => (
              <a className="emergency-contact-item" href={`tel:${contact.phone}`} key={contact.id}>
                <span>
                  <strong>
                    {displayContactName(index)}
                  </strong>
                  <small>
                    {tr(contact.relation)} ·{" "}
                    {tr(
                      contact.kind === "caregiver"
                        ? "照护者"
                        : contact.kind === "emergency"
                          ? "紧急联系人"
                          : "家属"
                    )}
                  </small>
                </span>
                <span>{contact.phone}</span>
                <Phone size={18} aria-hidden="true" />
              </a>
            ))}
          </div>
          <button className="btn" type="button" onClick={startEditingContacts}>
            编辑紧急联系人
          </button>
        </>
      )}
    </>
  );

  const elderEmergencyContactSummary = (
    <>
      <div
        id="emergency-contacts"
        className="section-heading"
      >
        <div>
          <h2>紧急联系人</h2>
          <p>需要修改时，请让家人在家属端操作。</p>
        </div>
        <Phone size={22} color="var(--primary)" aria-hidden="true" />
      </div>
      {contacts.length ? (
        <div className="emergency-contact-list">
          {contacts.map((contact, index) => (
            <a
              className="emergency-contact-item"
              href={`tel:${contact.phone}`}
              key={contact.id}
            >
              <span>
                <strong>{displayContactName(index)}</strong>
                <small>
                  {tr(contact.relation)} ·{" "}
                  {tr(
                    contact.kind === "caregiver"
                      ? "照护者"
                      : contact.kind === "emergency"
                        ? "紧急联系人"
                        : "家属"
                  )}
                </small>
              </span>
              <span>{contact.phone}</span>
              <Phone size={18} aria-hidden="true" />
            </a>
          ))}
        </div>
      ) : (
        <p className="field-hint">
          还没有紧急联系人，请让家人在家属端添加。
        </p>
      )}
    </>
  );

  const profileFeedbackBanner = profileFeedback ? (
    <div
      className={`notice profile-feedback ${
        profileFeedback.tone === "warning" ? "warm" : ""
      }`}
      role={
        profileFeedback.tone === "warning"
          ? "alert"
          : "status"
      }
      aria-live="polite"
      aria-atomic="true"
    >
      {profileFeedback.tone === "warning" ? (
        <X size={18} aria-hidden="true" />
      ) : (
        <Check size={18} aria-hidden="true" />
      )}
      <span>{profileFeedback.message}</span>
    </div>
  ) : null;

  if (role === "elder") {
    const assistantMemories = normalizeLongTermMemories(
      preferences.assistantMemories
    );
    const adherenceReport = buildAdherenceReport(
      medications,
      doseEvents,
      {
        days: 7,
        now: new Date(),
        timeZone: profile.timeZone
      }
    );
    const activeMedicationNames = medications
      .filter((medication) => medication.status === "active")
      .map((medication) => medication.name);
    return (
      <div className="page profile-page">
        {profileFeedbackBanner}
        <header className="page-header">
          <div>
            <p className="eyebrow">我的</p>
            <h1 className="page-title">
              {displayProfileName} · {tr("常用设置与健康记录")}
            </h1>
            <p className="page-description">
              {tr(
                "常用设置和各类健康记录都在这里；专属音色可以自己选择或录制。"
              )}
            </p>
          </div>
        </header>

        <div className="elder-settings-stack">
          <section className="card card-pad language-settings-card">
            <div className="section-heading">
              <div>
                <h2>{tr("界面语言")}</h2>
                <p>
                  {tr(
                    "界面语言会自动跟随手机或浏览器设置，不需要手动切换。"
                  )}
                </p>
              </div>
              <Languages
                size={24}
                color="var(--primary)"
                aria-hidden="true"
              />
            </div>
            <div className="notice">
              <Languages size={19} aria-hidden="true" />
              <div>
                <strong>
                  {tr("当前设备语言：{language}", {
                    language: deviceLanguageLabel(activeLocale)
                  })}
                </strong>
                <p>
                  {tr(
                    "对话语言会跟随每次输入的语言，回答和朗读同步切换。"
                  )}
                </p>
              </div>
            </div>
          </section>
          <section className="card card-pad dialect-settings-card">
            <div className="section-heading">
              <div>
                <h2>{tr("方言设置")}</h2>
                <p>
                  {tr(
                    "当前方言会用于中文语音输入、中文回答和朗读。"
                  )}
                </p>
              </div>
              <Languages
                size={24}
                color="var(--primary)"
                aria-hidden="true"
              />
            </div>
            <div
              className="dialect-current-summary"
              aria-live="polite"
            >
              <span className="dialect-current-icon">
                <Languages
                  size={21}
                  aria-hidden="true"
                />
              </span>
              <span>
                <small>{tr("当前方言")}</small>
                <strong>{currentDialectLabel}</strong>
              </span>
            </div>
            {dialectEditor}
          </section>
          <section className="card card-pad">
            <div className="elder-setting-row" style={{ padding: 0 }}>
              <span className="quick-action-icon">
                <Type size={25} aria-hidden="true" />
              </span>
              <span className="settings-copy">
                <strong>文字大小</strong>
                <span>选择后整个老人端页面会一起放大</span>
              </span>
            </div>
            <div className="font-scale-options" role="group" aria-label={tr("文字大小")}>
              {[
                ["standard", "标准"],
                ["large", "大字"],
                ["extra-large", "特大"]
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`btn ${preferences.fontScale === value ? "btn-primary" : ""}`}
                  aria-pressed={preferences.fontScale === value}
                  onClick={() =>
                    updatePreferences({
                      fontScale: value as "standard" | "large" | "extra-large"
                    })
                  }
                >
                  {tr(label)}
                </button>
              ))}
            </div>
          </section>

          <section className="card card-pad elder-setting-row">
            <span className="quick-action-icon">
              <Eye size={25} aria-hidden="true" />
            </span>
            <span className="settings-copy">
              <strong>高对比颜色</strong>
              <span>让文字更黑、边界更清楚</span>
            </span>
            <label className="switch">
              <span className="sr-only">大字和高对比</span>
              <input
                type="checkbox"
                checked={preferences.highContrast}
                onChange={(event) =>
                  updatePreferences({ highContrast: event.target.checked })
                }
              />
              <span aria-hidden="true" />
            </label>
          </section>

          <section className="card card-pad">
            <div className="elder-setting-row" style={{ padding: 0 }}>
              <span className="quick-action-icon">
                <Volume2 size={25} aria-hidden="true" />
              </span>
              <span className="settings-copy">
                <strong>语音朗读</strong>
                <span role="status" aria-live="polite">
                  {preferences.soundEnabled
                    ? tr("已开启，回答和提醒会读给您听")
                    : tr("已关闭，点击开关即可开启")}
                </span>
              </span>
              <label className="switch">
                <span className="sr-only">语音朗读</span>
                <input
                  type="checkbox"
                  checked={preferences.soundEnabled}
                  onChange={(event) =>
                    setVoiceReadingEnabled(event.target.checked)
                  }
                />
                <span aria-hidden="true" />
              </label>
              <button
                className="btn voice-stop-button"
                type="button"
                disabled={
                  !preferences.soundEnabled ||
                  (!speechLoading && speechPlayback === "idle")
                }
                onClick={() => {
                  voicePreviewVersionRef.current += 1;
                  setSpeechLoading(false);
                  stopSpeaking();
                  setSpeechPlayback("idle");
                }}
              >
                {tr("停止朗读")}
              </button>
            </div>
            {preferences.soundEnabled ? (
              <div className="voice-settings">
                <div
                  className="voice-mode-options"
                  role="group"
                  aria-label={tr("朗读音色")}
                >
                  {voiceOptions.map((option) => (
                    <button
                      type="button"
                      className={
                        preferences.voiceMode === option.value ? "active" : ""
                      }
                      aria-pressed={preferences.voiceMode === option.value}
                      key={option.value}
                      onClick={() => selectSystemVoice(option.value)}
                    >
                      {tr(option.label)}
                      {option.value === DEFAULT_VOICE_MODE
                        ? tr("（默认）")
                        : ""}
                    </button>
                  ))}
                </div>
                <button
                  className="btn voice-playback-button"
                  type="button"
                  onClick={() => void toggleSpeechPlayback()}
                >
                  {speechLoading || speechPlayback === "loading" ? (
                    <LoaderCircle size={18} className="spin" aria-hidden="true" />
                  ) : speechPlayback === "speaking" ? (
                    <Pause size={18} aria-hidden="true" />
                  ) : (
                    <Play size={18} aria-hidden="true" />
                  )}
                  {speechLoading || speechPlayback === "loading"
                    ? tr("正在准备试听")
                    : speechPlayback === "speaking"
                    ? tr("暂停朗读")
                    : speechPlayback === "paused"
                      ? tr("继续朗读")
                      : tr("试听当前音色")}
                </button>
                <VoiceCloneRecorder
                  simple
                  onCreated={addCustomVoice}
                  customVoices={
                    preferences.customVoices
                  }
                  selectedVoiceId={
                    preferences.customVoiceId
                  }
                  onSelect={(voiceId, voiceName) => {
                    stopSpeaking();
                    updatePreferences({
                      customVoiceId: voiceId,
                      customVoiceName: voiceName,
                      voiceMode: "custom"
                    });
                    setSpeechPlayback("idle");
                    void previewVoice(
                      "custom",
                      voiceId
                    );
                  }}
                  onRename={renameCustomVoice}
                  onDelete={deleteCustomVoice}
                />
              </div>
            ) : null}
          </section>

          <section className="card card-pad elder-setting-row">
            <span className="quick-action-icon">
              {preferences.remindersEnabled ? (
                <BellRing size={25} aria-hidden="true" />
              ) : (
                <BellOff size={25} aria-hidden="true" />
              )}
            </span>
            <span className="settings-copy">
              <strong>吃药提醒通知</strong>
              <span>
                {tr(
                  preferences.remindersEnabled ? "已经开启" : "已关闭"
                )}{" "}
                · {tr("时区")} {formatTimeZoneLabel(profile.timeZone)}
              </span>
            </span>
            <button
              className="btn"
              type="button"
              disabled={notificationState === "loading"}
              onClick={() => void toggleReminders()}
            >
              {notificationState === "loading"
                ? tr("正在处理")
                : preferences.remindersEnabled
                ? tr("关闭提醒")
                : tr("打开提醒")}
            </button>
          </section>

          <section className="card card-pad">
            <div className="elder-setting-row" style={{ padding: 0 }}>
              <span className="quick-action-icon">
                <UsersRound size={25} aria-hidden="true" />
              </span>
              <span className="settings-copy">
                <strong>家人可以看到用药摘要</strong>
                <span>只共享必要内容，不共享完整对话</span>
              </span>
              <label className="switch">
                <span className="sr-only">家人可以看到用药摘要</span>
                <input
                  type="checkbox"
                  checked={consent.shareMedicationSummary}
                  onChange={(event) =>
                    updateConsent({
                      shareMedicationSummary: event.target.checked
                    })
                  }
                />
                <span aria-hidden="true" />
              </label>
            </div>
            <details className="elder-more">
              <summary>更多共享设置</summary>
              {[
                ["shareMissedDose", "多次没有确认时告诉家人"],
                ["shareEmergency", "身体不舒服求助时告诉家人"],
                ["allowSosContact", "允许紧急求助联系紧急联系人"]
              ].map(([key, title]) => {
                const consentKey = key as keyof typeof consent;
                return (
                  <div className="settings-row" key={key}>
                    <div className="settings-copy">
                      <strong>{tr(title)}</strong>
                    </div>
                    <label className="switch">
                      <span className="sr-only">{tr(title)}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(consent[consentKey])}
                        onChange={(event) =>
                          updateConsent({
                            [consentKey]: event.target.checked
                          })
                        }
                      />
                      <span aria-hidden="true" />
                    </label>
                  </div>
                );
              })}
              <div className="notice warm" style={{ marginTop: "var(--space-compact)" }}>
                <ShieldCheck size={20} aria-hidden="true" />
                高风险用药提示必须保留给家人协助处理，不能悄悄关闭。
              </div>
            </details>
          </section>

          <details
            id="family-connection"
            className="card card-pad elder-detail-panel"
          >
            <summary>
              <KeyRound size={24} aria-hidden="true" />
              连接家人
              <span>{householdCode}</span>
            </summary>
            <p className="field-hint">
              把连接码告诉家人，让他们在自己的设备上打开家属端。
            </p>
            <button className="btn btn-primary" type="button" onClick={copyCode}>
              <Copy size={19} aria-hidden="true" />
              复制连接码
            </button>
            <hr style={{ margin: "18px 0", border: 0, borderTop: "1px solid var(--line)" }} />
            {elderEmergencyContactSummary}
          </details>

          <details
            id="health-profile"
            className="card card-pad elder-detail-panel"
          >
            <summary>
              <UserRound size={24} aria-hidden="true" />
              我的健康资料
              <span>{profile.age} 岁</span>
            </summary>
            {editingHealth ? (
              <div className="form-grid">
                <div className="notice full">
                  <ShieldCheck
                    size={20}
                    aria-hidden="true"
                  />
                  {tr(
                    "只填您知道的就可以，不知道的可以留空，不需要一次全部填完。"
                  )}
                </div>
                <label className="field">
                  <span className="field-label">称呼</span>
                  <input
                    className="input"
                    value={healthDraft.name}
                    onChange={(event) =>
                      setHealthDraft({ ...healthDraft, name: event.target.value })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field-label">年龄</span>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    max="120"
                    value={healthDraft.age}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        age: event.target.value
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field-label">性别</span>
                  <select
                    className="select"
                    value={healthDraft.sex}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        sex: event.target.value as ElderSex
                      })
                    }
                  >
                    <option value="unknown">未填写</option>
                    <option value="male">男</option>
                    <option value="female">女</option>
                  </select>
                </label>
                {showMoreHealth ? (
                  <>
                <label className="field">
                  <span className="field-label">身高（厘米）</span>
                  <input
                    className="input"
                    type="number"
                    min="50"
                    max="250"
                    value={healthDraft.heightCm}
                    placeholder="例如：158"
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        heightCm: event.target.value
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span className="field-label">体重（公斤）</span>
                  <input
                    className="input"
                    type="number"
                    min="15"
                    max="300"
                    value={healthDraft.weightKg}
                    placeholder="例如：62"
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        weightKg: event.target.value
                      })
                    }
                  />
                </label>
                  </>
                ) : null}
                <label className="field full">
                  <span className="field-label">疾病（顿号分隔）</span>
                  <input
                    className="input"
                    value={healthDraft.conditions}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        conditions: event.target.value
                      })
                    }
                  />
                </label>
                <label className="field full">
                  <span className="field-label">过敏史（顿号分隔）</span>
                  <input
                    className="input"
                    value={healthDraft.allergies}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        allergies: event.target.value
                      })
                    }
                  />
                </label>
                {showMoreHealth ? (
                  <>
                <label className="field">
                  <span className="field-label">肾功能</span>
                  <select
                    className="select"
                    value={healthDraft.kidneyFunction}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        kidneyFunction:
                          event.target.value as KidneyFunctionStatus
                      })
                    }
                  >
                    <option value="unknown">未填写</option>
                    <option value="normal">正常</option>
                    <option value="mild">轻度异常</option>
                    <option value="moderate">中度异常</option>
                    <option value="severe">重度异常</option>
                    <option value="dialysis">正在透析</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">肝功能</span>
                  <select
                    className="select"
                    value={healthDraft.liverFunction}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        liverFunction:
                          event.target.value as LiverFunctionStatus
                      })
                    }
                  >
                    <option value="unknown">未填写</option>
                    <option value="normal">正常</option>
                    <option value="impaired">存在异常</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">吞咽情况</span>
                  <select
                    className="select"
                    value={healthDraft.swallowingDifficulty}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        swallowingDifficulty: event.target.value
                      })
                    }
                  >
                    <option value="">未填写</option>
                    <option value="no">没有吞咽困难</option>
                    <option value="yes">存在吞咽困难或呛咳</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">饮酒情况</span>
                  <select
                    className="select"
                    value={healthDraft.alcoholUse}
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        alcoholUse: event.target.value as AlcoholUseStatus
                      })
                    }
                  >
                    <option value="unknown">未填写</option>
                    <option value="none">不饮酒</option>
                    <option value="occasional">偶尔饮酒</option>
                    <option value="regular">长期或经常饮酒</option>
                  </select>
                </label>
                  </>
                ) : null}
                <div className="field full">
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      setShowMoreHealth((current) => !current)
                    }
                  >
                    {showMoreHealth
                      ? tr("收起更多身体情况")
                      : tr("填写更多身体情况（可不填）")}
                  </button>
                </div>
                <div className="health-record-tools full">
                  <div>
                    <strong>拍病例识别</strong>
                    <span>
                      拍摄病历、出院小结或检查单，自动提取关键信息；结果会保存并在授权范围内同步给家属，需要您核对后保存。
                    </span>
                  </div>
                  <button
                    className="btn"
                    type="button"
                    disabled={medicalRecordBusy}
                    onClick={() => setMedicalRecordCameraOpen(true)}
                  >
                    {medicalRecordBusy ? (
                      <LoaderCircle
                        size={19}
                        className="spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Camera size={19} aria-hidden="true" />
                    )}
                    {medicalRecordBusy ? "正在识别病例" : "拍病例识别"}
                  </button>
                </div>
                {medicalRecordBusy ? (
                  <p className="field-hint full" role="status">
                    {tr(medicalRecordProgress || "正在识别病例文字")}
                  </p>
                ) : null}
                <label className="field full">
                  <span className="field-label">病例摘要（可编辑核对）</span>
                  <textarea
                    className="input health-record-textarea"
                    value={healthDraft.medicalRecordSummary}
                    maxLength={2000}
                    placeholder="可以拍摄病例自动识别，也可以在这里手动填写就诊记录、诊断摘要或检查结果。"
                    onChange={(event) =>
                      setHealthDraft({
                        ...healthDraft,
                        medicalRecordSummary: event.target.value
                      })
                    }
                  />
                </label>
                <div className="header-actions full">
                  <button className="btn btn-primary" type="button" onClick={saveHealthProfile}>
                    保存资料
                  </button>
                  <button className="btn" type="button" onClick={() => setEditingHealth(false)}>
                    取消
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="health-facts-grid">
                  <div>
                    <span>性别</span>
                    <strong>{sexLabels[profile.sex ?? "unknown"]}</strong>
                  </div>
                  <div>
                    <span>身高</span>
                    <strong>
                      {profile.heightCm ? `${profile.heightCm} cm` : "未填写"}
                    </strong>
                  </div>
                  <div>
                    <span>体重</span>
                    <strong>
                      {profile.weightKg ? `${profile.weightKg} kg` : "未填写"}
                    </strong>
                  </div>
                  <div>
                    <span>肾功能</span>
                    <strong>
                      {kidneyFunctionLabels[profile.kidneyFunction ?? "unknown"]}
                    </strong>
                  </div>
                  <div>
                    <span>肝功能</span>
                    <strong>
                      {liverFunctionLabels[profile.liverFunction ?? "unknown"]}
                    </strong>
                  </div>
                  <div>
                    <span>吞咽情况</span>
                    <strong>
                      {profile.swallowingDifficulty === undefined
                        ? "未填写"
                        : profile.swallowingDifficulty
                          ? "有吞咽困难"
                          : "无吞咽困难"}
                    </strong>
                  </div>
                  <div>
                    <span>饮酒情况</span>
                    <strong>
                      {alcoholUseLabels[profile.alcoholUse ?? "unknown"]}
                    </strong>
                  </div>
                </div>
                {profile.conditions.length || profile.allergies.length ? (
                  <div className="chip-row" style={{ marginTop: "var(--space-field)" }}>
                    {profile.conditions.map((condition, index) => (
                      <span className="chip" key={condition}>
                        {displayConditionValues[index]}
                      </span>
                    ))}
                    {profile.allergies.map((allergy, index) => (
                      <span className="chip risk-high" key={allergy}>
                        {tr("过敏：")}
                        {displayAllergyValues[index]}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="field-hint" style={{ marginTop: "var(--space-field)" }}>
                    暂未填写疾病或过敏史。
                  </p>
                )}
                {profile.medicalRecordSummary ? (
                  <div className="health-record-summary">
                    <strong>病例摘要</strong>
                    <p>{displayMedicalRecordSummary}</p>
                  </div>
                ) : null}
                <button
                  className="btn btn-primary"
                  type="button"
                  style={{ marginTop: "var(--space-field)" }}
                  onClick={openHealthEditor}
                >
                  编辑健康资料
                </button>
              </>
            )}
          </details>

          <details
            id="assistant-memory"
            className="card card-pad elder-detail-panel"
          >
            <summary>
              <Brain size={24} aria-hidden="true" />
              {tr("小智长期记忆")}
              <span>
                {tr("{count} 条", {
                  count: assistantMemories.length
                })}
              </span>
            </summary>
            <p className="field-hint">
              {tr(
                "这里只保存称呼、喜好、日常习惯和家人称呼，换对话或换设备后会继续参考。"
              )}
            </p>
            <form
              className="assistant-memory-add"
              onSubmit={(event) => {
                event.preventDefault();
                addAssistantMemory();
              }}
            >
              <label className="field">
                <span className="field-label">
                  {tr("添加一条记忆")}
                </span>
                <input
                  className="input"
                  value={memoryDraft}
                  maxLength={120}
                  placeholder={tr(
                    "例如：我喜欢早上散步"
                  )}
                  onChange={(event) =>
                    setMemoryDraft(event.target.value)
                  }
                />
              </label>
              <button
                className="btn btn-primary"
                type="submit"
                disabled={!memoryDraft.trim()}
              >
                {tr("添加记忆")}
              </button>
            </form>
            {assistantMemories.length ? (
              <div className="assistant-memory-list">
                {assistantMemories.map((item) => (
                  <article
                    className="assistant-memory-row"
                    key={item.id}
                  >
                    {editingMemoryId === item.id ? (
                      <>
                        <input
                          className="input"
                          value={editingMemoryText}
                          maxLength={120}
                          aria-label={tr("修改记忆内容")}
                          onChange={(event) =>
                            setEditingMemoryText(
                              event.target.value
                            )
                          }
                        />
                        <div className="assistant-memory-actions">
                          <button
                            className="btn btn-primary"
                            type="button"
                            onClick={saveAssistantMemoryEdit}
                          >
                            <Check
                              size={16}
                              aria-hidden="true"
                            />
                            {tr("保存")}
                          </button>
                          <button
                            className="btn"
                            type="button"
                            onClick={() => {
                              setEditingMemoryId("");
                              setEditingMemoryText("");
                            }}
                          >
                            <X
                              size={16}
                              aria-hidden="true"
                            />
                            {tr("取消")}
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span>{item.content}</span>
                        <div className="assistant-memory-actions">
                          <button
                            className="btn"
                            type="button"
                            aria-label={tr(
                              "修改记忆：{content}",
                              { content: item.content }
                            )}
                            onClick={() =>
                              beginAssistantMemoryEdit(item)
                            }
                          >
                            <Pencil
                              size={16}
                              aria-hidden="true"
                            />
                            {tr("修改")}
                          </button>
                          <button
                            className="btn"
                            type="button"
                            aria-label={tr(
                              "删除记忆：{content}",
                              { content: item.content }
                            )}
                            onClick={() =>
                              deleteAssistantMemory(item.id)
                            }
                          >
                            <Trash2
                              size={16}
                              aria-hidden="true"
                            />
                            {tr("删除")}
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="field-hint">
                {tr(
                  "还没有长期记忆。您可以直接告诉小智“请记住……”"
                )}
              </p>
            )}
            {assistantMemories.length ? (
              <button
                className="btn assistant-memory-clear"
                type="button"
                onClick={clearAssistantMemories}
              >
                <Trash2 size={17} aria-hidden="true" />
                {tr("清空全部")}
              </button>
            ) : null}
          </details>

          <div
            id="health-records"
            className="profile-health-records"
            aria-labelledby="profile-health-records-title"
          >
            <div className="section-heading">
              <div>
                <h2 id="profile-health-records-title">
                  {tr("我的健康记录")}
                </h2>
                <p>
                  {tr(
                    "这里集中显示服药、漏服、不适和用药变更记录。"
                  )}
                </p>
              </div>
              <History
                size={24}
                color="var(--primary)"
                aria-hidden="true"
              />
            </div>
            <div className="profile-records-stack">
              <MedicationAdherenceCard
                report={adherenceReport}
                timeZone={profile.timeZone}
                recordOnly
                onOpenMedication={(medicationId) =>
                  navigate(`/medications/${medicationId}`)
                }
              />
              <DiscomfortRecordCard
                elderName={displayProfileName}
                medicationNames={activeMedicationNames}
                showForm={false}
              />
              <MedicationChangeList />
            </div>
          </div>

        </div>
        <FeedbackForm />
        <CameraCaptureModal
          open={medicalRecordCameraOpen}
          onClose={() => setMedicalRecordCameraOpen(false)}
          onCapture={(imageDataUrl) => {
            void recognizeHealthRecord(imageDataUrl);
          }}
          eyebrow="拍病例识别"
          title="把病历、出院小结或检查单放在画面中间"
          subjectLabel="病例或检查单"
        />
      </div>
    );
  }

  return (
    <div className="page profile-page">
      {profileFeedbackBanner}
      <header className="page-header">
        <div>
          <p className="eyebrow">授权 · 家属权限</p>
          <h1 className="page-title">只查看被授权的摘要</h1>
          <p className="page-description">
            只显示老人授权摘要，不展示完整对话与隐私日志。
          </p>
        </div>
        <span className="chip">
          <ShieldCheck size={15} aria-hidden="true" />
          安全用药
        </span>
      </header>

      <LinkedAccountManager />

      <div className="settings-grid family-profile-settings-grid">
        <div className="profile-card-stack">
          <section className="card card-pad">
            <div className="section-heading">
              <div>
                <h2>家庭连接</h2>
                <p>两台设备输入同一个连接码即可同步摘要。</p>
              </div>
              <KeyRound size={23} color="var(--primary)" aria-hidden="true" />
            </div>
            <div className="family-code">
              <span style={{ flex: 1 }}>{householdCode}</span>
              <button className="icon-btn" type="button" aria-label="复制家庭连接码" onClick={copyCode}>
                <Copy size={19} />
              </button>
            </div>
            <p className="field-hint" style={{ marginTop: "var(--space-field)" }}>
              {tr(
                "家庭连接码只用于关联已授权的老人与家属。需要增加老人或家属账号时，请使用“家庭账号”管理；每位老人都有独立健康档案。"
              )}
            </p>
          </section>

          <section className="card card-pad">
            {emergencyContactEditor}
          </section>
        </div>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>老人档案</h2>
              <p>这些信息参与风险核查。</p>
            </div>
            <UserRound size={23} color="var(--primary)" aria-hidden="true" />
          </div>
          <div className="form-grid">
            <label className="field">
              <span className="field-label">称呼</span>
              <input
                className="input"
                value={displayProfileName}
                disabled={role === "family"}
                onChange={(event) => updateProfile({ name: event.target.value })}
              />
            </label>
            <label className="field">
              <span className="field-label">年龄</span>
              <input
                className="input"
                type="number"
                value={profile.age}
                disabled={role === "family"}
                onChange={(event) => updateProfile({ age: Number(event.target.value) })}
              />
            </label>
            <label className="field full">
              <span className="field-label">疾病（用顿号分隔）</span>
              <input
                className="input"
                value={displayConditionValues.join(listSeparator())}
                disabled={role === "family"}
                onChange={(event) =>
                  updateProfile({
                    conditions: splitHealthTerms(
                      event.target.value
                    ).map(canonicalizeHealthTerm)
                  })
                }
              />
            </label>
            <label className="field full">
              <span className="field-label">过敏史（用顿号分隔）</span>
              <input
                className="input"
                value={displayAllergyValues.join(listSeparator())}
                disabled={role === "family"}
                onChange={(event) =>
                  updateProfile({
                    allergies: splitHealthTerms(
                      event.target.value
                    ).map(canonicalizeHealthTerm)
                  })
                }
              />
            </label>
          </div>
        </section>
      </div>

      <div className="settings-grid profile-shared-settings-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>共享范围</h2>
              <p>只共享必要摘要，关闭后家属看不到新内容。</p>
            </div>
            <LockKeyhole size={23} color="var(--primary)" aria-hidden="true" />
          </div>
          {[
            ["shareMedicationSummary", "当前用药摘要", "药名、用法、疾病和过敏史"],
            ["shareMissedDose", "多次未确认", "需要家人协助查看时"],
            ["shareHighRisk", "高危核查结果", "必须保留，不得静默关闭"],
            ["shareEmergency", "主动求助", "紧急求助时发送必要急救信息"],
            ["allowSosContact", "联系紧急联系人", "允许紧急求助联系预设对象"]
          ].map(([key, title, hint]) => {
            const consentKey = key as keyof typeof consent;
            return (
              <div className="settings-row" key={key}>
                <div className="settings-copy">
                  <strong>{tr(title)}</strong>
                  <span>{tr(hint)}</span>
                </div>
                <label className="switch">
                  <span className="sr-only">{tr(title)}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(consent[consentKey])}
                    disabled={role === "family" || key === "shareHighRisk"}
                    onChange={(event) =>
                      updateConsent({ [consentKey]: event.target.checked })
                    }
                  />
                  <span aria-hidden="true" />
                </label>
              </div>
            );
          })}
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>适老化和提醒</h2>
              <p>设备能力不同，不能使用的功能会自动降级。</p>
            </div>
            <Eye size={23} color="var(--primary)" aria-hidden="true" />
          </div>
          <div className="settings-row">
            <div className="settings-copy">
              <strong>高对比模式</strong>
              <span>增强文字和边界对比</span>
            </div>
            <label className="switch">
              <span className="sr-only">高对比模式</span>
              <input
                type="checkbox"
                checked={preferences.highContrast}
                onChange={(event) => updatePreferences({ highContrast: event.target.checked })}
              />
              <span aria-hidden="true" />
            </label>
          </div>
          <div className="settings-row">
            <div className="settings-copy">
              <strong>语音朗读</strong>
              <span role="status" aria-live="polite">
                {preferences.soundEnabled
                  ? tr("已开启，回答和提醒会读给您听")
                  : tr("已关闭，点击开关即可开启")}
              </span>
            </div>
            <label className="switch">
              <span className="sr-only">语音朗读</span>
              <input
                type="checkbox"
                checked={preferences.soundEnabled}
                onChange={(event) =>
                  setVoiceReadingEnabled(event.target.checked)
                }
              />
              <span aria-hidden="true" />
            </label>
            <button
              className="btn voice-stop-button"
              type="button"
              disabled={
                !preferences.soundEnabled ||
                (!speechLoading && speechPlayback === "idle")
              }
              onClick={() => {
                voicePreviewVersionRef.current += 1;
                setSpeechLoading(false);
                stopSpeaking();
                setSpeechPlayback("idle");
              }}
            >
              {tr("停止朗读")}
            </button>
          </div>
          {preferences.soundEnabled ? (
            <div className="voice-settings family-voice-settings">
              <div
                className="voice-mode-options"
                role="group"
                aria-label={tr("朗读音色")}
              >
                {voiceOptions.map((option) => (
                  <button
                    type="button"
                    className={
                      preferences.voiceMode === option.value ? "active" : ""
                    }
                    aria-pressed={preferences.voiceMode === option.value}
                    key={option.value}
                    onClick={() => selectSystemVoice(option.value)}
                  >
                    {tr(option.label)}
                    {option.value === DEFAULT_VOICE_MODE
                      ? tr("（默认）")
                      : ""}
                  </button>
                ))}
              </div>
              <button
                className="btn voice-playback-button"
                type="button"
                onClick={() => void toggleSpeechPlayback()}
              >
                {speechLoading || speechPlayback === "loading" ? (
                  <LoaderCircle size={18} className="spin" aria-hidden="true" />
                ) : speechPlayback === "speaking" ? (
                  <Pause size={18} aria-hidden="true" />
                ) : (
                  <Play size={18} aria-hidden="true" />
                )}
                {speechLoading || speechPlayback === "loading"
                  ? tr("正在准备试听")
                  : speechPlayback === "speaking"
                  ? tr("暂停朗读")
                  : speechPlayback === "paused"
                    ? tr("继续朗读")
                    : tr("试听当前音色")}
              </button>
              <VoiceCloneRecorder
                onCreated={addCustomVoice}
                customVoices={preferences.customVoices}
                selectedVoiceId={preferences.customVoiceId}
                onSelect={(voiceId, voiceName) => {
                  stopSpeaking();
                  updatePreferences({
                    customVoiceId: voiceId,
                    customVoiceName: voiceName,
                    voiceMode: "custom"
                  });
                  setSpeechPlayback("idle");
                  void previewVoice("custom", voiceId);
                }}
                onRename={renameCustomVoice}
                onDelete={deleteCustomVoice}
              />
            </div>
          ) : null}
          {dialectSettingsPanel}
          <div className="settings-row">
            <div className="settings-copy">
              <strong>系统通知</strong>
              <span>
                关闭页面后接收提醒所需 · 老人时区{" "}
                {formatTimeZoneLabel(profile.timeZone)}
              </span>
            </div>
            <button
              className="btn"
              type="button"
              disabled={notificationState === "loading"}
              onClick={() => void toggleSystemNotifications()}
            >
              {preferences.notificationsEnabled ||
              notificationState === "granted" ? (
                <BellOff size={18} aria-hidden="true" />
              ) : (
                <BellRing size={18} aria-hidden="true" />
              )}
              {notificationState === "loading"
                ? tr("正在处理")
                : preferences.notificationsEnabled ||
                  notificationState === "granted"
                ? tr("取消订阅")
                : tr("开启通知")}
            </button>
          </div>
        </section>
      </div>

      <section className="card card-pad profile-data-management">
        <div className="section-heading">
          <div>
            <h2>数据管理</h2>
            <p>
              {tr("导出档案、注销账号或退出当前登录。")}
            </p>
          </div>
          <ShieldCheck size={23} color="var(--primary)" aria-hidden="true" />
        </div>
        <div className="header-actions profile-data-actions">
          <button className="btn" type="button" onClick={downloadData}>
            <Download size={19} aria-hidden="true" />
            导出档案
          </button>
          <button
            className="btn btn-danger"
            type="button"
            onClick={() => {
              setCancelPassword("");
              setCancelError("");
              setCancelAccountOpen(true);
            }}
          >
            <Trash2 size={19} aria-hidden="true" />
            注销账号
          </button>
          <button className="btn" type="button" onClick={logout}>
            <LogOut size={19} aria-hidden="true" />
            退出当前账号
          </button>
        </div>
      </section>

      <details className="card card-pad">
        <summary style={{ cursor: "pointer", fontWeight: 750 }}>
          {tr("查看最近 {count} 条审计记录", {
            count: Math.min(auditEvents.length, 10)
          })}
        </summary>
        <div style={{ display: "grid", gap: "var(--space-compact)", marginTop: "var(--space-field)" }}>
          {auditEvents.slice(0, 10).map((event, index) => (
            <div className="settings-row" key={event.id}>
              <div className="settings-copy">
                <strong>
                  {localizedAuditSummaries.values[index] ||
                    translateDynamicText(event.summary)}
                </strong>
                <span>{new Date(event.createdAt).toLocaleString(getAppLocale())}</span>
              </div>
              <Check size={17} color="var(--primary)" aria-hidden="true" />
            </div>
          ))}
        </div>
      </details>

      {cancelAccountOpen ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setCancelAccountOpen(false)}
        >
          <section
            ref={cancelDialogRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-account-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="cancel-account-title">注销家属账号</h2>
            <p>
              注销后只删除当前家属账号和家庭访问权限。老人账号、健康资料、用药记录和其他账号都会保留。
            </p>
            <label className="field" style={{ marginTop: "var(--space-section)" }}>
              <span className="field-label">输入当前账号密码确认</span>
              <input
                className="input"
                type="password"
                value={cancelPassword}
                onChange={(event) => setCancelPassword(event.target.value)}
                autoComplete="current-password"
              />
            </label>
            {cancelError ? (
              <p className="auth-error" role="alert">
                {tr(cancelError)}
              </p>
            ) : null}
            <div className="modal-actions">
              <button
                className="btn btn-danger"
                type="button"
                disabled={cancelBusy}
                onClick={() => void cancelAccount()}
              >
                <Trash2 size={18} aria-hidden="true" />
                {cancelBusy ? "正在注销" : "确认注销家属账号"}
              </button>
              <button
                className="btn"
                type="button"
                onClick={() => setCancelAccountOpen(false)}
              >
                取消
              </button>
            </div>
          </section>
        </div>
      ) : null}

      <FeedbackForm />
    </div>
  );
}
