import {
  ArrowRight,
  AlertTriangle,
  Bell,
  BookOpenText,
  Camera,
  Check,
  Clock3,
  FileHeart,
  MessageCircleHeart,
  Mic,
  Leaf,
  LoaderCircle,
  PenLine,
  Pill,
  Search,
  ShieldAlert,
  Stethoscope
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RiskBadge } from "../components/RiskBadge";
import { HandwritingPad } from "../components/HandwritingPad";
import { DiscomfortRecordCard } from "../components/DiscomfortRecordCard";
import { ProactiveRiskPanel } from "../components/ProactiveRiskPanel";
import { MedicationAdherenceCard } from "../components/MedicationAdherenceCard";
import { MedicationSupplyCard } from "../components/MedicationSupplyCard";
import { TodayMedicationAudioCard } from "../components/TodayMedicationAudioCard";
import { FamilyResponsePanel } from "../components/FamilyResponsePanel";
import { FamilyMessagesPanel } from "../components/FamilyMessagesPanel";
import { buildAdherenceReport } from "../lib/adherence";
import { getMedicationSupplyAlerts } from "../lib/medicationSupply";
import {
  createRefillAlert,
  findPendingRefillAlert
} from "../lib/refill";
import { formatChineseDate, formatTime, getNextDose, getTodayDoses, humanizeRelation } from "../lib/time";
import { speakText } from "../lib/speech";
import { useQwenSpeechRecognition } from "../lib/qwenSpeech";
import {
  sendConcernAlert,
  sendFamilyAlert
} from "../lib/cloud";
import { createId } from "../lib/ids";
import { matchMedicines } from "../catalog/retrieval";
import { searchHerbs } from "../catalog/herbs";
import { trackableRiskChecks } from "../lib/riskTracking";
import { buildDoseTimingNotice } from "../lib/doseTiming";
import { chatPathForGroup } from "../lib/conversationGroups";
import { getAppLocale, tr } from "../lib/i18n";
import {
  formatDoseConfirmationSpeech,
  localizeRiskCheckForScenario
} from "../lib/localizedFallback";
import {
  localizeMedicationValue,
  useLocalizedDrugNames,
  useLocalizedHerbNames,
  useLocalizedPersonNames
} from "../lib/nameLocalization";
import { useAppStore } from "../store/useAppStore";
import type { DoseStatus } from "../types";

const statusLabels: Record<DoseStatus, string> = {
  pending: "等待确认",
  taken: "已经服用",
  later: "稍后提醒",
  skipped: "没有服用",
  unsure: "还不确定"
};

