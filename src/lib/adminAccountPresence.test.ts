import { describe, expect, it } from "vitest";
import { getAdminAccountPresence } from "./adminAccountPresence";

describe("admin account presence labels", () => {
  it("distinguishes disabled, online, offline and signed-out accounts", () => {
    expect(
      getAdminAccountPresence({
        disabled: true,
        online: true,
        hasSession: true
      })
    ).toBe("disabled");
    expect(
      getAdminAccountPresence({
        online: true,
        hasSession: true
      })
    ).toBe("online");
    expect(
      getAdminAccountPresence({
        online: false,
        hasSession: true
      })
    ).toBe("offline");
    expect(
      getAdminAccountPresence({
        online: false,
        hasSession: false
      })
    ).toBe("signed-out");
  });
});
