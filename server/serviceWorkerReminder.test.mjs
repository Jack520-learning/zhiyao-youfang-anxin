import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const serviceWorkerSource = readFileSync(
  resolve(process.cwd(), "public/sw.js"),
  "utf8"
);

function loadServiceWorker(options) {
  const listeners = new Map();
  const showNotification =
    options.showNotification || vi.fn();
  const openWindow =
    options.openWindow ||
    vi.fn(async () => undefined);
  const clients = {
    claim: vi.fn(),
    matchAll: vi.fn(async () =>
      options.windows || []
    ),
    openWindow
  };
  const self = {
    addEventListener: (type, listener) => {
      listeners.set(type, listener);
    },
    clients,
    location: {
      origin: "http://127.0.0.1:8788"
    },
    registration: {
      showNotification
    }
  };
  const sandbox = {
    self,
    clients,
    caches: {
      open: vi.fn(async () => ({
        addAll: vi.fn(),
        put: vi.fn()
      })),
      keys: vi.fn(async () => []),
      delete: vi.fn(),
      match: vi.fn(async () => undefined)
    },
    fetch: vi.fn(),
    URL,
    Response,
    AbortController,
    setTimeout,
    clearTimeout,
    console
  };
  runInNewContext(serviceWorkerSource, sandbox);

  async function dispatch(type, event) {
    let pending;
    listeners.get(type)?.({
      ...event,
      waitUntil: (promise) => {
        pending = promise;
      }
    });
    await pending;
  }
  return {
    clients,
    dispatch,
    openWindow,
    showNotification
  };
}

describe("service worker reminder delivery", () => {
  it("sends a focused page directly to the in-page reminder instead of showing a system notification", async () => {
    const postMessage = vi.fn();
    const focusedWindow = {
      focused: true,
      visibilityState: "visible",
      postMessage
    };
    const worker = loadServiceWorker({
      windows: [focusedWindow]
    });
    const payload = {
      title: "到吃药时间啦",
      body: "维生素D滴剂 · 2粒 · 随餐",
      url: "/today",
      tag: "2026-12-22-med-vitamin-17:30"
    };

    await worker.dispatch("push", {
      data: {
        json: () => payload
      }
    });

    expect(postMessage).toHaveBeenCalledWith({
      type: "zhiyao-reminder",
      payload
    });
    expect(worker.showNotification).not.toHaveBeenCalled();
  });

  it("keeps a system notification when no page is focused and links it back to the reminder", async () => {
    const worker = loadServiceWorker({
      windows: []
    });
    const payload = {
      title: "到吃药时间啦",
      body: "维生素D滴剂 · 2粒 · 随餐",
      url: "/today",
      tag: "2026-12-22-med-vitamin-17:30"
    };

    await worker.dispatch("push", {
      data: {
        json: () => payload
      }
    });

    expect(worker.showNotification).toHaveBeenCalledTimes(1);
    expect(
      worker.showNotification.mock.calls[0][1]
    ).toMatchObject({
      data: {
        url: "/today?reminder=2026-12-22-med-vitamin-17%3A30",
        payload
      }
    });
  });

  it("relies on the reminder URL after a successful notification navigation to avoid duplicate speech triggers", async () => {
    const navigate = vi.fn(async () => ({}));
    const focus = vi.fn(async () => undefined);
    const postMessage = vi.fn();
    const existingWindow = {
      url: "http://127.0.0.1:8788/today",
      navigate,
      focus,
      postMessage
    };
    const worker = loadServiceWorker({
      windows: [existingWindow]
    });
    const payload = {
      title: "到吃药时间啦",
      body: "维生素D滴剂 · 2粒 · 随餐",
      url: "/today",
      tag: "2026-12-22-med-vitamin-17:30"
    };
    const targetUrl =
      "/today?reminder=2026-12-22-med-vitamin-17%3A30";

    await worker.dispatch("notificationclick", {
      notification: {
        close: vi.fn(),
        data: {
          url: targetUrl,
          payload
        }
      }
    });

    expect(navigate).toHaveBeenCalledWith(targetUrl);
    expect(focus).toHaveBeenCalled();
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("falls back to a page message when notification navigation cannot replace the current page", async () => {
    const navigate = vi.fn(async () => null);
    const focus = vi.fn(async () => undefined);
    const postMessage = vi.fn();
    const existingWindow = {
      url: "http://127.0.0.1:8788/today",
      navigate,
      focus,
      postMessage
    };
    const worker = loadServiceWorker({
      windows: [existingWindow]
    });
    const payload = {
      title: "到吃药时间啦",
      body: "维生素D滴剂 · 2粒 · 随餐",
      url: "/today",
      tag: "2026-12-22-med-vitamin-17:30"
    };
    const targetUrl =
      "/today?reminder=2026-12-22-med-vitamin-17%3A30";

    await worker.dispatch("notificationclick", {
      notification: {
        close: vi.fn(),
        data: {
          url: targetUrl,
          payload
        }
      }
    });

    expect(postMessage).toHaveBeenCalledWith({
      type: "zhiyao-reminder",
      payload
    });
  });
});
