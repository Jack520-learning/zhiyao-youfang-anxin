import {
  AlertTriangle,
  BellRing,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  FileHeart,
  MessageCircleHeart,
  RefreshCw,
  ShieldAlert,
  UsersRound,
  X
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { markFamilyMessagesReadRemote } from "../lib/cloud";
import { RiskBadge } from "../components/RiskBadge";
import { FamilyHealthCharts } from "../components/FamilyHealthCharts";
import { FamilyRiskReviewButton } from "../components/FamilyRiskReviewButton";
import { FamilyAlertActions } from "../components/FamilyAlertActions";
import { FamilyMessagesPanel } from "../components/FamilyMessagesPanel";
import { FamilyEldersOverview } from "../components/FamilyEldersOverview";
import { FamilyHealthProfileCard } from "../components/FamilyHealthProfileCard";
import { MedicationAdherenceCard } from "../components/MedicationAdherenceCard";
import { MedicationSupplyCard } from "../components/MedicationSupplyCard";
import { formatChineseDate, getTodayDoses } from "../lib/time";
import { buildAdherenceReport } from "../lib/adherence";
import { getMedicationSupplyAlerts } from "../lib/medicationSupply";
import { discomfortSymptomLabel } from "../lib/discomfort";
import { missedDoseReasonLabel } from "../lib/missedDose";
import { useAppStore } from "../store/useAppStore";
import { familyAcknowledgementLabel } from "../lib/familyCare";
import {
  trackableRiskChecks,
  uniqueRiskChecksForSummary
} from "../lib/riskTracking";
import { selectFamilyNotifications } from "../lib/familyNotifications";
import {
  getAppLocale,
  listSeparator,
  translateDynamicText,
  tr
} from "../lib/i18n";
import {
  localizeFamilyAlertForScenario,
  localizeRiskCheckForScenario
} from "../lib/localizedFallback";
import { useLocalizedTexts } from "../lib/contentTranslation";
import {
  localizeMedicationValue,
  useLocalizedDrugNames,
  useLocalizedPersonNames
} from "../lib/nameLocalization";
import { getHouseholdCode } from "../lib/workspaces";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useAutoDismissValue } from "../lib/useAutoDismissValue";

function familyReplyKindLabel(
  kind: "message" | "callback" | "refill-request" | undefined
): string {
  if (kind === "callback") return tr("回电请求");
  if (kind === "refill-request") {
    return tr("开药或取药请求");
  }
  return tr("家庭消息");
}

