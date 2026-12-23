// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import { SosModal } from "./SosModal";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("SosModal one-click actions", () => {
  let dialedHrefs: string[];
  let anchorClickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    dialedHrefs = [];
    anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        dialedHrefs.push(this.getAttribute("href") || "");
      });
    const initial = createInitialState({
      role: "elder",
      familyCode: "SOS123"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      profile: {
        ...initial.profile,
        name: "李阿姨",
        age: 76,
        allergies: ["牛奶"]
      },
      emergencyContacts: [
        {
          id: "contact-1",
          name: "刘女儿",
          relation: "女儿",
          phone: "13800138000",
          kind: "family"
        }
      ],
      consent: {
        ...initial.consent,
        allowSosContact: true
      },
      familyAlerts: [],
      auditEvents: []
    });
  });

  afterEach(() => {
    anchorClickSpy.mockRestore();
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  it("dials emergency services and records a real family SOS alert", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({ ok: true, delivered: 2 }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" }
        }
      )
    );
    vi.stubGlobal("fetch", fetchMock);
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <SosModal open onClose={() => undefined} />
      );
    });
    const call120 = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "一键拨打 120"
    )!;
    await act(async () => {
      call120.click();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 10)
      );
    });

    expect(dialedHrefs).toContain("tel:120");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/sos",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"emergencyNumber":"120"')
      })
    );
    const alert = useAppStore.getState().familyAlerts[0];
    expect(alert).toEqual(
      expect.objectContaining({
        type: "sos",
        title: "老人请求拨打 120"
      })
    );
    expect(document.body.textContent).toContain(
      "求助已发送至家庭端"
    );
    expect(document.body.textContent).toContain(
      "2 台家属设备"
    );
    await act(async () => root.unmount());
  });

  it("calls an emergency contact and queues the SOS locally when offline", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      })
    );
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <SosModal open onClose={() => undefined} />
      );
    });
    const contactButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".medication-card"
      )
    ).find((button) =>
      button.textContent?.includes("刘女儿")
    )!;
    contactButton.addEventListener(
      "click",
      (event) => event.preventDefault(),
      { once: true }
    );
    await act(async () => {
      contactButton.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true
        })
      );
    });
    expect(
      contactButton.getAttribute("href")
    ).toBe("tel:13800138000");
    expect(
      contactButton.querySelector("strong")?.textContent
    ).toBe("刘女儿");
    expect(document.body.textContent).toContain(
      "点击联系人会直接打开电话拨号"
    );
    expect(document.body.textContent).toContain(
      "正在打开拨打刘女儿的电话拨号界面"
    );

    const notifyButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button")
    ).find(
      (button) =>
        button.textContent?.trim() === "通知已授权家属"
    )!;
    await act(async () => {
      notifyButton.click();
      await new Promise((resolve) =>
        window.setTimeout(resolve, 10)
      );
    });
    expect(
      useAppStore
        .getState()
        .familyAlerts.some((alert) => alert.type === "sos")
    ).toBe(true);
    expect(document.body.textContent).toContain(
      "求助已保存在本机"
    );
    await act(async () => root.unmount());
  });
});
