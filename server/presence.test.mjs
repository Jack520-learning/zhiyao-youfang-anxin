import {
  describe,
  expect,
  it
} from "vitest";
import { isAccountOnline } from "./presence.mjs";

describe("account online presence", () => {
  it("treats an active SSE connection as online", () => {
    expect(
      isAccountOnline({
        activeConnections: 1,
        lastSeenAt: 0,
        now: 100_000
      })
    ).toBe(true);
  });

  it("keeps a recently active logged-in account online during the grace period", () => {
    expect(
      isAccountOnline({
        activeConnections: 0,
        lastSeenAt: 90_000,
        now: 100_000,
        graceMs: 35_000
      })
    ).toBe(true);
  });

  it("marks a closed or inactive page offline after the grace period", () => {
    expect(
      isAccountOnline({
        activeConnections: 0,
        lastSeenAt: 60_000,
        now: 100_000,
        graceMs: 35_000
      })
    ).toBe(false);
  });
});
