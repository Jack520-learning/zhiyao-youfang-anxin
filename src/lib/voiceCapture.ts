export const MIN_VOICE_CAPTURE_MS = 300;

export function isTooShortVoiceCapture(
  durationMs: number | undefined
): boolean {
  return (
    typeof durationMs === "number" &&
    Number.isFinite(durationMs) &&
    durationMs < MIN_VOICE_CAPTURE_MS
  );
}

export function formatVoiceDuration(seconds: number): string {
  const safeSeconds =
    Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}
