import { Pause, Play, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { tr } from "../lib/i18n";
import {
  formatVoiceDuration,
  isTooShortVoiceCapture
} from "../lib/voiceCapture";

const WAVE_BARS = [8, 15, 22, 12, 18, 9, 20, 14, 7, 16, 11, 19];

export function VoiceMessagePlayer({
  src,
  durationMs
}: {
  src?: string;
  durationMs?: number;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setMediaDuration(null);
    setPlaybackError(false);
  }, [src]);

  const knownEmpty =
    !src ||
    isTooShortVoiceCapture(durationMs) ||
    (mediaDuration !== null &&
      Number.isFinite(mediaDuration) &&
      mediaDuration < 0.3);
  const totalSeconds =
    mediaDuration !== null &&
    Number.isFinite(mediaDuration) &&
    mediaDuration > 0
      ? mediaDuration
      : typeof durationMs === "number"
        ? Math.max(0, durationMs / 1000)
        : 0;
  const safeCurrentTime = Math.min(currentTime, totalSeconds || 0);
  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, safeCurrentTime / totalSeconds))
      : 0;
  const playedBars = Math.round(progress * WAVE_BARS.length);

  if (knownEmpty || playbackError) {
    return (
      <div className="voice-message-player is-empty" role="status">
        <span className="voice-message-empty-icon" aria-hidden="true">
          <VolumeX size={16} />
        </span>
        <span>
          {playbackError
            ? tr("音频暂时无法播放，请重新录制。")
            : tr("没有录到声音，请再按住说一次。")}
        </span>
        <span className="voice-message-time">0:00</span>
      </div>
    );
  }

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused && !audio.ended) {
      audio.pause();
      setPlaying(false);
      return;
    }
    try {
      if (audio.ended) audio.currentTime = 0;
      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      setPlaybackError(true);
    }
  }

  return (
    <div
      className={`voice-message-player ${playing ? "is-playing" : ""}`}
    >
      <button
        type="button"
        className="voice-message-play"
        aria-label={playing ? tr("暂停语音") : tr("播放语音")}
        title={playing ? tr("暂停语音") : tr("播放语音")}
        onClick={() => void togglePlayback()}
      >
        {playing ? (
          <Pause size={16} fill="currentColor" aria-hidden="true" />
        ) : (
          <Play size={16} fill="currentColor" aria-hidden="true" />
        )}
      </button>
      <div className="voice-message-track">
        <div className="voice-message-wave" aria-hidden="true">
          {WAVE_BARS.map((height, index) => (
            <span
              className={index < playedBars ? "played" : ""}
              style={{ height }}
              key={`${height}-${index}`}
            />
          ))}
        </div>
        <input
          className="voice-message-range"
          type="range"
          min="0"
          max={Math.max(totalSeconds, 0.1)}
          step="0.05"
          value={safeCurrentTime}
          aria-label={tr("语音进度")}
          onChange={(event) => {
            const nextTime = Number(event.target.value);
            setCurrentTime(nextTime);
            if (audioRef.current) {
              audioRef.current.currentTime = nextTime;
            }
          }}
        />
      </div>
      <span className="voice-message-time">
        {formatVoiceDuration(totalSeconds)}
      </span>
      <audio
        className="voice-message-audio"
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value)) {
            setMediaDuration(value);
          }
        }}
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value)) {
            setMediaDuration(value);
          }
        }}
        onTimeUpdate={(event) => {
          setCurrentTime(event.currentTarget.currentTime);
        }}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => setPlaybackError(true)}
      />
    </div>
  );
}
