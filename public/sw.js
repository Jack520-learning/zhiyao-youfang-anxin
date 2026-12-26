const CACHE_NAME = `zhiyao-anxin-${"__BUILD_ID__"}`;
const APP_SHELL = ["/", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetchWithTimeout(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => fallbackResponse(event.request))
  );
});

async function fallbackResponse(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  if (request.mode === "navigate") {
    return (await caches.match("/")) || Response.error();
  }
  return Response.error();
}

async function fetchWithTimeout(request, timeoutMs = 4000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function isDoseReminder(payload) {
  return (
    payload?.url === "/today" ||
    /^\d{4}-\d{2}-\d{2}-/.test(
      String(payload?.tag || "")
    )
  );
}

function reminderTargetUrl(payload) {
  const baseUrl = payload?.url || "/today";
  if (!isDoseReminder(payload)) return baseUrl;
  const tag = String(payload?.tag || "");
  if (!tag) return baseUrl;
  const separator = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${separator}reminder=${encodeURIComponent(tag)}`;
}

self.addEventListener("push", (event) => {
  const payload = event.data?.json?.() || {};
  const fallbackByLocale = {
    "en-US": {
      title: "Zhiyao Youfang Reminder",
      body: "Open Zhiyao Youfang to review your medication schedule."
    },
    "ko-KR": {
      title: "지야오유팡 알림",
      body: "지야오유팡을 열어 복약 일정을 확인하세요."
    },
    "zh-CN": {
      title: "智药有方提醒",
      body: "请打开智药有方查看用药安排。"
    }
  };
  const fallback =
    fallbackByLocale[payload.locale] || fallbackByLocale["zh-CN"];
  event.waitUntil(
    (async () => {
      if (isDoseReminder(payload)) {
        const windows = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true
        });
        const focused = windows.find(
          (client) =>
            client.focused &&
            client.visibilityState === "visible"
        );
        if (focused) {
          focused.postMessage({
            type: "zhiyao-reminder",
            payload
          });
          return;
        }
      }
      await self.registration.showNotification(
        payload.title || fallback.title,
        {
          body: payload.body || fallback.body,
          icon: "/icon.svg",
          badge: "/icon.svg",
          tag: payload.tag || "medicine-reminder",
          renotify: true,
          data: {
            url: reminderTargetUrl(payload),
            payload
          }
        }
      );
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const payload = event.notification.data?.payload || {};
  const url =
    event.notification.data?.url ||
    reminderTargetUrl(payload) ||
    "/";
  event.waitUntil(
    clients
      .matchAll({
        type: "window",
        includeUncontrolled: true
      })
      .then(async (windows) => {
        const existing = windows.find(
          (client) =>
            new URL(client.url).origin ===
            self.location.origin
        );
        if (existing) {
          await existing.focus();
          let navigated = false;
          try {
            navigated = Boolean(
              await existing.navigate(url)
            );
          } catch {
            // Keep the current page and still focus it.
          }
          if (
            isDoseReminder(payload) &&
            !navigated
          ) {
            existing.postMessage({
              type: "zhiyao-reminder",
              payload
            });
          }
          return existing;
        }
        return clients.openWindow(url);
      })
  );
});
