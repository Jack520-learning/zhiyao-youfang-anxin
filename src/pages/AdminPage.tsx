import {
  Activity,
  ClipboardCheck,
  Database,
  LoaderCircle,
  RefreshCw,
  Settings2,
  ShieldCheck,
  TrendingUp,
  UserRound,
  UsersRound
} from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { herbs } from "../catalog/herbs";
import { medicines } from "../catalog/medicines";
import { safetyScenarios } from "../evaluation/safetyScenarios";
import {
  AccountRequestError,
  fetchAdminOverview,
  fetchAdminFeedback,
  fetchAdminOperations,
  setAdminAccountDisabled,
  updateAdminFeedback,
  type AdminAccountSummary,
  type AdminOperations,
  type AdminOverview,
  type FeedbackRecord
} from "../lib/accountApi";
import { useAppStore } from "../store/useAppStore";
import { getAppLocale, tr } from "../lib/i18n";
import { useLocalizedPersonNames } from "../lib/nameLocalization";
import { toChineseErrorMessage } from "../lib/userMessage";
import { getHouseholdCode } from "../lib/workspaces";
import { getAdminAccountPresence } from "../lib/adminAccountPresence";

const roleLabels = {
  elder: "老人账号",
  family: "家属账号",
  admin: "后台管理员"
} as const;

const feedbackCategoryLabels: Record<
  FeedbackRecord["category"],
  string
> = {
  content: "药品或药材内容",
  ocr: "拍照或手写识别",
  reminder: "提醒或日期时间",
  sync: "账号或同步",
  voice: "语音输入或朗读",
  other: "其他问题"
};

const feedbackStatusLabels: Record<
  FeedbackRecord["status"],
  string
> = {
  new: "新反馈",
  in_progress: "处理中",
  resolved: "已解决"
};

const adminAuditActionLabels: Record<string, string> = {
  "account-disabled": "账号已停用",
  "account-restored": "账号已恢复",
  "account-deleted": "账号已删除",
  "content-review": "内容复核更新",
  "feedback-update": "反馈处理更新"
};

const reviewAuditStatusLabels: Record<string, string> = {
  pending: "待专业复核",
  approved: "复核通过",
  changes_requested: "需要修改",
  rejected: "复核退回"
};

const feedbackDraftStorageKey =
  "zhiyao-admin-feedback-drafts";

function readFeedbackDraftState(): {
  drafts: Record<string, string>;
  statuses: Record<string, FeedbackRecord["status"]>;
} {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(
        feedbackDraftStorageKey
      ) || "{}"
    ) as {
      drafts?: unknown;
      statuses?: unknown;
    };
    const drafts =
      parsed.drafts &&
      typeof parsed.drafts === "object"
        ? (parsed.drafts as Record<string, string>)
        : {};
    const statuses =
      parsed.statuses &&
      typeof parsed.statuses === "object"
        ? Object.fromEntries(
            Object.entries(
              parsed.statuses as Record<string, unknown>
            ).filter(
              ([, value]) =>
                value === "new" ||
                value === "in_progress" ||
                value === "resolved"
            )
          ) as Record<
            string,
            FeedbackRecord["status"]
          >
        : {};
    return { drafts, statuses };
  } catch {
    return { drafts: {}, statuses: {} };
  }
}

function formatAuditAction(action: string): string {
  return tr(
    adminAuditActionLabels[action] ||
      "后台管理操作"
  );
}

function formatAuditTarget(
  action: string,
  target: string
): string {
  if (action === "feedback-update") {
    return tr("用户问题反馈");
  }
  if (action === "content-review") {
    const separator = target.indexOf(":");
    const kind =
      separator >= 0
        ? target.slice(0, separator)
        : "";
    const itemName =
      separator >= 0
        ? target.slice(separator + 1)
        : target;
    return `${tr(
      kind === "herb" ? "中药材复核" : "药品复核"
    )}${itemName ? ` · ${itemName}` : ""}`;
  }
  return target;
}

function formatAuditDetail(
  action: string,
  detail: string
): string {
  const value = detail.trim();
  if (!value) return "";
  if (action === "feedback-update") {
    return tr(
      feedbackStatusLabels[
        value as FeedbackRecord["status"]
      ] || "处理状态已更新"
    );
  }
  if (action === "content-review") {
    return tr(
      reviewAuditStatusLabels[value] ||
        "复核状态已更新"
    );
  }
  if (/^[a-z0-9_-]+$/i.test(value)) {
    return tr("状态已更新");
  }
  return value;
}

