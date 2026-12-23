import { describe, expect, it } from "vitest";
import type {
  EmergencyContact,
  LocalAccount
} from "../types";
import {
  findFamilyAccountForRecipient,
  resolveEmergencyContactDisplayName
} from "./familyCare";

const createdAt = "2026-12-19T08:00:00.000Z";

function familyAccount(
  id: string,
  displayName: string,
  username: string
): LocalAccount {
  return {
    id,
    username,
    displayName,
    role: "family",
    familyCode: "123321",
    linkedFamilyCodes: ["123321", "C1E5C434"],
    serverAccountId: `${id}-server`,
    passwordHash: "",
    passwordSalt: "",
    createdAt
  };
}

const contact: EmergencyContact = {
  id: "contact-daughter",
  name: "刘",
  relation: "女儿",
  phone: "13800000001",
  kind: "family"
};

describe("family contact account resolution", () => {
  it("resolves a surname-only contact to the unique linked family account", () => {
    const accounts = [
      familyAccount(
        "daughter-local",
        "刘女士",
        "sdmin"
      )
    ];
    expect(
      resolveEmergencyContactDisplayName(
        contact,
        accounts
      )
    ).toBe("刘女士");
    expect(
      findFamilyAccountForRecipient(
        accounts,
        "123321",
        {
          recipientName: "刘",
          recipientLabel: "女儿"
        }
      )?.serverAccountId
    ).toBe("daughter-local-server");
  });

  it("does not guess when multiple family accounts match the surname", () => {
    const accounts = [
      familyAccount(
        "daughter-local",
        "刘女士",
        "daughter"
      ),
      familyAccount(
        "son-local",
        "刘先生",
        "son"
      )
    ];
    expect(
      findFamilyAccountForRecipient(
        accounts,
        "123321",
        {
          recipientName: "刘",
          recipientLabel: "女儿"
        }
      )
    ).toBeUndefined();
    expect(
      resolveEmergencyContactDisplayName(
        contact,
        accounts
      )
    ).toBe("刘");
  });
});
