import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleQuestionMark,
  Droplets,
  HeartPulse,
  History,
  LoaderCircle,
  Mic,
  Send,
  Square,
  Utensils
} from "lucide-react";
import {
  useMemo,
  useState
} from "react";
import { sendFamilyAlert } from "../lib/cloud";
import {
  DISCOMFORT_SYMPTOM_OPTIONS,
  createDiscomfortAlert,
  formatDiscomfortRecordSummary
} from "../lib/discomfort";
import { createId } from "../lib/ids";
import { getAppLocale, tr } from "../lib/i18n";
import { useQwenSpeechRecognition } from "../lib/qwenSpeech";
import { useAppStore } from "../store/useAppStore";
import type {
  DiscomfortRecord,
  DiscomfortSymptomCode
} from "../types";

const symptomIcons = {
  dizziness: Brain,
  chest_tightness: HeartPulse,
  stomach: Utensils,
  bleeding: Droplets,
  other: CircleQuestionMark
};

function appendSpokenNote(
  current: string,
  addition: string
): string {
  return [current.trim(), addition.trim()].filter(Boolean).join(" ");
}

export function DiscomfortRecordCard({
  elderName,
  medicationNames,
  showForm = true,
  showHistory = true
}: {
  elderName: string;
  medicationNames: string[];
  showForm?: boolean;
  showHistory?: boolean;
}) {
  const familyCode = useAppStore((state) => state.familyCode);
  const consent = useAppStore((state) => state.consent);
  const addDiscomfortRecord = useAppStore(
    (state) => state.addDiscomfortRecord
  );
  const addFamilyAlert = useAppStore((state) => state.addFamilyAlert);
  const discomfortRecords = useAppStore(
    (state) => state.discomfortRecords ?? []
  );
  const [selected, setSelected] = useState<
    Set<DiscomfortSymptomCode>
  >(new Set());
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<
    "idle" | "sending" | "sent" | "queued" | "local"
  >("idle");
  const [lastSummary, setLastSummary] = useState("");
  const [expandedHistory, setExpandedHistory] = useState(false);
  const speech = useQwenSpeechRecognition((transcript) => {
    if (!transcript.trim()) return;
    setNote((current) => appendSpokenNote(current, transcript));
  });
  const uniqueMedicationNames = useMemo(
    () =>
      Array.from(
        new Set(medicationNames.map((name) => name.trim()).filter(Boolean))
      ),
    [medicationNames]
  );

  function toggleSymptom(code: DiscomfortSymptomCode) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  async function submitRecord() {
    const cleanNote = note.trim();
    let symptoms = DISCOMFORT_SYMPTOM_OPTIONS.map(
      (option) => option.code
    ).filter((code) => selected.has(code));
    if (!symptoms.length && cleanNote) symptoms = ["other"];
    if (!symptoms.length) return;

    setStatus("sending");
    const record: DiscomfortRecord = {
      id: createId("discomfort"),
      symptoms,
      note: cleanNote || undefined,
      medicationNames: uniqueMedicationNames,
      createdAt: new Date().toISOString()
    };
    const summary = formatDiscomfortRecordSummary(record);
    addDiscomfortRecord(record);
    setLastSummary(summary);
    setSelected(new Set());
    setNote("");

    if (!consent.shareEmergency) {
      setStatus("local");
      return;
    }

    const alert = createDiscomfortAlert({
      id: createId("discomfort-alert"),
      record
    });
    addFamilyAlert(alert);
    try {
      const syncedAlert = await sendFamilyAlert({
        familyCode,
        elderName,
        alert,
        token: useAppStore
          .getState()
          .accounts.find(
            (account) =>
              account.id ===
              useAppStore.getState().sessionAccountId
          )?.sessionToken
      });
      addFamilyAlert(syncedAlert);
      setStatus("sent");
    } catch {
      setStatus("queued");
    }
  }

  const hasEmergencySymptom =
    selected.has("chest_tightness") || selected.has("bleeding");
  const submitDisabled =
    status === "sending" ||
    speech.listening ||
    speech.processing ||
    (!selected.size && !note.trim());
  const visibleHistory = expandedHistory
    ? discomfortRecords
    : discomfortRecords.slice(0, 3);
  const hiddenHistoryCount = Math.max(
    0,
    discomfortRecords.length - 3
  );

  return (
    <section
      id="discomfort-record"
      className="card card-pad discomfort-record-card"
      aria-labelledby="discomfort-record-title"
    >
      <div className="section-heading">
        <div>
          <h2 id="discomfort-record-title">
            {tr("记录服药后不舒服")}
          </h2>
          <p>
            {showForm
              ? tr("点选现在的感觉，也可以补充说明。")
              : tr("已记录的不适情况会显示在这里。")}
          </p>
        </div>
        <HeartPulse size={24} color="var(--red)" aria-hidden="true" />
      </div>

      {showForm ? (
        <>
          <div
            className="discomfort-symptom-grid"
            role="group"
            aria-label={tr("选择不舒服的感觉")}
          >
        {DISCOMFORT_SYMPTOM_OPTIONS.map((option) => {
          const Icon = symptomIcons[option.code];
          const active = selected.has(option.code);
          return (
            <button
              type="button"
              className={`discomfort-symptom-button ${
                active ? "active" : ""
              }`}
              aria-pressed={active}
              key={option.code}
              onClick={() => toggleSymptom(option.code)}
            >
              <Icon size={27} aria-hidden="true" />
              <span>{tr(option.label)}</span>
            </button>
          );
        })}
          </div>

          {hasEmergencySymptom ? (
            <div className="notice danger" role="alert">
              <AlertTriangle size={21} aria-hidden="true" />
              {tr(
                "胸闷或出血时不要等待回复；明显不适应立即联系急救。"
              )}
            </div>
          ) : null}

          <div className="discomfort-note-area">
        <label htmlFor="discomfort-note">
          {tr("补充说明（可选）")}
        </label>
        <textarea
          id="discomfort-note"
          value={note}
          maxLength={500}
          rows={3}
          placeholder={tr("例如：吃完药半小时后有点头晕")}
          onChange={(event) => setNote(event.target.value)}
        />
        <div className="discomfort-voice-row">
          <button
            type="button"
            className={`btn discomfort-voice-button ${
              speech.listening ? "listening" : ""
            }`}
            disabled={!speech.supported || speech.processing}
            onContextMenu={(event) => event.preventDefault()}
            onPointerDown={(event) => {
              if (
                event.button !== 0 ||
                speech.listening ||
                speech.processing
              ) {
                return;
              }
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              void speech.start();
            }}
            onPointerUp={speech.stop}
            onPointerCancel={speech.stop}
          >
            {speech.processing ? (
              <LoaderCircle
                size={19}
                className="spin"
                aria-hidden="true"
              />
            ) : speech.listening ? (
              <Square size={18} aria-hidden="true" />
            ) : (
              <Mic size={20} aria-hidden="true" />
            )}
            {speech.processing
              ? tr("正在识别…")
              : speech.listening
                ? tr("松开结束")
                : tr("按住说话，补充哪里不舒服")}
          </button>
          {speech.interim ? (
            <span className="discomfort-voice-interim">
              {tr("正在听：{text}", { text: speech.interim })}
            </span>
          ) : null}
        </div>
        {speech.error ? (
          <div className="notice warm" role="alert">
            {speech.error}
          </div>
        ) : null}
          </div>

          <button
            type="button"
            className="btn btn-primary btn-large discomfort-submit-button"
            disabled={submitDisabled}
            onClick={() => void submitRecord()}
          >
        {status === "sending" ? (
          <LoaderCircle size={20} className="spin" aria-hidden="true" />
        ) : status === "sent" ? (
          <CheckCircle2 size={20} aria-hidden="true" />
        ) : (
          <Send size={20} aria-hidden="true" />
        )}
        {status === "sending"
          ? tr("正在发送…")
          : tr("发送给家属并记入复诊摘要")}
          </button>

          {status === "sent" ||
          status === "queued" ||
          status === "local" ? (
            <div
              className={`notice discomfort-record-result ${
                status === "local" ? "warm" : ""
              }`}
              role="status"
            >
          <CheckCircle2 size={20} aria-hidden="true" />
          <span>
            <strong>
              {status === "sent"
                ? tr("已记录并发送给家属")
                : status === "queued"
                  ? tr("已记录，网络恢复后会同步给家属")
                  : tr("已保存到本地复诊摘要，未开启家属共享")}
            </strong>
            <small>{lastSummary}</small>
          </span>
            </div>
          ) : null}
        </>
      ) : null}

      {showHistory && discomfortRecords.length ? (
        <div className="discomfort-history-block">
          <div className="discomfort-history-title">
            <History size={18} aria-hidden="true" />
            <strong>{tr("最近的不适记录")}</strong>
          </div>
          <div className="discomfort-history-list">
            {visibleHistory.map((record) => (
              <article key={record.id}>
                <span>
                  {formatDiscomfortRecordSummary(record)}
                </span>
                <time dateTime={record.createdAt}>
                  {new Date(record.createdAt).toLocaleString(
                    getAppLocale()
                  )}
                </time>
              </article>
            ))}
          </div>
          {hiddenHistoryCount > 0 ? (
            <button
              type="button"
              className="btn medication-list-toggle"
              aria-expanded={expandedHistory}
              onClick={() =>
                setExpandedHistory((current) => !current)
              }
            >
              {expandedHistory ? (
                <ChevronUp size={18} aria-hidden="true" />
              ) : (
                <ChevronDown size={18} aria-hidden="true" />
              )}
              {expandedHistory
                ? tr("收起记录")
                : tr("展开其余 {count} 条记录", {
                    count: hiddenHistoryCount
                  })}
            </button>
          ) : null}
        </div>
      ) : showHistory && !showForm ? (
        <p className="field-hint">
          {tr("还没有记录过服药后不舒服。")}
        </p>
      ) : null}
    </section>
  );
}
