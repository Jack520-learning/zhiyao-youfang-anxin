let sharedPlaybackAudioContext: AudioContext | null = null;
let unloadListenerInstalled = false;

function closeCurrentPlaybackAudioContext(): void {
  const context = sharedPlaybackAudioContext;
  sharedPlaybackAudioContext = null;
  if (context && context.state !== "closed") {
    void context.close().catch(() => undefined);
  }
}

export function sharePlaybackAudioContext(
  context: AudioContext
): void {
  if (context.state === "closed") return;
  if (
    sharedPlaybackAudioContext &&
    sharedPlaybackAudioContext !== context
  ) {
    closeCurrentPlaybackAudioContext();
  }
  sharedPlaybackAudioContext = context;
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
