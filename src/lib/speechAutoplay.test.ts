// @vitest-environment jsdom

import {
  describe,
  expect,
  it,
  vi
} from "vitest";
import { startSpeechWithAutoplayRecovery } from "./speechAutoplay";

describe("speech autoplay recovery", () => {
  it("retries after the first user gesture unlocks audio playback", async () => {
    const speak = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const onStarted = vi.fn();

    const stop = startSpeechWithAutoplayRecovery({
      speak,
      onStarted
    });
    await vi.waitFor(() => {
      expect(speak).toHaveBeenCalledTimes(1);
    });
    expect(onStarted).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("pointerdown"));
    await vi.waitFor(() => {
      expect(speak).toHaveBeenCalledTimes(2);
      expect(onStarted).toHaveBeenCalledTimes(1);
    });
    stop();
  });

  it("retries immediately when a gesture happens while the first request is still running", async () => {
    let resolveFirst: ((value: boolean) => void) | undefined;
    const speak = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockResolvedValueOnce(true);
    const onStarted = vi.fn();
    const stop = startSpeechWithAutoplayRecovery({
      speak,
      onStarted
    });

    window.dispatchEvent(new Event("pointerdown"));
    resolveFirst?.(false);
    await vi.waitFor(() => {
      expect(speak).toHaveBeenCalledTimes(2);
      expect(onStarted).toHaveBeenCalledTimes(1);
    });
    stop();
  });
});
