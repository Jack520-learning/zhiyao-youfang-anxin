import { describe, expect, it } from "vitest";
import { herbs, searchHerbs } from "../catalog/herbs";
import { medicines } from "../catalog/medicines";
import { matchMedicines } from "../catalog/retrieval";
import {
  configureLanguage,
  translateDynamicText
} from "./i18n";
import {
  localizeDrugNameFromDictionary,
  localizeHerbNameFromDictionary,
  localizeMedicationValueFromDictionary,
  localizeMedicationValueToChinese,
  localizePersonNameFromDictionary,
  translateNameNodeSync
} from "./nameDictionaries";

describe("standard localized names", () => {
  it("translates every catalog medicine name and active ingredient without Chinese characters", () => {
    for (const locale of ["en-US", "ko-KR"] as const) {
      for (const medicine of medicines) {
        const name = localizeDrugNameFromDictionary(
          medicine.displayName,
          locale
        );
        expect(name, `${locale}:${medicine.displayName}`).toBeTruthy();
        expect(name).not.toMatch(/\p{Script=Han}/u);
        if (/\p{Script=Han}/u.test(medicine.activeIngredient)) {
          const ingredient = localizeDrugNameFromDictionary(
            medicine.activeIngredient,
            locale
          );
          expect(
            ingredient,
            `${locale}:${medicine.activeIngredient}`
          ).toBeTruthy();
          expect(ingredient).not.toMatch(/\p{Script=Han}/u);
        }
      }
    }
  });

  it("translates every herb name and common dosage units", () => {
    for (const locale of ["en-US", "ko-KR"] as const) {
      for (const herb of herbs) {
        const name = localizeHerbNameFromDictionary(
          herb.name,
          locale
        );
        expect(name, `${locale}:${herb.name}`).toBeTruthy();
        expect(name).not.toMatch(/\p{Script=Han}/u);
      }
    }
    expect(
      localizeMedicationValueFromDictionary("3mg/片", "en-US")
    ).toBe("3 mg/tablet");
    expect(
      localizeMedicationValueFromDictionary("100片/盒", "en-US")
    ).toBe("100 tablets/box");
    expect(
      localizeMedicationValueFromDictionary("3mg/片", "ko-KR")
    ).toBe("3mg/정");
    expect(
      localizeMedicationValueFromDictionary("100片/盒", "ko-KR")
    ).toBe("100정/상자");
  });

  it("uses standard forms of address and Hanyu Pinyin", () => {
    expect(
      localizePersonNameFromDictionary("李阿姨", "en-US")
    ).toBe("Auntie Li");
    expect(
      localizePersonNameFromDictionary("李阿姨", "ko-KR")
    ).toBe("리 아주머니");
    expect(
      localizePersonNameFromDictionary("林晓", "en-US")
    ).toBe("Lin Xiao");
    expect(
      localizePersonNameFromDictionary("林晓", "ko-KR")
    ).toBe("린샤오");
    expect(
      localizePersonNameFromDictionary("王先生", "en-US")
    ).toBe("Mr. Wang");
    expect(
      localizePersonNameFromDictionary("张奶奶", "ko-KR")
    ).toBe("장 할머니");
    expect(
      localizePersonNameFromDictionary("管理员", "en-US")
    ).toBe("Administrator");
    expect(
      localizePersonNameFromDictionary("管理员", "ko-KR")
    ).toBe("관리자");
  });

  it("handles names and medication text through the global DOM resolver", () => {
    expect(
      translateNameNodeSync("苯磺酸氨氯地平片", "en-US")
    ).toBe("Amlodipine Besylate Tablets");
    expect(
      translateNameNodeSync("苯磺酸氨氯地平片", "ko-KR")
    ).toBe("암로디핀베실산염정");
    expect(translateNameNodeSync("李阿姨", "en-US")).toBe(
      "Auntie Li"
    );
    expect(translateNameNodeSync("枸杞子", "en-US")).toContain(
      "Goji"
    );
    expect(translateNameNodeSync("1片", "en-US")).toBe("1 tablet");
  });

  it("finds medicines and herbs by their standard localized names", () => {
    expect(
      matchMedicines("Amlodipine Besylate Tablets")[0]?.medicine.slug
    ).toBe("amlodipine");
    expect(
      matchMedicines("암로디핀베실산염정")[0]?.medicine.slug
    ).toBe("amlodipine");
    expect(searchHerbs("Goji")[0]?.id).toBe("goji");
    expect(searchHerbs("구기자")[0]?.id).toBe("goji");
  });

  it("converts localized dose fields back to the canonical internal format", () => {
    expect(localizeMedicationValueToChinese("1 tablet")).toBe("1片");
    expect(localizeMedicationValueToChinese("3 mg/tablet")).toBe(
      "3mg/片"
    );
    expect(localizeMedicationValueToChinese("100 tablets/box")).toBe(
      "100片/盒"
    );
    expect(localizeMedicationValueToChinese("1정")).toBe("1片");
    expect(localizeMedicationValueToChinese("3mg/정")).toBe(
      "3mg/片"
    );
    expect(localizeMedicationValueToChinese("18 mcg")).toBe(
      "18μg"
    );
    expect(localizeMedicationValueToChinese("18µg")).toBe(
      "18μg"
    );
    expect(localizeMedicationValueToChinese("100정/상자")).toBe(
      "100片/盒"
    );
    expect(localizeMedicationValueToChinese("1片")).toBe("1片");
  });

  it("localizes canonical microgram values without losing the unit", () => {
    expect(
      localizeMedicationValueFromDictionary(
        "18μg",
        "en-US"
      )
    ).toBe("18 mcg");
    expect(
      localizeMedicationValueFromDictionary(
        "18mcg",
        "ko-KR"
      )
    ).toBe("18mcg");
  });

  it("localizes names embedded in dynamic activity summaries", () => {
    configureLanguage("en-US", "mandarin");
    expect(
      translateDynamicText("新增药物并完成风险核查：苯磺酸氨氯地平片")
    ).toBe(
      "Added medicine and completed safety check: Amlodipine Besylate Tablets"
    );
    expect(
      translateDynamicText("新增老人档案：李阿姨")
    ).toBe("Added Elder Profile: Auntie Li");

    configureLanguage("ko-KR", "mandarin");
    expect(
      translateDynamicText("新增药物并完成风险核查：苯磺酸氨氯地平片")
    ).toBe("약 추가 및 안전 확인 완료: 암로디핀베실산염정");
    expect(
      translateDynamicText("新增老人档案：李阿姨")
    ).toBe("어르신 정보 추가: 리 아주머니");

    configureLanguage("zh-CN", "mandarin");
    expect(
      translateDynamicText("新增药物并完成风险核查：苯磺酸氨氯地平片")
    ).toBe("新增药物并完成风险核查：苯磺酸氨氯地平片");
  });
});
