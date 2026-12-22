let sharedPlaybackAudioContext: AudioContext | null = null;
let sharedPlaybackCleanup: (() => void) | null = null;
let unloadListenerInstalled = false;

function audioContextConstructor():
  | (new () => AudioContext)
  | undefined {
  if (typeof window === "undefined") return undefined;
  const audioWindow = window as typeof window & {
    webkitAudioContext?: new () => AudioContext;
  };
  return (
    window.AudioContext || audioWindow.webkitAudioContext
  );
}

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

export async function unlockSharedPlaybackAudioContext(): Promise<AudioContext | null> {
  const Constructor = audioContextConstructor();
  if (!Constructor) return null;
  let context = sharedPlaybackAudioContext;
  if (!context || context.state === "closed") {
    context = new Constructor();
    sharePlaybackAudioContext(context);
  }
  if (context.state === "running") return context;
  try {
    await context.resume();
  } catch {
    return null;
  }
  return String(context.state) === "running"
    ? context
    : null;
}

export function closeSharedPlaybackAudioContext(): void {
  closeCurrentPlaybackAudioContext();
}
