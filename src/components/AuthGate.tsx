import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  HeartHandshake,
  LoaderCircle,
  Mic,
  MicOff,
  Pill,
  Settings2,
  ShieldCheck,
  UserRound,
  UsersRound,
  Volume2,
  X
} from "lucide-react";
import {
  FormEvent,
  useEffect,
  useRef,
  useState
} from "react";
import { subscribeToPush } from "../lib/cloud";
import { useAppStore } from "../store/useAppStore";
import { tr } from "../lib/i18n";
import {
  getSpeechStatus,
  speakText,
  stopSpeaking,
  type SpeechScenarioOptions
} from "../lib/speech";
import { parseConfirmationReply } from "../lib/highRiskCommands";
import {
  extractLoginAssistantName,
  isAccountSubmitAction,
  maskLoginUsername,
  parseLoginAssistantCommand,
  parseLoginNameConfirmation,
  type LoginAssistantAction
} from "../lib/loginVoiceCommands";
import { useQwenSpeechRecognition } from "../lib/qwenSpeech";
import { useWakeWord } from "../lib/useWakeWord";
import { useWakeWordPreference } from "../lib/wakeWordPreference";
import { setApiSessionToken } from "../lib/apiSession";
import { useDialogFocus } from "../lib/useDialogFocus";
import { toChineseErrorMessage } from "../lib/userMessage";
import type { UserRole } from "../types";

const LOGIN_SPEECH_OPTIONS: SpeechScenarioOptions = {
  allowBrowserFallback: true,
  resolveBrowserFallbackOnStart: true,
  preferSharedAudioContext: true
};

