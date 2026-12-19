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

describe("FamilyMessagesPanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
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
      emergencyContacts: [
        {
          id: "contact-daughter",
          name: "小梅",
          relation: "女儿",
          phone: "13800000001",
          kind: "family"
        }
      ]
    });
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
      emergencyContacts: [
        {
          id: "contact-daughter",
          name: "小梅",
          relation: "女儿",
          phone: "13800000001",
          kind: "family"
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
      hydrated: true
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
});
