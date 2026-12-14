import { describe, expect, it } from "vitest";
import {
  createVoiceActivityStats,
  hasUsableVoiceActivity,
  recordVoiceActivity,
  rmsFromByteTimeDomain
} from "./voiceCloneAudio";

describe("voice clone activity detection", () => {
  it("measures non-silent audio and ignores an all-silence buffer", () => {
    expect(rmsFromByteTimeDomain(new Uint8Array(16).fill(128))).toBe(0);

    const spokenFrame = new Uint8Array(16);
    spokenFrame.fill(148, 0, 8);
    spokenFrame.fill(108, 8);
    expect(rmsFromByteTimeDomain(spokenFrame)).toBeGreaterThan(0.15);
  });

  it("accepts brief pauses within a five-second reading", () => {
    const stats = createVoiceActivityStats();
    for (let index = 0; index < 20; index += 1) {
      recordVoiceActivity(stats, index < 4 ? 0.03 : 0.001);
    }
    expect(hasUsableVoiceActivity(stats)).toBe(true);
  });

  it("rejects recordings where almost every frame is silent", () => {
    const stats = createVoiceActivityStats();
    for (let index = 0; index < 20; index += 1) {
      recordVoiceActivity(stats, index < 2 ? 0.03 : 0.001);
    }
    expect(hasUsableVoiceActivity(stats)).toBe(false);
  });
});
