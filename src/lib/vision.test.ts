import { describe, expect, it } from "vitest";
import { createManualDraft } from "./ocr";
import {
  buildDraftsFromVision,
  deduplicateMedicineNames,
  getVisionMedicineNames,
  getVisionMedicines,
  hasMedicineEvidence,
  type VisionIdentification
} from "./vision";

describe("multi-medicine vision results", () => {
  const vision: VisionIdentification = {
    isMedicine: true,
    medicines: [
      {
        position: "上",
        name: "维生素B6片",
        activeIngredient: "维生素B6",
        dosage: "10mg/片",
        confidence: 0.94
      },
      {
        position: "中",
        name: "维生素B2片",
        activeIngredient: "维生素B2",
        dosage: "5mg/片",
        confidence: 0.91
      },
      {
        position: "下",
        name: "维生素C片",
        activeIngredient: "维生素C",
        dosage: "100mg/片",
        confidence: 0.89
      }
    ]
  };

  it("keeps every distinct medicine returned by the vision model", () => {
    expect(getVisionMedicines(vision).map((item) => item.name)).toEqual([
      "维生素B6片",
      "维生素B2片",
      "维生素C片"
    ]);
  });

  it("creates one editable intake draft per medicine", () => {
    const drafts = buildDraftsFromVision(
      "data:image/jpeg;base64,test",
      createManualDraft("data:image/jpeg;base64,test"),
      vision
    );

    expect(drafts).toHaveLength(3);
    expect(drafts.map((draft) => draft.name)).toEqual([
      "维生素B6片",
      "维生素B2片",
      "维生素C片"
    ]);
    expect(drafts[1].ingredientsText).toBe("维生素B2");
    expect(drafts[2].dosage).toBe("");
    expect(drafts[2].strength).toBe("100mg/片");
    expect(drafts[0].relation).toBe("按说明书");
  });

  it("deduplicates the same package appearing twice", () => {
    expect(
      getVisionMedicines({
        medicines: [
          { name: "维生素C片" },
          { name: "维生素 C 片" }
        ]
      })
    ).toHaveLength(1);
  });

  it("deduplicates different model labels that resolve to the same catalog medicine", () => {
    const drafts = buildDraftsFromVision(
      "data:image/jpeg;base64,test",
      createManualDraft(
        "data:image/jpeg;base64,test"
      ),
      {
        isMedicine: true,
        medicines: [
          {
            name: "噻托溴铵吸入粉雾剂",
            strength: "18μg",
            confidence: 0.99
          },
          {
            name: "思力华 噻托溴铵吸入粉雾剂",
            strength: "18μg",
            confidence: 1
          }
        ]
      }
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      name: "噻托溴铵吸入粉雾剂",
      strength: "18μg",
      confidence: 1
    });
  });

  it("merges duplicate labels when one model puts package wording in the strength field", () => {
    const drafts = buildDraftsFromVision(
      "data:image/jpeg;base64,test",
      createManualDraft(
        "data:image/jpeg;base64,test"
      ),
      {
        isMedicine: true,
        medicines: [
          {
            name: "噻托溴铵吸入粉雾剂",
            strength: "18μg",
            packageSpec: "10粒/盒",
            confidence: 0.99
          },
          {
            name: "思力华 噻托溴铵吸入粉雾剂",
            strength: "仅供吸入使用",
            packageSpec: "10粒/盒",
            confidence: 1
          }
        ]
      }
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      name: "噻托溴铵吸入粉雾剂",
      strength: "18μg",
      packageSpec: "10粒/盒"
    });
  });

  it("merges detailed medicines with additional candidate names", () => {
    const merged = getVisionMedicines({
      medicines: [{ name: "苯磺酸氨氯地平片", confidence: 0.9 }],
      candidates: [
        { name: "苯磺酸氨氯地平片", confidence: 0.9 },
        { name: "阿托伐他汀钙片", confidence: 0.82 }
      ]
    });
    expect(merged.map((item) => item.name)).toEqual([
      "苯磺酸氨氯地平片",
      "阿托伐他汀钙片"
    ]);
  });

  it("deduplicates OCR and vision names after catalog correction", () => {
    expect(
      deduplicateMedicineNames([
        "噻托溴铵吸入粉雾剂",
        "思力华 噻托溴铵吸入粉雾剂",
        "噻托溴铵吸入粉雾剂"
      ])
    ).toEqual(["噻托溴铵吸入粉雾剂"]);
  });

  it("normalizes a near-match to the catalog name", () => {
    const drafts = buildDraftsFromVision(
      "data:image/jpeg;base64,test",
      createManualDraft("data:image/jpeg;base64,test"),
      {
        candidates: [{ name: "未磺酸氨握地平片", confidence: 0.62 }]
      }
    );
    expect(drafts[0].name).toBe("苯磺酸氨氯地平片");
  });

  it("uses OCR text as medicine evidence when vision times out", () => {
    expect(hasMedicineEvidence(null, "苯磺酸氨氯地平片 5mg")).toBe(true);
    expect(hasMedicineEvidence(null, "枸杞子")).toBe(true);
    expect(getVisionMedicineNames(null)).toEqual([]);
  });

  it("turns an automatically detected Chinese herb into an herb-safe draft", () => {
    const drafts = buildDraftsFromVision(
      "data:image/jpeg;base64,test",
      createManualDraft("data:image/jpeg;base64,test"),
      {
        isMedicine: true,
        medicines: [{ name: "枸杞", confidence: 0.84 }]
      }
    );
    expect(drafts[0].name).toBe("枸杞子");
    expect(drafts[0].dosage).toBe("");
    expect(drafts[0].frequency).toBe("");
    expect(drafts[0].times).toEqual([]);
    expect(drafts[0].instructions).toContain("滋补肝肾");
  });

  it("fills a catalog dose instead of treating package quantity as a single dose", () => {
    const drafts = buildDraftsFromVision(
      "data:image/jpeg;base64,test",
      createManualDraft("data:image/jpeg;base64,test"),
      {
        medicines: [
          {
            name: "硝酸甘油片",
            activeIngredient: "硝酸甘油",
            dosage: "0.5mg/片；100片/盒"
          }
        ]
      }
    );
    expect(drafts[0].dosage).toBe("0.5mg");
    expect(drafts[0].dosageSource).toBe("catalog");
    expect(drafts[0].strength).toBe("0.5mg/片");
    expect(drafts[0].packageSpec).toBe("100片/盒");
  });

  it("never treats a visible strength as the amount taken each time", () => {
    const drafts = buildDraftsFromVision(
      "data:image/jpeg;base64,test",
      createManualDraft("data:image/jpeg;base64,test"),
      {
        medicines: [
          {
            name: "苯磺酸氨氯地平片",
            dosage: "5mg",
            strength: "5mg",
            packageSpec: "28片/盒"
          }
        ]
      }
    );
    expect(drafts[0].dosage).toBe("5mg");
    expect(drafts[0].dosageSource).toBe("catalog");
    expect(drafts[0].strength).toBe("5mg");
  });
});
