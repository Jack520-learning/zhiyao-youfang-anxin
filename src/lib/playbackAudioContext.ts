let sharedPlaybackAudioContext: AudioContext | null = null;
let sharedPlaybackCleanup: (() => void) | null = null;
let unloadListenerInstalled = false;

function closeCurrentPlaybackAudioContext(): void {
  const context = sharedPlaybackAudioContext;
  const cleanup = sharedPlaybackCleanup;
  sharedPlaybackAudioContext = null;
  sharedPlaybackCleanup = null;
  if (cleanup) {
    cleanup();
  } else if (context && context.state !== "closed") {
    void context.close().catch(() => undefined);
  }
}

export function sharePlaybackAudioContext(
  context: AudioContext,
  cleanup?: () => void
): void {
  if (context.state === "closed") return;
  if (
    sharedPlaybackAudioContext &&
    sharedPlaybackAudioContext !== context
  ) {
    closeCurrentPlaybackAudioContext();
  }
  sharedPlaybackAudioContext = context;
  sharedPlaybackCleanup = cleanup || null;
  if (
    !unloadListenerInstalled &&
    typeof window !== "undefined"
  ) {
    unloadListenerInstalled = true;
    window.addEventListener(
      "pagehide",
      closeCurrentPlaybackAudioContext,
      { once: true }
    );
  }
}

export function getRunningPlaybackAudioContext():
  | AudioContext
  | null {
  const context = sharedPlaybackAudioContext;
  return context && context.state !== "closed"
    ? context
    : null;
}

export function closeSharedPlaybackAudioContext(): void {
  closeCurrentPlaybackAudioContext();
}