export function AdminPage() {
  const navigate = useNavigate();
  const role = useAppStore((state) => state.role);
  const sessionAccountId = useAppStore((state) => state.sessionAccountId);
  const accounts = useAppStore((state) => state.accounts);
  const logoutAccount = useAppStore((state) => state.logoutAccount);
  const syncServerAccounts = useAppStore(
    (state) => state.syncServerAccounts
  );
  const currentAccount = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const sessionToken = currentAccount?.sessionToken || "";
  const [overview, setOverview] = useState<AdminOverview>();
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountSummary[]>([]);
  const [operations, setOperations] = useState<AdminOperations>();
  const [feedback, setFeedback] = useState<FeedbackRecord[]>([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState<
    Record<string, string>
  >(() => readFeedbackDraftState().drafts);
  const [feedbackStatuses, setFeedbackStatuses] = useState<
    Record<string, FeedbackRecord["status"]>
  >(() => readFeedbackDraftState().statuses);
  const [feedbackBusyId, setFeedbackBusyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const localizedPersonNames = useLocalizedPersonNames(
    adminAccounts.map((account) => account.displayName)
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        feedbackDraftStorageKey,
        JSON.stringify({
          drafts: feedbackDrafts,
          statuses: feedbackStatuses
        })
      );
    } catch {
      // Local storage may be unavailable in private browsing.
    }
  }, [feedbackDrafts, feedbackStatuses]);

  async function loadOverview(showLoading = true) {
    if (!sessionToken) {
      setError("当前管理员缺少有效会话，请重新登录。");
      setLoading(false);
      return;
    }
    if (showLoading) setLoading(true);
    setError("");
    try {
      const [result, operationResult, feedbackResult] =
        await Promise.all([
          fetchAdminOverview(sessionToken),
          fetchAdminOperations(sessionToken),
          fetchAdminFeedback(sessionToken)
        ]);
      setOverview(result.overview);
      setAdminAccounts(result.accounts);
      setOperations(operationResult.operations);
      setFeedback(feedbackResult.feedback);
      syncServerAccounts(result.accounts, sessionToken);
    } catch (loadError) {
      if (
        loadError instanceof AccountRequestError &&
        [401, 403].includes(loadError.status)
      ) {
        logoutAccount();
        return;
      }
      setError(
        toChineseErrorMessage(
          loadError,
          "后台数据加载失败"
        )
      );
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  useEffect(() => {
    if (role !== "admin") return;
    let cancelled = false;
    let refreshTimer = 0;

    const refresh = () => {
      if (cancelled) return;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        if (!cancelled) void loadOverview(false);
      }, 150);
    };

    void loadOverview();
    if (!sessionToken) return;

    const source = new EventSource(
      `/api/admin/events?token=${encodeURIComponent(sessionToken)}`
    );
    source.onmessage = refresh;
    const interval = window.setInterval(refresh, 10_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      cancelled = true;
      window.clearTimeout(refreshTimer);
      source.close();
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [role, sessionToken]);

  if (role !== "admin") return <Navigate to="/chat" replace />;

  async function toggleAccount(account: AdminAccountSummary) {
    if (!currentAccount?.sessionToken) return;
    setUpdatingId(account.id);
    try {
      await setAdminAccountDisabled(
        currentAccount.sessionToken,
        account.id,
        !account.disabled
      );
      await loadOverview();
    } catch (toggleError) {
      setError(
        toChineseErrorMessage(
          toggleError,
          "账号状态更新失败"
        )
      );
    } finally {
      setUpdatingId("");
    }
  }

  async function saveFeedback(feedbackItem: FeedbackRecord) {
    if (!currentAccount?.sessionToken) return;
    setFeedbackBusyId(feedbackItem.id);
    try {
      await updateAdminFeedback(currentAccount.sessionToken, {
        id: feedbackItem.id,
        status:
          feedbackStatuses[feedbackItem.id] || feedbackItem.status,
        resolution:
          feedbackDrafts[feedbackItem.id] ??
          feedbackItem.resolution ??
          ""
      });
      setFeedbackDrafts((current) => {
        const next = { ...current };
        delete next[feedbackItem.id];
        return next;
      });
      setFeedbackStatuses((current) => {
        const next = { ...current };
        delete next[feedbackItem.id];
        return next;
      });
      await loadOverview();
    } catch (saveError) {
      setError(
        toChineseErrorMessage(
          saveError,
          "反馈状态保存失败"
        )
      );
    } finally {
      setFeedbackBusyId("");
    }
  }

  const adminMetrics: Array<{
    label: string;
    value: number;
    note: string;
    icon: typeof UsersRound;
  }> = [
    {
      label: "账号总数",
      value: overview?.totalAccounts ?? 0,
      note: "个网站账号",
      icon: UsersRound
    },
    {
      label: "老人账号",
      value: overview?.elderAccounts ?? 0,
      note: "个用药档案",
      icon: UserRound
    },
    {
      label: "家属账号",
      value: overview?.familyAccounts ?? 0,
      note: "个协同账号",
      icon: Activity
    },
    {
      label: "已同步家庭",
      value: overview?.syncedFamilies ?? 0,
      note: "个家庭摘要",
      icon: Database
    },
    {
      label: "完整健康资料",
      value: overview?.completedHealthProfiles ?? 0,
      note: "位老人已建立基础资料",
      icon: UserRound
    },
    {
      label: "健康协同记录",
      value:
        (overview?.discomfortRecords ?? 0) +
        (overview?.medicationChangeRecords ?? 0) +
        (overview?.familyReplyRecords ?? 0),
      note: "条不适、变更与家属回应",
      icon: Activity
    }
  ];

  return (
    <div className="page admin-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">后台管理 · 系统治理</p>
          <h1 className="page-title">网站后台管理端</h1>
          <p className="page-description">
            管理网站账号，查看运行数据、内容规模、质量评估和使用效果。
          </p>
        </div>
        <button
          className="btn"
          type="button"
          disabled={loading}
          onClick={() => void loadOverview()}
        >
          {loading ? (
            <LoaderCircle
              size={19}
              className="spin"
              aria-hidden="true"
            />
          ) : (
            <RefreshCw size={19} aria-hidden="true" />
          )}
          刷新后台数据
        </button>
      </header>

      {error ? (
        <div className="notice warm" role="alert">
          {tr(error)}
        </div>
      ) : null}

      <section className="admin-stat-grid" aria-label="账号与家庭数据">
        {adminMetrics.map(({ label, value, note, icon: Icon }) => (
          <article className="card admin-stat" key={label}>
            <Icon size={24} aria-hidden="true" />
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </section>

      <div className="admin-content-grid admin-overview-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>网站内容概况</h2>
              <p>当前真实加载的药品、中药材和安全场景。</p>
            </div>
            <Database size={24} color="var(--primary)" aria-hidden="true" />
          </div>
          <div className="admin-content-list">
            <div>
              <strong>{medicines.length}</strong>
              <span>药品资料</span>
            </div>
            <div>
              <strong>{herbs.length}</strong>
              <span>中药材资料</span>
            </div>
            <div>
              <strong>{safetyScenarios.length}</strong>
              <span>安全评估场景</span>
            </div>
            <div>
              <strong>{overview?.medicationRecords ?? 0}</strong>
              <span>已同步用药记录</span>
            </div>
          </div>
          <div className="header-actions" style={{ marginTop: 18 }}>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => navigate("/evaluation")}
            >
              <ClipboardCheck size={19} aria-hidden="true" />
              打开质量评估
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => navigate("/impact")}
            >
              <TrendingUp size={19} aria-hidden="true" />
              打开效果评估
            </button>
          </div>
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>安全与运行状态</h2>
              <p>后台专用摘要，不进入家属端页面。</p>
            </div>
            <ShieldCheck size={24} color="var(--primary)" aria-hidden="true" />
          </div>
          <ul className="knowledge-list">
            <li>已停用账号：{overview?.disabledAccounts ?? 0} 个</li>
            <li>后台管理员：{overview?.adminAccounts ?? 0} 个</li>
            <li>家庭连接码：{overview?.linkedFamilies ?? 0} 个</li>
            <li>风险核查记录：{overview?.riskRecords ?? 0} 条</li>
            <li>健康资料更新时间：{overview?.lastHealthProfileUpdateAt ? new Date(overview.lastHealthProfileUpdateAt).toLocaleString(getAppLocale()) : "尚未更新"}</li>
            <li>
              最近刷新：
              {overview?.generatedAt
                ? new Date(overview.generatedAt).toLocaleString(getAppLocale())
                : tr("尚未加载")}
            </li>
          </ul>
        </section>
      </div>

      <div
        className="admin-content-grid admin-operations-layout"
        style={{ marginTop: 16 }}
      >
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>提醒与运行状态</h2>
              <p>只展示运行计数，不显示任何老人隐私正文。</p>
            </div>
            <ShieldCheck
              size={24}
              color="var(--primary)"
              aria-hidden="true"
            />
          </div>
          <div className="admin-operations-grid">
            <div>
              <strong>{operations?.subscribedFamilies ?? 0}</strong>
              <span>已建立提醒渠道的家庭</span>
            </div>
            <div>
              <strong>{operations?.elderSubscriptions ?? 0}</strong>
              <span>老人端通知订阅</span>
            </div>
            <div>
              <strong>{operations?.familySubscriptions ?? 0}</strong>
              <span>家属端通知订阅</span>
            </div>
            <div>
              <strong>{operations?.pushFailed ?? 0}</strong>
              <span>本次运行推送失败</span>
            </div>
            <div>
              <strong>{operations?.missingElderChannels ?? 0}</strong>
              <span>缺少老人提醒渠道</span>
            </div>
            <div>
              <strong>{operations?.openFeedback ?? 0}</strong>
              <span>待处理问题反馈</span>
            </div>
            <div>
              <strong>
                {overview?.elderFamilyMessageRecords ?? 0}
              </strong>
              <span>老人发给家属的消息</span>
            </div>
            <div>
              <strong>
                {overview?.unreadElderFamilyMessages ?? 0}
              </strong>
              <span>家属尚未读取的消息</span>
            </div>
            <div>
              <strong>
                {overview?.familyCallbackRequestRecords ?? 0}
              </strong>
              <span>回电请求</span>
            </div>
          </div>
          <p className="field-hint" style={{ marginTop: 12 }}>
            最近提醒扫描：
            {operations?.lastReminderRunAt
              ? new Date(
                  operations.lastReminderRunAt
                ).toLocaleString(getAppLocale())
              : tr("尚未记录")}
            {" · "}
            累计扫描 {operations?.reminderRuns ?? 0} 次
          </p>
        </section>

        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>管理员操作审计</h2>
              <p>记录账号治理、内容复核和反馈处理操作。</p>
            </div>
            <ClipboardCheck
              size={24}
              color="var(--primary)"
              aria-hidden="true"
            />
          </div>
          <div className="admin-audit-list">
            {(operations?.auditEvents || [])
              .slice(0, 12)
              .map((event) => {
                const target = formatAuditTarget(
                  event.action,
                  event.target
                );
                const detail = formatAuditDetail(
                  event.action,
                  event.detail
                );
                return (
                  <article key={event.id}>
                    <span>
                      <strong>
                        {formatAuditAction(
                          event.action
                        )}
                      </strong>
                      <small>
                        {target}
                        {detail ? ` · ${detail}` : ""}
                      </small>
                    </span>
                    <time dateTime={event.createdAt}>
                      {event.operator} ·{" "}
                      {new Date(
                        event.createdAt
                      ).toLocaleString(
                        getAppLocale()
                      )}
                    </time>
                  </article>
                );
              })}
            {!operations?.auditEvents?.length ? (
              <p className="field-hint">暂无管理员审计记录。</p>
            ) : null}
          </div>
        </section>
      </div>

      <section className="card card-pad" style={{ marginTop: 16 }}>
        <div className="section-heading">
          <div>
            <h2>问题反馈处理队列</h2>
            <p>
              用户反馈只记录问题描述和页面位置，不自动附带聊天或病例照片。
            </p>
          </div>
          <Settings2 size={23} color="var(--primary)" aria-hidden="true" />
        </div>
        <div className="admin-feedback-list">
          {feedback.slice(0, 20).map((item) => (
            <article key={item.id}>
              <div className="admin-feedback-head">
                <span>
                  <strong>
                    {tr(feedbackCategoryLabels[item.category])}
                  </strong>
                  <small>
                    {item.page} ·{" "}
                    {new Date(item.createdAt).toLocaleString(
                      getAppLocale()
                    )}{" "}
                    · {tr(item.role === "family" ? "家属端" : "老人端")}
                  </small>
                </span>
                <span className={`chip ${item.status === "resolved" ? "risk-low" : "risk-medium"}`}>
                  {tr(feedbackStatusLabels[item.status])}
                </span>
              </div>
              <p>{item.message}</p>
              <div className="admin-feedback-edit">
                <select
                  className="select"
                  value={
                    feedbackStatuses[item.id] || item.status
                  }
                  onChange={(event) =>
                    setFeedbackStatuses((current) => ({
                      ...current,
                      [item.id]: event.target.value as FeedbackRecord["status"]
                    }))
                  }
                >
                  <option value="new">
                    {tr("新反馈")}
                  </option>
                  <option value="in_progress">
                    {tr("处理中")}
                  </option>
                  <option value="resolved">
                    {tr("已解决")}
                  </option>
                </select>
                <input
                  className="input"
                  value={
                    feedbackDrafts[item.id] ??
                    item.resolution ??
                    ""
                  }
                  placeholder={tr("填写处理说明")}
                  onChange={(event) =>
                    setFeedbackDrafts((current) => ({
                      ...current,
                      [item.id]: event.target.value
                    }))
                  }
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={feedbackBusyId === item.id}
                  onClick={() => void saveFeedback(item)}
                >
                  {feedbackBusyId === item.id
                    ? tr("保存中…")
                    : item.status === "resolved" &&
                        !Object.prototype.hasOwnProperty.call(
                          feedbackDrafts,
                          item.id
                        ) &&
                        !Object.prototype.hasOwnProperty.call(
                          feedbackStatuses,
                          item.id
                        )
                      ? tr("再次更新处理结果")
                      : tr("保存处理结果")}
                </button>
              </div>
            </article>
          ))}
          {!feedback.length ? (
            <p className="field-hint">暂时没有问题反馈。</p>
          ) : null}
        </div>
      </section>

      <section className="card card-pad" style={{ marginTop: 16 }}>
        <div className="section-heading">
          <div>
            <h2>后台账号管理</h2>
            <p>可停用或恢复老人、家属账号；当前管理员账号不能停用。</p>
          </div>
          <Settings2 size={23} color="var(--primary)" aria-hidden="true" />
        </div>
        <div className="admin-account-list">
          {adminAccounts.map((account, accountIndex) => (
            <article className="admin-account-row" key={account.id}>
              <span className="admin-account-icon">
                {account.role === "family" ? (
                  <UsersRound size={21} />
                ) : (
                  <UserRound size={21} />
                )}
              </span>
              <span>
                <strong>
                  {getAppLocale() === "zh-CN"
                    ? account.displayName
                    : localizedPersonNames.values[accountIndex] || "…"}
                </strong>
                <small>
                  {tr(roleLabels[account.role])} · {account.username}
                  {account.role === "admin"
                    ? null
                    : ` · ${tr("家庭码 {code}", {
                        code:
                          getHouseholdCode(account) ||
                          tr("无")
                      })}`}
                </small>
              </span>
              <span
                className={`chip ${
                  getAdminAccountPresence(account) ===
                  "disabled"
                    ? "risk-medium"
                    : getAdminAccountPresence(account) ===
                        "offline"
                      ? "presence-offline"
                      : ""
                }`}
              >
                {tr(
                  {
                    disabled: "已停用",
                    online: "在线",
                    offline: "离线",
                    "signed-out": "未登录"
                  }[getAdminAccountPresence(account)]
                )}
              </span>
              {account.role !== "admin" ? (
                <button
                  className="btn"
                  type="button"
                  disabled={updatingId === account.id}
                  onClick={() => void toggleAccount(account)}
                >
                  {updatingId === account.id
                    ? tr("处理中…")
                    : account.disabled
                      ? tr("恢复")
                      : tr("停用")}
                </button>
              ) : (
                <span className="field-hint">当前管理员</span>
              )}
            </article>
          ))}
          {!adminAccounts.length && !loading ? (
            <p className="field-hint">暂无可管理账号。</p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
