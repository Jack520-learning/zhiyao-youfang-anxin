// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import { FamilyMessagesPanel } from "./FamilyMessagesPanel";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function setTextarea(
  textarea: HTMLTextAreaElement,
  value: string
) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value"
  )?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

const createdAt = "2026-12-19T08:00:00.000Z";
const elderAccount = {
  id: "elder-local",
  username: "elder",
  displayName: "李阿姨",
  role: "elder" as const,
  familyCode: "FAMILY1",
  linkedFamilyCodes: ["FAMILY1"],
  serverAccountId: "elder-server",
  sessionToken: "elder-token",
  passwordHash: "",
  passwordSalt: "",
  createdAt
};
const daughterAccount = {
  id: "daughter-local",
  username: "daughter",
  displayName: "小梅",
  role: "family" as const,
  familyCode: "FAMILY1",
  linkedFamilyCodes: ["FAMILY1"],
  serverAccountId: "daughter-server",
  sessionToken: "daughter-token",
  passwordHash: "",
  passwordSalt: "",
  createdAt
};

describe("FamilyMessagesPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("automatically lists linked family accounts when a new elder has no emergency contacts yet", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [
        elderAccount,
        {
          ...daughterAccount,
          displayName: "刘女士"
        }
      ],
      sessionAccountId: elderAccount.id,
      emergencyContacts: []
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(<FamilyMessagesPanel />)
    );

    const text = document.body.textContent || "";
    expect(text).toContain("刘女士");
    expect(text).not.toContain("暂无家属联系人");
    const options = Array.from(
      document.querySelectorAll<HTMLOptionElement>(
        ".family-message-composer select option"
      )
    );
    expect(options).toHaveLength(1);
    expect(options[0]?.textContent).toContain("刘女士");
    const callbackButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("请尽快回电话")
    );
    expect(callbackButton?.disabled).toBe(false);
    await act(async () => root.unmount());
  });

  it("lets the older adult send a direct message to a family contact", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: elderAccount.id,
      emergencyContacts: [
        {
          id: "contact-daughter",
          name: "小梅",
          relation: "女儿",
          phone: "13800000001",
          kind: "family",
          linkedAccountId: "daughter-server"
        }
      ]
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(
          String(init?.body || "{}")
        ) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            ok: true,
            reply: {
              id: body.id,
              message: body.message,
              createdAt,
              sentBy: body.senderName,
              direction: body.direction,
              recipientName: body.recipientName,
              recipientAccountId:
                body.recipientAccountId,
              recipientAccountName:
                body.recipientAccountName,
              kind: body.kind
            }
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json"
            }
          }
        );
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<FamilyMessagesPanel />));
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".family-message-composer textarea"
      )!;
    await act(async () => {
      setTextarea(textarea, "我下午去复诊");
    });
    const sendButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) => button.textContent?.includes("发送消息"));
    await act(async () => {
      sendButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "elder-to-family",
      recipientName: "女儿",
      message: "我下午去复诊",
      kind: "message"
    });
    expect(document.body.textContent).toContain(
      "已发送给女儿"
    );
    await act(async () => root.unmount());
  });

  it("creates a real callback request visible to the family side", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: elderAccount.id,
      emergencyContacts: [
        {
          id: "contact-daughter",
          name: "小梅",
          relation: "女儿",
          phone: "13800000001",
          kind: "family",
          linkedAccountId: "daughter-server"
        }
      ]
    });
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<FamilyMessagesPanel />));
    const callbackButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("请尽快回电话")
    );
    await act(async () => {
      callbackButton?.click();
      await Promise.resolve();
    });
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "elder-to-family",
      kind: "callback"
    });
    expect(useAppStore.getState().familyAlerts[0]).toMatchObject({
      type: "contact",
      urgent: true
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/family-alert",
      expect.objectContaining({ method: "POST" })
    );
    await act(async () => root.unmount());
  });

  it("sends a family reply through the real-time server endpoint", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "family",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: daughterAccount.id
    });
    const reply = {
      id: "family-reply-server",
      message: "我下午过去看您",
      createdAt: "2026-12-19T08:10:00.000Z",
      sentBy: "家属",
      direction: "family-to-elder",
      recipientName: "老人",
      kind: "message"
    };
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ reply }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<FamilyMessagesPanel />));
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".family-message-composer textarea"
      )!;
    await act(async () => {
      setTextarea(textarea, "我下午过去看您");
    });
    const sendButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) => button.textContent?.includes("发送消息"));
    await act(async () => {
      sendButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/family/FAMILY1/messages",
      expect.objectContaining({ method: "POST" })
    );
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      id: "family-reply-server",
      direction: "family-to-elder"
    });
    await act(async () => root.unmount());
  });

  it("shows a failed local message honestly and retries it without creating a duplicate", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: elderAccount.id,
      familyReplies: [],
      emergencyContacts: [
        {
          id: "contact-daughter",
          name: "小梅",
          relation: "女儿",
          phone: "13800000001",
          kind: "family",
          linkedAccountId: "daughter-server"
        }
      ]
    });
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockImplementationOnce(
        async (_url: string, init?: RequestInit) => {
          const body = JSON.parse(
            String(init?.body || "{}")
          ) as Record<string, unknown>;
          return new Response(
            JSON.stringify({
              ok: true,
              reply: {
                id: body.id,
                message: body.message,
                createdAt,
                sentBy: body.senderName,
                direction: body.direction,
                recipientName: body.recipientName,
                recipientAccountId:
                  body.recipientAccountId,
                recipientAccountName:
                  body.recipientAccountName,
                kind: body.kind,
                deliveryStatus: "sent"
              }
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json"
              }
            }
          );
        }
      );
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => root.render(<FamilyMessagesPanel />));
    const textarea =
      document.querySelector<HTMLTextAreaElement>(
        ".family-message-composer textarea"
      )!;
    await act(async () => {
      setTextarea(textarea, "请下午给我回电话");
    });
    const sendButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("发送消息")
    );
    await act(async () => {
      sendButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    await vi.waitFor(() => {
      expect(
        useAppStore.getState().familyReplies?.[0]
          ?.deliveryStatus
      ).toBe("failed");
    });
    expect(document.body.textContent).toContain(
      "发送失败，仅本机保存"
    );
    const retryButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("重试发送")
    );
    expect(retryButton).not.toBeUndefined();
    await act(async () => {
      retryButton?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    await vi.waitFor(() => {
      expect(
        useAppStore.getState().familyReplies?.[0]
          ?.deliveryStatus
      ).toBe("sent");
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(useAppStore.getState().familyReplies).toHaveLength(
      1
    );
    await act(async () => root.unmount());
  });
});
