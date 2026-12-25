// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import type { UserRole } from "../types";
import type { VoiceMode } from "./speech";
import {
  elderEntryAnnouncementText,
  useElderEntryAnnouncement
} from "./useElderEntryAnnouncement";

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true
});

function Harness(props: {
  sessionAccountId?: string;
  role?: UserRole;
  wakeArmed?: boolean;
  wakeSupported?: boolean;
  voiceEnabled?: boolean;
  soundEnabled?: boolean;
  speak: (
    text: string,
    enabled?: boolean,
    voiceMode?: VoiceMode,
    customVoiceId?: string
  ) => Promise<boolean>;
}) {
  const wakeHold = useElderEntryAnnouncement({
    hydrated: true,
    sessionAccountId: props.sessionAccountId,
    role: props.role ?? "elder",
    wakeArmed: props.wakeArmed ?? true,
    wakeSupported: props.wakeSupported ?? true,
    voiceEnabled: props.voiceEnabled ?? true,
    soundEnabled: props.soundEnabled ?? true,
    voiceMode: "warm",
    customVoiceId: "custom-1",
    speak: props.speak
  });
  return (
    <div data-wake-hold={String(wakeHold)}>
      老人页面
    </div>
  );
}

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
  window.sessionStorage.clear();
});

describe("elder entry announcement", () => {
  it("announces Xiaozhi only after an elder actually enters the page", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const speak = vi.fn(async () => true);
    const root = createRoot(
      document.getElementById("root")!
    );

    await act(async () => {
      root.render(<Harness speak={speak} />);
    });
    expect(speak).not.toHaveBeenCalled();

    await act(async () => {
      root.render(
        <Harness
          sessionAccountId="elder-1"
          speak={speak}
        />
      );
      await Promise.resolve();
    });
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith(
      "您好，我是小智用药助手。语音唤醒已开启，说“小智小智”即可唤醒，点语音唤醒按钮可关闭。",
      true,
      "warm",
      "custom-1"
    );

    await act(async () => {
      root.render(
        <Harness
          sessionAccountId="elder-1"
          wakeSupported={false}
          speak={speak}
        />
      );
      await Promise.resolve();
    });
    expect(speak).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.render(<Harness speak={speak} />);
    });
    await act(async () => {
      root.render(
        <Harness
          sessionAccountId="elder-1"
          speak={speak}
        />
      );
      await Promise.resolve();
    });
    expect(speak).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
  });

  it("does not speak when automatic speech or voice wake is disabled", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const speak = vi.fn(async () => true);
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(
        <Harness
          sessionAccountId="elder-1"
          soundEnabled={false}
          speak={speak}
        />
      );
      await Promise.resolve();
    });
    expect(speak).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it("does not repeat after refreshing the same elder page", async () => {
    document.body.innerHTML =
      '<div id="root-a"></div><div id="root-b"></div>';
    const firstSpeak = vi.fn(async () => true);
    const firstRoot = createRoot(
      document.getElementById("root-a")!
    );
    await act(async () => {
      firstRoot.render(
        <Harness
          sessionAccountId="elder-refresh"
          speak={firstSpeak}
        />
      );
      await Promise.resolve();
    });
    expect(firstSpeak).toHaveBeenCalledTimes(1);
    await act(async () => firstRoot.unmount());

    const refreshSpeak = vi.fn(async () => true);
    const refreshRoot = createRoot(
      document.getElementById("root-b")!
    );
    await act(async () => {
      refreshRoot.render(
        <Harness
          sessionAccountId="elder-refresh"
          speak={refreshSpeak}
        />
      );
      await Promise.resolve();
    });
    expect(refreshSpeak).not.toHaveBeenCalled();
    await act(async () => refreshRoot.unmount());
    window.sessionStorage.clear();
  });

  it("uses a truthful microphone prompt when wake listening is unsupported", () => {
    expect(elderEntryAnnouncementText(true)).toContain(
      "小智小智"
    );
    expect(elderEntryAnnouncementText(false)).toContain(
      "点击麦克风"
    );
  });

  it("holds wake listening while the entry announcement is speaking", async () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="root"></div>';
    const speak = vi.fn(async () => true);
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(
        <Harness
          sessionAccountId="elder-guard"
          speak={speak}
        />
      );
      await Promise.resolve();
    });
    expect(
      document.querySelector(
        "[data-wake-hold]"
      )?.getAttribute("data-wake-hold")
    ).toBe("true");

    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(
      document.querySelector(
        "[data-wake-hold]"
      )?.getAttribute("data-wake-hold")
    ).toBe("false");
    await act(async () => root.unmount());
    vi.useRealTimers();
  });
});
