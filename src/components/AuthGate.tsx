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
import { getAppLocale, tr } from "../lib/i18n";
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
  normalizeLoginVoiceText,
  parseLoginAssistantCommand,
  parseLoginNameConfirmation,
  type LoginAssistantAction
} from "../lib/loginVoiceCommands";
import { useQwenSpeechRecognition } from "../lib/qwenSpeech";
import { useWakeWord } from "../lib/useWakeWord";
import { useWakeWordPreference } from "../lib/wakeWordPreference";
import { normalizeSpokenCredential } from "../lib/credentialDictation";
import { setApiSessionToken } from "../lib/apiSession";
import { useDialogFocus } from "../lib/useDialogFocus";
import { toChineseErrorMessage } from "../lib/userMessage";
import { closeSharedPlaybackAudioContext } from "../lib/playbackAudioContext";
import { startSpeechWithAutoplayRecovery } from "../lib/speechAutoplay";
import {
  previewFamilyMembers,
  type FamilyMemberPreview
} from "../lib/accountApi";
import type { UserRole } from "../types";

const LOGIN_AUTO_SPEECH_OPTIONS: SpeechScenarioOptions = {
  allowBrowserFallback: true,
  resolveBrowserFallbackOnStart: true,
  preferSharedAudioContext: true
};
const LOGIN_WAKE_PROMPT_OPTIONS: SpeechScenarioOptions = {
  preferSharedAudioContext: true
};
const LOGIN_MANUAL_SPEECH_OPTIONS: SpeechScenarioOptions = {
  allowBrowserFallback: true,
  resolveBrowserFallbackOnStart: true
};
const LOGIN_WAKE_PROMPT_PLAYED_KEY =
  "zhiyao-login-wake-prompt-played";
const WAKE_RESUME_AFTER_SPEECH_MS = 450;
const WAKE_HOLD_MAX_MS = 30000;

type RegistrationWizardStep =
  | "account"
  | "password"
  | "confirmPassword"
  | "familyCode"
  | "confirmFamily";

interface RegistrationWizardState {
  step: RegistrationWizardStep;
  username: string;
  password: string;
  confirmPassword: string;
  familyCode: string;
  members: FamilyMemberPreview[];
}

function loginSpeechTerms(
  locale: string,
  chinese: string,
  english: string,
  korean: string
): string {
  if (locale === "en-US") return english;
  if (locale === "ko-KR") return korean;
  return chinese;
}

