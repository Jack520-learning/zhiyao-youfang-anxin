import { describe, expect, it } from "vitest";
import { parseFamilyMessageOperation } from "./familyCommands";
import type { EmergencyContact } from "../types";

const contacts: EmergencyContact[] = [
  {
    id: "contact-daughter",
    name: "小梅",
    relation: "女儿",
    phone: "13800000001",
    kind: "family"
  },
  {
    id: "contact-son",
    name: "小强",
    relation: "儿子",
    phone: "13800000002",
    kind: "family"
  }
];

describe("family direct message commands", () => {
  it("extracts a recipient and spoken message", () => {
    expect(
      parseFamilyMessageOperation(
        "给女儿发消息，说我下午去复诊",
        contacts
      )
    ).toEqual({
      kind: "operation",
      operation: {
        type: "send-family-message",
        recipientName: "小梅",
        recipientLabel: "女儿",
        message: "我下午去复诊",
        kind: "message",
        stage: "confirm"
      }
    });
  });

  it("turns a request for a callback into a real family request", () => {
    expect(
      parseFamilyMessageOperation(
        "让女儿给我回电话",
        contacts
      )
    ).toMatchObject({
      kind: "operation",
      operation: {
        type: "send-family-message",
        recipientName: "小梅",
        kind: "callback"
      }
    });
  });

  it("turns a refill request into a family request", () => {
    expect(
      parseFamilyMessageOperation(
        "让儿子帮我买药",
        contacts
      )
    ).toMatchObject({
      kind: "operation",
      operation: {
        recipientName: "小强",
        kind: "refill-request"
      }
    });
  });

  it("understands English and Korean message commands", () => {
    expect(
      parseFamilyMessageOperation(
        "Send a message to my daughter saying I will visit the doctor tomorrow",
        contacts
      )
    ).toMatchObject({
      kind: "operation",
      operation: {
        recipientName: "小梅",
        kind: "message"
      }
    });
    expect(
      parseFamilyMessageOperation(
        "딸에게 전화해 주세요",
        contacts
      )
    ).toMatchObject({
      kind: "operation",
      operation: {
        recipientName: "小梅",
        kind: "callback"
      }
    });
  });

  it("asks for the message body or a known family member", () => {
    expect(
      parseFamilyMessageOperation(
        "给女儿发消息",
        contacts
      )
    ).toEqual({
      kind: "operation",
      operation: {
        type: "send-family-message",
        recipientName: "小梅",
        recipientLabel: "女儿",
        message: "",
        kind: "message",
        stage: "await-message"
      }
    });
    expect(
      parseFamilyMessageOperation(
        "给邻居发消息，说晚上好",
        contacts
      )
    ).toMatchObject({ kind: "clarify" });
  });

  it("does not create a message operation when the user only asks how", () => {
    for (const question of [
      "怎么给女儿发消息",
      "如何让女儿给我回电话",
      "怎样请儿子帮我买药"
    ]) {
      expect(
        parseFamilyMessageOperation(question, contacts),
        question
      ).toBeUndefined();
    }
  });
});
