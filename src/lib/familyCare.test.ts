import { describe, expect, it } from "vitest";
import type {
  EmergencyContact,
  LocalAccount
} from "../types";
import {
  findFamilyAccountForRecipient,
  normalizeFamilyReplies,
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

describe("family reply normalization", () => {
  it("removes legacy risk handling echoes but keeps real and explicit replies", () => {
    const replies = normalizeFamilyReplies([
      {
        id: "legacy-alert",
        alertId: "sos-1",
        message: "已经联系并安排就医",
        createdAt
      },
      {
        id: "normal-message",
        message: "我下午回来",
        createdAt: "2026-12-19T08:00:00.000Z"
      },
      {
        id: "another-alert-message",
        alertId: "sos-1",
        message: "我现在过去接您",
        createdAt: "2026-12-19T08:01:00.000Z"
      },
      {
        id: "message-center-reply",
        alertId: "sos-1",
        source: "message-center",
        message: "我在路上，马上到",
        createdAt: "2026-12-19T08:02:00.000Z"
      }
    ]);

    expect(replies.map((reply) => reply.id)).toEqual([
      "message-center-reply",
      "normal-message"
    ]);
  });
});
