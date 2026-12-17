import {
  RotateCcw,
  Square,
  Volume2
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildDailyMedicationSpeech,
  formatMedicationSpeechTime
} from "../lib/dailyMedicationSpeech";
import {
  getAppLocale,
  tr
} from "../lib/i18n";
import {
  localizeMedicationValue,
  useLocalizedDrugNames
} from "../lib/nameLocalization";
import {
  getSpeechStatus,
  speakText,
  stopSpeaking,
  type VoiceMode
} from "../lib/speech";
import { humanizeRelation } from "../lib/time";
import type { Medication, DoseStatus } from "../types";

type TodayDose = {
  medication: Medication;
  scheduledAt: string;
  status: DoseStatus;
};

export function TodayMedicationAudioCard({
  doses,
  timeZone,
  voiceMode,
  customVoiceId
}: {
  doses: TodayDose[];
  timeZone: string;
  voiceMode: VoiceMode;
  customVoiceId?: string;
}) {
  const locale = getAppLocale();
  const medicationNames = useMemo(
    () => Array.from(new Set(doses.map((dose) => dose.medication.name))),
    [doses]
  );
  const localizedNames = useLocalizedDrugNames(medicationNames, locale);
  const localizedNameMap = new Map(
    medicationNames.map((name, index) => [
      name,
      localizedNames.values[index] || name
    ])
  );
  const speechText = useMemo(
    () =>
      buildDailyMedicationSpeech({
        locale,
        items: doses.map((dose) => ({
          timeLabel: formatMedicationSpeechTime(
            dose.scheduledAt,
            timeZone,
            locale
          ),
          medicationName:
            locale === "zh-CN"
              ? dose.medication.name
              : localizedNameMap.get(dose.medication.name) ||
                dose.medication.name,
          dosage: localizeMedicationValue(
            dose.medication.dosage,
            locale
          ),
          relationLabel: humanizeRelation(
            dose.medication.relation,
            dose.medication.instructions
          ),
          status: dose.status
        }))
      }),
    [doses, locale, localizedNames.values, timeZone]
  );
  const [state, setState] = useState<
    "idle" | "playing" | "finished" | "failed"
  >("idle");
  const playingRef = useRef(false);

  useEffect(() => {
    if (state !== "playing") return;
    const timer = window.setInterval(() => {
      if (!playingRef.current) return;
      const status = getSpeechStatus();
      if (status === "idle") {
        playingRef.current = false;
        window.clearInterval(timer);
        setState("finished");
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [state]);

  useEffect(
    () => () => {
      if (playingRef.current) stopSpeaking();
    },
    []
  );

  async function listen() {
    if (state === "playing") {
      playingRef.current = false;
      stopSpeaking();
      setState("idle");
      return;
    }
    if (!speechText.trim()) return;
    playingRef.current = true;
    setState("playing");
    const started = await speakText(
      speechText,
      true,
      voiceMode,
      customVoiceId
    );
    if (!started && playingRef.current) {
      playingRef.current = false;
      setState("failed");
    }
  }

  const isPlaying = state === "playing";
  const label =
    state === "playing"
      ? tr("停止朗读")
      : state === "finished"
        ? tr("再说一遍")
        : tr("听今天用药");

  return (
    <section
      className="card card-pad today-medication-audio-card"
      aria-label={tr("听今天用药")}
    >
      <div className="today-medication-audio-copy">
        <span className="today-medication-audio-icon" aria-hidden="true">
          <Volume2 size={27} />
        </span>
        <div>
          <h2>{tr("听今天用药")}</h2>
          <p>
            {tr("会读出时间、药名、剂量和饭前饭后提醒")}
          </p>
        </div>
      </div>
      <button
        type="button"
        className={`btn btn-large ${
          isPlaying ? "today-medication-audio-stop" : "btn-primary"
        }`}
        disabled={localizedNames.loading}
        onClick={() => void listen()}
      >
        {isPlaying ? (
          <Square size={19} aria-hidden="true" />
        ) : state === "finished" ? (
          <RotateCcw size={20} aria-hidden="true" />
        ) : (
          <Volume2 size={21} aria-hidden="true" />
        )}
        {localizedNames.loading ? tr("正在准备朗读…") : label}
      </button>
      {state === "failed" ? (
        <div className="notice warm today-medication-audio-error" role="alert">
          {tr("朗读暂时没有成功，请稍后再试。")}
        </div>
      ) : null}
    </section>
  );
}
