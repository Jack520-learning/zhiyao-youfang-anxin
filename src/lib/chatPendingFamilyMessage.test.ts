// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import {
  CHAT_PENDING_FAMILY_MESSAGE_PREFIX,
  clearPendingFamilyMessage,
  loadPendingFamilyMessage,
  savePendingFamilyMessage
} from "./chatPendingFamilyMessage";

const draft = {
  type: "send-family-message" as const,
  recipientName: "刘",
  recipientLabel: "女儿",
  recipientAccountId: "daughter-server",
  message: "",
  kind: "message" as const,
  stage: "await-message" as const
};

describe("pending family message context", () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("keeps a pending message recipient and content through a page reload", () => {
    savePendingFamilyMessage("account-a", draft);
    expect(
      loadPendingFamilyMessage("account-a")
    ).toEqual(draft);
    expect(
      loadPendingFamilyMessage("account-b")
    ).toBeNull();

    const confirmation = {
      ...draft,
      message: "有盒药找不着了",
      stage: "confirm" as const
    };
    savePendingFamilyMessage("account-a", confirmation);
    expect(
      loadPendingFamilyMessage("account-a")
    ).toEqual(confirmation);
  });

  it("clears the draft and rejects invalid stored data", () => {
    savePendingFamilyMessage("account-a", draft);
    clearPendingFamilyMessage("account-a");
    expect(
      loadPendingFamilyMessage("account-a")
    ).toBeNull();

    window.sessionStorage.setItem(
      `${CHAT_PENDING_FAMILY_MESSAGE_PREFIX}${encodeURIComponent("account-a")}`,
      JSON.stringify({
        ...draft,
        stage: "confirm",
        message: ""
      })
    );
    expect(
      loadPendingFamilyMessage("account-a")
    ).toBeNull();
  });
});
