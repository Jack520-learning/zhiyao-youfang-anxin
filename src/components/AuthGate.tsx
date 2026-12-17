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
  maskLoginUsername,
  parseLoginAssistantCommand,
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
    stage: 1 | 2;
  } | null>(null);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const assistantOpenRef = useRef(false);
  const listeningAfterSpeechRef = useRef(false);
  const assistantListenTimerRef = useRef(0);
  const displayNameInputRef = useRef<HTMLInputElement>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const familyCodeInputRef = useRef<HTMLInputElement>(null);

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
            "没有听清。请再说一次要操作的登录功能，或者手动输入账号和密码。"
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
    setAssistantPending(null);
    announceLoginAssistant(
      tr(
        "我在。您是要登录、注册，还是需要我帮忙定位输入框？账号和密码请手动输入，不要说出密码。"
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
            "当前浏览器不支持语音识别，请直接使用页面按钮和输入框。"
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
          "定位到账号输入框。请手动输入账号，不要用语音说出密码"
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
    return "";
  }

  function requestLoginAssistantConfirmation(
    action: LoginAssistantAction
  ) {
    if (action.type === "submit-login") {
      if (mode === "register") {
        setAssistantPending({
          action: { type: "switch-mode", mode: "login" },
          stage: 1
        });
        announceLoginAssistant(
          tr(
            "您当前在注册页面。请先确认切换到登录页面，可以吗？"
          )
        );
        return;
      }
      if (!username.trim() || !password) {
        setAssistantPending(null);
        announceLoginAssistant(
          tr(
            "请先手动填写账号和密码。为了保护账号安全，请不要用语音说出密码，填写后再让我确认登录。"
          )
        );
        return;
      }
      setAssistantPending({ action, stage: 1 });
      announceLoginAssistant(
        tr(
          "即将登录账号 {account}。密码已填写，不会显示或朗读。请核对后说“确认”，或点击确认按钮。",
          { account: maskLoginUsername(username) }
        )
      );
      return;
    }
    setAssistantPending({ action, stage: 1 });
    announceLoginAssistant(
      tr(
        "请特殊信息确认：{action}。确认后才会执行，不想操作请说“取消”。",
        { action: loginAssistantActionLabel(action) }
      )
    );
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
          "我可以帮您切换登录或注册、选择身份、定位输入框、清空表单，以及在您确认后提交登录。账号和密码必须手动输入，我也绝不会朗读密码。"
        )
      );
      return;
    }
    if (action.type === "switch-mode") {
      setMode(action.mode);
      setError("");
      announceLoginAssistant(
        tr(
          action.mode === "login"
            ? "已切换到登录页面。请手动输入账号和密码。"
            : "已切换到注册页面。请先选择身份，再手动填写资料。"
        )
      );
      return;
    }
    if (action.type === "select-role") {
      setRole(action.role);
      if (action.switchToRegister) {
        setMode("register");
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
            ? "已定位到密码输入框。请用键盘手动输入密码，我不会读取或朗读密码。"
            : "已定位到输入框，请手动填写。"
        )
      );
      return;
    }
    if (action.type === "submit-login") {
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
    if (pending.action.type === "submit-login") {
      if (pending.stage === 1) {
        setAssistantPending({ ...pending, stage: 2 });
        announceLoginAssistant(
          tr(
            "第一次确认已收到。登录属于敏感操作，请最后再说一次“确认执行”，或点击最终确认按钮。"
          )
        );
        return;
      }
      if (kind !== "final-confirm") {
        setAssistantPending(pending);
        announceLoginAssistant(
          tr(
            "还需要最后一次明确确认。请说“确认执行”，或者点击最终确认按钮。"
          )
        );
        return;
      }
    }
    await executeLoginAssistantAction(pending.action);
  }

  function handleLoginAssistantUtterance(input: string) {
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
          "我没有识别到具体操作。请不要说出密码；账号和密码请手动输入，也可以说“帮助”。"
        )
      );
      return;
    }
    requestLoginAssistantConfirmation(action);
  }

  function closeLoginAssistant() {
    assistantOpenRef.current = false;
    listeningAfterSpeechRef.current = false;
    window.clearTimeout(assistantListenTimerRef.current);
    setAssistantPending(null);
    speech.stop();
    stopSpeaking();
    setLoginAssistantOpen(false);
    setWakeArmed(true);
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
                    "在登录页说“小智小智”即可唤醒，账号和密码仍需手动输入"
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
                  {tr("只协助操作页面，不采集密码")}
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
          {assistantPending ? (
            <div className="login-assistant-confirm" role="alert">
              <div>
                <AlertTriangle size={18} aria-hidden="true" />
                <strong>{tr("特殊信息确认")}</strong>
              </div>
              <p>
                {loginAssistantActionLabel(
                  assistantPending.action
                )}
              </p>
              {assistantPending.action.type === "submit-login" ? (
                <small>
                  {tr(
                    "密码已填写，但不会显示、朗读或通过语音收集。"
                  )}
                </small>
              ) : null}
              <div className="login-assistant-confirm-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={assistantBusy}
                  onClick={() =>
                    void processLoginAssistantConfirmation(
                      assistantPending.action.type ===
                          "submit-login" &&
                        assistantPending.stage === 2
                        ? "final-confirm"
                        : "confirm"
                    )
                  }
                >
                  {assistantPending.action.type ===
                      "submit-login" &&
                  assistantPending.stage === 2
                    ? tr("最终确认登录")
                    : tr("确认执行")}
                </button>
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
                "请勿说出密码。账号、密码及验证码必须由您手动输入。"
              )}
            </small>
          </div>
        </aside>
      ) : null}
    </main>
  );
}
