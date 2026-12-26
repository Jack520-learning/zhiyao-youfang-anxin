// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation
} from "react-router-dom";
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import { ReminderOverlay } from "./ReminderOverlay";

const speakText = vi.fn(
  async (..._args: unknown[]) => true
);
const stopSpeaking = vi.fn();

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

vi.mock("../lib/speech", () => ({
  speakText: (...args: unknown[]) => speakText(...args),
  stopSpeaking: () => stopSpeaking()
}));

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true
});

function LocationView() {
  const location = useLocation();
  return <div id="current-path">{location.pathname}</div>;
}

function renderReminder(initialPath = "/today") {
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById("root")!);
  return {
    root,
    render: () =>
      root.render(
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route
              path="*"
              element={
                <>
                  <ReminderOverlay />
                  <LocationView />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      )
  };
}

function seedDueDose() {
  const initial = createInitialState({
    role: "elder",
    familyCode: "REMIND8"
  });
  initial.profile.timeZone = "Asia/Shanghai";
  initial.medications = [
    {
      id: "med-reminder",
      name: "苯磺酸氨氯地平片",
      genericName: "氨氯地平",
      ingredients: ["氨氯地平"],
      dosage: "1片",
      frequency: "每日 1 次",
      times: ["08:00"],
      relation: "饭后",
      instructions: "",
      startDate: "2026-12-22",
      status: "active",
      reminderEnabled: true,
      source: {
        type: "medicine-label",
        title: "测试药盒",
        capturedAt: "2026-12-22T00:00:00.000Z",
        confirmed: true
      },
      confidence: 1,
      createdAt: "2026-12-22T00:00:00.000Z",
      updatedAt: "2026-12-22T00:00:00.000Z"
    }
  ];
  initial.preferences.remindersEnabled = true;
  useAppStore.setState({ ...initial, hydrated: true });
}

afterEach(() => {
  vi.useRealTimers();
  speakText.mockClear();
  stopSpeaking.mockClear();
  document.body.innerHTML = "";
});

