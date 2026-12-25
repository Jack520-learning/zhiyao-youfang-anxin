// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import {
  MemoryRouter,
  Route,
  Routes
} from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialState } from "../data/seed";
import { createManualDraft } from "../lib/ocr";
import {
  getMedicationSupplyAlerts,
  getMedicationSupplyStatus
} from "../lib/medicationSupply";
import { useAppStore } from "../store/useAppStore";
import type { IntakeDraft, Medication } from "../types";
import { AddMedicationPage } from "./AddMedicationPage";
import { MedicationDetailPage } from "./MedicationDetailPage";

vi.mock("idb-keyval", () => ({
  get: vi.fn(async () => undefined),
  set: vi.fn(async () => undefined),
  del: vi.fn(async () => undefined)
}));
vi.mock("../lib/image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/image")>()),
  fileToCompressedDataUrl: vi.fn(
    async () => "data:image/jpeg;base64,cmVwaG90b2dyYXBoZWQ="
  )
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

function completeDraft(
  overrides: Partial<IntakeDraft>
): IntakeDraft {
  return {
    ...createManualDraft(),
    name: "苯磺酸氨氯地平片",
    genericName: "氨氯地平",
    ingredientsText: "氨氯地平",
    dosage: "1片",
    strength: "5mg/片",
    packageSpec: "14片/盒",
    frequency: "每日 1 次",
    times: ["08:00"],
    relation: "饭后",
    instructions: "按医嘱服用",
    confidence: 0.95,
    ...overrides
  };
}

function existingMedication(
  overrides: Partial<Medication> = {}
): Medication {
  const createdAt = "2026-12-18T08:00:00.000Z";
  return {
    id: "med-amlodipine",
    name: "苯磺酸氨氯地平片",
    genericName: "氨氯地平",
    ingredients: ["氨氯地平"],
    dosage: "1片",
    strength: "5mg/片",
    packageSpec: "14片/盒",
    frequency: "每日 1 次",
    times: ["08:00"],
    relation: "饭后",
    instructions: "按医嘱服用",
    startDate: "2026-01-01",
    status: "active",
    reminderEnabled: true,
    remainingDoses: 0,
    refillReminderDays: 7,
    source: {
      type: "prescription",
      title: "已确认处方",
      capturedAt: createdAt,
      confirmed: true
    },
    confidence: 1,
    createdAt,
    updatedAt: createdAt,
    ...overrides
  };
}

function findButton(label: string): HTMLButtonElement | undefined {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>("button")
  ).find((button) => button.textContent?.trim() === label);
}

function findChoiceButton(
  label: string
): HTMLButtonElement | undefined {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      ".supply-quick-options button"
    )
  ).find(
    (button) =>
      button.querySelector("strong")?.textContent?.trim() ===
      label
  );
}

async function renderAndSave(beforeConfirm?: () => void) {
  const root = createRoot(document.getElementById("root")!);
  await act(async () => {
    root.render(
      <MemoryRouter
        initialEntries={["/add-medication?review=1"]}
      >
        <Routes>
          <Route
            path="/add-medication"
            element={<AddMedicationPage />}
          />
          <Route
            path="/medications/:id"
            element={<div>用药详情已打开</div>}
          />
        </Routes>
      </MemoryRouter>
    );
  });
  if (beforeConfirm) {
    await act(async () => {
      beforeConfirm();
      await Promise.resolve();
    });
  }
  await act(async () => {
    findButton("我已核对，开始安全核查")?.click();
    await Promise.resolve();
  });
  await act(async () => {
    (
      findButton("确认加入当前用药") ||
      findButton("确认更新当前用药") ||
      findButton("只保存到待核对清单")
    )?.click();
    await Promise.resolve();
  });
  await act(async () => root.unmount());
}

