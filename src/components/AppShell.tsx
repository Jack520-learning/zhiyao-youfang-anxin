import {
  ArrowLeftRight,
  BellRing,
  CircleUserRound,
  Cloud,
  CloudOff,
  FileHeart,
  House,
  LayoutDashboard,
  LogOut,
  MessageCircleHeart,
  Mic,
  Pill,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  UserRound,
  UsersRound,
  Volume2,
  VolumeX
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useCloudSync, type SyncStatus } from "../hooks/useCloudSync";
import { selectFamilyNotifications } from "../lib/familyNotifications";
import { setApiSessionToken } from "../lib/apiSession";
import { localTimeZone } from "../lib/time";
import { subscribeToPush } from "../lib/cloud";
import {
  isWakeWordSupported,
  useWakeWord
} from "../lib/useWakeWord";
import { useWakeWordPreference } from "../lib/wakeWordPreference";
import { useElderEntryAnnouncement } from "../lib/useElderEntryAnnouncement";
import { tr } from "../lib/i18n";
import { splitElderSideNavigation } from "../lib/sideNavOrder";
import { useLocalizedPersonNames } from "../lib/nameLocalization";
import { unlockSharedPlaybackAudioContext } from "../lib/playbackAudioContext";
import { speakText, stopSpeaking } from "../lib/speech";
import { startSpeechWithAutoplayRecovery } from "../lib/speechAutoplay";
import {
  extractTapReadText,
  isTapToReadExcluded,
  tapToReadSpeechScenario
} from "../lib/tapToRead";
import { useAppStore } from "../store/useAppStore";
import { AccountSwitcher } from "./AccountSwitcher";
import { AuthGate } from "./AuthGate";
import { FloatingSos } from "./FloatingSos";
import { HealthProfilePrompt } from "./HealthProfilePrompt";
import { SosModal } from "./SosModal";
import { ReminderOverlay } from "./ReminderOverlay";
import { SpeechPlaybackDock } from "./SpeechPlaybackDock";

interface NavItem {
  to: string;
  label: string;
  icon: typeof House;
  end?: boolean;
}

const elderNav: NavItem[] = [
  { to: "/today", label: "今日", icon: House, end: true },
  { to: "/medications", label: "用药", icon: Pill },
  { to: "/profile", label: "我的", icon: UserRound }
];

const familyNav: NavItem[] = [
  { to: "/family", label: "概览", icon: UsersRound },
  { to: "/safety", label: "风险", icon: ShieldAlert },
  { to: "/medications", label: "用药", icon: FileHeart },
  { to: "/profile", label: "授权", icon: CircleUserRound }
];

const adminNav: NavItem[] = [
  { to: "/admin", label: "后台概览", icon: LayoutDashboard },
  { to: "/evaluation", label: "质量评估", icon: ShieldAlert },
  { to: "/impact", label: "效果评估", icon: TrendingUp }
];

function syncLabel(status: SyncStatus): string {
  const labels: Record<SyncStatus, string> = {
    idle: tr("等待同步"),
    syncing: tr("正在同步"),
    synced: tr("已同步"),
    offline: tr("尚未同步"),
    error: tr("同步异常")
  };
  return labels[status];
}

function belongsToDiscovery(pathname: string): boolean {
  return (
    pathname === "/chat" ||
    pathname.startsWith("/catalog") ||
    pathname.startsWith("/herbs") ||
    pathname.startsWith("/multi-drug")
  );
}

