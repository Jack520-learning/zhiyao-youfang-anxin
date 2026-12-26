import { BellRing, Clock3, PhoneCall, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { speakText, stopSpeaking } from "../lib/speech";
import { startSpeechWithAutoplayRecovery } from "../lib/speechAutoplay";
import {
  doseReminderAt,
  formatTime,
  getDueReminderDose,
  humanizeRelation,
  nextReminderSnoozeAt,
  REMINDER_SNOOZE_MINUTES
} from "../lib/time";
import { getAppLocale, tr } from "../lib/i18n";
import {
  formatDoseConfirmationSpeech,
  formatReminderSpeech
} from "../lib/localizedFallback";
import {
  localizeMedicationValue,
  useLocalizedDrugNames,
  useLocalizedPersonNames
} from "../lib/nameLocalization";
import { useAppStore } from "../store/useAppStore";
import { useDialogFocus } from "../lib/useDialogFocus";

export function ReminderOverlay() {
  const navigate = useNavigate();
  const location = useLocation();
  const medications = useAppStore((state) => state.medications);
  const role = useAppStore((state) => state.role);
  const doseEvents = useAppStore((state) => state.doseEvents);
  const preferences = useAppStore((state) => state.preferences);
  const profile = useAppStore((state) => state.profile);
  const contacts = useAppStore((state) => state.emergencyContacts);
  const updateDose = useAppStore((state) => state.updateDose);
  const queryReminderTag =
    new URLSearchParams(location.search).get("reminder") || "";
  const [requestedReminderTag, setRequestedReminderTag] =
    useState(queryReminderTag);
  const [reminderAlertNonce, setReminderAlertNonce] =
    useState(0);
  const [dismissedDoseId, setDismissedDoseId] = useState("");
  const nextDose = getDueReminderDose(
    medications,
    doseEvents,
    new Date(),
    profile.timeZone,
    requestedReminderTag
  );
  // Force re-render every 15s so getNextDose is re-evaluated against wall-clock.
  // Without this, the overlay can never detect that the due time has arrived.
  const [, setTick] = useState(0);
  const localizedMedicationNames = useLocalizedDrugNames(
    nextDose ? [nextDose.medication.name] : []
  );
  const localizedContactNames = useLocalizedPersonNames(
    contacts[0] ? [contacts[0].name] : []
  );
  const displayMedicationName =
    getAppLocale() === "zh-CN"
      ? nextDose?.medication.name || ""
      : localizedMedicationNames.values[0] || "…";
  const displayContactName =
    getAppLocale() === "zh-CN"
      ? contacts[0]?.name || ""
      : localizedContactNames.values[0] || "…";
  const rawMedicationName = nextDose?.medication.name || "";
  const speechMedicationName =
    getAppLocale() === "zh-CN"
      ? rawMedicationName
      : localizedMedicationNames.values[0] ||
        (localizedMedicationNames.loading ? "" : rawMedicationName);

  useEffect(() => {
    if (role !== "elder") return;
    const timer = window.setInterval(() => setTick((v) => v + 1), 15000);
    return () => window.clearInterval(timer);
  }, [role]);

  useEffect(() => {
    if (role !== "elder" || !queryReminderTag) return;
    setRequestedReminderTag(queryReminderTag);
    setDismissedDoseId("");
    setReminderAlertNonce((value) => value + 1);
    window.dispatchEvent(new Event("zhiyao-sync-request"));
  }, [queryReminderTag, role]);

  useEffect(() => {
    if (
      role !== "elder" ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }
    const handleServiceWorkerMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        payload?: { tag?: string };
      };
      if (data?.type !== "zhiyao-reminder") return;
      setRequestedReminderTag(
        String(data.payload?.tag || "")
      );
      setDismissedDoseId("");
      setReminderAlertNonce((value) => value + 1);
      window.dispatchEvent(
        new Event("zhiyao-sync-request")
      );
    };
    navigator.serviceWorker.addEventListener(
      "message",
      handleServiceWorkerMessage
    );
    return () =>
      navigator.serviceWorker.removeEventListener(
        "message",
        handleServiceWorkerMessage
      );
  }, [role]);

  // Re-check immediately when the tab becomes visible again (browsers throttle
  // setInterval in background tabs).
  useEffect(() => {
    function onVisibility() {
      if (!document.hidden) setTick((v) => v + 1);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const reminderAt = nextDose
    ? doseReminderAt(
        nextDose.scheduledAt,
        nextDose.snoozedUntil
      )
    : "";
  const minutesFromNow = nextDose
    ? (new Date(reminderAt).getTime() - Date.now()) / 60000
    : Number.POSITIVE_INFINITY;
  const scheduledMs = nextDose
    ? Date.parse(nextDose.scheduledAt)
    : Number.NaN;
  const scheduleUpdatedMs = nextDose
    ? Date.parse(
        nextDose.medication.reminderScheduleUpdatedAt ||
          ""
      )
    : Number.NaN;
  const isRetroactiveSchedule =
    Number.isFinite(scheduledMs) &&
    Number.isFinite(scheduleUpdatedMs) &&
    scheduleUpdatedMs >= scheduledMs &&
    !nextDose?.snoozedUntil;
  const due = Boolean(
    nextDose &&
      !isRetroactiveSchedule &&
      minutesFromNow <= 0 &&
      minutesFromNow >= -90
  );
  const open = Boolean(
    nextDose &&
      due &&
      preferences.remindersEnabled &&
      dismissedDoseId !== nextDose.doseId
  );
  const reminderKey = nextDose?.doseId ?? "";
  const dialogRef = useDialogFocus<HTMLDivElement>(
    open,
    closeTemporarily
  );

  useEffect(() => {
    if (role !== "elder" || !reminderAt) return;
    const targetMs = Date.parse(reminderAt);
    if (!Number.isFinite(targetMs)) return;
    const delayMs = targetMs - Date.now();
    if (delayMs <= 0) return;
    const timer = window.setTimeout(
      () => setTick((value) => value + 1),
      Math.min(delayMs + 50, 2_147_483_647)
    );
    return () => window.clearTimeout(timer);
  }, [reminderAt, role]);

  useEffect(() => {
    if (!open || !nextDose || !speechMedicationName) return;
    navigator.vibrate?.([180, 100, 180]);
    return startSpeechWithAutoplayRecovery({
      speak: () =>
        speakText(
          formatReminderSpeech(
            speechMedicationName,
            localizeMedicationValue(
              nextDose.medication.dosage
            ),
            humanizeRelation(
              nextDose.medication.relation,
              nextDose.medication.instructions
            )
          ),
          preferences.soundEnabled &&
            profile.voiceEnabled,
          preferences.voiceMode,
          preferences.customVoiceId
        )
    });
  }, [
    open,
    reminderKey,
    preferences.soundEnabled,
    preferences.voiceMode,
    preferences.customVoiceId,
    profile.voiceEnabled,
    speechMedicationName,
    reminderAlertNonce
  ]);

  // If user turns reminders off while overlay is showing, close it immediately
  useEffect(() => {
    if (!preferences.remindersEnabled) {
      stopSpeaking();
    }
  }, [preferences.remindersEnabled]);

  if (role !== "elder" || !open || !nextDose) return null;

  function closeTemporarily() {
    stopSpeaking();
    setDismissedDoseId(nextDose!.doseId);
  }

  function record(status: "taken" | "later") {
    const snoozedUntil =
      status === "later"
        ? nextReminderSnoozeAt(nextDose!.scheduledAt)
        : undefined;
    updateDose(
      nextDose!.medication.id,
      nextDose!.scheduledAt,
      status,
      nextDose!.doseId,
      status === "later"
        ? {
            snoozedUntil,
            snoozeCount:
              (nextDose!.snoozeCount || 0) + 1
          }
        : undefined
    );
    navigator.vibrate?.(status === "taken" ? [80] : [40, 60, 40]);
    stopSpeaking();
    setDismissedDoseId(
      status === "taken" ? nextDose!.doseId : ""
    );
    void speakText(
      status === "taken"
        ? formatDoseConfirmationSpeech(
            displayMedicationName,
            "taken"
          )
        : tr("好的，{minutes}分钟后再提醒您。", {
            minutes: REMINDER_SNOOZE_MINUTES
          }),
      preferences.soundEnabled &&
        profile.voiceEnabled,
      preferences.voiceMode,
      preferences.customVoiceId
    ).catch(() => undefined);
  }

  function openMedicationDetail() {
    if (!nextDose) return;
    const medicationId = nextDose.medication.id;
    closeTemporarily();
    navigate(`/medications/${medicationId}`);
  }

  return (
    <div
      ref={dialogRef}
      className="reminder-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          closeTemporarily();
        }
      }}
    >
      <section className="reminder-screen">
        <button className="icon-btn reminder-close" type="button" aria-label={tr("稍后处理")} onClick={closeTemporarily}>
          <X size={22} />
        </button>
        <div className="reminder-kicker">
          <BellRing size={22} aria-hidden="true" />
          {tr("到吃药时间啦")}
        </div>
        <h2 id="reminder-title">{displayMedicationName}</h2>
        <p className="reminder-dose">
          {tr("{relation}，{dosage}", {
            relation: humanizeRelation(nextDose.medication.relation),
            dosage: localizeMedicationValue(
              nextDose.medication.dosage
            )
          })}
        </p>
        <div className="reminder-time">
          <Clock3 size={23} aria-hidden="true" />
          {formatTime(new Date(reminderAt), profile.timeZone)}
        </div>
        <div className="reminder-actions">
          <button className="btn btn-primary btn-large" type="button" onClick={() => record("taken")}>
            {tr("已经吃啦")}
          </button>
          <button className="btn btn-large" type="button" onClick={() => record("later")}>
            {tr("等会儿提醒")}
          </button>
        </div>
        <button
          className="btn btn-ghost"
          type="button"
          onClick={openMedicationDetail}
        >
          {tr("查看这个药")}
        </button>
        {contacts[0] ? (
          <a className="btn btn-ghost" href={`tel:${contacts[0].phone}`}>
            <PhoneCall size={18} aria-hidden="true" />
            {tr("需要帮助，联系 {name}", {
              name: displayContactName
            })}
          </a>
        ) : null}
        <button
          className="btn btn-ghost"
          type="button"
          onClick={stopSpeaking}
        >
          {tr("停止朗读")}
        </button>
        <p className="field-hint" style={{ textAlign: "center", marginTop: 8 }}>
          {tr("这里只是提醒，不会替您决定停药或调整剂量。")}
        </p>
      </section>
    </div>
  );
}
