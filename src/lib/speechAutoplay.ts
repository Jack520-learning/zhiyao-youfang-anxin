import { unlockSharedPlaybackAudioContext } from "./playbackAudioContext";
import { getSpeechStatus } from "./speech";

export function startSpeechWithAutoplayRecovery(options: {
  speak: () => Promise<boolean>;
  onStarted?: () => void;
  onFinished?: () => void;
}) {
  let stopped = false;
  let running = false;
  let succeeded = false;
  let firstAttemptFinished = false;
  let gestureSeen = false;
  let retriedAfterGesture = false;
  let finishedNotified = false;
  let finishTimer = 0;

  function removeSpeechStateListener() {
    window.removeEventListener(
      "speech-state-change",
      handleSpeechState
    );
  }

  function notifyFinished() {
    if (stopped || finishedNotified) return;
    finishedNotified = true;
    window.clearTimeout(finishTimer);
    removeSpeechStateListener();
    options.onFinished?.();
  }

  function handleSpeechState() {
    if (stopped || finishedNotified) return;
    if (getSpeechStatus() === "idle") {
      notifyFinished();
    }
  }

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
    if (options.onFinished) {
      window.addEventListener(
        "speech-state-change",
        handleSpeechState
      );
      // speakText may settle just after playback state changed.
      window.clearTimeout(finishTimer);
      finishTimer = window.setTimeout(
        handleSpeechState,
        0
      );
    }
  }

  async function attempt(): Promise<boolean> {
    if (stopped || succeeded || running) return false;
    running = true;
    let started = false;
    try {
      started = await options.speak();
    } catch {
      started = false;
    } finally {
      running = false;
    }
    if (stopped) return false;
    if (started) {
      finishSuccess();
      return true;
    }
    firstAttemptFinished = true;
    if (gestureSeen && !retriedAfterGesture) {
      retriedAfterGesture = true;
      await unlockSharedPlaybackAudioContext();
      if (!stopped) {
        const retryStarted = await attempt();
        if (!retryStarted && !stopped) {
          notifyFinished();
        }
      }
    }
    return false;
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
      void attempt().then((started) => {
        if (!started && !stopped) notifyFinished();
      });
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
    window.clearTimeout(finishTimer);
    removeSpeechStateListener();
    removeGestureListeners();
  };
}
