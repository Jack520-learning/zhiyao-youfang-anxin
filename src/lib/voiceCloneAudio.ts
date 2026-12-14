export interface VoiceActivityStats {
  checkedFrames: number;
  activeFrames: number;
}

const VOICE_RMS_THRESHOLD = 0.006;

export function createVoiceActivityStats(): VoiceActivityStats {
  return {
    checkedFrames: 0,
    activeFrames: 0
  };
}

export function rmsFromByteTimeDomain(samples: Uint8Array): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (const value of samples) {
    const centered = (value - 128) / 128;
    sum += centered * centered;
  }
  return Math.sqrt(sum / samples.length);
}

export function recordVoiceActivity(
  stats: VoiceActivityStats,
  rms: number
): VoiceActivityStats {
  stats.checkedFrames += 1;
  if (rms > VOICE_RMS_THRESHOLD) {
    stats.activeFrames += 1;
  }
  return stats;
}

export function hasUsableVoiceActivity(
  stats: VoiceActivityStats
): boolean {
  if (!stats.checkedFrames) return false;
  const requiredFrames = Math.max(
    4,
    Math.ceil(stats.checkedFrames * 0.1)
  );
  return stats.activeFrames >= requiredFrames;
}