export function AuthGate() {
  const loginAccount = useAppStore((state) => state.loginAccount);
  const registerAccount = useAppStore((state) => state.registerAccount);
  const prepareAssistantLogin = useAppStore(
    (state) => state.prepareAssistantLogin
  );
  const completeAssistantLogin = useAppStore(
    (state) => state.completeAssistantLogin
  );
  const resetAccountPassword = useAppStore(
    (state) => state.resetAccountPassword
  );
  const [mode, setMode] = useState<"login" | "register">("login");
  const [role, setRole] = useState<UserRole>("elder");
  const [identityChosen, setIdentityChosen] =
    useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [familyCodeInput, setFamilyCodeInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loginAssistantOpen, setLoginAssistantOpen] = useState(false);
  const loginDialogRef = useDialogFocus<HTMLElement>(
    loginAssistantOpen,
    closeLoginAssistant
  );
  const [
    wakePreferenceEnabled,
    setWakePreferenceEnabled
  ] = useWakeWordPreference();
  const [wakeSuppressed, setWakeSuppressed] =
    useState(false);
  const [assistantMessage, setAssistantMessage] = useState("");
  const [assistantPending, setAssistantPending] = useState<{
    action: LoginAssistantAction;
    phase:
      | "name-input"
      | "name-confirm"
      | "confirm"
      | "final-confirm";
    identityName?: string;
  } | null>(null);
  const [confirmedLoginName, setConfirmedLoginName] = useState("");
  const [assistantAccountGate, setAssistantAccountGate] = useState<
    "ask-account" | "choose-role" | "choose-login-role" | null
  >(null);
  const [assistantCredentialMode, setAssistantCredentialMode] =
    useState<"login" | "register" | "reset" | null>(null);
  const [assistantAutoLoginPreview, setAssistantAutoLoginPreview] =
    useState<{
      displayName: string;
      username: string;
      passwordMasked: string;
      phase: "matching" | "filled" | "logging-in";
    } | null>(null);
  const [assistantNameInput, setAssistantNameInput] = useState("");
  const [assistantListeningEnabled, setAssistantListeningEnabled] =
    useState(true);
  const [assistantSpeaking, setAssistantSpeaking] = useState(false);
  const [assistantSpeechNotice, setAssistantSpeechNotice] =
    useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const assistantOpenRef = useRef(false);
  const assistantListeningEnabledRef = useRef(true);
  const listeningAfterSpeechRef = useRef(false);
  const discardSpeechResultRef = useRef(false);
  const assistantEntryActionRef = useRef<LoginAssistantAction | null>(
    null
  );
  const pendingResetAfterRoleRef = useRef(false);
  const assistantListenTimerRef = useRef(0);
  const wakeEntryPromptRef = useRef(false);
  const displayNameInputRef = useRef<HTMLInputElement>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const familyCodeInputRef = useRef<HTMLInputElement>(null);

  function resetLoginAssistantFlow() {
    setAssistantPending(null);
    setAssistantAccountGate(null);
    setAssistantCredentialMode(null);
    setAssistantAutoLoginPreview(null);
    setConfirmedLoginName("");
    setAssistantNameInput("");
    setAssistantBusy(false);
    setAssistantSpeechNotice("");
    pendingResetAfterRoleRef.current = false;
  }

  const wake = useWakeWord({
    enabled:
      wakePreferenceEnabled &&
      !wakeSuppressed &&
      !loginAssistantOpen,
    preservePlaybackContext: true,
    onWake: () => {
      setWakeSuppressed(true);
      setLoginAssistantOpen(true);
    }
  });

  useEffect(() => {
    setApiSessionToken();
  }, []);

  const speech = useQwenSpeechRecognition(
    (transcript, metadata) => {
      if (!assistantOpenRef.current) return;
      if (discardSpeechResultRef.current) {
        discardSpeechResultRef.current = false;
        return;
      }
      if (!assistantListeningEnabledRef.current) return;
      if (metadata?.emptyAudio || !transcript.trim()) {
        announceLoginAssistant(
          tr(
            "没有听清。请再说一次要操作的登录功能，或者在小智表单中填写资料。"
          )
        );
        return;
      }
      handleLoginAssistantUtterance(transcript.trim());
    },
    {
      silenceStopMs: 2500,
      maxDurationMs: 25000
    }
  );

  useEffect(() => {
    assistantOpenRef.current = loginAssistantOpen;
    if (!loginAssistantOpen) return;
    resetLoginAssistantFlow();
    assistantListeningEnabledRef.current = true;
    setAssistantListeningEnabled(true);
    discardSpeechResultRef.current = false;
    setAssistantMessage("");
    setPassword("");
    setConfirmPassword("");
    setAssistantSpeaking(false);
    const entryAction = assistantEntryActionRef.current;
    assistantEntryActionRef.current = null;
    if (entryAction) {
      requestLoginAssistantConfirmation(entryAction);
      return;
    }
    announceLoginAssistant(
      tr(
        "我在。请先选择老人、家属或后台管理员身份；家庭账号确认姓名或称呼后会从后台实时匹配，后台管理员需要单独输入账号和密码。密码默认隐藏，回答会自动朗读。"
      )
    );
  }, [loginAssistantOpen]);

  useEffect(() => {
    const update = () => {
      const status = getSpeechStatus();
      if (assistantOpenRef.current) {
        setAssistantSpeaking(
          status === "speaking" || status === "loading"
        );
      }
      if (
        status === "idle" &&
        assistantOpenRef.current &&
        assistantListeningEnabledRef.current &&
        listeningAfterSpeechRef.current
      ) {
        listeningAfterSpeechRef.current = false;
        scheduleLoginAssistantListen(180);
      }
    };
    window.addEventListener("speech-state-change", update);
    return () =>
      window.removeEventListener("speech-state-change", update);
  }, []);

  useEffect(() => {
    if (wakeEntryPromptRef.current) return;
    wakeEntryPromptRef.current = true;
    if (!wake.supported || !wakePreferenceEnabled) return;
    try {
      if (
        window.sessionStorage.getItem(
          "zhiyao-login-wake-prompt-played"
        ) === "1"
      ) {
        return;
      }
    } catch {
      // Session storage is optional.
    }
    const state = useAppStore.getState();
    if (
      !state.profile.voiceEnabled ||
      !state.preferences.soundEnabled
    ) {
      return;
    }
    void speakText(
      tr(
        "语音唤醒小智已开启。说“小智小智”即可唤醒，不需要时可以点击关闭。"
      ),
      true,
      state.preferences.voiceMode,
      state.preferences.customVoiceId,
      LOGIN_SPEECH_OPTIONS
    )
      .then((started) => {
        if (!started) return;
        try {
          window.sessionStorage.setItem(
            "zhiyao-login-wake-prompt-played",
            "1"
          );
        } catch {
          // Ignore storage restrictions.
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(assistantListenTimerRef.current);
      assistantOpenRef.current = false;
      assistantListeningEnabledRef.current = false;
      listeningAfterSpeechRef.current = false;
      discardSpeechResultRef.current = false;
      assistantEntryActionRef.current = null;
      stopSpeaking();
    },
    []
  );

  async function performSubmit(
    source: "form" | "voice"
  ): Promise<{ ok: boolean; error?: string }> {
    setError("");
    if (mode === "register" && password !== confirmPassword) {
      const message = tr("两次输入的密码不一致");
      setError(message);
      return { ok: false, error: message };
    }
    setBusy(true);
    try {
      const result =
        mode === "login"
          ? await loginAccount(username, password, role)
          : await registerAccount({
              username,
              password,
              displayName,
              role,
              familyCode: familyCodeInput
            });
      if (!result.ok) {
        const message = toChineseErrorMessage(
          result.error,
          "操作没有完成，请重试"
        );
        setError(message);
        return { ok: false, error: message };
      }
      if (role === "elder") {
        setWakeSuppressed(false);
        setWakePreferenceEnabled(true);
      }
      if (
        source === "form" &&
        role !== "admin" &&
        typeof Notification !== "undefined" &&
        Notification.permission === "default"
      ) {
        try {
          const permission = await Notification.requestPermission();
          if (permission === "granted") {
            const state = useAppStore.getState();
            const currentAccount = state.accounts.find(
              (account) =>
                account.id === state.sessionAccountId
            );
            const enabled = await subscribeToPush(
              state.familyCode,
              role,
              currentAccount?.sessionToken
            );
            state.updatePreferences({
              notificationsEnabled: enabled
            });
          }
        } catch {
          // 通知授权或安全上下文受限时不影响已经完成的登录。
        }
      }
      return { ok: true };
    } catch (submitError) {
      const message = toChineseErrorMessage(
        submitError,
        mode === "login"
          ? "登录没有完成，请检查网络后重试。"
          : "注册没有完成，请检查网络后重试。"
      );
      setError(message);
      return { ok: false, error: message };
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    await performSubmit("form");
  }

  function scheduleLoginAssistantListen(delay = 160) {
    window.clearTimeout(assistantListenTimerRef.current);
    assistantListenTimerRef.current = window.setTimeout(() => {
      if (
        !assistantOpenRef.current ||
        !assistantListeningEnabledRef.current
      ) {
        return;
      }
      if (!speech.supported) {
        setAssistantMessage(
          tr(
            "当前浏览器不支持语音识别，请直接在小智表单或页面按钮中完成操作。"
          )
        );
        return;
      }
      stopSpeaking();
      speech.clearError();
      void speech.start();
    }, delay);
  }

  function stopSpeechCaptureForAction() {
    listeningAfterSpeechRef.current = false;
    window.clearTimeout(assistantListenTimerRef.current);
    if (speech.listening || speech.processing) {
      discardSpeechResultRef.current = true;
    }
    speech.stop();
  }

  function announceLoginAssistant(
    message: string,
    listenAfter = true
  ): Promise<boolean> {
    setAssistantMessage(message);
    setAssistantSpeechNotice("");
    listeningAfterSpeechRef.current =
      listenAfter && assistantListeningEnabledRef.current;
    if (speech.listening) {
      discardSpeechResultRef.current = true;
      speech.stop();
    }
    const preferences = useAppStore.getState().preferences;
    return speakText(
      message,
      true,
      preferences.voiceMode,
      preferences.customVoiceId,
      LOGIN_SPEECH_OPTIONS
    ).then((started) => {
      setAssistantSpeaking(started);
      if (!started) {
        setAssistantSpeechNotice(
          tr("自动朗读未开始，请点击“朗读回答”。")
        );
      }
      if (!started && listeningAfterSpeechRef.current) {
        listeningAfterSpeechRef.current = false;
        scheduleLoginAssistantListen(220);
      }
      return started;
    });
  }

  async function waitForAssistantSpeechToFinish(
    maxWaitMs = 8000
  ) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < maxWaitMs) {
      if (getSpeechStatus() === "idle") return;
      await new Promise((resolve) =>
        window.setTimeout(resolve, 100)
      );
    }
  }

  function stopAssistantListening() {
    assistantListeningEnabledRef.current = false;
    listeningAfterSpeechRef.current = false;
    window.clearTimeout(assistantListenTimerRef.current);
    setAssistantListeningEnabled(false);
    if (speech.listening || speech.processing) {
      discardSpeechResultRef.current = true;
    }
    speech.stop();
  }

  function resumeAssistantListening() {
    assistantListeningEnabledRef.current = true;
    setAssistantListeningEnabled(true);
    stopSpeaking();
    scheduleLoginAssistantListen(80);
  }

  function replayAssistantMessage() {
    if (!assistantMessage.trim()) return;
    const preferences = useAppStore.getState().preferences;
    setAssistantSpeechNotice("");
    listeningAfterSpeechRef.current =
      assistantListeningEnabledRef.current;
    if (speech.listening) {
      discardSpeechResultRef.current = true;
      speech.stop();
    }
    void speakText(
      assistantMessage,
      true,
      preferences.voiceMode,
      preferences.customVoiceId,
      LOGIN_SPEECH_OPTIONS
    ).then((started) => {
      setAssistantSpeaking(started);
      if (!started) {
        setAssistantSpeechNotice(
          tr("未能开始朗读，请检查音量或稍后重试。")
        );
        if (listeningAfterSpeechRef.current) {
          listeningAfterSpeechRef.current = false;
          scheduleLoginAssistantListen(220);
        }
      }
    });
  }

  function loginAssistantActionLabel(
    action: LoginAssistantAction
  ): string {
    if (action.type === "switch-mode") {
      return tr(
        action.mode === "login"
          ? "切换到登录页面"
          : "切换到注册页面"
      );
    }
    if (action.type === "select-role") {
      const roleLabel =
        action.role === "elder"
          ? tr("老人")
          : action.role === "family"
            ? tr("家属")
            : tr("后台管理员");
      return action.switchToRegister
        ? tr("切换到注册页面并选择{role}身份", {
            role: roleLabel
          })
        : tr("选择{role}身份", { role: roleLabel });
    }
    if (action.type === "focus-field") {
      if (action.field === "password") {
        return tr(
          "定位到密码输入框。语音只负责定位，不会接收或朗读密码"
        );
      }
      if (action.field === "username") {
        return tr(
          "定位到账号输入框。可输入账号，也可说出“账号是……”"
        );
      }
      if (action.field === "displayName") {
        return tr("定位到称呼输入框");
      }
      return tr("定位到家庭连接码输入框");
    }
    if (action.type === "clear-fields") {
      return tr("清空当前登录或注册表单");
    }
    if (action.type === "reset-password") {
      return username.trim()
        ? tr(
            "重置账号 {account} 的密码。新密码默认隐藏，不会朗读",
            {
              account: maskLoginUsername(
                username
              )
            }
          )
        : tr(
            "重置密码。新密码默认隐藏，不会朗读"
          );
    }
    if (action.type === "submit-login") {
      return tr(
        "提交账号 {account} 的登录申请。密码已填写，不会显示或朗读",
        { account: maskLoginUsername(username) }
      );
    }
    if (action.type === "submit-register") {
      const roleLabel =
        role === "elder"
          ? tr("老人")
          : role === "family"
            ? tr("家属")
            : tr("后台管理员");
      return tr(
        "提交{role}注册申请：账号 {account}。密码已填写，不会显示或朗读",
        {
          role: roleLabel,
          account: maskLoginUsername(username)
        }
      );
    }
    return "";
  }

  function showLoginActionConfirmation(
    action: LoginAssistantAction,
    identityName: string
  ) {
    if (action.type === "submit-login") {
      setAssistantPending(null);
      setMode("login");
      setAssistantCredentialMode(null);
      void performAssistantAutoLogin(identityName);
      return;
    }
    if (action.type === "reset-password") {
      setAssistantPending(null);
      setMode("login");
      setDisplayName(identityName);
      setAssistantCredentialMode("reset");
      announceLoginAssistant(
        tr(
          "特殊信息已确认：{name}。请在密码重置助手中填写账号和新密码；新密码默认隐藏，不会朗读。",
          { name: identityName }
        )
      );
      return;
    }
    setAssistantPending({
      action,
      phase: "confirm",
      identityName
    });
    if (action.type === "submit-register") {
      announceLoginAssistant(
        tr(
          "确认操作人：{name}。即将提交注册：账号 {account}，密码已填写且不会显示或朗读。请核对后说“确认”，或点击确认按钮。",
          {
            name: identityName,
            account: maskLoginUsername(username),
          }
        )
      );
      return;
    }
    announceLoginAssistant(
      tr(
        "操作人已确认：{name}。请特殊信息确认：{action}。确认后才会执行，不想操作请说“取消”。",
        {
          name: identityName,
          action: loginAssistantActionLabel(action)
        }
      )
    );
  }

  async function performAssistantAutoLogin(
    identityName: string,
    openingMessage?: string
  ) {
    setAssistantPending(null);
    setAssistantCredentialMode(null);
    if (identityChosen && role === "admin") {
      setAssistantAutoLoginPreview(null);
      setAssistantCredentialMode("login");
      setMode("login");
      announceLoginAssistant(
        tr(
          "后台管理员需要单独输入管理员账号和密码登录，不能按姓名自动填入或登录。"
        )
      );
      return;
    }
    setAssistantBusy(true);
    setAssistantAutoLoginPreview({
      displayName: identityName,
      username: "",
      passwordMasked: "",
      phase: "matching"
    });
    const openingStarted = await announceLoginAssistant(
      openingMessage ||
        tr(
          "特殊信息已确认：{name}。正在从后台实时匹配对应账号，请稍等。",
          { name: identityName }
        ),
      false
    );
    const prepared = await prepareAssistantLogin({
      displayName: identityName,
      ...(identityChosen ? { role } : {})
    });
    if (
      !prepared.ok ||
      !prepared.ticket ||
      !prepared.account
    ) {
      setAssistantBusy(false);
      setAssistantAutoLoginPreview(null);
      setAssistantCredentialMode("login");
      if (openingStarted) {
        await waitForAssistantSpeechToFinish();
      }
      announceLoginAssistant(
        toChineseErrorMessage(
          prepared.error,
          "后台没有找到对应账号。请核对姓名或称呼，也可以使用“忘记密码”重置密码。"
        )
      );
      return;
    }
    setDisplayName(identityName);
    setUsername(prepared.account.username);
    setAssistantAutoLoginPreview({
      displayName: identityName,
      username: prepared.account.username,
      passwordMasked:
        prepared.passwordMasked || "••••••••",
      phase: "filled"
    });
    if (openingStarted) {
      await waitForAssistantSpeechToFinish();
    }
    const matchedStarted = await announceLoginAssistant(
      tr(
        "后台已实时匹配到账号 {account}。账号和密码已自动填入，正在为您登录。",
        {
          account: maskLoginUsername(
            prepared.account.username
          )
        }
      ),
      false
    );
    await Promise.all([
      new Promise((resolve) =>
        window.setTimeout(resolve, 650)
      ),
      matchedStarted
        ? waitForAssistantSpeechToFinish()
        : Promise.resolve()
    ]);
    setAssistantAutoLoginPreview((current) =>
      current ? { ...current, phase: "logging-in" } : current
    );
    const completed = await completeAssistantLogin(
      prepared.ticket
    );
    if (!completed.ok) {
      setAssistantBusy(false);
      setAssistantAutoLoginPreview(null);
      setAssistantCredentialMode("login");
      announceLoginAssistant(
        toChineseErrorMessage(
          completed.error,
          "自动登录没有完成，请重新确认特殊信息。"
        )
      );
      return;
    }
    if (role === "elder") {
      setWakeSuppressed(false);
      setWakePreferenceEnabled(true);
    }
  }

  function beginLoginIdentityVerification(
    action: LoginAssistantAction
  ) {
    if (confirmedLoginName) {
      showLoginActionConfirmation(action, confirmedLoginName);
      return;
    }
    setAssistantPending({
      action,
      phase: "name-input"
    });
    announceLoginAssistant(
      tr(
        "在执行“{action}”前，请先告诉我您的姓名或称呼，用于确认是您本人操作。例如可以说“我叫王阿姨”。",
        { action: loginAssistantActionLabel(action) }
      )
    );
  }

  function beginExistingAccountLogin() {
    setAssistantAccountGate(null);
    setAssistantPending(null);
    setAssistantCredentialMode(null);
    setConfirmedLoginName("");
    setPassword("");
    setConfirmPassword("");
    setMode("login");
    if (!identityChosen) {
      setAssistantAccountGate("choose-login-role");
      announceLoginAssistant(
        tr(
          "登录前请先选择身份：老人、家属，还是后台管理员？"
        )
      );
      return;
    }
    beginLoginIdentityVerification({
      type: "submit-login"
    });
  }

  function beginNewAccountRegistration() {
    setAssistantPending(null);
    setAssistantCredentialMode(null);
    setConfirmedLoginName("");
    setDisplayName("");
    setPassword("");
    setConfirmPassword("");
    setMode("register");
    setAssistantAccountGate("choose-role");
    announceLoginAssistant(
      tr(
        "没有账号的话，我来帮您注册。您要注册老人、家属还是后台管理员？"
      )
    );
  }

  function selectRegistrationRole(selectedRole: UserRole) {
    setAssistantAccountGate(null);
    setAssistantPending(null);
    setRole(selectedRole);
    setIdentityChosen(true);
    setMode("register");
    beginLoginIdentityVerification({
      type: "select-role",
      role: selectedRole,
      switchToRegister: true
    });
  }

  function selectLoginRole(selectedRole: UserRole) {
    setAssistantPending(null);
    setAssistantAccountGate(null);
    setRole(selectedRole);
    setIdentityChosen(true);
    setMode("login");
    setAssistantCredentialMode(null);
    setPassword("");
    setConfirmPassword("");
    if (pendingResetAfterRoleRef.current) {
      pendingResetAfterRoleRef.current = false;
      openPasswordResetForm();
      return;
    }
    if (selectedRole === "admin") {
      announceLoginAssistant(
        tr(
          "已进入后台管理员登录。后台账号需要单独输入账号和密码，小智不会按姓名自动匹配或填入。"
        )
      );
      return;
    }
    setAssistantAccountGate("ask-account");
    announceLoginAssistant(
      tr(
        selectedRole === "family"
          ? "已选择家属身份。您有账号吗？有账号请说“有账号”，没有账号请说“没有账号”。"
          : "已选择老人身份。您有账号吗？有账号请说“有账号”，没有账号请说“没有账号”。"
      )
    );
  }

  function requestLoginAssistantConfirmation(
    action: LoginAssistantAction
  ) {
    if (action.type !== "help" && action.type !== "clear-fields") {
      setConfirmedLoginName("");
    }
    if (action.type === "account-status") {
      if (action.hasAccount) beginExistingAccountLogin();
      else beginNewAccountRegistration();
      return;
    }
    if (action.type === "submit-login") {
      setAssistantPending(null);
      setAssistantCredentialMode(null);
      setPassword("");
      setConfirmPassword("");
      if (!identityChosen) {
        setAssistantAccountGate("choose-login-role");
        announceLoginAssistant(
          tr(
            "登录前请先选择身份：老人、家属，还是后台管理员？后台管理员需要单独密码登录。"
          )
        );
        return;
      }
      setAssistantAccountGate("ask-account");
      announceLoginAssistant(
        tr(
          "您有账号吗？有账号请说“有账号”，没有账号请说“没有账号”。我会根据您的选择继续帮助登录或注册。"
        )
      );
      return;
    }
    if (action.type === "reset-password") {
      if (!identityChosen) {
        pendingResetAfterRoleRef.current = true;
        setAssistantAccountGate(
          "choose-login-role"
        );
        announceLoginAssistant(
          tr(
            "重置密码前请先选择身份：老人、家属，还是后台管理员？"
          )
        );
        return;
      }
      openPasswordResetForm();
      return;
    }
    if (
      action.type === "switch-mode" &&
      action.mode === "register" &&
      !identityChosen
    ) {
      setAssistantCredentialMode(null);
      setMode("register");
      setAssistantAccountGate("choose-role");
      announceLoginAssistant(
        tr(
          "注册前请先选择身份：老人、家属，还是后台管理员？"
        )
      );
      return;
    }
    beginLoginIdentityVerification(action);
  }

  async function executeLoginAssistantAction(
    action: LoginAssistantAction
  ) {
    setAssistantPending(null);
    stopSpeechCaptureForAction();
    stopSpeaking();

    if (action.type === "help") {
      announceLoginAssistant(
        tr(
          "我可以先确认您的姓名或称呼，再帮您在登录或注册助手里统一填写资料。密码位于默认隐藏的安全输入框，我绝不会朗读密码。"
        )
      );
      return;
    }
    if (action.type === "switch-mode") {
      setMode(action.mode);
      setError("");
      if (
        action.mode === "register" &&
        confirmedLoginName
      ) {
        setDisplayName(confirmedLoginName);
      }
      if (action.mode === "register") {
        if (!identityChosen) {
          setAssistantCredentialMode(null);
          setAssistantAccountGate("choose-role");
          announceLoginAssistant(
            tr(
              "注册前请先选择身份：老人、家属，还是后台管理员？"
            )
          );
          return;
        }
        setAssistantCredentialMode("register");
      } else {
        setAssistantCredentialMode(null);
      }
      announceLoginAssistant(
        tr(
          action.mode === "login"
            ? "已切换到登录页面。请在登录助手的资料区域填写账号和密码，密码默认隐藏。"
            : "已切换到注册页面。请在注册助手的资料区域填写账号、密码和所需信息，密码默认隐藏。"
        )
      );
      return;
    }
    if (action.type === "select-role") {
      setRole(action.role);
      setIdentityChosen(true);
      if (action.switchToRegister) {
        setMode("register");
        setAssistantCredentialMode("register");
      }
      if (
        confirmedLoginName &&
        (action.switchToRegister || mode === "register")
      ) {
        setDisplayName(confirmedLoginName);
      }
      announceLoginAssistant(
        tr(
          action.role === "admin"
            ? "已选择后台管理员身份。"
            : action.role === "family"
              ? "已选择家属身份。注册时还需要家庭连接码。"
              : "已选择老人身份。"
        )
      );
      return;
    }
    if (action.type === "clear-fields") {
      setUsername("");
      setDisplayName("");
      setPassword("");
      setConfirmPassword("");
      setFamilyCodeInput("");
      setError("");
      announceLoginAssistant(
        tr("表单已经清空，可以重新手动填写。")
      );
      return;
    }
    if (action.type === "focus-field") {
      if (
        mode === "login" &&
        (action.field === "displayName" ||
          action.field === "familyCode")
      ) {
        announceLoginAssistant(
          tr(
            "称呼和家庭连接码只在注册页面填写。请先说要注册。"
          )
        );
        return;
      }
      window.setTimeout(() => {
        const target =
          action.field === "username"
            ? usernameInputRef.current
            : action.field === "password"
              ? passwordInputRef.current
              : action.field === "displayName"
                ? displayNameInputRef.current
                : familyCodeInputRef.current;
        target?.focus();
      }, 0);
      announceLoginAssistant(
        tr(
          action.field === "password"
            ? "已定位到密码输入框。密码默认隐藏，我不会读取或朗读密码。"
            : "已定位到输入框，可输入资料，也可按提示说出非敏感信息。"
        )
      );
      return;
    }
    if (action.type === "reset-password") {
      const identityName =
        confirmedLoginName || displayName.trim();
      if (!identityChosen) {
        setAssistantAccountGate("choose-login-role");
        announceLoginAssistant(
          tr(
            "重置密码前请先选择身份。后台管理员需要单独进入后台登录入口，不能使用家庭账号入口。"
          )
        );
        return;
      }
      if (
        !username.trim() ||
        !identityName ||
        password.length < 6 ||
        password !== confirmPassword
      ) {
        announceLoginAssistant(
          tr(
            "请核对账号、已确认的姓名和两次新密码后再重置。"
          )
        );
        return;
      }
      setAssistantBusy(true);
      const result = await resetAccountPassword({
        username,
        displayName: identityName,
        newPassword: password,
        role
      });
      setAssistantBusy(false);
      if (!result.ok) {
        announceLoginAssistant(
          toChineseErrorMessage(
            result.error,
            "密码重置没有完成，请稍后重试。"
          )
        );
        return;
      }
      setPassword("");
      setConfirmPassword("");
      setAssistantCredentialMode(null);
      setError("");
      setMode("login");
      await performAssistantAutoLogin(
        identityName,
        tr(
          "密码已在后台实时更新。现在使用新密码为您自动登录。"
        )
      );
      return;
    }
    if (
      action.type === "submit-login" ||
      action.type === "submit-register"
    ) {
      setAssistantBusy(true);
      const result = await performSubmit("voice");
      setAssistantBusy(false);
      if (!result.ok) {
        announceLoginAssistant(
          result.error ||
            tr("登录没有完成，请检查账号和密码后重试。")
        );
      }
    }
  }

  async function processLoginAssistantConfirmation(
    kind: "confirm" | "final-confirm" | "cancel"
  ) {
    const pending = assistantPending;
    if (kind === "cancel") {
      setAssistantPending(null);
      announceLoginAssistant(
        tr("好的，已取消刚才的操作。")
      );
      return;
    }
    if (!pending) {
      announceLoginAssistant(
        tr("当前没有等待确认的登录操作。")
      );
      return;
    }
    if (pending.phase === "name-input") {
      announceLoginAssistant(
        tr(
          "请先说您的姓名或称呼，例如“我叫王阿姨”。"
        )
      );
      return;
    }
    if (pending.phase === "name-confirm") {
      if (!pending.identityName) {
        setAssistantPending({
          action: pending.action,
          phase: "name-input"
        });
        announceLoginAssistant(
          tr("请重新说一次您的姓名或称呼。")
        );
        return;
      }
      setConfirmedLoginName(pending.identityName);
      showLoginActionConfirmation(
        pending.action,
        pending.identityName
      );
      return;
    }
    if (pending.phase === "confirm") {
      if (isAccountSubmitAction(pending.action)) {
        const isReset =
          pending.action.type === "reset-password";
        if (
          !username.trim() ||
          (isReset
            ? password.length < 6 ||
              password !== confirmPassword
            : !password)
        ) {
          setAssistantPending(null);
          announceLoginAssistant(
            tr(
              isReset
                ? "请先在小智密码重置表单中填写账号和两次一致的新密码。密码默认隐藏。"
                : "请先在小智表单中填写账号和密码。密码默认隐藏，语音不会收集密码，填写后再让我确认。"
            )
          );
          return;
        }
        setAssistantPending({
          ...pending,
          phase: "final-confirm"
        });
        announceLoginAssistant(
          tr(
            "姓名已确认。第一次{type}确认已收到，请最后再说一次“确认执行”，或点击最终确认按钮。",
            {
              type: tr(
                pending.action.type === "submit-login"
                  ? "登录"
                  : pending.action.type ===
                      "reset-password"
                    ? "重置密码"
                    : "注册"
              )
            }
          )
        );
        return;
      }
      await executeLoginAssistantAction(pending.action);
      return;
    }
    if (
      isAccountSubmitAction(pending.action) &&
      kind !== "final-confirm"
    ) {
      setAssistantPending(pending);
      announceLoginAssistant(
        tr(
          "还需要最后一次明确确认。请说“确认执行”，或者点击最终确认按钮。"
        )
      );
      return;
    }
    await executeLoginAssistantAction(pending.action);
  }

  function handleLoginAssistantUtterance(input: string) {
    if (assistantCredentialMode) {
      const text = input.trim();
      const compact = text.replace(/\s+/g, "");
      if (/密码|password|비밀번호/i.test(text)) {
        announceLoginAssistant(
          tr(
            "密码不能用语音填写。请在小智表单的安全密码框中输入，密码默认隐藏，不会朗读或显示。"
          )
        );
        return;
      }
      if (
        /^(填好了|核对|核对信息|下一步|提交|可以了|继续)$/.test(
          compact
        )
      ) {
        if (assistantCredentialMode === "login") {
          confirmAssistantLoginForm();
        } else if (
          assistantCredentialMode === "reset"
        ) {
          confirmAssistantPasswordResetForm();
        } else {
          confirmAssistantRegistrationForm();
        }
        return;
      }
      const accountMatch = text.match(
        /(?:账号是|账号叫|用户名是|用户名)[：:\s]*([A-Za-z0-9_\u4e00-\u9fa5]{3,24})/u
      );
      if (accountMatch?.[1]) {
        setUsername(accountMatch[1]);
        announceLoginAssistant(
          tr(
            "账号“{account}”已填入小智表单。密码请输入到默认隐藏的安全密码框。",
            { account: accountMatch[1] }
          )
        );
        return;
      }
      if (assistantCredentialMode === "reset") {
        const nameMatch = text.match(
          /(?:称呼是|姓名是|我叫)[：:\s]*([\u4e00-\u9fa5A-Za-z·]{2,24})/u
        );
        if (nameMatch?.[1]) {
          setDisplayName(nameMatch[1]);
          announceLoginAssistant(
            tr(
              "姓名或称呼“{name}”已填入密码重置表单。",
              {
                name: nameMatch[1]
              }
            )
          );
          return;
        }
      }
      if (assistantCredentialMode === "register") {
        const nameMatch = text.match(
          /(?:称呼是|姓名是|我叫)[：:\s]*([\u4e00-\u9fa5A-Za-z·]{2,24})/u
        );
        if (nameMatch?.[1]) {
          setDisplayName(nameMatch[1]);
          announceLoginAssistant(
            tr("称呼“{name}”已填入注册助手表单。", {
              name: nameMatch[1]
            })
          );
          return;
        }
        const familyCodeMatch = text.match(
          /(?:家庭连接码是|家庭码是|连接码是)[：:\s]*([A-Za-z0-9]{6,8})/i
        );
        if (familyCodeMatch?.[1]) {
          setFamilyCodeInput(
            familyCodeMatch[1].toUpperCase()
          );
          announceLoginAssistant(
            tr("家庭连接码已填入注册助手表单。")
          );
          return;
        }
        if (/我是老人|老人身份/.test(compact)) {
          setRole("elder");
          setIdentityChosen(true);
          announceLoginAssistant(
            tr("已选择老人身份。")
          );
          return;
        }
        if (/我是家属|家属身份/.test(compact)) {
          setRole("family");
          setIdentityChosen(true);
          announceLoginAssistant(
            tr("已选择家属身份。")
          );
          return;
        }
        if (/管理员|后台身份/.test(compact)) {
          setRole("admin");
          setIdentityChosen(true);
          announceLoginAssistant(
            tr("已选择后台管理员身份。")
          );
          return;
        }
      }
      announceLoginAssistant(
        tr(
          "请在小智表单中填写资料。账号可说“账号是……”；密码请输入到默认隐藏的安全密码框中。"
        )
      );
      return;
    }
    if (assistantAccountGate === "ask-account") {
      const normalized = input
        .toLowerCase()
        .replace(/[\s，。,.!?！？]/g, "");
      if (
        /^(取消|算了|cancel|취소)$/.test(normalized)
      ) {
        setAssistantAccountGate(null);
        announceLoginAssistant(
          tr("好的，已取消刚才的操作。")
        );
        return;
      }
      if (
        /^(我|本人)?(有账号|有账户|有|已有账号|是的|有老人账号|有家属账号)$/.test(
          normalized
        )
      ) {
        beginExistingAccountLogin();
        return;
      }
      if (
        /^(我|本人)?(没有账号|没有账户|没账号|没有|无|还没有账号)$/.test(
          normalized
        )
      ) {
        beginNewAccountRegistration();
        return;
      }
      announceLoginAssistant(
        tr(
          "请回答“有账号”或“没有账号”，我会继续帮助您。"
        )
      );
      return;
    }
    if (assistantAccountGate === "choose-role") {
      const normalized = input
        .toLowerCase()
        .replace(/[\s，。,.!?！？]/g, "");
      if (/^(取消|算了|cancel|취소)$/.test(normalized)) {
        setAssistantAccountGate(null);
        announceLoginAssistant(
          tr("好的，已取消刚才的操作。")
        );
        return;
      }
      const parsed = parseLoginAssistantCommand(input);
      if (parsed?.type === "select-role") {
        selectRegistrationRole(parsed.role);
        return;
      }
      announceLoginAssistant(
        tr(
          "请选择注册身份：老人、家属，还是后台管理员？"
        )
      );
      return;
    }
    if (assistantAccountGate === "choose-login-role") {
      const normalized = input
        .toLowerCase()
        .replace(/[\s，。,.!?！？]/g, "");
      if (/^(取消|算了|cancel|취소)$/.test(normalized)) {
        setAssistantAccountGate(null);
        announceLoginAssistant(
          tr("好的，已取消刚才的操作。")
        );
        return;
      }
      const parsed = parseLoginAssistantCommand(input);
      if (parsed?.type === "select-role") {
        selectLoginRole(parsed.role);
        return;
      }
      announceLoginAssistant(
        tr(
          "请回答“老人”“家属”或“后台管理员”来选择登录身份。"
        )
      );
      return;
    }
    const pending = assistantPending;
    if (pending?.phase === "name-input") {
      submitLoginAssistantName(input);
      return;
    }
    if (pending?.phase === "name-confirm") {
      const nameReply = parseLoginNameConfirmation(input);
      if (nameReply === "cancel") {
        setAssistantPending(null);
        announceLoginAssistant(
          tr("好的，已取消刚才的操作。")
        );
        return;
      }
      if (nameReply === "retry") {
        setAssistantPending({
          action: pending.action,
          phase: "name-input"
        });
        announceLoginAssistant(
          tr("好的，请重新说一次您的姓名或称呼。")
        );
        return;
      }
      if (
        nameReply === "confirm" &&
        pending.identityName
      ) {
        setConfirmedLoginName(pending.identityName);
        showLoginActionConfirmation(
          pending.action,
          pending.identityName
        );
        return;
      }
      announceLoginAssistant(
        tr(
          "请回答“对”确认姓名，或说“不是”重新说一次。"
        )
      );
      return;
    }
    const confirmation = parseConfirmationReply(input);
    if (confirmation && assistantPending) {
      void processLoginAssistantConfirmation(confirmation);
      return;
    }
    if (confirmation === "cancel") {
      announceLoginAssistant(tr("好的，已取消刚才的操作。"));
      return;
    }
    if (assistantPending) {
      setAssistantPending(null);
    }
    const action = parseLoginAssistantCommand(input);
    if (!action) {
      announceLoginAssistant(
        tr(
          "我没有识别到具体操作。请在小智表单中填写资料，密码默认隐藏；也可以说“帮助”。"
        )
      );
      return;
    }
    requestLoginAssistantConfirmation(action);
  }

  function submitLoginAssistantName(input: string) {
    const pending = assistantPending;
    if (!pending || pending.phase !== "name-input") return;
    const confirmation = parseConfirmationReply(input);
    if (confirmation === "cancel") {
      setAssistantPending(null);
      setAssistantNameInput("");
      announceLoginAssistant(
        tr("好的，已取消刚才的操作。")
      );
      return;
    }
    const name = extractLoginAssistantName(input);
    if (!name) {
      announceLoginAssistant(
        tr(
          "请只说您的姓名或称呼，例如“王阿姨”。请不要说出密码或其他敏感信息。"
        )
      );
      return;
    }
    setAssistantNameInput("");
    setAssistantPending({
      ...pending,
      phase: "name-confirm",
      identityName: name
    });
    announceLoginAssistant(
      tr(
        "请确认：您的姓名或称呼是“{name}”，对吗？请说“对”或“不是”，也可以点击确认按钮。",
        { name }
      )
    );
  }

  function openPasswordResetForm() {
    resetLoginAssistantFlow();
    setDisplayName("");
    setUsername("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setMode("login");
    setAssistantCredentialMode("reset");
    announceLoginAssistant(
      tr(
        "请填写账号、姓名或称呼和两次新密码；填写后点击“核对密码重置”。密码默认隐藏。"
      )
    );
  }

  function beginPasswordReset() {
    resetLoginAssistantFlow();
    setDisplayName("");
    setUsername("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setMode("login");
    if (!loginAssistantOpen) {
      setWakeSuppressed(true);
      assistantEntryActionRef.current = {
        type: "reset-password"
      };
      setLoginAssistantOpen(true);
      return;
    }
    requestLoginAssistantConfirmation({
      type: "reset-password"
    });
  }

  function closeLoginAssistant() {
    assistantOpenRef.current = false;
    assistantListeningEnabledRef.current = false;
    listeningAfterSpeechRef.current = false;
    discardSpeechResultRef.current = false;
    assistantEntryActionRef.current = null;
    window.clearTimeout(assistantListenTimerRef.current);
    resetLoginAssistantFlow();
    setAssistantListeningEnabled(false);
    setAssistantMessage("");
    setPassword("");
    setConfirmPassword("");
    speech.stop();
    stopSpeaking();
    setLoginAssistantOpen(false);
    setWakeSuppressed(false);
  }

  function confirmAssistantLoginForm() {
    stopSpeechCaptureForAction();
    stopSpeaking();
    if (!username.trim() || !password) {
      announceLoginAssistant(
        tr(
          "请在小智表单中填写账号和密码。密码位于默认隐藏的安全密码框，不要通过语音说出。"
        )
      );
      return;
    }
    const identityName =
      confirmedLoginName || displayName.trim();
    if (!identityName) {
      setAssistantCredentialMode(null);
      beginLoginIdentityVerification({
        type: "submit-login"
      });
      return;
    }
    setAssistantPending({
      action: { type: "submit-login" },
      phase: "confirm",
      identityName
    });
    announceLoginAssistant(
      tr(
        "确认操作人：{name}。即将使用小智表单中的账号登录，密码已填写且不会显示或朗读。请核对后说“确认”，或点击确认按钮。",
        {
          name: identityName
        }
      )
    );
  }

  function confirmAssistantPasswordResetForm() {
    stopSpeechCaptureForAction();
    stopSpeaking();
    const identityName =
      confirmedLoginName || displayName.trim();
    if (!identityName) {
      announceLoginAssistant(
        tr(
          "请填写与账号对应的姓名或称呼，用于确认是您本人操作。"
        )
      );
      return;
    }
    if (!username.trim()) {
      announceLoginAssistant(
        tr("请填写要重置密码的登录账号。")
      );
      return;
    }
    if (password.length < 6) {
      announceLoginAssistant(
        tr(
          "请在默认隐藏的安全密码框中输入至少 6 位新密码。"
        )
      );
      return;
    }
    if (password !== confirmPassword) {
      announceLoginAssistant(
        tr("两次输入的新密码不一致，请重新核对。")
      );
      return;
    }
    setAssistantPending({
      action: { type: "reset-password" },
      phase: "confirm",
      identityName
    });
    announceLoginAssistant(
      tr(
        "确认操作人：{name}。即将重置账号 {account} 的密码，新密码不会显示或朗读。请核对后说“确认”，或点击确认按钮。",
        {
          name: identityName,
          account: maskLoginUsername(username)
        }
      )
    );
  }

  function confirmAssistantRegistrationForm() {
    stopSpeechCaptureForAction();
    stopSpeaking();
    if (!displayName.trim()) {
      announceLoginAssistant(
        tr("请填写称呼，用于确认是您本人注册。")
      );
      return;
    }
    if (!username.trim()) {
      announceLoginAssistant(
        tr("请填写要注册的登录账号。")
      );
      return;
    }
    if (!password || password.length < 6) {
      announceLoginAssistant(
        tr("请在默认隐藏的安全密码框中输入至少 6 位密码。请勿使用语音说出密码。")
      );
      return;
    }
    if (password !== confirmPassword) {
      announceLoginAssistant(
        tr("两次输入的密码不一致，请重新核对。")
      );
      return;
    }
    if (
      role !== "admin" &&
      familyCodeInput.trim().length < 6
    ) {
      announceLoginAssistant(
        tr(
          role === "family"
            ? "家属注册需要老人提供的家庭连接码，请输入 6 到 8 位连接码。"
            : "老人注册需要设置 6 到 8 位家庭连接码。"
        )
      );
      return;
    }
    setMode("register");
    const identityName =
      confirmedLoginName || displayName.trim();
    if (!identityName) {
      setAssistantCredentialMode(null);
      beginLoginIdentityVerification({
        type: "select-role",
        role,
        switchToRegister: true
      });
      return;
    }
    showLoginActionConfirmation(
      { type: "submit-register" },
      identityName
    );
  }

  function chooseManualIdentity(
    selectedRole: UserRole
  ) {
    setRole(selectedRole);
    setIdentityChosen(true);
    setMode("login");
    setError("");
    setPassword("");
    setConfirmPassword("");
    setUsername("");
    setDisplayName("");
    setFamilyCodeInput("");
    resetLoginAssistantFlow();
  }

  function toggleLoginWake() {
    if (!wake.supported) return;
    const state = useAppStore.getState();
    const speakTogglePrompt = (message: string) => {
      if (
        !state.profile.voiceEnabled ||
        !state.preferences.soundEnabled
      ) {
        return;
      }
      void speakText(
        message,
        true,
        state.preferences.voiceMode,
        state.preferences.customVoiceId,
        LOGIN_SPEECH_OPTIONS
      ).catch(() => undefined);
    };
    if (wakePreferenceEnabled) {
      if (loginAssistantOpen) {
        closeLoginAssistant();
      }
      setWakeSuppressed(true);
      setWakePreferenceEnabled(false);
      speakTogglePrompt(
        tr("语音唤醒小智已关闭。")
      );
      return;
    }
    setWakeSuppressed(false);
    setWakePreferenceEnabled(true);
    speakTogglePrompt(
      tr(
        "语音唤醒小智已开启，说“小智小智”即可唤醒。"
      )
    );
  }

  const selectedRoleLabel =
    role === "elder"
      ? tr("老人端")
      : role === "family"
        ? tr("家属端")
        : tr("后台管理员");
  const submitButtonLabel = busy
    ? tr("正在处理…")
    : mode === "login"
      ? tr(
          role === "elder"
            ? "进入老人端"
            : role === "family"
              ? "进入家属端"
              : "进入后台管理端"
        )
      : tr(
          role === "elder"
            ? "创建老人账号并进入"
            : role === "family"
              ? "创建家属账号并进入"
              : "创建后台账号并进入"
        );

  return (
    <main className="auth-page">
      <section className="auth-brand-panel">
        <span className="auth-brand-mark">
          <Pill size={38} aria-hidden="true" />
        </span>
        <p className="eyebrow">{tr("智药有方 · 安心药伴")}</p>
        <h1>{tr("智药有方 · 安心药伴")}</h1>
        <p>
          {tr(
            "识药查药 · 服药提醒 · 风险核对 · 家庭协同"
          )}
        </p>
        <div className="auth-trust-list">
          <span>
            <ShieldCheck size={20} aria-hidden="true" />
            {tr("拍照识药与用药风险核对")}
          </span>
          <span>
            <BellRing size={20} aria-hidden="true" />
            {tr("服药提醒与漏服记录")}
          </span>
          <span>
            <HeartHandshake size={20} aria-hidden="true" />
            {tr("家庭同步与协同照护")}
          </span>
        </div>
        <button
          type="button"
          className={`auth-login-wake-hint ${
            wake.supported && wakePreferenceEnabled
              ? "active"
              : ""
          }`}
          aria-pressed={
            wake.supported && wakePreferenceEnabled
          }
          aria-label={tr(
            !wake.supported
              ? "语音唤醒暂不可用"
              : wakePreferenceEnabled
                ? "关闭小智语音唤醒"
                : "开启小智语音唤醒"
          )}
          title={tr(
            !wake.supported
              ? "请使用登录表单"
              : wakePreferenceEnabled
                ? "已开启，点击关闭语音唤醒"
                : "已关闭，点击开启语音唤醒"
          )}
          disabled={!wake.supported}
          onClick={toggleLoginWake}
        >
          <span className="auth-login-wake-icon" aria-hidden="true">
            <Mic size={20} />
          </span>
          <span className="auth-login-wake-copy">
            <strong>{tr("小智用药助手")}</strong>
            <small>
              {wake.supported
                ? tr(
                    "说“小智小智”唤醒，自动匹配账号"
                  )
                : tr(
                    "请使用登录表单"
                  )}
            </small>
          </span>
          <span
            className="auth-login-wake-status"
            aria-hidden="true"
          >
            {tr(
              !wake.supported
                ? "停用"
                : wakePreferenceEnabled
                  ? "已开启"
                  : "已关闭"
            )}
          </span>
        </button>
        {wake.error ? (
          <p className="auth-login-wake-error" role="status">
            {wake.error}
          </p>
        ) : null}
      </section>

      <section className="auth-card">
        {!identityChosen ? (
          <div className="auth-identity-gate">
            <h2>{tr("选择登录身份")}</h2>
            <div
              className="auth-role-choice auth-role-choice-two"
              role="group"
              aria-label={tr("家庭账号身份")}
            >
              <button
                type="button"
                onClick={() =>
                  chooseManualIdentity("elder")
                }
              >
                <span
                  className="auth-choice-icon"
                  aria-hidden="true"
                >
                  <UserRound size={22} />
                </span>
                <span className="auth-choice-content">
                  <strong>{tr("我是老人")}</strong>
                  <small>{tr("查药、用药与服药记录")}</small>
                  <span className="auth-choice-tags">
                    <span>{tr("拍照识药")}</span>
                    <span>{tr("服药提醒")}</span>
                    <span>{tr("风险核对")}</span>
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  chooseManualIdentity("family")
                }
              >
                <span
                  className="auth-choice-icon"
                  aria-hidden="true"
                >
                  <UsersRound size={22} />
                </span>
                <span className="auth-choice-content">
                  <strong>{tr("我是家属")}</strong>
                  <small>{tr("家庭协同与风险提醒")}</small>
                  <span className="auth-choice-tags">
                    <span>{tr("健康摘要")}</span>
                    <span>{tr("异常提醒")}</span>
                    <span>{tr("协同照护")}</span>
                  </span>
                </span>
              </button>
            </div>
            <div className="auth-admin-entry">
              <span className="auth-admin-info">
                <span
                  className="auth-choice-icon"
                  aria-hidden="true"
                >
                  <Settings2 size={21} />
                </span>
                <span className="auth-admin-copy">
                  <strong>{tr("后台管理独立入口")}</strong>
                  <small>{tr("账号治理与运行分析")}</small>
                  <span className="auth-choice-tags">
                    <span>{tr("账号管理")}</span>
                    <span>{tr("质量评估")}</span>
                    <span>{tr("全站统计")}</span>
                  </span>
                </span>
              </span>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  chooseManualIdentity("admin")
                }
              >
                {tr("后台管理员登录")}
              </button>
            </div>
          </div>
        ) : (
          <>
        <div className="auth-selected-identity">
          <span>
            <small>{tr("当前身份")}</small>
            <strong>{selectedRoleLabel}</strong>
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setIdentityChosen(false);
              setError("");
              setPassword("");
              setConfirmPassword("");
              resetLoginAssistantFlow();
            }}
          >
            {tr("更换身份")}
          </button>
        </div>
        <div
          className="auth-tabs"
          role="tablist"
          aria-label={tr("登录或注册")}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setError("");
              resetLoginAssistantFlow();
              setPassword("");
              setConfirmPassword("");
            }}
          >
            {tr("登录")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={mode === "register" ? "active" : ""}
            onClick={() => {
              setMode("register");
              setError("");
              resetLoginAssistantFlow();
              setPassword("");
              setConfirmPassword("");
            }}
          >
            {tr("注册")}
          </button>
        </div>

        <form className="auth-form" onSubmit={submit}>
          {mode === "register" ? (
            <>
              <label className="auth-field">
                <span>{tr("称呼")}</span>
                <input
                  ref={displayNameInputRef}
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder={
                    role === "elder"
                      ? tr("例如：林阿姨")
                      : role === "family"
                        ? tr("例如：林晓")
                        : tr("例如：系统管理员")
                  }
                  autoComplete="name"
                />
              </label>
            </>
          ) : null}

          <label className="auth-field">
            <span>{tr("账号")}</span>
            <input
              ref={usernameInputRef}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={tr("3 到 24 位中文、字母或数字")}
              autoComplete="username"
              required
            />
          </label>
          <label className="auth-field">
            <span>{tr("密码")}</span>
            <input
              ref={passwordInputRef}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={tr("至少 6 位")}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={6}
              required
            />
          </label>
          {mode === "login" ? (
            <div className="auth-forgot-row">
              <button
                type="button"
                className="auth-forgot-button"
                onClick={beginPasswordReset}
              >
                {tr("忘记密码")}
              </button>
            </div>
          ) : null}
          {mode === "register" ? (
            <>
              <label className="auth-field">
                <span>{tr("确认密码")}</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder={tr("再次输入密码")}
                  autoComplete="new-password"
                  minLength={6}
                  required
                />
              </label>
              {role === "admin" ? (
                <div className="notice">
                  <ShieldCheck size={20} aria-hidden="true" />
                  注册成功后会直接进入后台管理端。管理员不绑定家庭连接码。
                </div>
              ) : role === "family" ? (
                <label className="auth-field">
                  <span>老人端的家庭连接码</span>
                  <input
                    ref={familyCodeInputRef}
                    value={familyCodeInput}
                    onChange={(event) =>
                      setFamilyCodeInput(event.target.value.toUpperCase())
                    }
                    placeholder={tr("由老人账号提供")}
                    required
                  />
                </label>
              ) : (
                <label className="auth-field">
                  <span>设置家庭连接码</span>
                  <input
                    ref={familyCodeInputRef}
                    value={familyCodeInput}
                    onChange={(event) =>
                      setFamilyCodeInput(
                        event.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, "")
                          .slice(0, 8)
                      )
                    }
                    placeholder={tr("自己设置 6 到 8 位字母或数字")}
                    minLength={6}
                    maxLength={8}
                    required
                  />
                </label>
              )}
            </>
          ) : null}

          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}
          <button className="auth-submit" type="submit" disabled={busy}>
            {submitButtonLabel}
            <ArrowRight size={21} aria-hidden="true" />
          </button>
        </form>
        <p className="auth-footnote">
          {tr(
            "手机、平板和电脑均可登录；请妥善保管家庭连接码。"
          )}
        </p>
          </>
        )}
      </section>
      {loginAssistantOpen ? (
        <aside
          ref={loginDialogRef}
          className="login-voice-assistant"
          role="dialog"
          aria-modal="false"
          aria-labelledby="login-assistant-title"
        >
          <header>
            <span>
              <span className="login-assistant-mark" aria-hidden="true">
                <Mic size={18} />
              </span>
              <span>
                <strong id="login-assistant-title">
                  {tr("小智用药助手")}
                </strong>
                <small>
                  {tr("后台实时匹配账号，密码默认隐藏，回答自动朗读")}
                </small>
              </span>
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label={tr("关闭小智用药助手")}
              onClick={closeLoginAssistant}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          <div className="login-assistant-message" aria-live="polite">
            {assistantMessage}
          </div>
          {assistantAccountGate === "ask-account" ? (
            <div className="login-assistant-choice">
              <strong>{tr("您有账号吗？")}</strong>
              <div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={beginExistingAccountLogin}
                >
                  {tr("有账号")}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={beginNewAccountRegistration}
                >
                  {tr("没有账号")}
                </button>
              </div>
            </div>
          ) : null}
          {assistantAccountGate ===
          "choose-login-role" ? (
            <div className="login-assistant-choice">
              <strong>
                {tr("请先选择登录身份")}
              </strong>
              <div>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    selectLoginRole("elder")
                  }
                >
                  {tr("我是老人")}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    selectLoginRole("family")
                  }
                >
                  {tr("我是家属")}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    selectLoginRole("admin")
                  }
                >
                  {tr("后台管理员登录")}
                </button>
              </div>
            </div>
          ) : null}
          {assistantAccountGate === "choose-role" ? (
            <div className="login-assistant-choice">
              <strong>{tr("您要注册哪种身份？")}</strong>
              <div>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    selectRegistrationRole("elder")
                  }
                >
                  {tr("我是老人")}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    selectRegistrationRole("family")
                  }
                >
                  {tr("我是家属")}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    selectRegistrationRole("admin")
                  }
                >
                  {tr("后台管理员")}
                </button>
              </div>
            </div>
          ) : null}
          {assistantAutoLoginPreview ? (
            <div
              className="login-assistant-credential-form assistant-auto-login-preview"
              aria-live="polite"
            >
              <div className="login-assistant-form-head">
                <strong>{tr("后台自动登录")}</strong>
                <small>
                  {tr("账号和密码由真实后台记录自动填入")}
                </small>
              </div>
              <div className="login-assistant-identity">
                <span>{tr("确认操作人")}</span>
                <strong>
                  {assistantAutoLoginPreview.displayName}
                </strong>
              </div>
              <label>
                <span>{tr("账号")}</span>
                <input
                  value={
                    assistantAutoLoginPreview.phase ===
                    "matching"
                      ? tr("正在从后台实时匹配…")
                      : assistantAutoLoginPreview.username
                  }
                  readOnly
                />
              </label>
              <label>
                <span>{tr("密码")}</span>
                <input
                  type="password"
                  value={
                    assistantAutoLoginPreview.phase ===
                    "matching"
                      ? ""
                      : "assistant-session-credential"
                  }
                  readOnly
                  aria-label={tr("密码已由后台安全填入")}
                />
              </label>
              <div className="login-assistant-auto-status">
                <LoaderCircle
                  size={16}
                  className="spin"
                  aria-hidden="true"
                />
                <span>
                  {tr(
                    assistantAutoLoginPreview.phase ===
                      "matching"
                      ? "正在读取后台实时账号数据…"
                      : assistantAutoLoginPreview.phase ===
                          "filled"
                        ? "账号和隐藏密码已自动填入，随后自动登录…"
                        : "正在完成后台会话同步与登录…"
                  )}
                </span>
              </div>
            </div>
          ) : null}
          {assistantCredentialMode &&
          !assistantPending &&
          !assistantAccountGate &&
          !assistantAutoLoginPreview ? (
            <div className="login-assistant-credential-form">
              <div className="login-assistant-form-head">
                <strong>
                  {tr(
                    assistantCredentialMode === "login"
                      ? "登录信息"
                      : assistantCredentialMode ===
                          "reset"
                        ? "密码重置信息"
                        : "注册信息"
                  )}
                </strong>
                <small>
                  {tr(
                    assistantCredentialMode === "reset"
                      ? "后台实时校验账号与姓名，新密码默认隐藏"
                      : "由小智用药助手填入，密码默认隐藏"
                  )}
                </small>
              </div>
              {assistantCredentialMode === "register" ? (
                <>
                  <div className="login-assistant-identity">
                    <span>{tr("当前身份")}</span>
                    <strong>{selectedRoleLabel}</strong>
                  </div>
                  <label>
                    <span>{tr("称呼")}</span>
                    <input
                      value={displayName}
                      onChange={(event) =>
                        setDisplayName(event.target.value)
                      }
                      autoComplete="name"
                    />
                  </label>
                </>
              ) : assistantCredentialMode === "reset" &&
                !confirmedLoginName ? (
                <label>
                  <span>{tr("姓名或称呼")}</span>
                  <input
                    value={displayName}
                    onChange={(event) =>
                      setDisplayName(event.target.value)
                    }
                    autoComplete="name"
                    placeholder={tr("与账号登记信息一致")}
                  />
                </label>
              ) : confirmedLoginName ? (
                <div className="login-assistant-identity">
                  <span>{tr("确认操作人")}</span>
                  <strong>{confirmedLoginName}</strong>
                </div>
              ) : null}
              <label>
                <span>{tr("账号")}</span>
                <input
                  value={username}
                  onChange={(event) =>
                    setUsername(event.target.value)
                  }
                  autoComplete="username"
                />
              </label>
              <label>
                <span>
                  {tr(
                    assistantCredentialMode === "reset"
                      ? "新密码"
                      : "密码"
                  )}
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  autoComplete={
                    assistantCredentialMode === "login"
                      ? "current-password"
                      : "new-password"
                  }
                  placeholder={tr("输入后默认隐藏，不会朗读")}
                />
              </label>
                  {assistantCredentialMode !== "login" ? (
                <>
                  <label>
                    <span>{tr("确认密码")}</span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(
                          event.target.value
                        )
                      }
                      autoComplete="new-password"
                      placeholder={tr("请再次输入密码")}
                    />
                  </label>
                      {assistantCredentialMode ===
                        "register" &&
                      role !== "admin" ? (
                    <label>
                      <span>
                        {tr(
                          role === "family"
                            ? "老人端的家庭连接码"
                            : "设置家庭连接码"
                        )}
                      </span>
                      <input
                        value={familyCodeInput}
                        onChange={(event) =>
                          setFamilyCodeInput(
                            event.target.value
                              .toUpperCase()
                              .replace(/[^A-Z0-9]/g, "")
                              .slice(0, 8)
                          )
                        }
                        placeholder={tr(
                          "6 到 8 位字母或数字"
                        )}
                      />
                    </label>
                  ) : null}
                </>
              ) : null}
              <button
                type="button"
                className="btn btn-primary"
                onClick={
                  assistantCredentialMode === "login"
                    ? confirmAssistantLoginForm
                    : assistantCredentialMode === "reset"
                      ? confirmAssistantPasswordResetForm
                      : confirmAssistantRegistrationForm
                }
              >
                {tr(
                  assistantCredentialMode === "login"
                    ? "核对登录信息"
                    : assistantCredentialMode === "reset"
                      ? "核对密码重置"
                      : "核对注册信息"
                )}
              </button>
              {assistantCredentialMode === "login" ? (
                <button
                  type="button"
                  className="btn"
                  onClick={beginPasswordReset}
                >
                  {tr("忘记密码")}
                </button>
              ) : null}
            </div>
          ) : null}
          {assistantPending ? (
            <div className="login-assistant-confirm" role="alert">
              <div>
                <AlertTriangle size={18} aria-hidden="true" />
                <strong>
                  {tr(
                    assistantPending.phase === "name-input"
                      ? "请提供姓名确认"
                      : assistantPending.phase ===
                          "name-confirm"
                        ? "请确认姓名或称呼"
                        : "特殊信息确认"
                  )}
                </strong>
              </div>
              <p>
                {assistantPending.phase === "name-input"
                  ? tr(
                      "请说出您的姓名或称呼，用于确认是您本人操作。例如：“我叫王阿姨”。"
                    )
                  : assistantPending.phase ===
                      "name-confirm"
                    ? tr(
                        "您确认姓名或称呼是“{name}”吗？",
                        {
                          name:
                            assistantPending.identityName ||
                            ""
                        }
                      )
                    : loginAssistantActionLabel(
                        assistantPending.action
                      )}
              </p>
              {assistantPending.phase === "name-input" ? (
                <div className="login-assistant-name-entry">
                  <label>
                    <span>{tr("姓名或称呼")}</span>
                    <input
                      value={assistantNameInput}
                      onChange={(event) =>
                        setAssistantNameInput(event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          submitLoginAssistantName(
                            assistantNameInput
                          );
                        }
                      }}
                      autoComplete="name"
                      placeholder={tr("例如：王阿姨")}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={
                      !assistantNameInput.trim() ||
                      assistantBusy
                    }
                    onClick={() =>
                      submitLoginAssistantName(
                        assistantNameInput
                      )
                    }
                  >
                    {tr("确认姓名信息")}
                  </button>
                </div>
              ) : null}
              {assistantPending.identityName &&
              (assistantPending.phase === "confirm" ||
                assistantPending.phase ===
                  "final-confirm") ? (
                <div className="login-assistant-identity">
                  <span>{tr("确认操作人")}</span>
                  <strong>
                    {assistantPending.identityName}
                  </strong>
                </div>
              ) : null}
              {assistantPending.phase ===
                "name-confirm" &&
              assistantPending.identityName ? (
                <small>
                  {tr(
                    "确认后的称呼：{name}。该信息仅用于确认本人操作，不用于验证账号身份。",
                    {
                      name: assistantPending.identityName
                    }
                  )}
                </small>
              ) : null}
              {isAccountSubmitAction(
                assistantPending.action
              ) &&
              assistantPending.phase !== "name-input" &&
              assistantPending.phase !== "name-confirm" ? (
                <small>
                  {tr(
                    "密码已填写，但不会显示、朗读或通过语音收集。"
                  )}
                </small>
              ) : null}
              <div className="login-assistant-confirm-actions">
                {assistantPending.phase !== "name-input" ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={assistantBusy}
                    onClick={() =>
                      void processLoginAssistantConfirmation(
                        assistantPending.phase ===
                          "final-confirm"
                          ? "final-confirm"
                          : "confirm"
                      )
                    }
                  >
                    {assistantPending.phase ===
                    "name-confirm"
                      ? tr("确认姓名")
                      : assistantPending.phase ===
                            "final-confirm" &&
                          isAccountSubmitAction(
                            assistantPending.action
                          )
                        ? tr(
                            assistantPending.action.type ===
                              "submit-login"
                              ? "最终确认登录"
                              : assistantPending.action
                                    .type ===
                                  "reset-password"
                                ? "最终确认重置"
                                : "最终确认注册"
                          )
                        : tr("确认执行")}
                  </button>
                ) : null}
                {assistantPending.phase ===
                "name-confirm" ? (
                  <button
                    type="button"
                    className="btn"
                    disabled={assistantBusy}
                    onClick={() => {
                      setAssistantPending({
                        action:
                          assistantPending.action,
                        phase: "name-input"
                      });
                      announceLoginAssistant(
                        tr(
                          "好的，请重新说一次您的姓名或称呼。"
                        )
                      );
                    }}
                  >
                    {tr("重新说")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn"
                  disabled={assistantBusy}
                  onClick={() =>
                    void processLoginAssistantConfirmation(
                      "cancel"
                    )
                  }
                >
                  {tr("取消")}
                </button>
              </div>
            </div>
          ) : null}
          <div
            className="login-assistant-listening-status"
            aria-live="polite"
          >
            {!assistantListeningEnabled ? (
              <>
                <MicOff size={16} aria-hidden="true" />
                {tr(
                  "语音监听已关闭；仍可用表单和按钮操作，也可重新开启监听"
                )}
              </>
            ) : speech.processing ? (
              <>
                <LoaderCircle
                  size={16}
                  className="spin"
                  aria-hidden="true"
                />
                {tr("正在识别您的指令…")}
              </>
            ) : speech.listening ? (
              <>
                <Mic size={16} aria-hidden="true" />
                {tr("正在听，请说要操作的登录功能…")}
              </>
            ) : (
              <>
                <Mic size={16} aria-hidden="true" />
                {tr("正在准备监听")}
              </>
            )}
            {assistantSpeaking ? (
              <small className="login-assistant-reading-status">
                <Volume2 size={15} aria-hidden="true" />
                {tr("正在朗读回答…")}
              </small>
            ) : null}
            {assistantSpeechNotice ? (
              <small>{assistantSpeechNotice}</small>
            ) : null}
            {speech.interim ? (
              <small>{tr("正在听：{text}", {
                text: speech.interim
              })}</small>
            ) : null}
          </div>
          {speech.error ? (
            <div className="notice warm" role="alert">
              {speech.error}
            </div>
          ) : null}
          <div className="login-assistant-footer">
            <button
              type="button"
              className="btn"
              disabled={!assistantMessage.trim()}
              onClick={replayAssistantMessage}
            >
              <Volume2 size={17} aria-hidden="true" />
              {assistantSpeaking
                ? tr("重新朗读回答")
                : tr("朗读回答")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={
                assistantListeningEnabled
                  ? stopAssistantListening
                  : resumeAssistantListening
              }
            >
              {assistantListeningEnabled ? (
                <>
                  <MicOff size={17} aria-hidden="true" />
                  {tr("关闭监听")}
                </>
              ) : (
                <>
                  <Mic size={17} aria-hidden="true" />
                  {tr("开启监听")}
                </>
              )}
            </button>
            <small>
              {tr(
                "密码默认隐藏；语音不会收集、显示或朗读密码。"
              )}
            </small>
          </div>
        </aside>
      ) : null}
    </main>
  );
}
