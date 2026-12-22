// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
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
  createdAt
};
const familyAccount = {
  id: "family-local",
  username: "daughter",
  displayName: "小梅",
  role: "family" as const,
  familyCode: "FAMILY1",
  linkedFamilyCodes: ["FAMILY1"],
  serverAccountId: "family-server",
  sessionToken: "family-token",
  passwordHash: "",
  passwordSalt: "",
  createdAt
};

describe("ProactiveRiskPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("handles the selected elder's alert for real and stores the reply", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "family",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [familyAccount],
      sessionAccountId: familyAccount.id,
      profile: {
        ...initial.profile,
        name: "李阿姨"
      },
      familyAlerts: [alert],
      familyReplies: []
    });
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        const body = JSON.parse(
          String(init?.body || "{}")
        ) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            ok: true,
            alert: {
              ...alert,
              handledAt: "2026-12-22T09:10:00.000Z",
              handledBy: "小梅",
              acknowledgement: body.acknowledgement,
              assignedTo: body.assignedTo
            },
            reply: {
              id: "family-reply-1",
              alertId: alert.id,
              message: "马上联系您",
              createdAt: "2026-12-22T09:10:00.000Z",
              sentBy: "小梅",
              direction: "family-to-elder",
              kind: "message"
            }
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" }
          }
        );
      }
    );
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.getElementById("root")!);

    await act(async () => root.render(<ProactiveRiskPanel />));
    const openButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) => button.textContent?.includes("去处理"));
    expect(openButton).toBeTruthy();

    await act(async () => openButton?.click());
    expect(document.body.textContent).toContain("处理提醒");
    expect(document.body.textContent).toContain("李阿姨");

    const outcomeButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("已联系老人")
    );
    await act(async () => outcomeButton?.click());

    const saveButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes(
        "保存处理结果并通知老人"
      )
    );
    await act(async () => {
      saveButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/family/FAMILY1/alerts/alert-1"
    );
    const requestBody = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(requestBody).toMatchObject({
      handled: true,
      acknowledgement: "contacted",
      handledBy: "小梅"
    });
    expect(
      useAppStore.getState().familyAlerts[0]?.handledAt
    ).toBe("2026-12-22T09:10:00.000Z");
    expect(
      useAppStore.getState().familyReplies?.[0]
    ).toMatchObject({
      alertId: "alert-1",
      direction: "family-to-elder",
      message: "马上联系您"
    });
    await act(async () => root.unmount());
  });
});
