import { describe, expect, it } from "vitest";
import {
  beginCloudMutation,
  endCloudMutation,
  waitForCloudMutations
} from "./cloudMutationGate";

describe("cloud mutation gate", () => {
  it("waits until every concurrent family mutation has finished", async () => {
    beginCloudMutation();
    beginCloudMutation();
    let released = false;
    const wait = waitForCloudMutations().then(() => {
      released = true;
    });
    await Promise.resolve();
    expect(released).toBe(false);
    endCloudMutation();
    await Promise.resolve();
    expect(released).toBe(false);
    endCloudMutation();
    await wait;
    expect(released).toBe(true);
  });

  it("resolves immediately when no mutation is active", async () => {
    await expect(waitForCloudMutations()).resolves.toBeUndefined();
  });
});