describe("ReminderOverlay", () => {
  it("waits until the scheduled time before showing the due reminder", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T07:45:00+08:00"));
    seedDueDose();
    const harness = renderReminder();
    await act(async () => harness.render());

    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(15 * 60 * 1000);
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).not.toBeNull();
    await act(async () => harness.root.unmount());
  });

  it("opens at the scheduled second instead of waiting for the next scan interval", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T07:59:30+08:00"));
    seedDueDose();
    const harness = renderReminder();
    await act(async () => harness.render());
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(29_000);
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(1_100);
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).not.toBeNull();
    await act(async () => harness.root.unmount());
  });

  it("shows the dose that just became due when an older dose is still unconfirmed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T17:30:00+08:00"));
    seedDueDose();
    useAppStore.setState((state) => {
      const template = state.medications[0];
      return {
        medications: [
          ...state.medications,
          {
            ...template,
            id: "med-vitamin-d",
            name: "维生素D滴剂",
            genericName: "维生素D",
            ingredients: ["维生素D"],
            dosage: "2粒",
            frequency: "每日 1 次",
            times: ["17:30"],
            relation: "随餐"
          }
        ]
      };
    });
    const harness = renderReminder();
    await act(async () => harness.render());

    expect(
      document.querySelector(".reminder-backdrop")
    ).not.toBeNull();
    expect(document.body.textContent).toContain(
      "维生素D滴剂"
    );
    expect(speakText).toHaveBeenCalled();
    await act(async () => harness.root.unmount());
  });

  it("focuses the reminder specified by a notification link", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T17:30:00+08:00"));
    seedDueDose();
    useAppStore.setState((state) => {
      const template = state.medications[0];
      return {
        medications: [
          ...state.medications,
          {
            ...template,
            id: "med-vitamin-d",
            name: "维生素D滴剂",
            times: ["17:30"],
            relation: "随餐"
          }
        ]
      };
    });
    const requested = useAppStore
      .getState()
      .medications.find(
        (item) => item.id === "med-vitamin-d"
      );
    const worker = new EventTarget();
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: worker
    });
    const reminderTag = `2026-12-22-${requested?.id}-17:30`;
    const harness = renderReminder(
      `/today?reminder=${reminderTag}`
    );
    await act(async () => harness.render());

    expect(
      document.querySelector(".reminder-backdrop")
    ).not.toBeNull();
    expect(document.body.textContent).toContain(
      "维生素D滴剂"
    );
    await act(async () => {
      worker.dispatchEvent(
        new MessageEvent("message", {
          data: {
            type: "zhiyao-reminder",
            payload: { tag: reminderTag }
          }
        })
      );
    });
    expect(speakText).toHaveBeenCalledTimes(1);
    await act(async () => harness.root.unmount());
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("does not remind immediately when a new time has already passed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T12:05:00+08:00"));
    seedDueDose();
    useAppStore.setState((state) => ({
      medications: state.medications.map((medication) => ({
        ...medication,
        times: ["13:00"]
      }))
    }));
    const harness = renderReminder();
    await act(async () => harness.render());
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();

    await act(async () => {
      useAppStore
        .getState()
        .updateMedication("med-reminder", {
          times: ["12:02"]
        });
      await Promise.resolve();
    });
    expect(
      useAppStore.getState().medications[0]
        .reminderScheduleUpdatedAt
    ).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();
    await act(async () => harness.root.unmount());
  });

  it("snoozes the current dose for ten minutes and reminds again", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T08:00:00+08:00"));
    seedDueDose();
    const harness = renderReminder();
    await act(async () => harness.render());

    const laterButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("等会儿提醒")
    );
    await act(async () => {
      laterButton?.click();
      await Promise.resolve();
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();
    expect(useAppStore.getState().doseEvents[0]).toMatchObject({
      status: "later",
      snoozedUntil: "2026-12-22T00:10:00.000Z",
      snoozeCount: 1
    });
    expect(
      speakText.mock.calls.at(-1)?.[0]
    ).toBe("好的，10分钟后再提醒您。");

    await act(async () => {
      vi.advanceTimersByTime(9 * 60 * 1000);
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(60 * 1000);
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).not.toBeNull();
    expect(document.body.textContent).toContain("08:10");
    await act(async () => harness.root.unmount());
  });

  it("responds to taken and closes immediately", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T08:00:00+08:00"));
    seedDueDose();
    const harness = renderReminder();
    await act(async () => harness.render());

    expect(
      document.querySelector(".reminder-backdrop")
    ).not.toBeNull();
    const taken = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("已经吃啦")
    );
    await act(async () => {
      taken?.click();
      await Promise.resolve();
    });
    expect(
      useAppStore.getState().doseEvents[0]?.status
    ).toBe("taken");
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();
    expect(speakText).toHaveBeenCalled();
    await act(async () => harness.root.unmount());
  });

  it("closes when the backdrop is clicked and opens medication details from the action button", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T08:00:00+08:00"));
    seedDueDose();
    const harness = renderReminder();
    await act(async () => harness.render());

    const backdrop =
      document.querySelector<HTMLElement>(
        ".reminder-backdrop"
      )!;
    await act(async () => {
      backdrop.dispatchEvent(
        new MouseEvent("mousedown", {
          bubbles: true
        })
      );
    });
    expect(
      document.querySelector(".reminder-backdrop")
    ).toBeNull();
    await act(async () => harness.root.unmount());

    seedDueDose();
    const detailHarness = renderReminder();
    await act(async () => detailHarness.render());
    const detailsButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("查看这个药")
    );
    await act(async () => {
      detailsButton?.click();
    });
    expect(
      document.getElementById("current-path")?.textContent
    ).toBe("/medications/med-reminder");
    await act(async () => detailHarness.root.unmount());
  });
});
