// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import * as speechModule from "../lib/speech";
import { useAppStore } from "../store/useAppStore";
import type { Medication } from "../types";
import { HomePage } from "./HomePage";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

vi.mock("../lib/speech", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../lib/speech")>();
  return {
    ...actual,
    speakText: vi.fn(async () => true),
    stopSpeaking: vi.fn()
  };
});

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const medication: Medication = {
  id: "med-test",
  name: "阿司匹林肠溶片",
  genericName: "阿司匹林",
  ingredients: ["阿司匹林"],
  dosage: "1片",
  frequency: "每日一次",
  times: ["20:00"],
  relation: "饭后",
  instructions: "按处方服用",
  startDate: "2026-01-01",
  status: "active",
  reminderEnabled: true,
  source: {
    type: "prescription",
    title: "处方",
    capturedAt: "2026-01-01T00:00:00.000Z",
    confirmed: true
  },
  confidence: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z"
};

describe("HomePage feedback and discomfort guidance", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(
      new Date("2026-12-23T00:00:00.000Z")
    );
    document.body.innerHTML = '<div id="root"></div>';
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(speechModule.speakText).mockClear();
    vi.mocked(speechModule.speakText).mockResolvedValue(true);
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [medication],
      doseEvents: [],
      preferences: {
        ...initial.preferences,
        soundEnabled: true
      },
      profile: {
        ...initial.profile,
        voiceEnabled: true
      }
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("speaks a short guide after taking the older adult to discomfort recording", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      )
    );

    const discomfortButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("我不舒服")
    );
    await act(async () => discomfortButton?.click());

    expect(
      Element.prototype.scrollIntoView
    ).toHaveBeenCalled();
    const speechCall =
      vi.mocked(speechModule.speakText).mock.calls[0];
    expect(speechCall?.[0]).toBe(
      "已经带您到不舒服记录区域。请选择现在的感觉，也可以补充说明。"
    );
    expect(speechCall?.[1]).toBe(true);
    await act(async () => root.unmount());
  });

  it("auto-dismisses the undoable dose notice after four seconds", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      )
    );

    const takenButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "已经吃啦"
    );
    await act(async () => takenButton?.click());
    expect(document.body.textContent).toContain(
      "点错了，撤销"
    );

    await act(async () =>
      vi.advanceTimersByTime(4_000)
    );
    expect(document.body.textContent).not.toContain(
      "点错了，撤销"
    );
    await act(async () => root.unmount());
  });
});
