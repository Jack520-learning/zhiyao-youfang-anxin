import {
  AlertTriangle,
  ArrowRight,
  HeartHandshake,
  LoaderCircle,
  LockKeyhole,
  Mic,
  Pill,
  Settings2,
  ShieldCheck,
  UserRound,
  UsersRound,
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
  stopSpeaking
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
import type { UserRole } from "../types";

export function AuthGate() {
  const loginAccount = useAppStore((state) => state.loginAccount);
  const registerAccount = useAppStore((state) => state.registerAccount);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [role, setRole] = useState<UserRole>("elder");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [familyCodeInput, setFamilyCodeInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loginAssistantOpen, setLoginAssistantOpen] = useState(false);
  const [wakeArmed, setWakeArmed] = useState(true);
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
    "ask-account" | "choose-role" | null
  >(null);
  const [assistantCredentialMode, setAssistantCredentialMode] =
    useState<"login" | "register" | null>(null);
  const [assistantNameInput, setAssistantNameInput] = useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const assistantOpenRef = useRef(false);
  const listeningAfterSpeechRef = useRef(false);
  const assistantListenTimerRef = useRef(0);
  const displayNameInputRef = useRef<HTMLInputElement>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const familyCodeInputRef = useRef<HTMLInputElement>(null);

  function resetLoginAssistantFlow() {
    setAssistantPending(null);
    setAssistantAccountGate(null);
    setAssistantCredentialMode(null);
    setConfirmedLoginName("");
    setAssistantNameInput("");
    setAssistantBusy(false);
  }

  const wake = useWakeWord({
    enabled: wakeArmed && !loginAssistantOpen,
    onWake: () => {
      setWakeArmed(false);
      setLoginAssistantOpen(true);
    }
  });

  const speech = useQwenSpeechRecognition(
    (transcript, metadata) => {
      if (!assistantOpenRef.current) return;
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
    setAssistantMessage("");
    setPassword("");
    setConfirmPassword("");
    announceLoginAssistant(
      tr(
        "我在。登录或注册时，请先确认姓名或称呼，再由小智表单统一填写账号和密码。密码默认隐藏。"
      )
    );
  }, [loginAssistantOpen]);

  useEffect(() => {
    const update = () => {
      if (
        getSpeechStatus() === "idle" &&
        assistantOpenRef.current &&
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

  useEffect(
    () => () => {
      window.clearTimeout(assistantListenTimerRef.current);
      assistantOpenRef.current = false;
      listeningAfterSpeechRef.current = false;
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
    const notificationPermission =
      source === "form" &&
      typeof Notification !== "undefined" &&
      Notification.permission === "default"
        ? Notification.requestPermission()
        : Promise.resolve(
            typeof Notification === "undefined"
              ? "denied"
              : Notification.permission
          );
    setBusy(true);
    const result =
      mode === "login"
        ? await loginAccount(username, password)
        : await registerAccount({
            username,
            password,
            displayName,
            role,
            familyCode: familyCodeInput
          });
    setBusy(false);
    if (!result.ok) {
      const message = tr(result.error || "操作没有完成，请重试");
      setError(message);
      return { ok: false, error: message };
    }
    const permission = await notificationPermission;
    if (permission === "granted" && role !== "admin") {
      const state = useAppStore.getState();
      const enabled = await subscribeToPush(state.familyCode, role);
      state.updatePreferences({ notificationsEnabled: enabled });
    }
    return { ok: true };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    await performSubmit("form");
  }

  function scheduleLoginAssistantListen(delay = 160) {
    window.clearTimeout(assistantListenTimerRef.current);
    assistantListenTimerRef.current = window.setTimeout(() => {
      if (!assistantOpenRef.current) return;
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

  function announceLoginAssistant(
    message: string,
    listenAfter = true
  ) {
    setAssistantMessage(message);
    listeningAfterSpeechRef.current = listenAfter;
    if (!listenAfter) return;
    const preferences = useAppStore.getState().preferences;
    void speakText(
      message,
      true,
      preferences.voiceMode,
      preferences.customVoiceId
    ).then((started) => {
      if (!started && listeningAfterSpeechRef.current) {
        listeningAfterSpeechRef.current = false;
        scheduleLoginAssistantListen(220);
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
    if (
      action.type === "submit-login" &&
      (!username.trim() || !password)
    ) {
      setAssistantPending(null);
      setMode("login");
      setAssistantCredentialMode("login");
      announceLoginAssistant(
        tr(
          "特殊信息已确认：{name}。现在请在小智登录助手的账号和密码区域填写信息；密码默认隐藏，不会朗读或记录。",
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
    if (isAccountSubmitAction(action)) {
      announceLoginAssistant(
        tr(
          "确认操作人：{name}。即将提交{type}：账号 {account}，密码已填写且不会显示或朗读。请核对后说“确认”，或点击确认按钮。",
          {
            name: identityName,
            account: maskLoginUsername(username),
            type: tr(
              action.type === "submit-login"
                ? "登录"
                : "注册"
            )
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
    setMode("register");
    beginLoginIdentityVerification({
      type: "select-role",
      role: selectedRole,
      switchToRegister: true
    });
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
      setAssistantAccountGate("ask-account");
      announceLoginAssistant(
        tr(
          "您有账号吗？有账号请说“有账号”，没有账号请说“没有账号”。我会根据您的选择继续帮助登录或注册。"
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
    listeningAfterSpeechRef.current = false;
    window.clearTimeout(assistantListenTimerRef.current);
    speech.stop();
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
    if (isAccountSubmitAction(action)) {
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
        if (!username.trim() || !password) {
          setAssistantPending(null);
          announceLoginAssistant(
            tr(
              "请先在小智表单中填写账号和密码。密码默认隐藏，语音不会收集密码，填写后再让我确认。"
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
          announceLoginAssistant(
            tr("已选择老人身份。")
          );
          return;
        }
        if (/我是家属|家属身份/.test(compact)) {
          setRole("family");
          announceLoginAssistant(
            tr("已选择家属身份。")
          );
          return;
        }
        if (/管理员|后台身份/.test(compact)) {
          setRole("admin");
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

  function closeLoginAssistant() {
    assistantOpenRef.current = false;
    listeningAfterSpeechRef.current = false;
    window.clearTimeout(assistantListenTimerRef.current);
    resetLoginAssistantFlow();
    setAssistantMessage("");
    setPassword("");
    setConfirmPassword("");
    speech.stop();
    stopSpeaking();
    setLoginAssistantOpen(false);
    setWakeArmed(true);
  }

  function confirmAssistantLoginForm() {
    listeningAfterSpeechRef.current = false;
    speech.stop();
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
    showLoginActionConfirmation(
      { type: "submit-login" },
      identityName
    );
  }

  function confirmAssistantRegistrationForm() {
    listeningAfterSpeechRef.current = false;
    speech.stop();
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
            "帮老人看懂药、按时服药，遇到用药风险及时提醒家人。登录后继续使用上次保存的用药档案。"
          )}
        </p>
        <div className="auth-trust-list">
          <span>
            <ShieldCheck size={20} aria-hidden="true" />
            {tr("安全核对与高风险求助边界")}
          </span>
          <span>
            <HeartHandshake size={20} aria-hidden="true" />
            {tr("只有授权家属能看到摘要")}
          </span>
          <span>
            <LockKeyhole size={20} aria-hidden="true" />
            {tr("本地保存，关闭网址后仍保留")}
          </span>
        </div>
        <div className="auth-login-wake-hint">
          <span className="auth-login-wake-icon" aria-hidden="true">
            <Mic size={20} />
          </span>
          <span>
            <strong>{tr("小智登录助手")}</strong>
            <small>
              {wake.supported
                ? tr(
                    "在登录页说“小智小智”即可唤醒，账号、密码等资料统一在小智表单填写，密码默认隐藏"
                  )
                : tr(
                    "当前浏览器不支持语音唤醒，请使用登录表单"
                  )}
            </small>
          </span>
        </div>
        {wake.error ? (
          <p className="auth-login-wake-error" role="status">
            {wake.error}
          </p>
        ) : null}
      </section>

      <section className="auth-card">
        <div className="auth-tabs" role="tablist" aria-label={tr("登录或注册")}>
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
              <fieldset className="auth-role-choice">
                <legend>{tr("选择身份")}</legend>
                <button
                  type="button"
                  className={role === "elder" ? "active" : ""}
                  aria-pressed={role === "elder"}
                  onClick={() => setRole("elder")}
                >
                  <UserRound size={24} aria-hidden="true" />
                  <span>
                    <strong>{tr("我是老人")}</strong>
                    <small>{tr("管理自己的用药档案")}</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={role === "family" ? "active" : ""}
                  aria-pressed={role === "family"}
                  onClick={() => setRole("family")}
                >
                  <UsersRound size={24} aria-hidden="true" />
                  <span>
                    <strong>{tr("我是家属")}</strong>
                    <small>{tr("凭家庭码查看摘要")}</small>
                  </span>
                </button>
                <button
                  type="button"
                  className={role === "admin" ? "active" : ""}
                  aria-pressed={role === "admin"}
                  onClick={() => setRole("admin")}
                >
                  <Settings2 size={24} aria-hidden="true" />
                  <span>
                    <strong>{tr("后台管理员")}</strong>
                    <small>{tr("管理账号、效果与质量评估")}</small>
                  </span>
                </button>
              </fieldset>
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
            {busy
              ? tr("正在处理…")
              : mode === "login"
                ? tr("进入我的档案")
                : tr("创建账号并进入")}
            <ArrowRight size={21} aria-hidden="true" />
          </button>
        </form>
        <p className="auth-footnote">
          账号由云端安全保存，可在手机、平板和电脑登录。家庭连接码请只告诉可信任的家人。
        </p>
      </section>
      {loginAssistantOpen ? (
        <aside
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
                  {tr("小智登录助手")}
                </strong>
                <small>
                  {tr("统一填写登录或注册资料，密码默认隐藏")}
                </small>
              </span>
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label={tr("关闭小智登录助手")}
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
          {assistantCredentialMode &&
          !assistantPending &&
          !assistantAccountGate ? (
            <div className="login-assistant-credential-form">
              <div className="login-assistant-form-head">
                <strong>
                  {tr(
                    assistantCredentialMode === "login"
                      ? "登录信息"
                      : "注册信息"
                  )}
                </strong>
                <small>
                  {tr(
                    "由小智登录助手填入，密码默认隐藏"
                  )}
                </small>
              </div>
              {assistantCredentialMode === "register" ? (
                <>
                  <div
                    className="login-assistant-role-picks"
                    role="group"
                    aria-label={tr("选择注册身份")}
                  >
                    {(
                      [
                        ["elder", "老人"],
                        ["family", "家属"],
                        ["admin", "后台管理员"]
                      ] as Array<[UserRole, string]>
                    ).map(([value, label]) => (
                      <button
                        type="button"
                        className={
                          role === value ? "active" : ""
                        }
                        aria-pressed={role === value}
                        key={value}
                        onClick={() => setRole(value)}
                      >
                        {tr(label)}
                      </button>
                    ))}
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
                <span>{tr("密码")}</span>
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
              {assistantCredentialMode === "register" ? (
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
                  {role !== "admin" ? (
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
                    : confirmAssistantRegistrationForm
                }
              >
                {tr(
                  assistantCredentialMode === "login"
                    ? "核对登录信息"
                    : "核对注册信息"
                )}
              </button>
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
            {speech.processing ? (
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
              disabled={!speech.supported || speech.processing}
              onClick={() => scheduleLoginAssistantListen(0)}
            >
              <Mic size={17} aria-hidden="true" />
              {tr("再说一次")}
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
