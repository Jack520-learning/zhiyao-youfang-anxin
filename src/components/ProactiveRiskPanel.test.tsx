// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  MemoryRouter,
  useLocation
} from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import type { FamilyAlert } from "../types";
import { ProactiveRiskPanel } from "./ProactiveRiskPanel";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const createdAt = "2026-12-22T09:00:00.000Z";
const alert: FamilyAlert = {
  id: "alert-1",
  type: "contact",
  title: "老人希望家人尽快回电",
  message: "请尽快回个电话。",
  createdAt,
  urgent: true
};

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

describe("ProactiveRiskPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("opens the selected elder's real alert location instead of a dialog", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "family",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      profile: {
        ...initial.profile,
        name: "李阿姨"
      },
      familyAlerts: [alert]
    });
    const root = createRoot(document.getElementById("root")!);

    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={["/safety"]}>
          <ProactiveRiskPanel />
          <LocationProbe />
        </MemoryRouter>
      )
    );
    const openButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) => button.textContent?.includes("去处理"));
    expect(openButton).toBeTruthy();

    await act(async () => openButton?.click());

    expect(
      document.querySelector('[data-testid="location"]')
        ?.textContent
    ).toBe("/family?focusAlert=alert-1");
    expect(
      document.querySelector('[role="dialog"]')
    ).toBeNull();
    await act(async () => root.unmount());
  });
});
