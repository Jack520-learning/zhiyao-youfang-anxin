// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import { AppShell } from "./AppShell";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

vi.mock("../hooks/useCloudSync", () => ({
  useCloudSync: () => "synced"
}));

vi.mock("../lib/useWakeWord", () => ({
  isWakeWordSupported: () => true,
  useWakeWord: () => ({
    listening: false,
    supported: true,
    error: ""
  })
}));

vi.mock("../lib/wakeWordPreference", () => ({
  useWakeWordPreference: () => [true, vi.fn()]
}));

vi.mock("./AuthGate", () => ({
  AuthGate: () => <div id="auth-gate">登录页</div>
}));

vi.mock("./SpeechPlaybackDock", () => ({
  SpeechPlaybackDock: () => (
    <div id="speech-playback-dock">正在朗读</div>
  )
}));

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("AppShell", () => {
  it("keeps the speaking playback dock available on the signed-out login page", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    useAppStore.setState({
      ...createInitialState(),
      hydrated: true,
      sessionAccountId: undefined
    });
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(
        <MemoryRouter>
          <AppShell />
        </MemoryRouter>
      );
    });

    expect(document.getElementById("auth-gate")).not.toBeNull();
    expect(
      document.getElementById("speech-playback-dock")
        ?.textContent
    ).toContain("正在朗读");
    await act(async () => root.unmount());
  });
});