describe("add medication supply updates", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("saves a microgram dose without losing the unit", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDMIC"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [],
      intakeDraft: completeDraft({
        name: "左甲状腺素钠片",
        genericName: "左甲状腺素",
        ingredientsText: "左甲状腺素",
        dosage: "18μg",
        strength: "18μg/片",
        instructions: "按医嘱服用"
      })
    });

    await renderAndSave();

    const medication =
      useAppStore.getState().medications[0];
    expect(medication?.dosage).toBe("18μg");
    expect(medication?.strength).toBe("18μg/片");
  });

  it("opens the time picker when the displayed time is clicked", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDTIME"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [],
      intakeDraft: completeDraft({})
    });
    const root = createRoot(
      document.getElementById("root")!
    );
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={[
            "/add-medication?review=1"
          ]}
        >
          <Routes>
            <Route
              path="/add-medication"
              element={<AddMedicationPage />}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    const input =
      document.querySelector<HTMLInputElement>(
        'input[type="time"]'
      )!;
    const showPicker = vi.fn();
    Object.defineProperty(input, "showPicker", {
      configurable: true,
      value: showPicker
    });

    await act(async () => {
      input.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true
        })
      );
      await Promise.resolve();
    });

    expect(showPicker).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input);
    await act(async () => root.unmount());
  });

  it("saves low remaining supply and immediately exposes the refill alert", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDSUP"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [],
      intakeDraft: completeDraft({})
    });

    await renderAndSave(() => {
      findChoiceButton("已经没有了")?.click();
    });

    const medication = useAppStore.getState().medications[0];
    expect(medication.remainingDoses).toBe(0);
    expect(medication.refillReminderDays).toBe(7);
    expect(medication.stockUpdatedAt).toBeTruthy();
    expect(getMedicationSupplyStatus(medication).level).toBe(
      "urgent"
    );
    expect(getMedicationSupplyAlerts([medication])).toHaveLength(1);
  });

  it("updates the existing medicine supply instead of creating a duplicate", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDSUP"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [existingMedication()],
      riskChecks: [],
      intakeDraft: completeDraft({
        dosage: "2片",
        times: ["20:30"]
      })
    });

    await renderAndSave(() => {
      findChoiceButton("还有约一周")?.click();
    });

    const medications = useAppStore.getState().medications;
    expect(medications).toHaveLength(1);
    expect(medications[0].id).toBe("med-amlodipine");
    expect(medications[0].remainingDoses).toBe(7);
    expect(medications[0].refillReminderDays).toBe(7);
    expect(medications[0].stockUpdatedAt).toBeTruthy();
    expect(medications[0].dosage).toBe("2片");
    expect(medications[0].times).toEqual(["20:30"]);
    expect(
      useAppStore.getState().riskChecks
    ).toHaveLength(1);
    expect(
      useAppStore.getState().riskChecks[0]
        .involvedMedicationIds
    ).toContain("med-amlodipine");
  });

  it("locates and marks an invalid dosage when safety review is clicked", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDCHECK"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [],
      intakeDraft: completeDraft({ dosage: "99999mg" })
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={["/add-medication?review=1"]}
        >
          <Routes>
            <Route
              path="/add-medication"
              element={<AddMedicationPage />}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    await act(async () => {
      findButton("我已核对，开始安全核查")?.click();
      await new Promise((resolve) => setTimeout(resolve, 80));
    });

    const dosageInput = document.getElementById(
      "medication-dosage-input"
    ) as HTMLInputElement;
    expect(dosageInput.getAttribute("aria-invalid")).toBe("true");
    expect(dosageInput.classList.contains("is-invalid")).toBe(true);
    expect(document.activeElement).toBe(dosageInput);
    expect(document.body.textContent).toContain(
      "单次剂量超出可填写范围"
    );

    const setValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set;
    await act(async () => {
      setValue?.call(dosageInput, "1片");
      dosageInput.dispatchEvent(
        new Event("input", { bubbles: true })
      );
    });
    expect(dosageInput.getAttribute("aria-invalid")).toBe("false");
    expect(dosageInput.classList.contains("is-invalid")).toBe(false);
    await act(async () => root.unmount());
  });

  it("offers a direct supplement-photo action when dosage information is insufficient", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDCHECK"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [],
      intakeDraft: completeDraft({
        dosage: "",
        lowConfidenceFields: ["dosage"]
      })
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={["/add-medication?review=1"]}
        >
          <Routes>
            <Route
              path="/add-medication"
              element={<AddMedicationPage />}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    const supplementButton = findButton(
      "看不清剂量时，拍照添加说明书"
    );
    expect(supplementButton).toBeTruthy();
    await act(async () => {
      supplementButton?.click();
      await Promise.resolve();
    });
    expect(
      document.querySelector('[role="dialog"]')?.textContent
    ).toContain("拍清说明书中的药名和用法用量");
    await act(async () => root.unmount());
  });

  it("shows the original photo captured while adding a medicine", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const originalPhoto =
      "data:image/png;base64,c29hcHJob3Rv";
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDPHOTO"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [
        existingMedication({
          source: {
            type: "medicine-label",
            title: "用户拍摄并确认的药品或中药材",
            capturedAt: "2026-12-18T08:00:00.000Z",
            imageDataUrl: originalPhoto,
            confirmed: true
          }
        })
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={[
            "/medications/med-amlodipine"
          ]}
        >
          <Routes>
            <Route
              path="/medications/:id"
              element={<MedicationDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    const originalImage =
      document.querySelector<HTMLImageElement>(
        ".medication-source-photo"
      );
    expect(originalImage?.src).toBe(originalPhoto);
    expect(
      document.querySelector(".progress-panel .medication-icon")
    ).toBeNull();
    await act(async () => root.unmount());
  });

  it("recovers the original photo from the saved photo conversation when cloud sync omitted it", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const originalPhoto =
      "data:image/png;base64,Y29udmVyc2F0aW9uLXBob3Rv";
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDRECOVER"
    });
    const photoConversation = {
      ...initial.conversations[0],
      id: "conversation-photo",
      medicineContext: completeDraft({
        imageDataUrl: originalPhoto
      })
    };
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [
        existingMedication({
          source: {
            type: "medicine-label",
            title: "用户拍摄并确认的药品或中药材",
            capturedAt: "2026-12-18T08:00:00.000Z",
            confirmed: true
          }
        })
      ],
      conversations: [photoConversation],
      activeConversationId: photoConversation.id
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={[
            "/medications/med-amlodipine"
          ]}
        >
          <Routes>
            <Route
              path="/medications/:id"
              element={<MedicationDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    const recoveredImage =
      document.querySelector<HTMLImageElement>(
        ".medication-source-photo"
      );
    expect(recoveredImage?.src).toBe(originalPhoto);
    expect(
      document.querySelector(".progress-panel .medication-icon")
    ).toBeNull();
    await act(async () => root.unmount());
  });

  it("lets the older adult rephotograph and save a missing medicine image", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDREPHOTO"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [existingMedication()]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={[
            "/medications/med-amlodipine"
          ]}
        >
          <Routes>
            <Route
              path="/medications/:id"
              element={<MedicationDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    expect(
      document.querySelector(".medication-icon")
    ).not.toBeNull();
    await act(async () => {
      findButton("补拍原图")?.click();
      await Promise.resolve();
    });
    expect(
      document.querySelector('[role="dialog"]')?.textContent
    ).toContain("拍清药盒或说明书上的药名和规格");
    const input = document.querySelector<HTMLInputElement>(
      "input[aria-label='从相册选择药品原图照片']"
    );
    expect(input).toBeTruthy();
    await act(async () => {
      Object.defineProperty(input!, "files", {
        configurable: true,
        value: [new File(["photo"], "photo.jpg", { type: "image/jpeg" })]
      });
      input!.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((resolve) =>
        window.setTimeout(resolve, 20)
      );
    });
    const saved =
      useAppStore
        .getState()
        .medications.find(
          (item) => item.id === "med-amlodipine"
        );
    expect(saved?.source).toMatchObject({
      type: "medicine-label",
      title: "用户拍摄并确认的药品或中药材",
      imageDataUrl:
        "data:image/jpeg;base64,cmVwaG90b2dyYXBoZWQ=",
      confirmed: true
    });
    expect(
      document.querySelector<HTMLImageElement>(
        ".medication-source-photo"
      )?.src
    ).toBe("data:image/jpeg;base64,cmVwaG90b2dyYXBoZWQ=");
    expect(document.body.textContent).toContain(
      "原图已保存到当前药物。"
    );
    await act(async () => root.unmount());
  });

  it("lets the older adult update an existing medicine supply with one tap", async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const initial = createInitialState({
      role: "elder",
      familyCode: "MEDSUP"
    });
    useAppStore.setState({
      ...initial,
      hydrated: true,
      medications: [
        existingMedication({ remainingDoses: 12 })
      ]
    });
    const root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <MemoryRouter
          initialEntries={["/medications/med-amlodipine"]}
        >
          <Routes>
            <Route
              path="/medications/:id"
              element={<MedicationDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      );
    });
    await act(async () => {
      findChoiceButton("已经没有了")?.click();
      await Promise.resolve();
    });
    expect(
      useAppStore.getState().medications[0].remainingDoses
    ).toBe(0);
    expect(document.body.textContent).toContain(
      "余量已更新为 0 次"
    );
    await act(async () => root.unmount());
  });
});
