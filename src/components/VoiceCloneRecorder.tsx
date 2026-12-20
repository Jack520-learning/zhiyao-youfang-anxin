import {
  Check,
  CircleStop,
  LoaderCircle,
  Mic,
  Pencil,
  ShieldCheck,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { stopSpeaking } from "../lib/speech";
import { toChineseErrorMessage } from "../lib/userMessage";
import {
  createVoiceActivityStats,
  hasUsableVoiceActivity,
  recordVoiceActivity,
  rmsFromByteTimeDomain
} from "../lib/voiceCloneAudio";
import {
  CUSTOM_VOICE_NAME_MAX_LENGTH,
  nextCustomVoiceName
} from "../lib/voiceDefaults";
import { tr } from "../lib/i18n";
import { formatVoiceRecordingSample } from "../lib/localizedFallback";
import { sessionAuthHeaders } from "../lib/apiSession";

function displayCustomVoiceName(name: string): string {
  const defaultName = name.match(/^我的专属音色\s+(\d+)$/u);
  return defaultName
    ? tr("我的专属音色 {index}", { index: defaultName[1] })
    : name;
}

async function audioBlobToWavDataUrl(blob: Blob): Promise<string> {
  const sourceBuffer = await blob.arrayBuffer();
  const audioContext = new AudioContext();
  const decoded = await audioContext.decodeAudioData(sourceBuffer.slice(0));
  await audioContext.close();
  const sampleRate = 24000;
  const offline = new OfflineAudioContext(
    1,
    Math.max(1, Math.ceil(decoded.duration * sampleRate)),
    sampleRate
  );
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const channel = rendered.getChannelData(0);
  const buffer = new ArrayBuffer(44 + channel.length * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + channel.length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, channel.length * 2, true);
  let offset = 44;
  for (const sample of channel) {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    offset += 2;
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(new Blob([buffer], { type: "audio/wav" }));
  });
}

