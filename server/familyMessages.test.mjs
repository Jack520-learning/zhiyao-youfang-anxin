import { describe, expect, it } from "vitest";
import {
  FAMILY_MESSAGE_CENTER_SOURCE,
  removeMisroutedAlertReplies,
  removeMisroutedAlertRepliesFromDatabase
} from "./familyMessages.mjs";

describe("family message migration", () => {
  it("moves legacy alert replies out of chat while preserving handling notes", () => {
    const snapshot = {
      familyAlerts: [
        {
          id: "sos-1",
          handledAt: "2026-12-23T06:45:58.000Z",
          handlingNote: ""
        }
      ],
      familyReplies: [
        {
          id: "legacy-quick",
          alertId: "sos-1",
          message: "已经联系并安排就医",
          createdAt: "2026-12-23T06:45:58.000Z"
        },
        {
          id: "real-message",
          message: "妈，我下午回来看您",
          createdAt: "2026-12-23T06:50:00.000Z"
        },
        {
          id: "another-alert-message",
          alertId: "sos-1",
          message: "我现在过去接您",
          createdAt: "2026-12-23T06:51:00.000Z"
        },
        {
          id: "message-center-reply",
          alertId: "sos-1",
          source: FAMILY_MESSAGE_CENTER_SOURCE,
          message: "我在路上，马上到",
          createdAt: "2026-12-23T06:52:00.000Z"
        }
      ]
    };

    expect(removeMisroutedAlertReplies(snapshot)).toBe(true);
    expect(snapshot.familyReplies.map((reply) => reply.id)).toEqual([
      "real-message",
      "message-center-reply"
    ]);
    expect(snapshot.familyAlerts[0].handlingNote).toBe(
      "已经联系并安排就医"
    );
  });

  it("does not overwrite a newer handling note during migration", () => {
    const snapshot = {
      familyAlerts: [
        {
          id: "alert-1",
          handlingNote: "已经电话确认并安排复诊"
        }
      ],
      familyReplies: [
        {
          id: "legacy-reply",
          alertId: "alert-1",
          message: "我看到了"
        }
      ]
    };

    removeMisroutedAlertReplies(snapshot);
    expect(snapshot.familyAlerts[0].handlingNote).toBe(
      "已经电话确认并安排复诊"
    );
    expect(snapshot.familyReplies).toEqual([]);
  });

  it("cleans every family stored by the server", () => {
    const database = {
      families: {
        A: {
          snapshot: {
            familyAlerts: [],
            familyReplies: [
              { id: "one", alertId: "alert-a", message: "我看到了" }
            ]
          }
        },
        B: {
          snapshot: {
            familyAlerts: [],
            familyReplies: [
              { id: "two", message: "真实留言" }
            ]
          }
        }
      }
    };

    expect(
      removeMisroutedAlertRepliesFromDatabase(database)
    ).toBe(true);
    expect(database.families.A.snapshot.familyReplies).toEqual(
      []
    );
    expect(database.families.B.snapshot.familyReplies).toHaveLength(
      1
    );
  });
});
