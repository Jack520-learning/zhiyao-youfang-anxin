import { unlockSharedPlaybackAudioContext } from "./playbackAudioContext";

export function startSpeechWithAutoplayRecovery(options: {
  speak: () => Promise<boolean>;
  onStarted?: () => void;
}) {
  let stopped = false;
  let running = false;
  let succeeded = false;
  let firstAttemptFinished = false;
  let gestureSeen = false;
  let retriedAfterGesture = false;

  function removeGestureListeners() {
    window.removeEventListener(
      "pointerdown",
      handleGesture,
      true
    );
    window.removeEventListener(
      "keydown",
      handleGesture,
      true
    );
  }

  function finishSuccess() {
    if (succeeded || stopped) return;
    succeeded = true;
    removeGestureListeners();
    options.onStarted?.();
  }

  async function attempt() {
    if (stopped || succeeded || running) return;
    running = true;
    let started = false;
    try {
      started = await options.speak();
    } catch {
      started = false;
    } finally {
      running = false;
    }
    if (stopped) return;
    if (started) {
      finishSuccess();
      return;
    }
    firstAttemptFinished = true;
    if (gestureSeen && !retriedAfterGesture) {
      retriedAfterGesture = true;
      await unlockSharedPlaybackAudioContext();
      if (!stopped) await attempt();
    }
  }

  function handleGesture() {
    gestureSeen = true;
    void unlockSharedPlaybackAudioContext();
    if (
      firstAttemptFinished &&
      !running &&
      !succeeded &&
      !retriedAfterGesture
    ) {
      retriedAfterGesture = true;
      void attempt();
    }
  }

  window.addEventListener(
    "pointerdown",
    handleGesture,
    true
  );
  window.addEventListener("keydown", handleGesture, true);
  void attempt();

  return () => {
    stopped = true;
    removeGestureListeners();
  };
}