export function AppShell() {
  const role = useAppStore((state) => state.role);
  const hydrated = useAppStore((state) => state.hydrated);
  const sessionAccountId = useAppStore((state) => state.sessionAccountId);
  const familyCode = useAppStore((state) => state.familyCode);
  const accounts = useAppStore((state) => state.accounts);
  const lastSyncedAt = useAppStore(
    (state) => state.lastSyncedAt
  );
  const lastLocalSaveAt = useAppStore(
    (state) => state.lastLocalSaveAt
  );
  const familyAlerts = useAppStore(
    (state) => state.familyAlerts
  );
  const familyReplies = useAppStore(
    (state) => state.familyReplies ?? []
  );
  const logoutAccount = useAppStore(
    (state) => state.logoutAccount
  );
  const preferences = useAppStore((state) => state.preferences);
  const voiceEnabled = useAppStore(
    (state) => state.profile.voiceEnabled
  );
  const syncStatus = useCloudSync();
  const navigate = useNavigate();
  const location = useLocation();
  const [sosOpen, setSosOpen] = useState(false);
  const [accountSwitcherOpen, setAccountSwitcherOpen] = useState(false);
  const [wakeArmed, setWakeArmed] =
    useWakeWordPreference();
  const [wakePromptHold, setWakePromptHold] =
    useState(false);
  const wakePromptReleaseTimerRef = useRef(0);
  const [tapToReadEnabled, setTapToReadEnabled] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem("zhiyao-tap-to-read") === "1"
  );
  const account = accounts.find(
    (item) => item.id === sessionAccountId
  );
  useEffect(
    () => () => {
      window.clearTimeout(
        wakePromptReleaseTimerRef.current
      );
    },
    []
  );
  useEffect(() => {
    setApiSessionToken(account?.sessionToken);
    return () => setApiSessionToken("");
  }, [account?.sessionToken]);

  useEffect(() => {
    let disposed = false;
    const removeListeners = () => {
      window.removeEventListener(
        "pointerdown",
        unlockAudio,
        true
      );
      window.removeEventListener(
        "keydown",
        unlockAudio,
        true
      );
    };
    function unlockAudio() {
      void unlockSharedPlaybackAudioContext().then(
        (context) => {
          if (!disposed && context?.state === "running") {
            removeListeners();
          }
        }
      );
    }
    window.addEventListener(
      "pointerdown",
      unlockAudio,
      true
    );
    window.addEventListener("keydown", unlockAudio, true);
    return () => {
      disposed = true;
      removeListeners();
    };
  }, []);
  const familyUnreadCount =
    role === "family"
      ? selectFamilyNotifications({
          familyAlerts,
          familyReplies,
          currentAccountId:
            account?.serverAccountId || account?.id || ""
        }).unreadCount
      : 0;
  const localizedAccountNames = useLocalizedPersonNames([
    account?.displayName || ""
  ]);
  const displayAccountName =
    localizedAccountNames.values[0] ||
    tr("本地账号");
  const pendingSync =
    role !== "admin" &&
    Date.parse(lastLocalSaveAt || "") >
      Date.parse(lastSyncedAt || "");
  const syncLabelText =
    pendingSync && syncStatus === "synced"
      ? tr("有待同步修改")
      : syncLabel(syncStatus);
  const wakeSupported = isWakeWordSupported();
  const entryAnnouncementWakeHold =
    useElderEntryAnnouncement({
      hydrated,
      sessionAccountId,
      role,
      wakeArmed,
      wakeSupported,
      voiceEnabled,
      soundEnabled: preferences.soundEnabled,
      voiceMode: preferences.voiceMode,
      customVoiceId: preferences.customVoiceId
    });
  const wake = useWakeWord({
    enabled:
      hydrated &&
      Boolean(sessionAccountId) &&
      role === "elder" &&
      wakeArmed &&
      !entryAnnouncementWakeHold &&
      !wakePromptHold &&
      location.pathname !== "/chat",
    onWake: () => {
      navigate("/chat?group=assistant&wake=1");
    }
  });

  useLayoutEffect(() => {
    document.body.dataset.theme = preferences.highContrast
      ? "high-contrast"
      : "standard";
    document.body.dataset.fontSize = preferences.fontScale;
  }, [preferences.fontScale, preferences.highContrast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    document.body.dataset.fixedView =
      location.pathname === "/chat" ? "chat" : "";
  }, [location.pathname]);

  useEffect(() => {
    const openEmergencyHelp = () => setSosOpen(true);
    window.addEventListener(
      "zhiyao-open-sos",
      openEmergencyHelp
    );
    return () =>
      window.removeEventListener(
        "zhiyao-open-sos",
        openEmergencyHelp
      );
  }, []);

  useEffect(() => {
    if (!sessionAccountId) return;
    const familyEnteredElderOnlyPage =
      location.pathname === "/today" ||
      location.pathname === "/home" ||
      location.pathname === "/chat" ||
      location.pathname === "/add-medication" ||
      location.pathname.startsWith("/reminder");
    if (role === "family" && familyEnteredElderOnlyPage) {
      navigate("/family", { replace: true });
    } else if (
      role === "elder" &&
      (["/family", "/admin", "/impact", "/evaluation", "/safety"].includes(
        location.pathname
      ) ||
        location.pathname.startsWith("/multi-drug"))
    ) {
      navigate(
        location.pathname.startsWith("/multi-drug") ||
          location.pathname === "/safety"
          ? "/medications"
          : "/today",
        { replace: true }
      );
    } else if (
      role === "admin" &&
      !["/admin", "/evaluation", "/impact"].includes(location.pathname)
    ) {
      navigate("/admin", { replace: true });
    }
  }, [location.pathname, navigate, role, sessionAccountId]);

  useEffect(() => {
    if (!sessionAccountId) return;
    const state = useAppStore.getState();
    const timeZone = localTimeZone();
    if (state.profile.timeZone !== timeZone) {
      state.updateProfile({ timeZone });
    }
  }, [sessionAccountId, role]);

  useEffect(() => {
    const active = role === "elder" && tapToReadEnabled;
    document.body.classList.toggle("tap-to-read-active", active);
    return () => {
      document.body.classList.remove("tap-to-read-active");
    };
  }, [role, tapToReadEnabled]);

  useEffect(() => {
    const applyTapToRead = (event: Event) => {
      const next = Boolean(
        (event as CustomEvent<boolean>).detail
      );
      window.localStorage.setItem(
        "zhiyao-tap-to-read",
        next ? "1" : "0"
      );
      setTapToReadEnabled(next);
      if (!next) stopSpeaking();
    };
    window.addEventListener("zhiyao-tap-to-read", applyTapToRead);
    return () =>
      window.removeEventListener(
        "zhiyao-tap-to-read",
        applyTapToRead
      );
  }, []);

  useEffect(() => {
    if (role !== "elder" || !tapToReadEnabled) return;
    const handleTapToRead = (event: MouseEvent) => {
      if (event.button !== 0) return;
      if (isTapToReadExcluded(event.target)) return;
      const text = extractTapReadText(event.target);
      if (!text) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      void speakText(
        text,
        true,
        preferences.voiceMode,
        preferences.customVoiceId,
        tapToReadSpeechScenario(text)
      );
    };
    document.addEventListener("click", handleTapToRead, true);
    return () =>
      document.removeEventListener("click", handleTapToRead, true);
  }, [
    role,
    tapToReadEnabled,
    preferences.voiceMode,
    preferences.customVoiceId
  ]);

  useEffect(() => {
    if (
      !sessionAccountId ||
      role === "admin" ||
      !preferences.notificationsEnabled
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void subscribeToPush(
        familyCode,
        role,
        account?.sessionToken
      ).catch(() => undefined);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    sessionAccountId,
    role,
    familyCode,
    preferences.notificationsEnabled,
    preferences.locale,
    preferences.chineseDialect,
    preferences.customDialectName,
    account?.sessionToken
  ]);

  if (!hydrated) {
    return (
      <div className="loading-screen" aria-live="polite">
        <div style={{ display: "grid", gap: 16, justifyItems: "center" }}>
          <span className="loading-mark">
            <Pill size={38} aria-hidden="true" />
          </span>
          <strong>{tr("正在打开您的安全用药档案")}</strong>
        </div>
      </div>
    );
  }

  if (!sessionAccountId) {
    return (
      <>
        <AuthGate />
        <SpeechPlaybackDock />
      </>
    );
  }

  const nav =
    role === "elder" ? elderNav : role === "family" ? familyNav : adminNav;
  const roleName =
    role === "elder"
      ? tr("老人端")
      : role === "family"
        ? tr("家属端")
        : tr("后台管理端");
  const brandSubtitle =
    role === "elder"
      ? tr("老人端 · 安心用药")
      : role === "family"
        ? tr("家属端 · 协同照护")
        : tr("后台管理端 · 系统管理");
  const tapToReadActive = role === "elder" && tapToReadEnabled;

  function toggleTapToRead() {
    setTapToReadEnabled((current) => {
      const next = !current;
      window.localStorage.setItem(
        "zhiyao-tap-to-read",
        next ? "1" : "0"
      );
      if (!next) stopSpeaking();
      return next;
    });
  }
  function toggleWakeArmed() {
    const next = !wakeArmed;
    setWakeArmed(next);
    const state = useAppStore.getState();
    const releaseWakePromptHold = () => {
      window.clearTimeout(
        wakePromptReleaseTimerRef.current
      );
      wakePromptReleaseTimerRef.current =
        window.setTimeout(
          () => setWakePromptHold(false),
          450
        );
    };
    if (next) {
      window.clearTimeout(
        wakePromptReleaseTimerRef.current
      );
      setWakePromptHold(true);
      wakePromptReleaseTimerRef.current =
        window.setTimeout(
          () => setWakePromptHold(false),
          20000
        );
    }
    if (
      state.profile.voiceEnabled &&
      state.preferences.soundEnabled
    ) {
      startSpeechWithAutoplayRecovery({
        speak: () =>
          speakText(
            tr(
              next
                ? "语音唤醒小智已开启，说“小智小智”即可唤醒。"
                : "语音唤醒小智已关闭。"
            ),
            true,
            state.preferences.voiceMode,
            state.preferences.customVoiceId
          ),
        onFinished: () => {
          if (next) releaseWakePromptHold();
        }
      });
    } else if (next) {
      releaseWakePromptHold();
    }
  }
  const elderSideNav =
    role === "elder"
      ? splitElderSideNavigation(nav)
      : undefined;
  const sideNavItems = elderSideNav?.beforeAssistant ?? nav;
  const trailingSideNavItems = elderSideNav?.afterAssistant ?? [];
  const renderSideNavItems = (items: NavItem[]) =>
    items.map(({ to, label, icon: Icon, end }) => (
      <NavLink
        key={to}
        to={to}
        end={end}
        className={({ isActive }) =>
          (to === "/chat" && belongsToDiscovery(location.pathname)) ||
          isActive ||
          (to === "/" && location.pathname === "/")
            ? "active"
            : ""
        }
      >
        <Icon size={21} aria-hidden="true" />
        {tr(label)}
        {role === "family" &&
        to === "/family" &&
        familyUnreadCount ? (
          <span
            className="nav-unread-badge"
            aria-label={tr("{count} 条未读", {
              count: familyUnreadCount
            })}
          >
            {familyUnreadCount > 99
              ? "99+"
              : familyUnreadCount}
          </span>
        ) : null}
      </NavLink>
    ));
  const sidebarAssist =
    role === "elder" ? (
      <section
        className="sidebar-assist-group"
        aria-label={tr("辅助功能")}
      >
        <p className="sidebar-assist-title">
          {tr("辅助功能")}
        </p>
        <button
          type="button"
          className={`sidebar-assist-button ${
            tapToReadActive ? "active" : ""
          }`}
          data-tap-read-toggle
          aria-pressed={tapToReadActive}
          aria-label={tr(
            tapToReadActive ? "关闭点读" : "开启点读"
          )}
          title={tr(
            tapToReadActive
              ? "点文字即可朗读"
              : "点击开启文字朗读"
          )}
          onClick={toggleTapToRead}
        >
          <span
            className="sidebar-assist-icon"
            aria-hidden="true"
          >
            {tapToReadActive ? (
              <Volume2 size={17} />
            ) : (
              <VolumeX size={17} />
            )}
          </span>
          <span className="sidebar-assist-copy">
            <strong>{tr("点读")}</strong>
          </span>
          <span
            className="sidebar-assist-state"
            aria-hidden="true"
          >
            {tr(
              tapToReadActive ? "已开启" : "已关闭"
            )}
          </span>
        </button>
        {role === "elder" &&
        location.pathname !== "/chat" ? (
          <button
            type="button"
            className={`sidebar-assist-button ${
              wakeArmed && wake.listening
                ? "active"
                : ""
            }`}
            aria-pressed={wakeArmed}
            aria-label={tr("语音唤醒“小智小智”")}
            title={
              !wake.supported
                ? tr("当前浏览器不支持语音唤醒")
                : wakeArmed
                  ? wake.listening
                    ? tr("正在等待“小智小智”")
                    : tr("打开页面后自动监听")
                  : tr("已暂停自动化唤醒，点击恢复")
            }
            disabled={!wake.supported}
            onClick={toggleWakeArmed}
          >
            <span
              className="sidebar-assist-icon"
              aria-hidden="true"
            >
              <Mic size={17} />
            </span>
            <span className="sidebar-assist-copy">
              <strong>
                {tr("语音唤醒“小智小智”")}
              </strong>
            </span>
            <span
              className="sidebar-assist-state"
              aria-hidden="true"
            >
              {tr(
                !wake.supported
                  ? "停用"
                  : wakeArmed
                    ? "已开启"
                    : "已关闭"
              )}
            </span>
          </button>
        ) : null}
      </section>
    ) : null;

  return (
    <div className="app-frame">
      <div className="app-layout">
        <aside
          className="side-panel"
          aria-label={tr("{role}侧边导航", { role: roleName })}
        >
          <div className="brand">
            <span className="brand-mark">
              <Pill size={26} aria-hidden="true" />
            </span>
            <div>
              <div className="brand-title">{tr("智药有方")}</div>
              <div className="brand-subtitle">
                {brandSubtitle}
              </div>
            </div>
          </div>
          <nav className="side-nav">
            {renderSideNavItems(sideNavItems)}
            {role === "elder" ? (
              <NavLink
                to="/chat?group=assistant"
                className={`assistant-shortcut ${
                  belongsToDiscovery(location.pathname) ? "active" : ""
                }`}
              >
                <MessageCircleHeart size={21} aria-hidden="true" />
                {tr("问药识药")}
              </NavLink>
            ) : null}
            {renderSideNavItems(trailingSideNavItems)}
          </nav>
          <div className="side-footer">
            {sidebarAssist}
            <div className="side-bottom">
            <div className="sync-pill" aria-live="polite">
              <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {syncStatus === "offline" || syncStatus === "error" ? (
                  <CloudOff size={17} aria-hidden="true" />
                ) : syncStatus === "syncing" ? (
                  <RefreshCw size={17} aria-hidden="true" />
                ) : (
                  <Cloud size={17} aria-hidden="true" />
                )}
                {syncLabelText}
              </span>
              <span
                className={`sync-dot ${syncStatus}`}
                aria-hidden="true"
              />
            </div>
            {role === "admin" ? (
              <button
                className="role-switch"
                type="button"
                onClick={() => {
                  logoutAccount();
                  navigate("/");
                }}
                aria-label={tr("退出后台")}
              >
                <span>
                  <strong>{roleName}</strong>
                  <br />
                  {displayAccountName} ·{" "}
                  {tr("退出后台")}
                </span>
                <LogOut
                  size={20}
                  aria-hidden="true"
                />
              </button>
            ) : (
              <button
                className="role-switch"
                type="button"
                onClick={() => setAccountSwitcherOpen(true)}
                aria-label={tr("切换登录账号")}
              >
                <span>
                  <strong>{roleName}</strong>
                  <br />
                  {displayAccountName} · {tr("点击切换")}
                </span>
                <ArrowLeftRight
                  size={20}
                  aria-hidden="true"
                />
              </button>
            )}
            </div>
          </div>
        </aside>

        <header className="mobile-topbar">
          <NavLink
            to={role === "elder" ? "/" : role === "family" ? "/family" : "/admin"}
            className="brand"
            aria-label={tr("智药有方")}
          >
            <span className="brand-mark">
              <Pill size={23} aria-hidden="true" />
            </span>
            <span className="brand-copy">
              <span className="brand-title">{tr("智药有方")}</span>
              <span className="brand-subtitle">{roleName}</span>
            </span>
          </NavLink>
          <div className="mobile-topbar-actions">
            <span
              className={`mobile-sync-status ${syncStatus}`}
              aria-label={syncLabelText}
              title={syncLabelText}
            >
              {syncStatus === "offline" || syncStatus === "error" ? (
                <CloudOff size={17} aria-hidden="true" />
              ) : syncStatus === "syncing" ? (
                <RefreshCw size={17} aria-hidden="true" />
              ) : (
                <Cloud size={17} aria-hidden="true" />
              )}
            </span>
            {role === "elder" && location.pathname !== "/chat" ? (
              <NavLink
                to="/chat?group=assistant"
                className="icon-btn mobile-assistant-button"
                aria-label={tr("打开问药识药")}
              >
                <MessageCircleHeart size={21} aria-hidden="true" />
              </NavLink>
            ) : null}
            {role === "elder" &&
            location.pathname !== "/chat" ? (
              <button
                type="button"
                className={`icon-btn wake-word-mobile ${
                  wakeArmed && wake.listening ? "active" : ""
                }`}
                disabled={!wake.supported}
                aria-label={tr("小智小智语音唤醒")}
                aria-pressed={wakeArmed}
                title={tr("小智小智语音唤醒")}
                onClick={toggleWakeArmed}
              >
                <Mic size={20} aria-hidden="true" />
              </button>
            ) : null}
            {role === "elder" ? (
              <button
                type="button"
                className={`icon-btn tap-to-read-mobile ${
                  tapToReadActive ? "active" : ""
                }`}
                data-tap-read-toggle
                aria-pressed={tapToReadActive}
                aria-label={tr(
                  tapToReadActive ? "关闭点读" : "开启点读"
                )}
                title={tr(
                  tapToReadActive ? "关闭点读" : "开启点读"
                )}
                onClick={toggleTapToRead}
              >
                {tapToReadActive ? (
                  <Volume2 size={20} aria-hidden="true" />
                ) : (
                  <VolumeX size={20} aria-hidden="true" />
                )}
              </button>
            ) : null}
            {role === "admin" ? (
              <button
                type="button"
                className="icon-btn"
                aria-label={tr("退出后台")}
                onClick={() => {
                  logoutAccount();
                  navigate("/");
                }}
              >
                <LogOut size={21} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                className="icon-btn"
                aria-label={tr("切换登录账号")}
                onClick={() =>
                  setAccountSwitcherOpen(true)
                }
              >
                {role === "elder" ? (
                  <UserRound size={21} />
                ) : (
                  <UsersRound size={21} />
                )}
              </button>
            )}
            {role === "elder" ? (
              <button
                type="button"
                className="icon-btn"
                aria-label={tr("打开紧急求助")}
                onClick={() => setSosOpen(true)}
              >
                <BellRing size={20} />
              </button>
            ) : role === "family" ? (
              <button
                type="button"
                className="icon-btn family-notification-mobile"
                aria-label={
                  familyUnreadCount
                    ? tr("提醒消息，{count} 条未读", {
                        count: familyUnreadCount
                      })
                    : tr("提醒消息")
                }
                onClick={() => {
                  if (location.pathname === "/family") {
                    window.dispatchEvent(
                      new Event(
                        "zhiyao-open-family-notifications"
                      )
                    );
                  } else {
                    navigate("/family?notifications=1");
                  }
                }}
              >
                <BellRing size={20} />
                {familyUnreadCount ? (
                  <span className="family-notification-badge">
                    {familyUnreadCount > 99
                      ? "99+"
                      : familyUnreadCount}
                  </span>
                ) : null}
              </button>
            ) : null}
          </div>
        </header>

        <main className="app-main">
          {role === "elder" &&
          location.pathname !== "/chat" &&
          wake.error ? (
            <div
              className="wake-word-error notice warm"
              role="alert"
            >
              {wake.error}
            </div>
          ) : null}
          <Outlet />
        </main>
      </div>

      {role === "elder" ? (
        <FloatingSos onOpen={() => setSosOpen(true)} />
      ) : null}
      {role !== "admin" ? (
        <HealthProfilePrompt key={sessionAccountId || "signed-out"} />
      ) : null}
      {role !== "admin" ? <SpeechPlaybackDock /> : null}
      <nav
        className="mobile-nav"
        aria-label={tr("{role}底部导航", { role: roleName })}
        style={{
          gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))`
        }}
      >
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              (to === "/chat" && belongsToDiscovery(location.pathname)) ||
              isActive
                ? "active"
                : ""
            }
          >
            <Icon size={23} aria-hidden="true" />
            <span>{tr(label)}</span>
          </NavLink>
        ))}
      </nav>

      {role === "elder" ? (
        <SosModal open={sosOpen} onClose={() => setSosOpen(false)} />
      ) : null}
      {role !== "admin" ? (
        <AccountSwitcher
          open={accountSwitcherOpen}
          onClose={() =>
            setAccountSwitcherOpen(false)
          }
        />
      ) : null}
      {role !== "admin" ? <ReminderOverlay /> : null}
    </div>
  );
}
