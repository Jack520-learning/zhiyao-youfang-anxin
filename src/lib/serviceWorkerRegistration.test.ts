// @vitest-environment jsdom

import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from "vitest";
import { registerAppServiceWorker } from "./serviceWorkerRegistration";

const originalServiceWorker = Object.getOwnPropertyDescriptor(
  navigator,
  "serviceWorker"
);

afterEach(() => {
  vi.restoreAllMocks();
  if (originalServiceWorker) {
    Object.defineProperty(
      navigator,
      "serviceWorker",
      originalServiceWorker
    );
  } else {
    Reflect.deleteProperty(navigator, "serviceWorker");
  }
});

describe("service worker registration", () => {
  it("updates the worker without installing a page reload listener", async () => {
    const update = vi.fn(async () => undefined);
    const register = vi.fn(async () => ({
      update
    }));
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        register
      }
    });
    const addEventListener = vi.spyOn(
      window,
      "addEventListener"
    );

    registerAppServiceWorker("build-test");
    window.dispatchEvent(new Event("load"));
    await Promise.resolve();
    await Promise.resolve();

    expect(register).toHaveBeenCalledWith(
      "/sw.js?v=build-test",
      { updateViaCache: "none" }
    );
    expect(update).toHaveBeenCalledTimes(1);
    expect(
      addEventListener.mock.calls.some(
        ([type]) => type === "controllerchange"
      )
    ).toBe(false);
  });
});
