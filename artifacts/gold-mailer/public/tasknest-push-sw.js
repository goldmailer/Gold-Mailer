const PUSH_SW_VERSION = "paygigs-push-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .catch(() => {})
      .then(() => self.clients.claim())
  );
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "PayGigs Alert",
    body: "You have a new PayGigs notification.",
    url: "/tasks",
    tag: "paygigs-push",
    icon: "/icon-192.png?v=paygigs2",
    badge: "/icon-192.png?v=paygigs2",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
      };
    } catch {
      try {
        payload.body = event.data.text() || payload.body;
      } catch {}
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || "/icon-192.png?v=paygigs2",
      badge: payload.badge || "/icon-192.png?v=paygigs2",
      tag: payload.tag || "paygigs-push",
      vibrate: [120, 60, 120],
      data: { url: payload.url || "/tasks" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || "/tasks";
  let targetUrl = "/tasks";
  try {
    const resolved = new URL(rawUrl, self.location.origin);
    if (resolved.protocol === "https:" || resolved.protocol === "http:") {
      targetUrl = resolved.toString();
    }
  } catch {
    targetUrl = new URL("/tasks", self.location.origin).toString();
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client && typeof client.navigate === "function") {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
