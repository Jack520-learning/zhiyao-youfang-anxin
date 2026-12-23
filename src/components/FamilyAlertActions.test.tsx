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

  async function renderWithFetch(
    renderedAlert: FamilyAlert = alert
  ) {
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
      familyAlerts: [renderedAlert],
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
              ...renderedAlert,
              handledAt,
              handledBy: "小梅",
              acknowledgement: body.acknowledgement
            },
            reply: undefined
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
          alert={renderedAlert}
          familyCode="FAMILY1"
        />
      )
    );
    return { fetchMock, root };
  }

  it("records a quick handling choice without creating a family message", async () => {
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
      handlingNote: "我马上回电话"
    });
    expect(body).not.toHaveProperty("reply");
    expect(body).not.toHaveProperty("sendMessage");
    expect(openAlertCount()).toBe(0);
    expect(useAppStore.getState().familyReplies).toEqual([]);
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
      acknowledgement: "contacted",
      handlingNote: "已回电联系"
    });
    expect(openAlertCount()).toBe(0);
    expect(
      useAppStore.getState().familyAlerts[0]?.handledAt
    ).toBe(handledAt);
    await act(async () => root.unmount());
  });

  it("does not turn an emergency handling result into a family message", async () => {
    const emergencyAlert: FamilyAlert = {
      ...alert,
      id: "sos-alert-1",
      type: "sos",
      title: "老人发起紧急求助",
      message: "请马上联系老人"
    };
    const { fetchMock, root } =
      await renderWithFetch(emergencyAlert);
    const careButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("已经联系并安排就医")
    );
    await act(async () => {
      careButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const body = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body)
    ) as Record<string, unknown>;
    expect(body).toMatchObject({
      handled: true,
      acknowledgement: "sent_to_care",
      handlingNote: "已经联系并安排就医"
    });
    expect(body).not.toHaveProperty("reply");
    expect(useAppStore.getState().familyReplies).toEqual([]);
    expect(
      document.querySelector(".family-alert-reply-row")
    ).toBeNull();
    await act(async () => root.unmount());
  });
});
