import { describe, expect, it } from "vitest";
import {
  migrateHouseholdModel,
  syncHouseholdLinks
} from "./households.mjs";

function sequenceRandomBytes() {
  let value = 1;
  return () => {
    const buffer = Buffer.alloc(4);
    buffer.writeUInt32BE(value, 0);
    value += 1;
    return buffer;
  };
}

describe("multi-elder household model", () => {
  it("splits duplicate elder data codes without copying health data to the second elder", () => {
    const database = {
      accounts: {
        elder_a: {
          id: "elder-a",
          username: "elder_a",
          displayName: "李阿姨",
          role: "elder",
          familyCode: "123321",
          linkedFamilyCodes: ["123321"],
          createdAt: "2026-01-01T00:00:00.000Z"
        },
        elder_b: {
          id: "elder-b",
          username: "elder_b",
          displayName: "刘叔叔",
          role: "elder",
          familyCode: "123321",
          linkedFamilyCodes: ["123321"],
          createdAt: "2026-01-02T00:00:00.000Z"
        },
        family_a: {
          id: "family-a",
          username: "family_a",
          displayName: "刘女士",
          role: "family",
          familyCode: "123321",
          linkedFamilyCodes: ["123321"],
          createdAt: "2026-01-03T00:00:00.000Z"
        }
      },
      families: {
        "123321": {
          snapshot: {
            familyCode: "123321",
            elderName: "刘叔叔",
            profile: { healthProfileCompleted: true },
            medications: [{ id: "med-1" }],
            riskChecks: [{ id: "risk-1" }]
          },
          revision: 5
        }
      }
    };

    expect(
      migrateHouseholdModel(database, {
        randomBytesFn: sequenceRandomBytes(),
        now: () => "2026-12-21T20:00:00.000Z"
      })
    ).toBe(true);

    const elderA = database.accounts.elder_a;
    const elderB = database.accounts.elder_b;
    const family = database.accounts.family_a;
    expect(elderB.familyCode).toBe("123321");
    expect(elderA.familyCode).not.toBe("123321");
    expect(elderA.linkedFamilyCodes).toEqual([
      elderA.familyCode
    ]);
    expect(database.families[elderA.familyCode].snapshot).toEqual(
      expect.objectContaining({
        elderName: "李阿姨",
        medications: [],
        riskChecks: [],
        profile: expect.objectContaining({
          healthProfileCompleted: false
        })
      })
    );
    expect(database.families["123321"].snapshot.medications).toEqual([
      { id: "med-1" }
    ]);
    expect(family.householdCode).toBe("123321");
    expect(family.linkedFamilyCodes).toEqual(
      expect.arrayContaining(["123321", elderA.familyCode])
    );
    expect(family.linkedFamilyCodes).toHaveLength(2);
  });

  it("keeps elders isolated while family accounts can access every elder profile", () => {
    const accounts = [
      {
        id: "elder-a",
        role: "elder",
        householdCode: "HOME88",
        familyCode: "ELDERA01",
        linkedFamilyCodes: ["OLD"]
      },
      {
        id: "elder-b",
        role: "elder",
        householdCode: "HOME88",
        familyCode: "ELDERB02",
        linkedFamilyCodes: ["OLD"]
      },
      {
        id: "family-a",
        role: "family",
        householdCode: "HOME88",
        familyCode: "OLD",
        linkedFamilyCodes: []
      }
    ];

    syncHouseholdLinks(accounts, "HOME88");

    expect(accounts[0].linkedFamilyCodes).toEqual(["ELDERA01"]);
    expect(accounts[1].linkedFamilyCodes).toEqual(["ELDERB02"]);
    expect(accounts[2].linkedFamilyCodes).toEqual([
      "ELDERA01",
      "ELDERB02"
    ]);
    expect(["ELDERA01", "ELDERB02"]).toContain(
      accounts[2].familyCode
    );
  });
});