function buildLoginAssistantSpeechContext(input: {
  locale: string;
  registrationStep?: RegistrationWizardStep;
  credentialFlow?: "login" | "register" | "reset" | null;
  accountGate?:
    | "ask-account"
    | "ask-login-help"
    | "choose-role"
    | "choose-login-role"
    | null;
  pendingPhase?:
    | "name-input"
    | "name-confirm"
    | "confirm"
    | "final-confirm";
}): string {
  const {
    locale,
    registrationStep,
    credentialFlow,
    accountGate,
    pendingPhase
  } = input;
  if (registrationStep === "account") {
    return loginSpeechTerms(
      locale,
      "账号是、用户名是、大写、小写、字母、数字、下划线",
      "account is, username is, uppercase, lowercase, letter, digit, underscore",
      "계정, 사용자 이름, 대문자, 소문자, 영문자, 숫자, 밑줄"
    );
  }
  if (
    registrationStep === "password" ||
    registrationStep === "confirmPassword"
  ) {
    return loginSpeechTerms(
      locale,
      "密码是、大写、小写、字母、数字、下划线、星号",
      "password is, uppercase, lowercase, letter, digit, underscore, asterisk",
      "비밀번호, 대문자, 소문자, 영문자, 숫자, 밑줄, 별표"
    );
  }
  if (registrationStep === "familyCode") {
    return loginSpeechTerms(
      locale,
      "家庭连接码是、家庭码是、连接码是、大写、小写、字母、数字",
      "family code is, connection code is, uppercase, lowercase, letter, digit",
      "가족 연결 코드, 연결 코드, 대문자, 소문자, 영문자, 숫자"
    );
  }
  if (registrationStep === "confirmFamily") {
    return loginSpeechTerms(
      locale,
      "对、确认加入、不对、不是、重新说家庭连接码",
      "yes, confirm joining, no, not correct, repeat the family code",
      "맞아요, 가입 확인, 아니요, 다시 말하기, 가족 코드"
    );
  }
  if (credentialFlow) {
    return loginSpeechTerms(
      locale,
      "登录、注册、账号是、姓名是、家庭连接码、字母、数字、大写、小写、下划线",
      "login, register, account, name, family code, letter, digit, uppercase, lowercase, underscore",
      "로그인, 회원가입, 계정, 이름, 가족 코드, 영문자, 숫자, 대문자, 소문자, 밑줄"
    );
  }
  if (accountGate === "ask-login-help") {
    return loginSpeechTerms(
      locale,
      "登录、注册、要、不用、有账号、没有账号、取消",
      "login, register, yes, no, have an account, no account, cancel",
      "로그인, 회원가입, 예, 아니요, 계정 있음, 계정 없음, 취소"
    );
  }
  if (accountGate === "ask-account") {
    return loginSpeechTerms(
      locale,
      "有、有账号、没有、没有账号、没有注册过",
      "yes, have an account, no, no account, not registered",
      "있어요, 계정 있음, 없어요, 계정 없음, 가입 안 함"
    );
  }
  if (
    accountGate === "choose-role" ||
    accountGate === "choose-login-role"
  ) {
    return loginSpeechTerms(
      locale,
      "老人、家属、管理员、老人端、家属端、后台管理员",
      "older adult, family member, administrator",
      "어르신, 가족, 관리자"
    );
  }
  if (pendingPhase === "name-input") {
    return loginSpeechTerms(
      locale,
      "我叫、姓名是、我的名字是、王阿姨、李叔叔",
      "my name is, I am, aunt Wang, uncle Li",
      "제 이름은, 왕 이모, 이 삼촌"
    );
  }
  if (pendingPhase === "name-confirm") {
    return loginSpeechTerms(
      locale,
      "对、是的、没错、不是、不对、重新说",
      "yes, correct, no, not correct, say it again",
      "맞아요, 아니요, 틀렸어요, 다시 말하기"
    );
  }
  if (
    pendingPhase === "confirm" ||
    pendingPhase === "final-confirm"
  ) {
    return loginSpeechTerms(
      locale,
      "确认、确认执行、取消、不是、不对、重新说",
      "confirm, confirm execution, cancel, no, not correct, say it again",
      "확인, 최종 확인, 취소, 아니요, 다시 말하기"
    );
  }
  return loginSpeechTerms(
    locale,
    "登录、注册、老人、家属、管理员、有账号、没有账号、账号、密码、家庭连接码",
    "login, register, older adult, family member, administrator, have an account, no account, account, password, family code",
    "로그인, 회원가입, 어르신, 가족, 관리자, 계정 있음, 계정 없음, 계정, 비밀번호, 가족 코드"
  );
}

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
  const [familyMembers, setFamilyMembers] = useState<
    FamilyMemberPreview[]
  >([]);
  const [familyPreviewBusy, setFamilyPreviewBusy] =
    useState(false);
  const [familyConfirmed, setFamilyConfirmed] =
    useState(false);
  const [registrationWizard, setRegistrationWizard] =
    useState<RegistrationWizardState | null>(null);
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
  const [
    loginSpeechWakeHold,
    setLoginSpeechWakeHold
  ] = useState(() => {
    if (
      typeof window === "undefined" ||
      !wakePreferenceEnabled
    ) {
      return false;
    }
    try {
      if (
        window.sessionStorage.getItem(
          LOGIN_WAKE_PROMPT_PLAYED_KEY
        ) === "1"
      ) {
        return false;
      }
    } catch {
      // Session storage is optional.
    }
    const state = useAppStore.getState();
    return (
      state.profile.voiceEnabled &&
      state.preferences.soundEnabled
    );
  });
  const loginSpeechWakeReleaseTimerRef = useRef(0);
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
    | "ask-account"
    | "ask-login-help"
    | "choose-role"
    | "choose-login-role"
    | null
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
  const [assistantAutoReadEnabled, setAssistantAutoReadEnabled] =
    useState(true);
  const [assistantSpeaking, setAssistantSpeaking] = useState(false);
  const [assistantSpeechNotice, setAssistantSpeechNotice] =
    useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const assistantOpenRef = useRef(false);
  const assistantListeningEnabledRef = useRef(true);
  const assistantAutoReadEnabledRef = useRef(true);
  const listeningAfterSpeechRef = useRef(false);
  const discardSpeechResultRef = useRef(false);
  const assistantEntryActionRef = useRef<LoginAssistantAction | null>(
    null
  );
  const pendingResetAfterRoleRef = useRef(false);
  const assistantListenTimerRef = useRef(0);
  const assistantListenRecoveryTimerRef =
    useRef(0);
  const registrationWizardRef =
    useRef<RegistrationWizardState | null>(null);
  const wakeEntryPromptRef = useRef(false);
  const displayNameInputRef = useRef<HTMLInputElement>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const familyCodeInputRef = useRef<HTMLInputElement>(null);
  const speechContext =
    buildLoginAssistantSpeechContext({
      locale: getAppLocale(),
      registrationStep:
        registrationWizard?.step,
      credentialFlow: assistantCredentialMode,
      accountGate: assistantAccountGate,
      pendingPhase: assistantPending?.phase
    });

  function resetLoginAssistantFlow(
    preserveConfirmedIdentity = false
  ) {
    setAssistantPending(null);
    setAssistantAccountGate(null);
    setAssistantCredentialMode(null);
    setAssistantAutoLoginPreview(null);
    if (!preserveConfirmedIdentity) {
      setConfirmedLoginName("");
    }
    setAssistantNameInput("");
    setAssistantBusy(false);
    setAssistantSpeechNotice("");
    setRegistrationWizard(null);
    registrationWizardRef.current = null;
    setFamilyMembers([]);
    setFamilyConfirmed(false);
    pendingResetAfterRoleRef.current = false;
  }

  const wake = useWakeWord({
    enabled:
      wakePreferenceEnabled &&
      !wakeSuppressed &&
      !loginSpeechWakeHold &&
      !loginAssistantOpen,
    preservePlaybackContext: true,
    onWake: () => {
      setWakeSuppressed(true);
      setLoginAssistantOpen(true);
    }
  });

  function holdWakeDuringLoginSpeech() {
    window.clearTimeout(
      loginSpeechWakeReleaseTimerRef.current
    );
    setLoginSpeechWakeHold(true);
    loginSpeechWakeReleaseTimerRef.current =
      window.setTimeout(
        () => setLoginSpeechWakeHold(false),
        WAKE_HOLD_MAX_MS
      );
  }

  function releaseWakeAfterLoginSpeech(
    delay = WAKE_RESUME_AFTER_SPEECH_MS
  ) {
    window.clearTimeout(
      loginSpeechWakeReleaseTimerRef.current
    );
    const release = () =>
      setLoginSpeechWakeHold(false);
    if (delay <= 0) {
      release();
      return;
    }
    loginSpeechWakeReleaseTimerRef.current =
      window.setTimeout(release, delay);
  }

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
          tr("没听清，请再说一次。")
        );
        return;
      }
      handleLoginAssistantUtterance(transcript.trim());
    },
    {
      autoLanguage: getAppLocale() !== "zh-CN",
      context: speechContext,
      speechStartFrames: 2,
      silenceStopMs: 1800,
      maxDurationMs: 20000,
      credentialMode: Boolean(
        registrationWizard || assistantCredentialMode
      )
    }
  );

  useEffect(() => {
    window.clearTimeout(
      assistantListenRecoveryTimerRef.current
    );
    if (
      !loginAssistantOpen ||
      !assistantListeningEnabled ||
      !speech.supported ||
      speech.listening ||
      speech.processing ||
      speech.starting ||
      /麦克风|权限/.test(speech.error) ||
      getSpeechStatus() !== "idle"
    ) {
      return;
    }
    assistantListenRecoveryTimerRef.current =
      window.setTimeout(() => {
        if (
          !assistantOpenRef.current ||
          !assistantListeningEnabledRef.current ||
          getSpeechStatus() !== "idle"
        ) {
          return;
        }
        scheduleLoginAssistantListen(0);
      }, 700);
    return () => {
      window.clearTimeout(
        assistantListenRecoveryTimerRef.current
      );
    };
  }, [
    assistantSpeaking,
    assistantListeningEnabled,
    loginAssistantOpen,
    speech.error,
    speech.listening,
    speech.processing,
    speech.starting,
    speech.supported
  ]);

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
      tr("我在。请先选身份：老人、家属或管理员。")
    );
  }, [loginAssistantOpen]);

  useEffect(() => {
    if (
      registrationWizard ||
      mode !== "register" ||
      role === "admin"
    ) {
      if (!registrationWizard) {
        setFamilyMembers([]);
        setFamilyConfirmed(false);
        setFamilyPreviewBusy(false);
      }
      return;
    }
    const code = familyCodeInput
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    if (code.length < 6) {
      setFamilyMembers([]);
      setFamilyConfirmed(false);
      setFamilyPreviewBusy(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setFamilyPreviewBusy(true);
      setFamilyConfirmed(false);
      try {
        const result = await previewFamilyMembers(code);
        if (cancelled) return;
        setFamilyMembers(result.members);
        setFamilyConfirmed(result.members.length === 0);
      } catch {
        if (cancelled) return;
        setFamilyMembers([]);
        setFamilyConfirmed(false);
      } finally {
        if (!cancelled) setFamilyPreviewBusy(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    familyCodeInput,
    mode,
    registrationWizard,
    role
  ]);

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
    let shouldSpeak = false;
    try {
      if (
        window.sessionStorage.getItem(
          LOGIN_WAKE_PROMPT_PLAYED_KEY
        ) === "1"
      ) {
        releaseWakeAfterLoginSpeech(0);
        return;
      }
      window.sessionStorage.setItem(
        LOGIN_WAKE_PROMPT_PLAYED_KEY,
        "1"
      );
      shouldSpeak = true;
    } catch {
      // Session storage is optional.
      shouldSpeak = true;
    }
    if (!shouldSpeak || !wakePreferenceEnabled) {
      releaseWakeAfterLoginSpeech(0);
      return;
    }
    const state = useAppStore.getState();
    if (
      !state.profile.voiceEnabled ||
      !state.preferences.soundEnabled
    ) {
      releaseWakeAfterLoginSpeech(0);
      return;
    }
    const promptText = wake.supported
      ? tr(
          "语音唤醒小智已开启。说“小智小智”即可唤醒，不需要时可以点击关闭。"
        )
      : tr(
          "小智用药助手已开启。您可以使用语音输入和我交流。"
        );
    holdWakeDuringLoginSpeech();
    const stopAttempt =
      startSpeechWithAutoplayRecovery({
        speak: () =>
          speakText(
            promptText,
            true,
            state.preferences.voiceMode,
            state.preferences.customVoiceId,
            LOGIN_WAKE_PROMPT_OPTIONS
          ),
        onFinished: () =>
          releaseWakeAfterLoginSpeech()
      });
    return () => {
      stopAttempt();
      window.clearTimeout(
        loginSpeechWakeReleaseTimerRef.current
      );
    };
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(assistantListenTimerRef.current);
      window.clearTimeout(
        assistantListenRecoveryTimerRef.current
      );
      window.clearTimeout(
        loginSpeechWakeReleaseTimerRef.current
      );
      assistantOpenRef.current = false;
      assistantListeningEnabledRef.current = false;
      listeningAfterSpeechRef.current = false;
      discardSpeechResultRef.current = false;
      assistantEntryActionRef.current = null;
      stopSpeaking();
      closeSharedPlaybackAudioContext();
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
    if (
      mode === "register" &&
      role !== "admin" &&
      familyMembers.length > 0 &&
      !familyConfirmed
    ) {
      const message = tr("请先确认家庭成员");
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
    if (!assistantAutoReadEnabledRef.current) {
      listeningAfterSpeechRef.current =
        listenAfter && assistantListeningEnabledRef.current;
      setAssistantSpeaking(false);
      setAssistantSpeechNotice(
        tr("自动朗读已关闭。")
      );
      if (listeningAfterSpeechRef.current) {
        listeningAfterSpeechRef.current = false;
        scheduleLoginAssistantListen(120);
      }
      return Promise.resolve(false);
    }
    if (speech.listening) {
      discardSpeechResultRef.current = true;
      speech.stop();
    }
    const preferences = useAppStore.getState().preferences;
    listeningAfterSpeechRef.current = false;
    const speechPromise = speakText(
      message,
      true,
      preferences.voiceMode,
      preferences.customVoiceId,
      LOGIN_AUTO_SPEECH_OPTIONS
    );
    // speakText 启动时会先停止上一段朗读并广播一次 idle；此时朗读尚未
    // 真正开始，不能把这次 idle 当成朗读结束而提前恢复录音。
    listeningAfterSpeechRef.current =
      listenAfter && assistantListeningEnabledRef.current;
    return speechPromise.then((started) => {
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
    if (speech.listening) {
      discardSpeechResultRef.current = true;
      speech.stop();
    }
    listeningAfterSpeechRef.current = false;
    const speechPromise = speakText(
      assistantMessage,
      true,
      preferences.voiceMode,
      preferences.customVoiceId,
      LOGIN_MANUAL_SPEECH_OPTIONS
    );
    listeningAfterSpeechRef.current =
      assistantListeningEnabledRef.current;
    void speechPromise.then((started) => {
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

  function toggleAssistantAutoRead() {
    const next = !assistantAutoReadEnabledRef.current;
    assistantAutoReadEnabledRef.current = next;
    setAssistantAutoReadEnabled(next);
    if (!next) {
      listeningAfterSpeechRef.current = false;
      stopSpeaking();
      setAssistantSpeaking(false);
      setAssistantSpeechNotice(
        tr("自动朗读已关闭。")
      );
      if (assistantListeningEnabledRef.current) {
        scheduleLoginAssistantListen(120);
      }
      return;
    }
    setAssistantSpeechNotice(
      tr("自动朗读已开启。")
    );
    if (assistantMessage.trim()) {
      replayAssistantMessage();
    } else if (assistantListeningEnabledRef.current) {
      scheduleLoginAssistantListen(120);
    }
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
        return tr("定位到密码输入框");
      }
      if (action.field === "username") {
        return tr("定位到账号输入框");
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
        ? tr("重置账号 {account} 的密码", {
            account: maskLoginUsername(username)
          })
        : tr("重置密码");
    }
    if (action.type === "submit-login") {
      return tr("用账号 {account} 登录", {
        account: maskLoginUsername(username)
      });
    }
    if (action.type === "submit-register") {
      const roleLabel =
        role === "elder"
          ? tr("老人")
          : role === "family"
            ? tr("家属")
            : tr("后台管理员");
      return tr(
        "提交{role}注册：账号 {account}",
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
    if (
      action.type === "select-role" &&
      !action.switchToRegister
    ) {
      setAssistantPending(null);
      void executeLoginAssistantAction(action);
      return;
    }
    if (action.type === "reset-password") {
      setAssistantPending(null);
      setMode("login");
      setDisplayName(identityName);
      setAssistantCredentialMode("reset");
      announceLoginAssistant(
        tr(
          "已确认{name}。请填写账号和新密码，密码不会读出。",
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
          "即将为{name}注册账号{account}。请说“确认”。",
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
        "已确认{name}。请确认是否{action}。",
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
        tr("管理员请单独输入账号和密码。")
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
        tr("已确认{name}，正在找账号，请稍等。", {
          name: identityName
        }),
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
          "没找到账号，请核对姓名。"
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
        "找到账号{account}，正在登录。",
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
          "登录没完成，请再试一次。"
        )
      );
      return;
    }
    if (role === "elder") {
      setWakeSuppressed(false);
    }
  }

  async function tellManualLoginAndClose(
    message = tr("请自己输入账号和密码登录。")
  ) {
    const started = await announceLoginAssistant(
      message,
      false
    );
    if (started) {
      await waitForAssistantSpeechToFinish();
    } else {
      await new Promise((resolve) =>
        window.setTimeout(resolve, 900)
      );
    }
    closeLoginAssistant();
  }

  function updateRegistrationWizard(
    next: RegistrationWizardState | null
  ) {
    registrationWizardRef.current = next;
    setRegistrationWizard(next);
  }

  function startRegistrationWizard() {
    const next: RegistrationWizardState = {
      step: "account",
      username: "",
      password: "",
      confirmPassword: "",
      familyCode: "",
      members: []
    };
    setMode("register");
    setIdentityChosen(true);
    setRole("elder");
    setDisplayName(confirmedLoginName);
    setAssistantCredentialMode(null);
    setAssistantAccountGate(null);
    setAssistantPending(null);
    updateRegistrationWizard(next);
    announceLoginAssistant(
      tr(
        "请说您要注册的账号，3 到 24 位。字母和数字请逐位读，例如 A、B、C、一、二、三。"
      )
    );
  }

  function promptFinalAssistantRegistration(
    wizard: RegistrationWizardState
  ) {
    setUsername(wizard.username);
    setPassword(wizard.password);
    setConfirmPassword(wizard.confirmPassword);
    setFamilyCodeInput(wizard.familyCode);
    setDisplayName(confirmedLoginName);
    updateRegistrationWizard(null);
    setAssistantPending({
      action: { type: "submit-register" },
      phase: "final-confirm",
      identityName: confirmedLoginName
    });
    announceLoginAssistant(
      tr("资料已填好。请说“确认执行”。")
    );
  }

  async function finishRegistrationWizardFamilyCode(
    wizard: RegistrationWizardState,
    familyCode: string
  ) {
    const next = { ...wizard, familyCode };
    updateRegistrationWizard(next);
    setFamilyCodeInput(familyCode);
    setFamilyPreviewBusy(true);
    try {
      const preview = await previewFamilyMembers(familyCode);
      setFamilyMembers(preview.members);
      if (preview.members.length) {
        setFamilyConfirmed(false);
        updateRegistrationWizard({
          ...next,
          step: "confirmFamily",
          members: preview.members
        });
        announceLoginAssistant(
          tr(
            "这个家庭有{names}。确认加入吗？请说“对”或“不对”。",
            {
              names: preview.members
                .map((member) => member.displayName)
                .join("、")
            }
          )
        );
      } else {
        setFamilyConfirmed(true);
        promptFinalAssistantRegistration(next);
      }
    } catch {
      setFamilyMembers([]);
      setFamilyConfirmed(false);
      setSpeechNoticeForRegistrationError();
    } finally {
      setFamilyPreviewBusy(false);
    }
  }

  function setSpeechNoticeForRegistrationError() {
    updateRegistrationWizard({
      ...(registrationWizardRef.current || {
        step: "familyCode",
        username: "",
        password: "",
        confirmPassword: "",
        familyCode: "",
        members: []
      }),
      step: "familyCode"
    });
    announceLoginAssistant(
      tr("暂时查不到家庭成员，请稍后再说连接码。")
    );
  }

  function handleRegistrationWizardInput(
    wizard: RegistrationWizardState,
    input: string
  ) {
    const raw = input.trim();
    const compact = raw.replace(/\s+/g, "");
    if (/^(取消|算了|不注册了)$/.test(compact)) {
      updateRegistrationWizard(null);
      setAssistantPending(null);
      announceLoginAssistant(tr("好的，已取消注册。"));
      return;
    }
    if (wizard.step === "account") {
      const candidate = normalizeSpokenCredential(raw, {
        kind: "account"
      });
      if (!/^[a-z0-9_\u4e00-\u9fa5]{3,24}$/u.test(candidate)) {
        announceLoginAssistant(
          tr("账号需为 3 到 24 位字母、数字或中文，请再说一次。")
        );
        return;
      }
      setUsername(candidate);
      const next = { ...wizard, username: candidate, step: "password" as const };
      updateRegistrationWizard(next);
      announceLoginAssistant(
        tr(
          "请说密码，至少 6 位。字母和数字请逐位读，大小写请说清楚。"
        )
      );
      return;
    }
    if (wizard.step === "password") {
      const candidate = normalizeSpokenCredential(raw, {
        kind: "password"
      });
      if (candidate.length < 6) {
        announceLoginAssistant(
          tr("密码至少 6 位，请再说一次。")
        );
        return;
      }
      const next = {
        ...wizard,
        password: candidate,
        step: "confirmPassword" as const
      };
      updateRegistrationWizard(next);
      setPassword(candidate);
      announceLoginAssistant(
        tr("请再说一次密码。")
      );
      return;
    }
    if (wizard.step === "confirmPassword") {
      const candidate = normalizeSpokenCredential(raw, {
        kind: "password"
      });
      if (candidate !== wizard.password) {
        const next = {
          ...wizard,
          password: "",
          confirmPassword: "",
          step: "password" as const
        };
        updateRegistrationWizard(next);
        setPassword("");
        announceLoginAssistant(
          tr("两次密码不一致，请重新说密码。")
        );
        return;
      }
      const next = {
        ...wizard,
        confirmPassword: candidate,
        step: "familyCode" as const
      };
      updateRegistrationWizard(next);
      setConfirmPassword(candidate);
      announceLoginAssistant(
        tr(
          "请说家庭连接码，6 到 8 位字母或数字，请逐位读。"
        )
      );
      return;
    }
    if (wizard.step === "familyCode") {
      const code = normalizeSpokenCredential(raw, {
        kind: "familyCode"
      });
      if (code.length < 6 || code.length > 8) {
        announceLoginAssistant(
          tr("家庭连接码需要 6 到 8 位字母或数字。")
        );
        return;
      }
      void finishRegistrationWizardFamilyCode(wizard, code);
      return;
    }
    if (wizard.step === "confirmFamily") {
      if (/^(对|是|确认|没错|加入|confirm|yes)/.test(compact)) {
        setFamilyConfirmed(true);
        promptFinalAssistantRegistration(wizard);
        return;
      }
      if (/^(不对|不是|错|重新说|不加入|no)/.test(compact)) {
        const next = {
          ...wizard,
          familyCode: "",
          members: [],
          step: "familyCode" as const
        };
        updateRegistrationWizard(next);
        setFamilyMembers([]);
        setFamilyConfirmed(false);
        announceLoginAssistant(
          tr("请重新说家庭连接码。")
        );
        return;
      }
      announceLoginAssistant(
        tr("请说“对”确认加入，或说“不对”。")
      );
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
      tr("请先告诉我您的姓名，比如“我叫王阿姨”。")
    );
  }

  function beginExistingAccountLogin() {
    setAssistantAccountGate(null);
    setAssistantPending(null);
    setAssistantCredentialMode(null);
    setPassword("");
    setConfirmPassword("");
    setMode("login");
    if (!identityChosen) {
      setAssistantAccountGate("choose-login-role");
      announceLoginAssistant(
        tr("请先选身份：老人、家属或管理员。")
      );
      return;
    }
    if (role !== "elder") {
      void tellManualLoginAndClose();
      return;
    }
    if (confirmedLoginName) {
      void performAssistantAutoLogin(confirmedLoginName);
      return;
    }
    beginLoginIdentityVerification({
      type: "submit-login"
    });
  }

  function beginNewAccountRegistration() {
    setAssistantPending(null);
    setAssistantCredentialMode(null);
    setDisplayName(confirmedLoginName);
    setPassword("");
    setConfirmPassword("");
    setMode("register");
    if (!identityChosen) {
      setAssistantAccountGate("choose-role");
      announceLoginAssistant(
        tr("请先选身份：老人、家属或管理员。")
      );
      return;
    }
    if (role !== "elder") {
      void tellManualLoginAndClose(
        tr("请自己填写账号并注册。")
      );
      return;
    }
    if (confirmedLoginName) {
      startRegistrationWizard();
      return;
    }
    setAssistantAccountGate(null);
    setAssistantPending({
      action: {
        type: "select-role",
        role: "elder",
        switchToRegister: true
      },
      phase: "name-input"
    });
    announceLoginAssistant(
      tr("请先告诉我您的姓名，比如王阿姨。")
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
    if (selectedRole !== "elder") {
      void tellManualLoginAndClose();
      return;
    }
    setAssistantAccountGate("ask-login-help");
    announceLoginAssistant(
      tr(
        "需要我帮您登录，还是帮您注册？请说“登录”或“注册”。"
      )
    );
  }

  function requestLoginAssistantConfirmation(
    action: LoginAssistantAction
  ) {
    if (action.type === "account-status") {
      if (action.hasAccount) beginExistingAccountLogin();
      else beginNewAccountRegistration();
      return;
    }
    if (
      action.type === "select-role" &&
      !action.switchToRegister &&
      action.role !== "elder"
    ) {
      void executeLoginAssistantAction(action);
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
          tr("请先选身份：老人、家属或管理员。")
        );
        return;
      }
      if (role !== "elder") {
        void tellManualLoginAndClose();
        return;
      }
      setAssistantAccountGate("ask-account");
      announceLoginAssistant(
        tr("有账号吗？请说“有”或“没有”。")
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
          tr("请先选身份：老人、家属或管理员。")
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
        tr("请先选身份：老人、家属或管理员。")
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
        tr("请说您的姓名，我帮您登录或注册。密码不会被读出。")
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
            tr("请先选身份：老人、家属或管理员。")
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
            ? "已到登录页，请填写账号和密码。"
            : "已到注册页，请填写资料。"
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
      if (!action.switchToRegister) {
        if (action.role !== "elder") {
          setAssistantCredentialMode(null);
          await tellManualLoginAndClose();
          return;
        }
        setAssistantCredentialMode(null);
        setAssistantAccountGate("ask-login-help");
        announceLoginAssistant(
          tr(
            "需要我帮您登录，还是帮您注册？请说“登录”或“注册”。"
          )
        );
        return;
      }
      if (action.role === "elder") {
        startRegistrationWizard();
        return;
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
            ? "已到密码框。密码不会显示，也不会读出。"
            : "已到输入框，请填写资料。"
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
          tr("请先选身份：老人、家属或管理员。")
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
          tr("请先填好账号、姓名和两次新密码。")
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
          tr("请说您的姓名，比如王阿姨。")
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
          tr("请再说一次姓名。")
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
                ? "请填好账号和两次新密码。"
                : "请先填好账号和密码。密码请自行输入。"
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
            "{type}确认已收到，请再说一次“确认执行”。",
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
        tr("请再说一次“确认执行”。")
      );
      return;
    }
    await executeLoginAssistantAction(pending.action);
  }

  function handleLoginAssistantUtterance(input: string) {
    const activeRegistrationWizard =
      registrationWizardRef.current;
    if (activeRegistrationWizard) {
      handleRegistrationWizardInput(
        activeRegistrationWizard,
        input
      );
      return;
    }
    if (assistantCredentialMode) {
      const text = input.trim();
      const compact = text.replace(/\s+/g, "");
      if (/密码|password|비밀번호/i.test(text)) {
        announceLoginAssistant(
          tr("密码不要在语音里说，请在密码框输入。")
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
        /(?:账号是|账号叫|用户名是|用户名|账号)[：:\s]*(.+)$/u
      );
      if (accountMatch?.[1]) {
        const candidate = normalizeSpokenCredential(
          accountMatch[1],
          { kind: "account" }
        );
        if (/^[a-z0-9_\u4e00-\u9fa5]{3,24}$/u.test(candidate)) {
          setUsername(candidate);
          announceLoginAssistant(
            tr(
              "账号{account}已填好。请再填密码。",
              { account: candidate }
            )
          );
          return;
        }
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
          /(?:家庭连接码是|家庭码是|连接码是|家庭连接码|连接码|家庭码)[：:\s]*(.+)$/iu
        );
        if (familyCodeMatch?.[1]) {
          const code = normalizeSpokenCredential(
            familyCodeMatch[1],
            { kind: "familyCode" }
          );
          if (code.length >= 6 && code.length <= 8) {
            setFamilyCodeInput(code);
            announceLoginAssistant(
              tr("家庭连接码已填入注册助手表单。")
            );
            return;
          }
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
        tr("请填写资料。密码请自己在密码框输入。")
      );
      return;
    }
    if (assistantAccountGate === "ask-login-help") {
      const normalized = normalizeLoginVoiceText(input);
      if (
        /^(不用|不要|不需要|自己来|自己|不用了|no|아니|아니요)$/.test(
          normalized
        ) ||
        /自己(?:登录|注册|操作|来)|不用(?:帮|帮忙)|不要帮|不需要帮/.test(
          normalized
        )
      ) {
        setAssistantAccountGate(null);
        void tellManualLoginAndClose(
          tr("好，请自己输入账号和密码。")
        );
        return;
      }
      const wantsRegister =
        /注册|註冊|创建账号|创建新账号|新账号|新用户|第一次用|没有账号|没账号|没有账户|未注册|register|signup|회원가입/.test(
          normalized
        );
      const hasAccount =
        /有账号|有账户|已有账号|老账号|以前注册过/.test(
          normalized
        ) &&
        !/没有|没账号|没账户|未注册/.test(
          normalized
        );
      const wantsLogin =
        /登录|登陆|登入|signin|login|로그인/.test(normalized) ||
        hasAccount;
      if (wantsLogin && wantsRegister) {
        announceLoginAssistant(
          tr(
            "需要我帮您登录，还是帮您注册？请说“登录”或“注册”。"
          )
        );
        return;
      }
      if (wantsRegister) {
        setAssistantAccountGate(null);
        beginNewAccountRegistration();
        return;
      }
      if (wantsLogin) {
        if (hasAccount) {
          setAssistantAccountGate(null);
          beginExistingAccountLogin();
          return;
        }
        setAssistantAccountGate("ask-account");
        announceLoginAssistant(
          tr("有账号吗？请说“有”或“没有”。")
        );
        return;
      }
      announceLoginAssistant(
        tr(
          "需要我帮您登录，还是帮您注册？请说“登录”或“注册”。"
        )
      );
      return;
    }
    if (assistantAccountGate === "ask-account") {
      const normalized = normalizeLoginVoiceText(input);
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
        /没有|没账号|没账户|无账号|还没有|还没注册|未注册|第一次|没注册/.test(
          normalized
        )
      ) {
        beginNewAccountRegistration();
        return;
      }
      if (
        /有账号|有账户|已有账号|有老人账号|有家属账号|已经注册|注册过|^有[啊呀的]?$|^是的$|^有$/.test(
          normalized
        )
      ) {
        beginExistingAccountLogin();
        return;
      }
      announceLoginAssistant(
        tr("请说“有”或“没有”。")
      );
      return;
    }
    if (assistantAccountGate === "choose-role") {
      const normalized = normalizeLoginVoiceText(input);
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
        tr("请选身份：老人、家属或管理员。")
      );
      return;
    }
    if (assistantAccountGate === "choose-login-role") {
      const normalized = normalizeLoginVoiceText(input);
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
        tr("请说“老人”“家属”或“管理员”。")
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
          tr("请再说一次姓名。")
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
        tr("请说“对”或“不是”。")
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
        tr("没听明白，请再说一次。")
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
        tr("请说姓名，比如王阿姨。不要说密码。")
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
      tr("是“{name}”吗？请说“对”或“不是”。", { name })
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
      tr("请填好账号、姓名和两次新密码。")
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
        tr("请先填好账号和密码。密码不要说出来。")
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
        "将用{name}的账号登录。请说“确认”。",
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
        tr("请填写账号对应的姓名。")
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
        tr("新密码至少 6 位。")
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
        "即将重置{account}的密码。请说“确认”。",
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
        tr("请填写姓名或称呼。")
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
        tr("密码至少 6 位，请自己输入，不要说出来。")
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
    const speakTogglePrompt = (
      message: string,
      holdWakeForPrompt = false
    ) => {
      if (
        !state.profile.voiceEnabled ||
        !state.preferences.soundEnabled
      ) {
        if (holdWakeForPrompt) {
          releaseWakeAfterLoginSpeech(0);
        }
        return;
      }
      if (holdWakeForPrompt) {
        holdWakeDuringLoginSpeech();
      }
      startSpeechWithAutoplayRecovery({
        speak: () =>
          speakText(
            message,
            true,
            state.preferences.voiceMode,
            state.preferences.customVoiceId,
            LOGIN_MANUAL_SPEECH_OPTIONS
          ),
        onFinished: () => {
          if (holdWakeForPrompt) {
            releaseWakeAfterLoginSpeech();
          }
        }
      });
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
    holdWakeDuringLoginSpeech();
    setWakePreferenceEnabled(true);
    speakTogglePrompt(
      tr(
        "语音唤醒小智已开启，说“小智小智”即可唤醒。"
      ),
      true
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
              resetLoginAssistantFlow(true);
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
              resetLoginAssistantFlow(true);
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
                  <span className="field-hint">
                    {tr(
                      "加入后只查看已授权老人摘要，可在家庭账号中查看多位老人。"
                    )}
                  </span>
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
                  <span className="field-hint">
                    {tr(
                      "输入已有连接码会加入该家庭并建立独立健康档案；输入新连接码会创建新家庭。"
                    )}
                  </span>
                </label>
              )}
              {role !== "admin" &&
              familyCodeInput.replace(/[^A-Za-z0-9]/g, "")
                .length >= 6 ? (
                <div className="notice" aria-live="polite">
                  {familyPreviewBusy ? (
                    <>
                      <LoaderCircle
                        size={18}
                        className="spin"
                        aria-hidden="true"
                      />
                      <span>正在查看家庭成员…</span>
                    </>
                  ) : familyMembers.length ? (
                    <div>
                      <strong>这个家庭已有成员</strong>
                      <p>
                        {familyMembers
                          .map(
                            (member) =>
                              `${member.displayName}（${
                                member.role === "elder"
                                  ? "老人"
                                  : "家属"
                              }）`
                          )
                          .join("、")}
                      </p>
                      <button
                        type="button"
                        className="btn"
                        disabled={familyConfirmed}
                        onClick={() =>
                          setFamilyConfirmed(true)
                        }
                      >
                        {familyConfirmed
                          ? "已确认加入这个家庭"
                          : "确认加入这个家庭"}
                      </button>
                    </div>
                  ) : (
                    <span>这是新的家庭连接码，将创建新家庭。</span>
                  )}
                </div>
              ) : null}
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
                  {tr("帮您找账号，回答会自动朗读")}
                </small>
              </span>
            </span>
            <button
              type="button"
              className="icon-btn login-assistant-close"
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
          {registrationWizard ? (
            <div className="login-assistant-credential-form">
              <div className="login-assistant-form-head">
                <strong>帮您注册</strong>
                <small>请按小智提示逐项回答</small>
              </div>
              <div className="login-assistant-identity">
                <span>姓名</span>
                <strong>{confirmedLoginName || displayName}</strong>
              </div>
              <div className="login-assistant-identity">
                <span>账号</span>
                <strong>
                  {registrationWizard.username || "待填写"}
                </strong>
              </div>
              <div className="login-assistant-identity">
                <span>密码</span>
                <strong>
                  {registrationWizard.password
                    ? "已填写，隐藏显示"
                    : "待填写"}
                </strong>
              </div>
              {registrationWizard.familyCode ? (
                <div className="login-assistant-identity">
                  <span>家庭连接码</span>
                  <strong>
                    {registrationWizard.familyCode}
                  </strong>
                </div>
              ) : null}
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
                      ? "请说姓名"
                      : assistantPending.phase ===
                          "name-confirm"
                        ? "确认姓名"
                        : "请确认"
                  )}
                </strong>
              </div>
              <p>
                {assistantPending.phase === "name-input"
                  ? tr("请填写姓名或称呼，比如王阿姨。")
                  : assistantPending.phase ===
                      "name-confirm"
                    ? tr("是“{name}”吗？",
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
                  <span>{tr("当前姓名")}</span>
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
                    "当前姓名：{name}。",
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
                    "密码不会显示，也不会读出。"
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
                        tr("请再说一次姓名。")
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
                  "语音监听已关闭，可重新开启。"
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
              aria-pressed={assistantAutoReadEnabled}
              onClick={toggleAssistantAutoRead}
            >
              {assistantAutoReadEnabled ? (
                <>
                  <Volume2 size={17} aria-hidden="true" />
                  {tr("不自动朗读")}
                </>
              ) : (
                <>
                  <Volume2 size={17} aria-hidden="true" />
                  {tr("开启自动朗读")}
                </>
              )}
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
                "密码不会显示，也不会读出。"
              )}
            </small>
          </div>
        </aside>
      ) : null}
    </main>
  );
}
