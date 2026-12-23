// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import { useAppStore } from "../store/useAppStore";
import { FamilyResponsePanel } from "./FamilyResponsePanel";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("FamilyResponsePanel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("shows real family messages and risk handling results without mixing them", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "FAMILY1"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      familyReplies: [
        {
          id: "misrouted-risk-reply",
          alertId: "sos-1",
          message: "误发送的风险处理回复",
          createdAt: "2026-12-23T06:45:58.000Z",
          sentBy: "刘女士",
          direction: "family-to-elder"
        },
        {
          id: "real-family-message",
          message: "妈，我下午回来看您",
          createdAt: "2026-12-23T06:50:00.000Z",
          sentBy: "刘女士",
          direction: "family-to-elder"
        }
      ],
      familyAlerts: [
        {
          id: "sos-1",
          type: "sos",
          title: "老人发起紧急求助",
          message: "请马上联系老人",
          createdAt: "2026-12-23T06:45:00.000Z",
          handledAt: "2026-12-23T06:45:58.000Z",
          handledBy: "刘女士",
          acknowledgement: "sent_to_care",
          handlingNote: "已经联系并安排就医"
        }
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () =>
      root.render(<FamilyResponsePanel />)
    );

    const text = document.body.textContent || "";
    expect(text).toContain("妈，我下午回来看您");
    expect(text).toContain("已经联系并安排就医");
    expect(text).toContain("家人已安排送医");
    expect(text).not.toContain("误发送的风险处理回复");
    expect(
      document.querySelectorAll(".family-reply-list article")
    ).toHaveLength(1);
    expect(
      document.querySelectorAll(".family-alert-status-list > div")
    ).toHaveLength(1);
    await act(async () => root.unmount());
  });
});
