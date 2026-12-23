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

  it("shows a family reply immediately while the server request finishes", async () => {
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
    let resolveFetch!: (response: Response) => void;
    const fetchMock = vi.fn(
      (
        _input: RequestInfo | URL,
        _init?: RequestInit
      ) =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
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
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/family/FAMILY1/messages",
      expect.objectContaining({ method: "POST" })
    );
    expect(textarea.value).toBe("");
    expect(
      document.querySelector(
        ".family-message-item p"
      )?.textContent
    ).toBe("我下午过去看您");
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "family-to-elder",
      deliveryStatus: "sending",
      message: "我下午过去看您"
    });
    await act(async () => {
      const requestBody = JSON.parse(
        String(fetchMock.mock.calls[0]?.[1]?.body)
      ) as { id?: string };
      resolveFetch(
        new Response(
          JSON.stringify({
            reply: {
              ...reply,
              id: requestBody.id
            }
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json"
            }
          }
        )
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(useAppStore.getState().familyReplies?.[0]).toMatchObject({
      direction: "family-to-elder",
      deliveryStatus: "sent",
      message: "我下午过去看您"
    });
    expect(useAppStore.getState().familyReplies).toHaveLength(1);
    await act(async () => root.unmount());
  });

  it("retries a failed family reply without creating a duplicate", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "family",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: daughterAccount.id,
      familyReplies: []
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
              reply: {
                id: body.id,
                source: "message-center",
                message: body.message,
                createdAt,
                sentBy: "小梅",
                direction: "family-to-elder",
                recipientName: "老人",
                kind: "message",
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
      setTextarea(textarea, "我下班后回去看您");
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
    expect(useAppStore.getState().familyReplies).toHaveLength(
      1
    );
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

  it("shows the newest message at the bottom and keeps older history collapsed by default", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILY1"
    });
    const familyReplies = Array.from(
      { length: 8 },
      (_, index) => {
        const number = 8 - index;
        const fromElder = number % 2 === 0;
        return {
          id: `message-${number}`,
          message: `消息${number}`,
          createdAt: new Date(
            Date.UTC(2026, 11, 19, 8, number)
          ).toISOString(),
          sentBy: fromElder ? "李阿姨" : "小梅",
          direction: fromElder
            ? ("elder-to-family" as const)
            : ("family-to-elder" as const),
          recipientName: fromElder ? "女儿" : "老人",
          recipientAccountId: fromElder
            ? "daughter-server"
            : undefined,
          recipientAccountName: fromElder
            ? "小梅"
            : "李阿姨",
          kind: "message" as const,
          deliveryStatus: "sent" as const
        };
      }
    );
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: elderAccount.id,
      familyReplies
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(<FamilyMessagesPanel />)
    );

    let items = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".family-message-item p"
      )
    );
    expect(items.map((item) => item.textContent)).toEqual([
      "消息3",
      "消息4",
      "消息5",
      "消息6",
      "消息7",
      "消息8"
    ]);
    const expandButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find((button) =>
      button.textContent?.includes("展开更早的 2 条")
    );
    expect(expandButton).toBeTruthy();

    await act(async () => expandButton?.click());
    items = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".family-message-item p"
      )
    );
    expect(items).toHaveLength(8);
    expect(items[0]?.textContent).toBe("消息1");
    expect(items.at(-1)?.textContent).toBe("消息8");
    expect(document.body.textContent).toContain(
      "小梅"
    );
    await act(async () => root.unmount());
  });

  it("does not show risk handling results as family chat messages", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "family",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [elderAccount, daughterAccount],
      sessionAccountId: daughterAccount.id,
      familyReplies: [
        {
          id: "legacy-alert-message",
          alertId: "sos-1",
          message: "已经联系并安排就医",
          createdAt: "2026-12-23T06:45:58.000Z",
          sentBy: "刘女士",
          direction: "family-to-elder",
          kind: "message"
        },
        {
          id: "real-family-message",
          message: "妈，我下午回来看您",
          createdAt: "2026-12-23T06:50:00.000Z",
          sentBy: "刘女士",
          direction: "family-to-elder",
          kind: "message"
        }
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(<FamilyMessagesPanel />)
    );

    const messages = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".family-message-item p"
      )
    ).map((item) => item.textContent);
    expect(messages).toEqual(["妈，我下午回来看您"]);
    expect(document.body.textContent).not.toContain(
      "已经联系并安排就医"
    );
    await act(async () => root.unmount());
  });

  it("keeps messages for different family accounts isolated in one household", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "family",
      familyCode: "FAMILY1"
    });
    const otherFamilyAccount = {
      ...daughterAccount,
      id: "son-local",
      username: "son",
      displayName: "小强",
      serverAccountId: "son-server",
      sessionToken: "son-token"
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      accounts: [
        elderAccount,
        daughterAccount,
        otherFamilyAccount
      ],
      sessionAccountId: daughterAccount.id,
      familyReplies: [
        {
          id: "for-daughter",
          message: "发给我的消息",
          createdAt: "2026-12-19T08:03:00.000Z",
          sentBy: "李阿姨",
          direction: "elder-to-family",
          recipientAccountId: "daughter-server",
          recipientAccountName: "小梅"
        },
        {
          id: "for-son",
          message: "发给别人的消息",
          createdAt: "2026-12-19T08:02:00.000Z",
          sentBy: "李阿姨",
          direction: "elder-to-family",
          recipientAccountId: "son-server",
          recipientAccountName: "小强"
        },
        {
          id: "for-all",
          message: "发给全家的消息",
          createdAt: "2026-12-19T08:01:00.000Z",
          sentBy: "李阿姨",
          direction: "elder-to-family"
        }
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(<FamilyMessagesPanel />)
    );

    const text = document.body.textContent || "";
    expect(text).toContain("发给我的消息");
    expect(text).toContain("发给全家的消息");
    expect(text).not.toContain("发给别人的消息");
    expect(text).toContain("发给：小梅");
    expect(text).toContain("发给：全体家属");
    await act(async () => root.unmount());
  });
});
