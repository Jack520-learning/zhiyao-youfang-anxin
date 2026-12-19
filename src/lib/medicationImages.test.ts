import { describe, expect, it } from "vitest";
import type {
  Conversation,
  IntakeDraft,
  Medication
} from "../types";
import {
  applyMedicationSourcePhoto,
  preserveLocalMedicationImages,
  resolveMedicationSourceImage
} from "./medicationImages";

const medication = {
  id: "med-image",
  name: "立普妥 阿托伐他汀钙片",
  genericName: "阿托伐他汀钙",
  ingredients: ["阿托伐他汀"],
  dosage: "1片",
  frequency: "每日 1 次",
  times: ["08:00"],
  relation: "饭后",
  instructions: "按说明书",
  startDate: "2026-12-19",
  status: "active",
  reminderEnabled: true,
  source: {
    type: "medicine-label",
    title: "用户拍摄并确认的药品或中药材",
    capturedAt: "2026-12-19T00:00:00.000Z",
    confirmed: true
  },
  confidence: 0.9,
  createdAt: "2026-12-19T00:00:00.000Z",
  updatedAt: "2026-12-19T00:00:00.000Z"
} satisfies Medication;

const draft = {
  imageDataUrl: "data:image/jpeg;base64,real-box-photo",
  rawText: "",
  name: "立普妥 阿托伐他汀钙片",
  genericName: "阿托伐他汀钙",
  ingredientsText: "阿托伐他汀",
  dosage: "1片",
  frequency: "每日 1 次",
  times: ["08:00"],
  relation: "饭后",
  instructions: "按说明书",
  confidence: 0.9,
  lowConfidenceFields: [],
  createdAt: "2026-12-19T00:00:00.000Z"
} satisfies IntakeDraft;

describe("medication source images", () => {
  it("uses the image saved on the medication first", () => {
    expect(
      resolveMedicationSourceImage({
        ...medication,
        source: {
          ...medication.source,
          imageDataUrl: "data:image/jpeg;base64,saved-photo"
        }
      })
    ).toBe("data:image/jpeg;base64,saved-photo");
  });

  it("recovers a missing old image from the matching intake draft", () => {
    expect(
      resolveMedicationSourceImage(medication, {
        intakeDraft: draft
      })
    ).toBe("data:image/jpeg;base64,real-box-photo");
  });

  it("keeps the local photo when a cloud snapshot omits image data", () => {
    const local = {
      ...medication,
      source: {
        ...medication.source,
        imageDataUrl: "data:image/jpeg;base64,local-photo"
      }
    };
    const remote = {
      ...medication,
      source: {
        ...medication.source,
        imageDataUrl: undefined
      }
    };
    expect(
      preserveLocalMedicationImages([remote], [local])?.[0].source
        .imageDataUrl
    ).toBe("data:image/jpeg;base64,local-photo");
  });

  it("recovers an already-lost image from the photo conversation", () => {
    const conversation = {
      id: "photo-chat",
      title: "药盒照片",
      createdAt: "2026-12-19T00:00:00.000Z",
      updatedAt: "2026-12-19T00:05:00.000Z",
      messages: [
        {
          id: "photo-message",
          role: "user",
          content: "拍了一张药盒照片",
          imageDataUrls: [
            "data:image/jpeg;base64,real-box-photo"
          ],
          createdAt: "2026-12-19T00:05:00.000Z"
        }
      ],
      medicineContext: {
        ...draft,
        imageDataUrl: undefined
      }
    } satisfies Conversation;
    expect(
      preserveLocalMedicationImages(
        [medication],
        [medication],
        { conversations: [conversation] }
      )?.[0].source.imageDataUrl
    ).toBe("data:image/jpeg;base64,real-box-photo");
  });

  it("attaches a newly photographed real image to the medicine source", () => {
    const updated = applyMedicationSourcePhoto(
      {
        ...medication,
        source: {
          type: "professional-note",
          title: "用户手动录入",
          capturedAt: "2026-12-19T00:00:00.000Z",
          confirmed: true
        }
      },
      "data:image/jpeg;base64,new-box-photo",
      "2026-12-19T02:00:00.000Z"
    );
    expect(updated.source).toMatchObject({
      type: "medicine-label",
      title: "用户拍摄并确认的药品或中药材",
      imageDataUrl: "data:image/jpeg;base64,new-box-photo",
      capturedAt: "2026-12-19T02:00:00.000Z",
      confirmed: true
    });
  });
});