export function FamilyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const role = useAppStore((state) => state.role);
  const profile = useAppStore((state) => state.profile);
  const familyCode = useAppStore((state) => state.familyCode);
  const medications = useAppStore((state) => state.medications);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const riskChecks = useAppStore((state) => state.riskChecks);
  const consent = useAppStore((state) => state.consent);
  const contacts = useAppStore((state) => state.emergencyContacts);
  const familyAlerts = useAppStore((state) => state.familyAlerts);
  const familyReplies = useAppStore(
    (state) => state.familyReplies ?? []
  );
  const accounts = useAppStore((state) => state.accounts);
  const sessionAccountId = useAppStore(
    (state) => state.sessionAccountId
  );
  const markFamilyRepliesRead = useAppStore(
    (state) => state.markFamilyRepliesRead
  );
  const storedDiscomfortRecords = useAppStore(
    (state) => state.discomfortRecords
  );
  const lastSyncedAt = useAppStore((state) => state.lastSyncedAt);
  const [notificationOpen, setNotificationOpen] =
    useState(false);
  const [notificationNotice, setNotificationNotice] =
    useAutoDismissValue("", (value) => !value.trim());
  const [newNotificationNotice, setNewNotificationNotice] =
    useState("");
  const notificationDialogRef =
    useDialogFocus<HTMLElement>(
      notificationOpen,
      () => setNotificationOpen(false)
    );
  const seenNotificationIdsRef = useRef<Set<string> | null>(
    null
  );
  const notificationTimerRef = useRef<number | undefined>(
    undefined
  );
  const doses = getTodayDoses(
    medications,
    doseEvents,
    new Date(),
    profile.timeZone
  );
  const taken = doses.filter((dose) => dose.status === "taken").length;
  const unconfirmed = doses.filter((dose) => dose.status === "pending").length;
  const adherence = buildAdherenceReport(medications, doseEvents, {
    days: 7,
    now: new Date(),
    timeZone: profile.timeZone
  });
  const supplyAlerts = consent.shareMedicationSummary
    ? getMedicationSupplyAlerts(medications)
    : [];
  const unresolvedRisks = uniqueRiskChecksForSummary(
    trackableRiskChecks(riskChecks)
  ).filter(
    (riskCheck) =>
      riskCheck.level === "high" ||
      riskCheck.level === "medium" ||
      riskCheck.level === "emergency"
  );
  const visibleRisks = consent.shareHighRisk
    ? unresolvedRisks
    : unresolvedRisks.filter((riskCheck) => riskCheck.level !== "high");
  const pendingReviewRisks = visibleRisks.filter(
    (riskCheck) => !riskCheck.familyReview
  );
  const reviewedRisks = visibleRisks.filter(
    (riskCheck) => riskCheck.familyReview
  );
  const doseUpdates = doses
    .filter((dose) => dose.recordedAt)
    .sort(
      (left, right) =>
        new Date(right.recordedAt || 0).getTime() -
        new Date(left.recordedAt || 0).getTime()
    )
    .slice(0, 5);
  const currentAccount = accounts.find(
    (account) => account.id === sessionAccountId
  );
  const householdCode = currentAccount
    ? getHouseholdCode(currentAccount)
    : familyCode;
  const currentAccountLookupId =
    currentAccount?.serverAccountId ||
    currentAccount?.id ||
    "";
  const {
    openAlerts,
    unreadReplies,
    unreadCount
  } = selectFamilyNotifications({
    familyAlerts,
    familyReplies,
    currentAccountId: currentAccountLookupId
  });
  const focusedAlertId =
    new URLSearchParams(location.search).get(
      "focusAlert"
    ) || "";
  const focusedAlert = focusedAlertId
    ? openAlerts.find(
        (alert) => alert.id === focusedAlertId
      )
    : undefined;
  const focusedAlertIndex = focusedAlert
    ? openAlerts.findIndex(
        (alert) => alert.id === focusedAlert.id
      )
    : -1;
  const visibleImmediateAlerts = focusedAlert
    ? openAlerts.slice(
        0,
        Math.max(5, focusedAlertIndex + 1)
      )
    : openAlerts.slice(0, 5);
  const handledAlerts = familyAlerts.filter((alert) => alert.handledAt);
  const doseMedicationNames = Array.from(
    new Set(doses.map((dose) => dose.medication.name))
  );
  const familyMedicationNames = Array.from(
    new Set([
      ...doseMedicationNames,
      ...(storedDiscomfortRecords ?? []).flatMap(
        (record) => record.medicationNames
      )
    ])
  );
  const localizedDoseMedicationNames =
    useLocalizedDrugNames(familyMedicationNames);
  const doseMedicationNameMap = new Map(
    familyMedicationNames.map((name, index) => [
      name,
      localizedDoseMedicationNames.values[index] || "…"
    ])
  );
  const displayDoseMedicationName = (name: string) =>
    getAppLocale() === "zh-CN"
      ? name
      : doseMedicationNameMap.get(name) || "…";
  const recentDiscomfortRecords = [
    ...(storedDiscomfortRecords ?? [])
  ]
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime()
    )
    .slice(0, 3);
  const personNames = Array.from(
    new Set(
      [
        profile.name,
        ...contacts.map((contact) => contact.name),
        ...familyAlerts.map((alert) => alert.handledBy || "")
      ].filter(Boolean)
    )
  );
  const localizedPeople = useLocalizedPersonNames(personNames);
  const personNameMap = new Map(
    personNames.map((name, index) => [
      name,
      localizedPeople.values[index] || "…"
    ])
  );
  const displayPersonName = (
    name: string | undefined,
    fallback = ""
  ) =>
    getAppLocale() === "zh-CN"
      ? name || fallback
      : name
        ? personNameMap.get(name) || "…"
        : fallback;
  const localizedProfileTerms = useLocalizedTexts(
    [...profile.conditions, ...profile.allergies],
    getAppLocale(),
    "content"
  );
  const displayConditionValues = profile.conditions.map(
    (condition, index) =>
      getAppLocale() === "zh-CN"
        ? condition
        : localizedProfileTerms.values[index] || condition
  );
  const displayAllergyValues = profile.allergies.map(
    (allergy, index) =>
      getAppLocale() === "zh-CN"
        ? allergy
        : localizedProfileTerms.values[
            profile.conditions.length + index
          ] || allergy
  );

  useEffect(() => {
    const openNotifications = () =>
      setNotificationOpen(true);
    window.addEventListener(
      "zhiyao-open-family-notifications",
      openNotifications
    );
    if (
      role === "family" &&
      new URLSearchParams(window.location.search).get(
        "notifications"
      ) === "1"
    ) {
      setNotificationOpen(true);
    }
    return () =>
      window.removeEventListener(
        "zhiyao-open-family-notifications",
        openNotifications
      );
  }, [role]);

  useEffect(() => {
    if (role !== "family") return;
    const currentIds = new Set([
      ...openAlerts.map((alert) => `alert:${alert.id}`),
      ...unreadReplies.map((reply) => `reply:${reply.id}`)
    ]);
    const seen = seenNotificationIdsRef.current;
    seenNotificationIdsRef.current = currentIds;
    if (!seen) return;
    const newAlert = openAlerts.find(
      (alert) => !seen.has(`alert:${alert.id}`)
    );
    const newReply = unreadReplies.find(
      (reply) => !seen.has(`reply:${reply.id}`)
    );
    if (!newAlert && !newReply) return;
    const message = newAlert
      ? tr("新提醒：{title}", {
          title: localizeFamilyAlertForScenario(newAlert)
            .title
        })
      : tr("新消息：{message}", {
          message: newReply?.message || ""
        });
    setNewNotificationNotice(message);
    window.clearTimeout(notificationTimerRef.current);
    notificationTimerRef.current = window.setTimeout(
      () => setNewNotificationNotice(""),
      5000
    );
  }, [
    currentAccountLookupId,
    familyAlerts,
    familyReplies,
    role
  ]);

  useEffect(
    () => () =>
      window.clearTimeout(notificationTimerRef.current),
    []
  );

  useEffect(() => {
    if (!focusedAlertId || !focusedAlert) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(
        `family-alert-${focusedAlert.id}`
      );
      if (!target) return;
      target.scrollIntoView?.({
        behavior: "smooth",
        block: "center"
      });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [familyCode, focusedAlert?.id, focusedAlertId]);

  async function markUnreadRepliesRead() {
    if (!unreadReplies.length) return;
    setNotificationNotice("");
    const ids = unreadReplies.map((reply) => reply.id);
    if (!currentAccount?.sessionToken) {
      setNotificationNotice(
        tr("当前账号尚未登录，无法同步已读状态。")
      );
      return;
    }
    try {
      await markFamilyMessagesReadRemote(
        familyCode,
        ids,
        currentAccount.sessionToken
      );
      markFamilyRepliesRead(ids);
      setNotificationNotice(
        tr("老人留言已标为已读，并同步到其他端。")
      );
    } catch {
      setNotificationNotice(
        tr("已读状态暂时没有同步，请稍后重试。")
      );
    }
  }

  if (role !== "family") {
    return (
      <div className="page">
        <div className="card card-pad">
          <h1 className="page-title">这是家属端页面</h1>
          <p className="page-description">请切换到家属端查看异常摘要。</p>
          <button className="btn btn-primary" type="button" onClick={() => navigate("/")}>
            返回老人端
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">
            {formatChineseDate(new Date(), profile.timeZone)} ·{" "}
            {tr("家属摘要")}
          </p>
          <h1 className="page-title">
            {displayPersonName(profile.name)} · {tr("今天还好吗？")}
          </h1>
          <p className="page-description">
            {tr(
              "这里只显示老人授权的摘要和需要介入的异常，不展示完整对话与逐条隐私日志。"
            )}
          </p>
        </div>
        <div className="family-header-actions">
          <button
            className="btn"
            type="button"
            onClick={() => navigate("/multi-drug")}
          >
            <ClipboardList size={18} aria-hidden="true" />
            {tr("多药对账")}
          </button>
          <span className="family-live-status" aria-live="polite">
            <RefreshCw size={15} aria-hidden="true" />
            {tr("实时同步")}
            {lastSyncedAt ? (
              <small>
                {new Date(lastSyncedAt).toLocaleTimeString(getAppLocale(), {
                  timeZone: profile.timeZone,
                  hour: "2-digit",
                  minute: "2-digit"
                })}
              </small>
            ) : null}
          </span>
          <button
            className="icon-btn family-notification-button"
            type="button"
            aria-label={
              unreadCount
                ? tr("提醒消息，{count} 条未读", {
                    count: unreadCount
                  })
                : tr("提醒消息")
            }
            title={
              unreadCount
                ? tr("提醒消息，{count} 条未读", {
                    count: unreadCount
                  })
                : tr("提醒消息")
            }
            onClick={() => setNotificationOpen(true)}
          >
            <BellRing size={22} aria-hidden="true" />
            {unreadCount ? (
              <span className="family-notification-badge">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            ) : null}
          </button>
          <span className="family-code">{householdCode}</span>
        </div>
      </header>

      {newNotificationNotice ? (
        <div
          className="notice notice-with-action family-notification-notice"
          role="status"
          aria-live="polite"
        >
          <BellRing size={19} aria-hidden="true" />
          <span>{newNotificationNotice}</span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setNewNotificationNotice("");
              setNotificationOpen(true);
            }}
          >
            {tr("查看")}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {notificationOpen ? (
        <div
          className="family-notification-backdrop"
          role="presentation"
          onMouseDown={() => setNotificationOpen(false)}
        >
          <aside
            ref={notificationDialogRef}
            className="family-notification-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="family-notification-title"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >
            <header className="family-notification-head">
              <div>
                <p className="eyebrow">
                  {tr("提醒中心")}
                </p>
                <h2 id="family-notification-title">
                  {tr("提醒与未读消息")}
                </h2>
                <p>
                  {unreadCount
                    ? tr("共 {count} 条未读或待处理", {
                        count: unreadCount
                      })
                    : tr("暂无未读提醒")}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label={tr("关闭提醒中心")}
                onClick={() =>
                  setNotificationOpen(false)
                }
              >
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            {notificationNotice ? (
              <div className="notice" role="status">
                <CheckCircle2
                  size={18}
                  aria-hidden="true"
                />
                {notificationNotice}
              </div>
            ) : null}
            <div className="family-notification-sections">
              {openAlerts.length ? (
                <section>
                  <h3>
                    <AlertTriangle
                      size={18}
                      aria-hidden="true"
                    />
                    {tr("待处理提醒")}
                    <span>{openAlerts.length}</span>
                  </h3>
                  {openAlerts.map((alert) => {
                    const copy =
                      localizeFamilyAlertForScenario(
                        alert
                      );
                    return (
                      <article
                        className="family-notification-item alert"
                        key={alert.id}
                      >
                        <div>
                          <strong>{copy.title}</strong>
                          <p>{copy.message}</p>
                          <time dateTime={alert.createdAt}>
                            {new Date(
                              alert.createdAt
                            ).toLocaleString(
                              getAppLocale(),
                              {
                                timeZone:
                                  profile.timeZone
                              }
                            )}
                          </time>
                        </div>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            setNotificationOpen(false);
                            setNotificationNotice("");
                            navigate(
                              `/family?focusAlert=${encodeURIComponent(
                                alert.id
                              )}`,
                              { replace: true }
                            );
                          }}
                        >
                          {tr("去处理")}
                        </button>
                      </article>
                    );
                  })}
                </section>
              ) : null}
              {unreadReplies.length ? (
                <section>
                  <h3>
                    <MessageCircleHeart
                      size={18}
                      aria-hidden="true"
                    />
                    {tr("未读消息")}
                    <span>{unreadReplies.length}</span>
                  </h3>
                  {unreadReplies.map((reply) => (
                    <article
                      className="family-notification-item message"
                      key={reply.id}
                    >
                      <div>
                        <strong>
                          {displayPersonName(
                            reply.sentBy,
                            tr("老人")
                          )}{" "}
                          ·{" "}
                          {familyReplyKindLabel(
                            reply.kind
                          )}
                        </strong>
                        <p>{reply.message}</p>
                        <time dateTime={reply.createdAt}>
                          {new Date(
                            reply.createdAt
                          ).toLocaleString(
                            getAppLocale(),
                            {
                              timeZone:
                                profile.timeZone
                            }
                          )}
                        </time>
                      </div>
                    </article>
                  ))}
                  <button
                    type="button"
                    className="btn family-mark-read-button"
                    onClick={() =>
                      void markUnreadRepliesRead()
                    }
                  >
                    <Check size={17} aria-hidden="true" />
                    {tr("留言全部标为已读")}
                  </button>
                </section>
              ) : null}
              {!unreadCount ? (
                <div className="family-notification-empty">
                  <CheckCircle2
                    size={24}
                    aria-hidden="true"
                  />
                  {tr("目前没有需要查看的提醒")}
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      ) : null}

      <FamilyEldersOverview />

      <div className="family-grid">
        <section className="card metric">
          <div className="metric-label">{tr("今日已确认服药")}</div>
          <div className="metric-value">{taken}</div>
          <div className="metric-note">
            {tr("共 {count} 个用药窗口", { count: doses.length })}
          </div>
        </section>
        <section className="card metric">
          <div className="metric-label">{tr("尚未确认")}</div>
          <div className="metric-value" style={{ color: unconfirmed ? "var(--amber)" : undefined }}>
            {unconfirmed}
          </div>
          <div className="metric-note">{tr("未操作不等于明确漏服")}</div>
        </section>
        <section className="card metric">
          <div className="metric-label">{tr("需要家人处理")}</div>
          <div className="metric-value" style={{ color: pendingReviewRisks.length ? "var(--red)" : undefined }}>
            {pendingReviewRisks.length}
          </div>
          <div className="metric-note">
            {reviewedRisks.length
              ? tr("另有 {count} 项已核对，风险仍保留", {
                  count: reviewedRisks.length
                })
              : tr("高危提示不可由家属关闭")}
          </div>
        </section>
      </div>

      <FamilyHealthProfileCard profile={profile} />

      {consent.shareMissedDose ? (
        <MedicationAdherenceCard
          report={adherence}
          timeZone={profile.timeZone}
          title="本周用药小结"
          weeklySentence
          onOpenMedication={(medicationId) =>
            navigate(`/medications/${medicationId}`)
          }
        />
      ) : null}

      <MedicationSupplyCard
        alerts={supplyAlerts}
        onOpenMedication={(medicationId) =>
          navigate(`/medications/${medicationId}`)
        }
      />

      <FamilyHealthCharts
        medications={medications}
        doseEvents={doseEvents}
        riskChecks={riskChecks}
        timeZone={profile.timeZone}
        shareMedicationSummary={consent.shareMedicationSummary}
        shareMissedDose={consent.shareMissedDose}
        shareHighRisk={consent.shareHighRisk}
      />

      {consent.shareMissedDose ? (
        <section
          className="card card-pad family-dose-updates"
          aria-live="polite"
        >
          <div className="section-heading">
            <div>
            <h2>{tr("今日服药动态")}</h2>
              <p>
                老人确认、取消确认或记录漏服后，这里会按最新状态更新。
              </p>
            </div>
            <Clock3 size={22} color="var(--primary)" aria-hidden="true" />
          </div>
          {doseUpdates.length ? (
            <div className="family-dose-update-list">
              {doseUpdates.map((dose) => {
                const wasCancelled =
                  dose.status === "pending" &&
                  Boolean(dose.note?.includes("取消"));
                const statusLabel = wasCancelled
                  ? tr("取消确认")
                  : dose.status === "taken"
                    ? tr("已确认服用")
                    : dose.status === "skipped"
                      ? tr("记录未服用")
                      : dose.status === "unsure"
                        ? tr("状态不确定")
                        : dose.status === "later"
                          ? tr("稍后提醒")
                          : tr("等待确认");
                return (
                  <article
                    className={`family-dose-update ${dose.status} ${
                      wasCancelled ? "cancelled" : ""
                    }`}
                    key={dose.doseId}
                  >
                    <span
                      className="family-dose-update-icon"
                      aria-hidden="true"
                    >
                      <Clock3 size={18} />
                    </span>
                    <div>
                      <div className="family-dose-update-title">
                        <strong>
                          {displayDoseMedicationName(
                            dose.medication.name
                          )}
                        </strong>
                        <span>{statusLabel}</span>
                      </div>
                      <p>
                        {dose.reason
                          ? `${missedDoseReasonLabel(
                              dose.reason
                            )}${
                              dose.reasonNote
                                ? ` · ${dose.reasonNote}`
                                : ""
                            }`
                          : dose.note
                          ? translateDynamicText(dose.note)
                          :
                          `${localizeMedicationValue(
                            dose.medication.dosage
                          )} · ${
                            wasCancelled
                              ? tr("已恢复为尚未确认")
                              : tr("老人已在老人端更新")
                          }`}
                      </p>
                    </div>
                    <time dateTime={dose.recordedAt}>
                      {new Date(dose.recordedAt || "").toLocaleTimeString(
                        getAppLocale(),
                        {
                          timeZone: profile.timeZone,
                          hour: "2-digit",
                          minute: "2-digit"
                        }
                      )}
                    </time>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="notice">
              <Clock3 size={20} aria-hidden="true" />
              老人今天还没有提交服药状态。未操作不等于漏服。
            </div>
          )}
        </section>
      ) : null}

      {!consent.shareMedicationSummary ? (
        <div className="notice warm" style={{ marginTop: 16 }}>
          <ShieldAlert size={21} aria-hidden="true" />
          老人暂未共享当前用药摘要。这里只显示已获授权的异常和提醒信息。
        </div>
      ) : null}

      <div style={{ marginTop: 16 }}>
        <FamilyMessagesPanel />
      </div>

      {familyAlerts.length ? (
        <section className="card card-pad" style={{ marginTop: 16 }}>
          <div className="section-heading">
            <div>
              <h2>{tr("家人收到的即时信息")}</h2>
              <p>
                {tr(
                  "老人主动求助、请家人开药或记录身体不适时，这里会显示最新信息。"
                )}
              </p>
            </div>
            <BellRing size={22} color="var(--red)" aria-hidden="true" />
          </div>
          <div style={{ display: "grid", gap: 9 }}>
            {visibleImmediateAlerts.map((alert) => {
              const copy = localizeFamilyAlertForScenario(alert);
              const isRefill = alert.type === "refill";
              return (
              <div
                id={`family-alert-${alert.id}`}
                className={`risk-card ${
                  isRefill ? "medium" : "high"
                }`}
                key={alert.id}
              >
                <div className="message-risk-top">
                  <h3>{copy.title}</h3>
                  <span className="record-time">
                    {new Date(alert.createdAt).toLocaleString(getAppLocale(), {
                      timeZone: profile.timeZone
                    })}
                  </span>
                </div>
                <p>{copy.message}</p>
                <FamilyAlertActions
                  alert={alert}
                  familyCode={familyCode}
                />
              </div>
              );
            })}
            {!openAlerts.length ? (
              <div className="notice">
                <CheckCircle2 size={20} aria-hidden="true" />
                {tr("当前没有待处理的不适、求助或开药提醒。")}
              </div>
            ) : null}
          </div>
          {handledAlerts.length ? (
            <details style={{ marginTop: 14 }}>
              <summary className="text-link">
                查看已处理记录（保留 15 天）
              </summary>
              <div style={{ display: "grid", gap: 9, marginTop: 10 }}>
                {handledAlerts.slice(0, 10).map((alert) => {
                  const copy = localizeFamilyAlertForScenario(alert);
                  return (
                  <div className="risk-card medium" key={alert.id}>
                    <div className="message-risk-top">
                      <h3>{copy.title}</h3>
                      <span className="chip">
                        {tr("已处理")} ·{" "}
                        {displayPersonName(
                          alert.handledBy,
                          tr("家属")
                        )}
                      </span>
                    </div>
                    <p>{copy.message}</p>
                    {alert.acknowledgement ||
                    alert.handlingNote ? (
                      <div className="family-alert-status">
                        <CheckCircle2
                          size={17}
                          aria-hidden="true"
                        />
                        <span>
                          {familyAcknowledgementLabel(
                            alert.acknowledgement
                          ) || tr("已处理")}
                          {alert.handlingNote
                            ? ` · ${alert.handlingNote}`
                            : ""}
                        </span>
                      </div>
                    ) : null}
                    <small>
                      {tr("处理时间：")}
                      {alert.handledAt
                        ? new Date(alert.handledAt).toLocaleString(getAppLocale(), {
                            timeZone: profile.timeZone
                          })
                        : tr("未记录")}
                    </small>
                  </div>
                  );
                })}
              </div>
            </details>
          ) : null}
        </section>
      ) : null}

      <div className="family-content-grid">
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>{tr("最先需要处理")}</h2>
              <p>按风险和时间排序，不用查看全部日志。</p>
            </div>
            <AlertTriangle size={23} color="var(--amber)" aria-hidden="true" />
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {visibleRisks.length ? (
              visibleRisks.slice(0, 3).map((riskCheck) => {
                const displayRisk = localizeRiskCheckForScenario(
                  riskCheck,
                  medications
                );
                return (
                  <article className={`risk-card ${displayRisk.level}`} key={displayRisk.id}>
                    <div className="message-risk-top">
                      <h3>{displayRisk.title}</h3>
                      <RiskBadge level={displayRisk.level} />
                    </div>
                    <p>{displayRisk.summary}</p>
                    <p>{displayRisk.nextStep}</p>
                    <FamilyRiskReviewButton riskCheck={riskCheck} />
                  </article>
                );
              })
            ) : unconfirmed ? (
              <article className="risk-card medium">
                <h3>有 {unconfirmed} 次用药尚未确认</h3>
                <p>请先联系老人确认是否已经服用，不要在家属端代替老人点击已服。</p>
              </article>
            ) : (
              <div className="notice">
                <CalendarCheck size={20} aria-hidden="true" />
                今天暂时没有需要立即介入的异常。普通成功服药不会逐条打扰您。
              </div>
            )}
          </div>
          <button className="btn" type="button" style={{ marginTop: 14 }} onClick={() => navigate("/safety")}>
            查看全部风险提醒
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </section>

        <aside style={{ display: "grid", gap: 14 }}>
          <section className="card card-pad">
            <div className="section-heading">
              <div>
                <h2 style={{ fontSize: 19 }}>{tr("复诊摘要")}</h2>
                <p>
                  {tr("当前药物、疾病、过敏和服药后不适记录")}
                </p>
              </div>
              <FileHeart size={22} color="var(--primary)" aria-hidden="true" />
            </div>
            <div className="chip-row">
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
            <div className="visit-discomfort-section">
              <h3>{tr("近期服药后不适")}</h3>
              {recentDiscomfortRecords.length ? (
                <div className="visit-discomfort-list">
                  {recentDiscomfortRecords.map((record) => {
                    const symptomText = record.symptoms
                      .map(discomfortSymptomLabel)
                      .join(listSeparator());
                    const medicationText = record.medicationNames
                      .map(displayDoseMedicationName)
                      .join(listSeparator());
                    return (
                      <article key={record.id}>
                        <div>
                          <strong>
                            {symptomText || tr("其他")}
                          </strong>
                          <time dateTime={record.createdAt}>
                            {new Date(
                              record.createdAt
                            ).toLocaleString(getAppLocale(), {
                              timeZone: profile.timeZone
                            })}
                          </time>
                        </div>
                        {medicationText ? (
                          <p>
                            {tr("当时用药：{names}", {
                              names: medicationText
                            })}
                          </p>
                        ) : null}
                        {record.note ? (
                          <p>
                            {tr("补充：{note}", {
                              note: record.note
                            })}
                          </p>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="visit-discomfort-empty">
                  {tr("暂无服药后不适记录。")}
                </p>
              )}
            </div>
            <button className="btn" type="button" style={{ width: "100%", marginTop: 14 }} onClick={() => navigate("/medications")}>
              {tr("查看 {count} 种当前药物", {
                count: medications.filter(
                  (medication) => medication.status === "active"
                ).length
              })}
            </button>
            <button
              className="btn"
              type="button"
              style={{ width: "100%", marginTop: 8 }}
              onClick={() => navigate("/visit-summary")}
            >
              <FileHeart size={18} aria-hidden="true" />
              {tr("打印复诊摘要")}
            </button>
          </section>
          <section className="card card-pad">
            <div className="notice">
              <UsersRound size={20} aria-hidden="true" />
              共享内容由老人设置。任何异常通知都可以在授权页面查看和调整。
            </div>
            <button className="btn btn-ghost" type="button" style={{ width: "100%", marginTop: 8 }} onClick={() => navigate("/profile")}>
              {tr("查看授权范围")}
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
