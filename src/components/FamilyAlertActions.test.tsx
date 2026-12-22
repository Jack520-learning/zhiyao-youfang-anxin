// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import { selectFamilyNotifications } from "../lib/familyNotifications";
import { useAppStore } from "../store/useAppStore";
import type { FamilyAlert } from "../types";
import { FamilyAlertActions } from "./FamilyAlertActions";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const createdAt = "2026-12-22T09:00:00.000Z";
const handledAt = "2026-12-22T09:10:00.000Z";
const alert: FamilyAlert = {
  id: "alert-1",
  type: "contact",
  title: "老人请家人尽快回电话",
  message: "请尽快回个电话。",
  createdAt,
  urgent: true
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

function setInput(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function openAlertCount() {
  const state = useAppStore.getState();
  return selectFamilyNotifications({
    familyAlerts: state.familyAlerts,
    familyReplies: state.familyReplies || [],
    currentAccountId: familyAccount.serverAccountId
  }).openAlerts.length;
}

describe("FamilyAlertActions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  async function renderWithFetch() {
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
              handledAt,
              handledBy: "小梅",
              acknowledgement: body.acknowledgement
            },
            reply: body.reply
              ? {
                  id: "family-reply-1",
                  alertId: alert.id,
                  message: body.reply,
                  createdAt: handledAt,
                  sentBy: "小梅",
                  direction: "family-to-elder",
                  kind: "message"
                }
              : undefined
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
    await act(async () =>
      root.render(
        <FamilyAlertActions
          alert={alert}
          familyCode="FAMILY1"
        />
      )
    );
    return { fetchMock, root };
  }

  it("marks the alert handled when the family member uses a quick reply", async () => {
    const { fetchMock, root } = await renderWithFetch();
    const quickButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("我马上回电话")
    );
    await act(async () => {
      quickButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const body = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(body).toMatchObject({
      handled: true,
      acknowledgement: "contacting",
      reply: "我马上回电话"
    });
    expect(openAlertCount()).toBe(0);
    expect(
      useAppStore.getState().familyAlerts[0]?.handledAt
    ).toBe(handledAt);
    await act(async () => root.unmount());
  });

  it("marks the alert handled when the family member selects an outcome", async () => {
    const { fetchMock, root } = await renderWithFetch();
    const outcomeButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("已回电联系")
    );
    await act(async () => {
      outcomeButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const body = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(body).toMatchObject({
      handled: true,
      acknowledgement: "contacted"
    });
    expect(openAlertCount()).toBe(0);
    expect(
      useAppStore.getState().familyAlerts[0]?.handledAt
    ).toBe(handledAt);
    await act(async () => root.unmount());
  });

  it("marks the alert handled when the family member writes a reply", async () => {
    const { fetchMock, root } = await renderWithFetch();
    const input =
      document.querySelector<HTMLInputElement>(
        '.family-alert-reply-row input'
      )!;
    await act(async () => {
      setInput(input, "已经给您回电话了");
    });
    const replyButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("回复并处理")
    );
    await act(async () => {
      replyButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const body = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(body).toMatchObject({
      handled: true,
      acknowledgement: "seen",
      reply: "已经给您回电话了"
    });
    expect(openAlertCount()).toBe(0);
    expect(
      useAppStore.getState().familyAlerts[0]?.handledAt
    ).toBe(handledAt);
    await act(async () => root.unmount());
  });
});
