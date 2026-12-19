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
import { sendFamilyAlert } from "../lib/cloud";
import { useAppStore } from "../store/useAppStore";
import { DiscomfortRecordCard } from "./DiscomfortRecordCard";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));

vi.mock("../lib/cloud", () => ({
  sendFamilyAlert: vi.fn(async (input) => ({
    ...input.alert,
    createdAt: "2026-12-17T08:30:00.000Z"
  }))
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function findButton(text: string) {
  return Array.from(document.querySelectorAll("button")).find((button) =>
    button.textContent?.includes(text)
  );
}

describe("DiscomfortRecordCard", () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "CARD12"
    });
    useAppStore.setState({ ...initial, hydrated: true });
    vi.mocked(sendFamilyAlert).mockClear();
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("saves the selected symptom and sends one family alert", async () => {
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <DiscomfortRecordCard
          elderName="王阿姨"
          medicationNames={["苯磺酸氨氯地平片"]}
        />
      );
    });

    await act(async () => {
      findButton("头晕")?.click();
      findButton("胃不舒服")?.click();
    });
    await act(async () => {
      findButton("发送给家属并记入复诊摘要")?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const state = useAppStore.getState();
    expect(state.discomfortRecords?.[0]).toEqual(
      expect.objectContaining({
        symptoms: ["dizziness", "stomach"],
        medicationNames: ["苯磺酸氨氯地平片"]
      })
    );
    expect(state.familyAlerts[0]).toEqual(
      expect.objectContaining({
        type: "discomfort",
        symptomCodes: ["dizziness", "stomach"]
      })
    );
    expect(sendFamilyAlert).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("已记录并发送给家属");

    await act(async () => root.unmount());
  });

  it("shows three recent discomfort records first and expands older ones", async () => {
    useAppStore.setState({
      discomfortRecords: [1, 2, 3, 4].map((index) => ({
        id: `discomfort-${index}`,
        symptoms: ["dizziness"] as ["dizziness"],
        note: `第 ${index} 次记录`,
        medicationNames: ["苯磺酸氨氯地平片"],
        createdAt: `2026-12-1${index}T08:00:00.000Z`
      }))
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <DiscomfortRecordCard
          elderName="王阿姨"
          medicationNames={["苯磺酸氨氯地平片"]}
        />
      );
    });
    expect(
      document.querySelectorAll(
        ".discomfort-history-list article"
      )
    ).toHaveLength(3);
    const toggle = findButton("展开其余 1 条记录");
    expect(toggle).toBeTruthy();
    await act(async () => toggle?.click());
    expect(
      document.querySelectorAll(
        ".discomfort-history-list article"
      )
    ).toHaveLength(4);
    await act(async () => root.unmount());
  });

  it("keeps the form on Today and the history list on My without duplicating each other", async () => {
    useAppStore.setState({
      discomfortRecords: [
        {
          id: "discomfort-today",
          symptoms: ["dizziness"] as ["dizziness"],
          note: "午饭后头晕",
          medicationNames: ["苯磺酸氨氯地平片"],
          createdAt: "2026-12-19T08:00:00.000Z"
        }
      ]
    });
    const firstRoot = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      firstRoot.render(
        <DiscomfortRecordCard
          elderName="王阿姨"
          medicationNames={["苯磺酸氨氯地平片"]}
          showHistory={false}
        />
      );
    });
    expect(
      document.querySelector(".discomfort-symptom-grid")
    ).not.toBeNull();
    expect(
      document.querySelector(".discomfort-history-block")
    ).toBeNull();
    await act(async () => firstRoot.unmount());

    document.body.innerHTML = '<div id="root"></div>';
    const secondRoot = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      secondRoot.render(
        <DiscomfortRecordCard
          elderName="王阿姨"
          medicationNames={["苯磺酸氨氯地平片"]}
          showForm={false}
        />
      );
    });
    expect(
      document.querySelector(".discomfort-symptom-grid")
    ).toBeNull();
    expect(
      document.querySelector(".discomfort-history-block")
    ).not.toBeNull();
    await act(async () => secondRoot.unmount());
  });
});