export function HomePage() {
  const navigate = useNavigate();
  const profile = useAppStore((state) => state.profile);
  const medications = useAppStore((state) => state.medications);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const updateDose = useAppStore((state) => state.updateDose);
  const cancelDoseRecord = useAppStore((state) => state.cancelDoseRecord);
  const riskChecks = useAppStore((state) => state.riskChecks);
  const familyCode = useAppStore((state) => state.familyCode);
  const familyAlerts = useAppStore((state) => state.familyAlerts);
  const addFamilyAlert = useAppStore((state) => state.addFamilyAlert);
  const addAuditEvent = useAppStore((state) => state.addAuditEvent);
  const preferences = useAppStore((state) => state.preferences);
  const firstContact = useAppStore((state) => state.emergencyContacts[0]);
  const [now, setNow] = useState(() => new Date());
  const nextDose = getNextDose(
    medications,
    doseEvents,
    now,
    profile.timeZone
  );
  const todayDoses = getTodayDoses(
    medications,
    doseEvents,
    now,
    profile.timeZone
  );
  const latestRisk = trackableRiskChecks(riskChecks)[0];
  const displayLatestRisk = latestRisk
    ? localizeRiskCheckForScenario(latestRisk, medications)
    : undefined;
  const adherence = buildAdherenceReport(medications, doseEvents, {
    days: 7,
    now,
    timeZone: profile.timeZone
  });
  const supplyAlerts = getMedicationSupplyAlerts(medications);
  const pendingRefillIds = familyAlerts
    .filter((alert) => alert.type === "refill" && !alert.handledAt)
    .map((alert) => alert.referenceId)
    .filter((id): id is string => Boolean(id));
  const activeMedicationNames = Array.from(
    new Set([
      ...(nextDose ? [nextDose.medication.name] : []),
      ...todayDoses.map((dose) => dose.medication.name)
    ])
  );
  const localizedMedicationNames = useLocalizedDrugNames(
    activeMedicationNames
  );
  const localizedPeople = useLocalizedPersonNames([
    profile.name,
    ...(firstContact ? [firstContact.name] : [])
  ]);
  const medicationNameMap = new Map(
    activeMedicationNames.map((name, index) => [
      name,
      localizedMedicationNames.values[index] || "…"
    ])
  );
  const displayProfileName =
    getAppLocale() === "zh-CN"
      ? profile.name
      : localizedPeople.values[0] || "…";
  const displayContactName = firstContact
    ? getAppLocale() === "zh-CN"
      ? firstContact.name
      : localizedPeople.values[1] || "…"
    : undefined;
  const displayMedicationName = (name: string) =>
    getAppLocale() === "zh-CN"
      ? name
      : medicationNameMap.get(name) || "…";
  const [lastAction, setLastAction] = useState<{
    medicationId: string;
    scheduledAt: string;
    doseId: string;
    previousStatus: DoseStatus;
    label: string;
  }>();
  const [concernStatus, setConcernStatus] = useState<
    "idle" | "sending" | "sent" | "queued"
  >("idle");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  function setDoseStatus(
    dose:
      | NonNullable<ReturnType<typeof getNextDose>>
      | (typeof todayDoses)[number],
    status: DoseStatus
  ) {
    const currentDose = todayDoses.find((item) => item.doseId === dose.doseId);
    setLastAction({
      medicationId: dose.medication.id,
      scheduledAt: dose.scheduledAt,
      doseId: dose.doseId,
      previousStatus: currentDose?.status ?? "pending",
      label: statusLabels[status]
    });
    updateDose(
      dose.medication.id,
      dose.scheduledAt,
      status,
      dose.doseId
    );
    if (status === "taken") {
      speakText(
        formatDoseConfirmationSpeech(dose.medication.name, "taken"),
        preferences.soundEnabled && profile.voiceEnabled,
        preferences.voiceMode,
        preferences.customVoiceId
      );
    }
  }

  function undoLastAction() {
    if (!lastAction) return;
    updateDose(
      lastAction.medicationId,
      lastAction.scheduledAt,
      lastAction.previousStatus,
      lastAction.doseId
    );
    setLastAction(undefined);
  }

  function cancelMistakenDose(
    dose: (typeof todayDoses)[number]
  ) {
    cancelDoseRecord(
      dose.medication.id,
      dose.scheduledAt,
      dose.doseId
    );
    setLastAction(undefined);
    speakText(
      formatDoseConfirmationSpeech(dose.medication.name, "undo"),
      preferences.soundEnabled && profile.voiceEnabled,
      preferences.voiceMode,
      preferences.customVoiceId
    );
  }

  async function reportDiscomfort() {
    setConcernStatus("sending");
    const alert = {
      id: createId("concern"),
      type: "concern" as const,
      title: tr("老人说身体不舒服"),
      message: tr(
        "老人点击了“我不舒服”，请查看当前身体状态和用药情况。"
      ),
      createdAt: new Date().toISOString()
    };
    addFamilyAlert(alert);
    addAuditEvent("sos-opened", "老人主动报告身体不舒服");
    try {
      await sendConcernAlert({
        familyCode,
        elderName: displayProfileName,
        message: alert.message
      });
      setConcernStatus("sent");
    } catch {
      // The local alert will still be included in the next cloud sync.
      setConcernStatus("queued");
    }
  }

  async function requestRefill(
    supply: (typeof supplyAlerts)[number]
  ): Promise<"sent" | "queued"> {
    if (
      findPendingRefillAlert(familyAlerts, supply.medicationId)
    ) {
      return "sent";
    }
    const alert = createRefillAlert({
      id: createId("refill"),
      supply
    });
    addFamilyAlert(alert);
    try {
      const syncedAlert = await sendFamilyAlert({
        familyCode,
        elderName: displayProfileName,
        alert
      });
      addFamilyAlert(syncedAlert);
      return "sent";
    } catch {
      return "queued";
    }
  }

  if (!nextDose) {
    return (
      <div className="page home-page">
        <header className="page-header">
          <div>
            <p className="eyebrow">{tr("今日用药")}</p>
            <h1 className="page-title">{tr("今天的用药都确认好了")}</h1>
            <p className="page-description">
              {formatChineseDate(new Date(), profile.timeZone)} ·{" "}
              {tr("当前没有待确认的药物。")}
            </p>
          </div>
          <div className="header-actions">
            <button
              className="btn"
              type="button"
              onClick={() => navigate("/visit-summary")}
            >
              <FileHeart size={20} aria-hidden="true" />
              {tr("复诊摘要")}
            </button>
          </div>
        </header>
        <DiscomfortNotice
          status={concernStatus}
          contactName={displayContactName}
          contactPhone={firstContact?.phone}
        />
        <TodayMedicationAudioCard
          doses={todayDoses}
          timeZone={profile.timeZone}
          voiceMode={preferences.voiceMode}
          customVoiceId={preferences.customVoiceId}
        />
        {lastAction ? (
          <div className="notice">
            刚才记录为“{lastAction.label}”。
            <button type="button" className="text-link" onClick={undoLastAction}>
              点错了，撤销
            </button>
          </div>
        ) : null}
        <div className="home-grid">
          <section className="card hero-task">
            <div className="hero-task-top">
              <span className="hero-kicker">
                <Check size={17} aria-hidden="true" />
                今日已完成
              </span>
              <span className="hero-time">{formatTime(now)}</span>
            </div>
            <h2>有新的药盒，直接拍给我看</h2>
            <p>我会先让您核对药名和剂量，再检查当前全部用药。看不到、看不懂都可以继续问我。</p>
            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary btn-large"
                onClick={() => navigate("/add-medication?from=today&capture=1")}
              >
                <Camera size={21} aria-hidden="true" />
                {tr("拍药盒")}
              </button>
              <button
                type="button"
                className="btn btn-large"
                onClick={() => navigate(chatPathForGroup("assistant"))}
              >
                <MessageCircleHeart size={21} aria-hidden="true" />
                {tr("问药识药")}
              </button>
            </div>
          </section>
          <aside className="hero-secondary">
            <button
              type="button"
              className="card quick-action"
              onClick={() => navigate(chatPathForGroup("assistant"))}
            >
              <span className="quick-action-icon">
                <MessageCircleHeart size={25} aria-hidden="true" />
              </span>
              <span>
                <strong>{tr("问药识药")}</strong>
                <span>{tr("语音、文字或拍照问药")}</span>
              </span>
            </button>
            <button type="button" className="card quick-action" onClick={() => navigate("/medications")}>
              <span className="quick-action-icon">
                <Pill size={25} aria-hidden="true" />
              </span>
              <span>
                <strong>{tr("查看用药清单")}</strong>
                <span>{tr("核对当前在吃什么")}</span>
              </span>
            </button>
            <button
              type="button"
              className="card quick-action warm"
              onClick={() => void reportDiscomfort()}
              disabled={concernStatus === "sending"}
            >
              <span className="quick-action-icon">
                <Stethoscope size={25} aria-hidden="true" />
              </span>
              <span>
                <strong>{tr("我不舒服")}</strong>
                <span>{tr("先识别紧急危险信号")}</span>
              </span>
            </button>
          </aside>
        </div>
        <DiscomfortRecordCard
          elderName={displayProfileName}
          medicationNames={activeMedicationNames}
        />
        <section className="home-search-lower" aria-label="搜索与识别用药">
          <HomeSearch />
        </section>
        <MedicationAdherenceCard
          report={adherence}
          timeZone={profile.timeZone}
          onOpenMedication={(medicationId) =>
            navigate(`/medications/${medicationId}`)
          }
        />
        <MedicationSupplyCard
          alerts={supplyAlerts}
          onOpenMedication={(medicationId) =>
            navigate(`/medications/${medicationId}`)
          }
          onRequestRefill={requestRefill}
          requestedMedicationIds={pendingRefillIds}
        />
        <ProactiveRiskPanel />
        <section className="card card-pad family-communication-panel">
          <FamilyResponsePanel embedded />
          <FamilyMessagesPanel embedded />
        </section>
      </div>
    );
  }

  return (
    <div className="page home-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">
            {formatChineseDate(new Date(), profile.timeZone)} ·{" "}
            {tr("下午好")}
          </p>
          <h1 className="page-title">
            <span className="page-title-person">
              {displayProfileName}{" · "}
            </span>
            <span className="page-title-task">
              {tr("现在先看这一件事")}
            </span>
          </h1>
          <p className="page-description">
            {tr("先处理今天的用药任务；有疑问再打开旁边的小助手。")}
          </p>
        </div>
        <div className="header-actions">
          <button
            className="btn"
            type="button"
            onClick={() => navigate("/visit-summary")}
          >
            <FileHeart size={20} aria-hidden="true" />
            {tr("复诊摘要")}
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => navigate(chatPathForGroup("assistant"))}
          >
            <MessageCircleHeart size={20} aria-hidden="true" />
            {tr("问药识药")}
          </button>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => navigate("/add-medication?from=today&capture=1")}
          >
            <Camera size={20} aria-hidden="true" />
            {tr("拍照加药")}
          </button>
          <span className="chip">
            <Bell size={15} aria-hidden="true" />
            {tr("今日 {count} 次已确认", {
              count: todayDoses.filter((dose) => dose.status === "taken").length
            })}
          </span>
        </div>
      </header>

      <DiscomfortNotice
        status={concernStatus}
        contactName={displayContactName}
        contactPhone={firstContact?.phone}
      />
      <TodayMedicationAudioCard
        doses={todayDoses}
        timeZone={profile.timeZone}
        voiceMode={preferences.voiceMode}
        customVoiceId={preferences.customVoiceId}
      />
      {lastAction ? (
        <div className="notice">
          {tr("刚才记录为“{label}”。", {
            label: tr(lastAction.label)
          })}
          <button type="button" className="text-link" onClick={undoLastAction}>
            {tr("点错了，撤销")}
          </button>
        </div>
      ) : null}

      <div className="home-grid">
        <section className="card hero-task" aria-labelledby="next-dose-title">
          <div className="hero-task-top">
            <span className="hero-kicker">
              <Clock3 size={17} aria-hidden="true" />
              {tr("下一次")} · {formatTime(new Date(nextDose.scheduledAt), profile.timeZone)}
            </span>
            <span className="hero-time">{humanizeRelation(nextDose.medication.relation, nextDose.medication.instructions)}</span>
          </div>
          <h2 id="next-dose-title">
            {tr("{relation}，吃{name}{dosage}", {
              relation: humanizeRelation(
                nextDose.medication.relation,
                nextDose.medication.instructions
              ),
              name: displayMedicationName(nextDose.medication.name),
              dosage: nextDose.medication.dosage
                ? `${
                    getAppLocale() === "zh-CN" ? "，" : ", "
                  }${localizeMedicationValue(
                    nextDose.medication.dosage
                  )}`
                : ""
            })}
          </h2>
          <p>
            {tr(
              "依据：{source}。请以手中药品说明书、医生处方或药师意见为准。",
              { source: tr(nextDose.medication.source.title) }
            )}
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-primary btn-large"
              onClick={() => setDoseStatus(nextDose, "taken")}
            >
              <Check size={22} aria-hidden="true" />
              {tr("已经吃啦")}
            </button>
            <button
              type="button"
              className="btn btn-large"
              onClick={() => setDoseStatus(nextDose, "later")}
            >
              <Bell size={21} aria-hidden="true" />
              {tr("等会儿提醒")}
            </button>
            <button
              type="button"
              className="btn btn-large"
              onClick={() => navigate(`/reminder/${nextDose.medication.id}`)}
            >
              <ShieldAlert size={21} aria-hidden="true" />
              {tr("没有服用")}
            </button>
          </div>
        </section>

        <aside className="hero-secondary">
          <button
            type="button"
            className="card quick-action"
            onClick={() => navigate(chatPathForGroup("assistant"))}
          >
            <span className="quick-action-icon">
              <MessageCircleHeart size={25} aria-hidden="true" />
            </span>
            <span>
              <strong>{tr("语音问药")}</strong>
              <span>{tr("进入后按住麦克风说话")}</span>
            </span>
          </button>
          <button
            type="button"
            className="card quick-action warm"
            onClick={() => navigate("/add-medication?from=today&capture=1")}
          >
            <span className="quick-action-icon">
              <Camera size={25} aria-hidden="true" />
            </span>
            <span>
              <strong>{tr("拍药盒")}</strong>
              <span>{tr("先识别，再让您核对")}</span>
            </span>
          </button>
          <button
            type="button"
            className="card quick-action danger"
            onClick={() => void reportDiscomfort()}
            disabled={concernStatus === "sending"}
          >
            <span className="quick-action-icon">
              <Stethoscope size={25} aria-hidden="true" />
            </span>
            <span>
              <strong>{tr("我不舒服")}</strong>
              <span>{tr("先看有没有紧急危险信号")}</span>
            </span>
          </button>
        </aside>
      </div>

      <DiscomfortRecordCard
        elderName={displayProfileName}
        medicationNames={activeMedicationNames}
      />

      {latestRisk && displayLatestRisk ? (
        <section className="card card-pad">
          <div className="section-heading">
            <div>
              <h2>{tr("最近一次安全核查")}</h2>
              <p>{displayLatestRisk.summary}</p>
            </div>
            <RiskBadge level={displayLatestRisk.level} />
          </div>
          <div className="notice warm">
            <ShieldAlert size={20} aria-hidden="true" />
            {displayLatestRisk.nextStep}
          </div>
        </section>
      ) : null}

      <section className="card card-pad timeline-card">
        <div className="section-heading">
          <div>
            <h2>{tr("今天的用药安排")}</h2>
            <p>
              {tr("没有点击不等于漏服，会先记为“尚未确认”。")}
              {todayDoses.some((dose) =>
                buildDoseTimingNotice({
                  scheduledAt: dose.scheduledAt,
                  status: dose.status,
                  now,
                  recordedAt: dose.recordedAt,
                  timeZone: profile.timeZone
                })
              )
                ? tr(
                    " 有计划时间与当前或记录时间不一致，请逐项核对。"
                  )
                : ""}
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => navigate("/medications")}>
            {tr("全部用药")}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="timeline">
          {todayDoses.map((dose) => {
            const timingNotice = buildDoseTimingNotice({
              scheduledAt: dose.scheduledAt,
              status: dose.status,
              now,
              recordedAt: dose.recordedAt,
              timeZone: profile.timeZone
            });
            return (
            <div className="timeline-row" key={dose.doseId}>
              <div className="timeline-time">{formatTime(new Date(dose.scheduledAt), profile.timeZone)}</div>
              <div className="timeline-med">
                <strong>
                  {displayMedicationName(dose.medication.name)}
                </strong>
                <span>
                  {localizeMedicationValue(dose.medication.dosage)} ·{" "}
                  {humanizeRelation(
                    dose.medication.relation,
                    dose.medication.instructions
                  )}
                </span>
                {timingNotice ? (
                  <div
                    className={`dose-time-warning ${timingNotice.kind}`}
                    role="status"
                  >
                    <AlertTriangle size={15} aria-hidden="true" />
                    <div className="dose-time-warning-copy">
                      <strong>{timingNotice.title}</strong>
                      <span>{timingNotice.detail}</span>
                      {dose.status !== "pending" ? (
                        <button
                          type="button"
                          className="dose-time-cancel"
                          onClick={() => cancelMistakenDose(dose)}
                        >
                          {tr("取消这次记录")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="timeline-status">
                {dose.status === "pending" ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setDoseStatus(dose, "taken")}
                >
                  {tr("确认已服")}
                </button>
                ) : (
                  <span className={`status-pill ${dose.status}`}>
                    {tr(statusLabels[dose.status])}
                  </span>
                )}
                {dose.recordedAt ? (
                  <span className="record-time">
                    {tr("记录于 {time}", {
                      time: formatTime(
                        new Date(dose.recordedAt),
                        profile.timeZone
                      )
                    })}
                  </span>
                ) : null}
              </div>
            </div>
            );
          })}
        </div>
      </section>
      <section className="home-search-lower" aria-label="搜索与识别用药">
        <HomeSearch />
      </section>
      <MedicationAdherenceCard
        report={adherence}
        timeZone={profile.timeZone}
        onOpenMedication={(medicationId) =>
          navigate(`/medications/${medicationId}`)
        }
      />
      <MedicationSupplyCard
        alerts={supplyAlerts}
        onOpenMedication={(medicationId) =>
          navigate(`/medications/${medicationId}`)
        }
        onRequestRefill={requestRefill}
        requestedMedicationIds={pendingRefillIds}
      />
      <ProactiveRiskPanel />
      <section className="card card-pad family-communication-panel">
        <FamilyResponsePanel embedded />
        <FamilyMessagesPanel embedded />
      </section>
    </div>
  );
}

function DiscomfortNotice({
  status,
  contactName,
  contactPhone
}: {
  status: "idle" | "sending" | "sent" | "queued";
  contactName?: string;
  contactPhone?: string;
}) {
  if (status === "idle") return null;
  return (
    <div className="notice danger" role="alert">
      <ShieldAlert size={22} aria-hidden="true" />
      <span>
        {status === "sending"
          ? tr("正在给家属端发送危险通知…")
          : status === "sent"
            ? tr("已经给家属端发送危险通知，请保持联系。")
            : tr(
                "已记录不舒服，网络恢复后会同步给家属。请勿等待，情况紧急时直接拨打 120。"
              )}
        {contactName && contactPhone ? (
          <>
            {" "}
            <a className="text-link" href={`tel:${contactPhone}`}>
              {tr("拨打{name}电话", { name: contactName })}
            </a>
          </>
        ) : null}
      </span>
    </div>
  );
}

function HomeSearch() {
  const navigate = useNavigate();
  const medications = useAppStore((state) => state.medications);
  const [query, setQuery] = useState("");
  const [handwritingOpen, setHandwritingOpen] = useState(false);
  const speech = useQwenSpeechRecognition((transcript) => setQuery(transcript));
  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return [];
    return medications
      .filter((medication) =>
        [
          medication.name,
          medication.genericName,
          medication.ingredients.join(" "),
          medication.instructions
        ]
          .join(" ")
          .toLowerCase()
          .includes(keyword)
      )
      .slice(0, 5);
  }, [medications, query]);
  const catalogResults = useMemo(
    () =>
      query.trim()
        ? matchMedicines(query, 4).map((item) => item.medicine)
        : [],
    [query]
  );
  const herbResults = useMemo(
    () => (query.trim() ? searchHerbs(query).slice(0, 3) : []),
    [query]
  );
  const drugSearchNames = [
    ...results.map((medication) => medication.name),
    ...catalogResults.map((medicine) => medicine.displayName)
  ];
  const localizedDrugSearchNames = useLocalizedDrugNames(
    drugSearchNames
  );
  const localizedHerbSearchNames = useLocalizedHerbNames(
    herbResults.map((herb) => herb.name)
  );
  const drugSearchNameMap = new Map(
    drugSearchNames.map((name, index) => [
      name,
      localizedDrugSearchNames.values[index] || "…"
    ])
  );
  const displayDrugSearchName = (name: string) =>
    getAppLocale() === "zh-CN"
      ? name
      : drugSearchNameMap.get(name) || "…";

  function askAi() {
    const keyword = query.trim();
    if (!keyword) return;
    navigate(chatPathForGroup("home", { query: keyword }));
  }

  return (
    <section className="home-search-wrap" aria-label="搜索药物或直接提问">
      <form
        className="home-search"
        onSubmit={(event) => {
          event.preventDefault();
          if (results.length === 1) {
            navigate(`/medications/${results[0].id}`);
          } else {
            askAi();
          }
        }}
      >
        <Search size={24} aria-hidden="true" />
        <input
          type="text"
          name="medication-search"
          value={query}
          lang={getAppLocale()}
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜药名，或直接说不舒服"
          aria-label="搜索药物或提问"
        />
        <button
          type="button"
          className="search-handwriting"
          aria-label="手写输入药名或问题"
          onClick={() => setHandwritingOpen(true)}
        >
          <PenLine size={20} aria-hidden="true" />
          手写
        </button>
        <button
          type="button"
          className={`search-voice ${speech.listening ? "listening" : ""}`}
          aria-label="按住用语音搜索"
          disabled={!speech.supported || speech.processing}
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            if (event.button !== 0 || speech.listening) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            speech.start();
          }}
          onPointerUp={speech.stop}
          onPointerCancel={speech.stop}
        >
          {speech.processing ? (
            <LoaderCircle size={19} className="spin" aria-hidden="true" />
          ) : (
            <Mic size={21} aria-hidden="true" />
          )}
          {speech.processing
            ? tr("语音识别中")
            : speech.listening
              ? tr("松开结束")
              : tr("按住说")}
        </button>
        <button className="btn btn-primary" type="submit" disabled={!query.trim()}>
          搜索
        </button>
      </form>
      {!query.trim() ? (
        <div className="knowledge-shortcuts">
          <button type="button" className="btn btn-large" onClick={() => navigate("/catalog")}>
            <BookOpenText size={20} aria-hidden="true" />
            查药品百科
          </button>
          <button type="button" className="btn btn-large" onClick={() => navigate("/herbs")}>
            <Leaf size={20} aria-hidden="true" />
            识中药材
          </button>
        </div>
      ) : null}
      {speech.interim ? (
        <div className="notice" style={{ marginTop: 8 }}>
          <Mic size={20} aria-hidden="true" />
          {tr("正在听：{text}", { text: speech.interim })}
        </div>
      ) : null}
      {speech.error ? (
        <div className="notice warm" style={{ marginTop: 8 }} role="alert">
          {speech.error}
        </div>
      ) : null}
      {query.trim() ? (
        <div className="home-search-results card">
          {results.length ? (
            results.map((medication) => (
              <button
                type="button"
                className="search-result-row"
                key={medication.id}
                onClick={() => navigate(`/medications/${medication.id}`)}
              >
                <span className="quick-action-icon">
                  <Pill size={22} aria-hidden="true" />
                </span>
                <span>
                  <strong>
                    {displayDrugSearchName(medication.name)}
                  </strong>
                  <span>
                    {localizeMedicationValue(medication.dosage)} ·{" "}
                    {tr(medication.relation)}
                  </span>
                </span>
                <ArrowRight size={20} aria-hidden="true" />
              </button>
            ))
          ) : null}
          {catalogResults.length ? (
            <>
              <p className="search-section-label">药品百科</p>
              {catalogResults.map((medicine) => (
                <button
                  type="button"
                  className="search-result-row"
                  key={medicine.slug}
                  onClick={() => navigate(`/catalog/${medicine.slug}`)}
                >
                  <span className="quick-action-icon">
                    <BookOpenText size={22} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>
                      {displayDrugSearchName(medicine.displayName)}
                    </strong>
                    <span>
                      {tr(medicine.category)} · {tr(medicine.strength)}
                    </span>
                  </span>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              ))}
            </>
          ) : null}
          {herbResults.length ? (
            <>
              <p className="search-section-label">中草药百科</p>
              {herbResults.map((herb) => (
                <button
                  type="button"
                  className="search-result-row"
                  key={herb.id}
                  onClick={() => navigate(`/herbs/${herb.id}`)}
                >
                  <span className="quick-action-icon">
                    <Leaf size={22} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>
                      {getAppLocale() === "zh-CN"
                        ? herb.name
                        : localizedHerbSearchNames.values[
                            herbResults.indexOf(herb)
                          ] || "…"}
                    </strong>
                    <span>
                      {tr(herb.nature)} ·{" "}
                      {herb.functions
                        .map((item) => tr(item))
                        .join("、")}
                    </span>
                  </span>
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              ))}
            </>
          ) : null}
          {!results.length && !catalogResults.length && !herbResults.length ? (
            <p className="search-empty">没有直接找到，可以让智能助手继续帮您核对。</p>
          ) : null}
          <button type="button" className="btn btn-warm search-ask" onClick={askAi}>
            <MessageCircleHeart size={19} aria-hidden="true" />
            {tr("问智能助手：“{query}”", {
              query: query.trim()
            })}
          </button>
        </div>
      ) : null}
      <HandwritingPad
        open={handwritingOpen}
        onClose={() => setHandwritingOpen(false)}
        onText={(text) => setQuery(text)}
      />
    </section>
  );
}
