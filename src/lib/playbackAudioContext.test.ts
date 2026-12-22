// @vitest-environment jsdom

import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import {
  closeSharedPlaybackAudioContext,
  getRunningPlaybackAudioContext,
  unlockSharedPlaybackAudioContext
} from "./playbackAudioContext";

afterEach(() => {
  closeSharedPlaybackAudioContext();
  vi.unstubAllGlobals();
});

describe("shared playback audio context", () => {
  it("creates and resumes a shared context after a user interaction", async () => {
    class FakeAudioContext {
      state = "suspended";
      destination = {};
      async resume() {
        this.state = "running";
      }
      async close() {
        this.state = "closed";
      }
    }
    vi.stubGlobal("AudioContext", FakeAudioContext);

    const context =
      await unlockSharedPlaybackAudioContext();
    expect(context?.state).toBe("running");
    expect(getRunningPlaybackAudioContext()).toBe(context);
    await unlockSharedPlaybackAudioContext();
    expect(getRunningPlaybackAudioContext()).toBe(context);
  });
});