export function VoiceCloneRecorder({
  onCreated,
  customVoices,
  selectedVoiceId,
  onSelect,
  onRename,
  onDelete,
  simple = false
}: {
  onCreated: (voiceId: string, name: string) => void;
  customVoices: Array<{ id: string; name: string; createdAt: string }>;
  selectedVoiceId?: string;
  onSelect: (voiceId: string, name: string) => void;
  onRename: (voiceId: string, name: string) => void;
  onDelete: (voiceId: string) => Promise<void>;
  simple?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [renamingId, setRenamingId] = useState("");
  const [renameValue, setRenameValue] = useState("");
  const [renameOriginalName, setRenameOriginalName] = useState("");
  const [renameError, setRenameError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | undefined>(undefined);
  const elapsedRef = useRef(0);
  const startedAtRef = useRef(0);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const voiceStatsRef = useRef(createVoiceActivityStats());
  const customVoicesRef = useRef(customVoices);
  customVoicesRef.current = customVoices;

  function release() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    const audioContext = audioContextRef.current;
    if (audioContext && audioContext.state !== "closed") {
      void audioContext.close().catch(() => undefined);
    }
    audioContextRef.current = null;
    analyserRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => release, []);

  async function start() {
    setError("");
    stopSpeaking();
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("当前浏览器不支持录音，请使用最新版主流浏览器");
      return;
    }
    try {
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      if (audioContext.state === "suspended") {
        await audioContext.resume().catch(() => undefined);
      }
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      streamRef.current = stream;
      if (audioContext.state === "suspended") {
        await audioContext.resume().catch(() => undefined);
      }
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      const silentOutput = audioContext.createGain();
      silentOutput.gain.value = 0;
      source.connect(analyser);
      analyser.connect(silentOutput);
      silentOutput.connect(audioContext.destination);
      analyserRef.current = analyser;
      voiceStatsRef.current = createVoiceActivityStats();
      const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
      const mimeType = types.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined
      );
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        release();
        void upload(new Blob(chunksRef.current, { type: recorder.mimeType }));
      };
      recorderRef.current = recorder;
      recorder.start(250);
      elapsedRef.current = 0;
      startedAtRef.current = performance.now();
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        const analyserNode = analyserRef.current;
        if (analyserNode) {
          const values = new Uint8Array(analyserNode.fftSize);
          analyserNode.getByteTimeDomainData(values);
          recordVoiceActivity(
            voiceStatsRef.current,
            rmsFromByteTimeDomain(values)
          );
        }
        elapsedRef.current =
          (performance.now() - startedAtRef.current) / 1000;
        if (elapsedRef.current >= 20) stop();
      }, 250);
    } catch {
      release();
      setRecording(false);
      setError("无法使用麦克风，请检查浏览器麦克风权限");
    }
  }

  function stop() {
    if (!recorderRef.current || recorderRef.current.state !== "recording") {
      return;
    }
    setRecording(false);
    if (timerRef.current) window.clearInterval(timerRef.current);
    elapsedRef.current = (performance.now() - startedAtRef.current) / 1000;
    if (elapsedRef.current < 5) {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
      release();
      setError("录音太短，请连续朗读至少 5 秒，推荐 10 到 20 秒");
      return;
    }
    if (!hasUsableVoiceActivity(voiceStatsRef.current)) {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
      release();
      setError("没有检测到持续清晰的人声，请在安静环境中靠近麦克风重新录制");
      return;
    }
    recorderRef.current?.stop();
  }

  async function upload(blob: Blob) {
    setProcessing(true);
    setError("");
    try {
      const audioDataUrl = await audioBlobToWavDataUrl(blob);
      const response = await fetch("/api/voice-clone", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...sessionAuthHeaders()
        },
        body: JSON.stringify({ audioDataUrl })
      });
      const payload = (await response.json()) as {
        voiceId?: string;
        error?: string;
      };
      if (!response.ok || !payload.voiceId) {
        throw new Error(payload.error || "专属音色创建失败");
      }
      onCreated(
        payload.voiceId,
        nextCustomVoiceName(customVoicesRef.current)
      );
    } catch (uploadError) {
      setError(
        toChineseErrorMessage(
          uploadError,
          "专属音色创建失败，请检查网络后重新录制。"
        )
      );
    } finally {
      setProcessing(false);
    }
  }

  function startRename(voiceId: string, voiceName: string) {
    setRenamingId(voiceId);
    setRenameOriginalName(voiceName);
    setRenameValue(displayCustomVoiceName(voiceName));
    setRenameError("");
  }

  function saveRename(voiceId: string) {
    const cleanName = renameValue.trim().slice(
      0,
      CUSTOM_VOICE_NAME_MAX_LENGTH
    );
    if (!cleanName) {
      setRenameError("音色名称不能为空");
      return;
    }
    const nextName =
      cleanName === displayCustomVoiceName(renameOriginalName)
        ? renameOriginalName
        : cleanName;
    onRename(voiceId, nextName);
    setRenamingId("");
    setRenameValue("");
    setRenameOriginalName("");
    setRenameError("");
  }

  return (
    <section
      className={`voice-clone-recorder ${
        simple ? "is-simple" : ""
      }`}
    >
      <div className="section-heading">
        <div>
          <h3>{tr("创建我的专属音色")}</h3>
          <p>
            {tr(
              simple
                ? "朗读下面这句话，录制你的专属声音。"
                : "请在安静环境朗读下面这段话，建议录制 10 到 20 秒。"
            )}
          </p>
        </div>
        <ShieldCheck size={20} color="var(--primary)" aria-hidden="true" />
      </div>
      <blockquote>{formatVoiceRecordingSample()}</blockquote>
      {customVoices.length ? (
        <div className="custom-voice-library">
          <h4>{tr("已创建的专属音色")}</h4>
          {customVoices.map((voice) =>
            !simple && renamingId === voice.id ? (
              <form
                className="custom-voice-row"
                key={voice.id}
                onSubmit={(event) => {
                  event.preventDefault();
                  saveRename(voice.id);
                }}
              >
                <input
                  className="input custom-voice-rename"
                  value={renameValue}
                  maxLength={CUSTOM_VOICE_NAME_MAX_LENGTH}
                  autoFocus
                  aria-label={tr("修改音色名称 {name}", {
                    name: displayCustomVoiceName(voice.name)
                  })}
                  onChange={(event) => {
                    setRenameValue(event.target.value);
                    if (renameError) setRenameError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setRenamingId("");
                      setRenameOriginalName("");
                      setRenameError("");
                    }
                  }}
                />
                <button
                  type="submit"
                  className="custom-voice-edit save"
                  aria-label={tr("保存音色名称 {name}", {
                    name: displayCustomVoiceName(voice.name)
                  })}
                  title={tr("保存名称")}
                >
                  <Check size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="custom-voice-delete"
                  aria-label={tr("取消修改音色名称 {name}", {
                    name: displayCustomVoiceName(voice.name)
                  })}
                  title={tr("取消")}
                  onClick={() => {
                    setRenamingId("");
                    setRenameOriginalName("");
                    setRenameError("");
                  }}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="custom-voice-row" key={voice.id}>
                <button
                  type="button"
                  className={
                    selectedVoiceId === voice.id
                      ? "custom-voice-pick active"
                      : "custom-voice-pick"
                  }
                  onClick={() => onSelect(voice.id, voice.name)}
                >
                  <Mic size={17} aria-hidden="true" />
                  <span>{displayCustomVoiceName(voice.name)}</span>
                  {selectedVoiceId === voice.id ? (
                    <small>{tr("使用中")}</small>
                  ) : null}
                </button>
                {!simple ? (
                  <>
                    <button
                      type="button"
                      className="custom-voice-edit"
                      aria-label={tr("重命名音色 {name}", {
                        name: displayCustomVoiceName(voice.name)
                      })}
                      title={tr("修改名称")}
                      disabled={deletingId === voice.id}
                      onClick={() =>
                        startRename(
                          voice.id,
                          voice.name
                        )
                      }
                    >
                      <Pencil
                        size={17}
                        aria-hidden="true"
                      />
                    </button>
                    <button
                      type="button"
                      className="custom-voice-delete"
                      aria-label={tr("删除音色 {name}", {
                        name: displayCustomVoiceName(voice.name)
                      })}
                      disabled={deletingId === voice.id}
                      onClick={async () => {
                        setDeletingId(voice.id);
                        try {
                          await onDelete(voice.id);
                        } finally {
                          setDeletingId("");
                        }
                      }}
                    >
                      {deletingId === voice.id ? (
                        <LoaderCircle
                          size={17}
                          className="spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Trash2
                          size={17}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </>
                ) : null}
              </div>
            )
          )}
          {renameError ? (
            <p className="field-error" role="alert">
              {tr(renameError)}
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="voice-record-actions">
        <button
          type="button"
          className={recording ? "btn btn-danger" : "btn btn-primary"}
          disabled={processing}
          onClick={recording ? stop : start}
        >
          {recording ? (
            <CircleStop size={19} aria-hidden="true" />
          ) : (
            <Mic size={19} aria-hidden="true" />
          )}
          {recording ? tr("结束录音") : tr("开始录制声音")}
        </button>
        {processing ? (
          <span className="voice-record-status">
            <LoaderCircle className="spin" size={18} aria-hidden="true" />
            {tr(
              simple
                ? "正在生成专属音色…"
                : "正在分析并生成专属音色，可能需要几十秒"
            )}
          </span>
        ) : null}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {tr(error)}
        </p>
      ) : null}
      {!simple ? (
        <p className="field-hint">
          {tr(
            "仅录制本人声音或已获得授权的声音，录音只用于创建当前账号的音色。"
          )}
        </p>
      ) : null}
    </section>
  );
}
