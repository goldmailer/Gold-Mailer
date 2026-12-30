// Cache version: paygigs-v2 — purges old cached icons/assets before unregistering
const CACHE_CLEAR_VERSION = "paygigs-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .catch(() => {})
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: "window" }))
      .then((clients) => {
        clients.forEach((client) => {
          if ("navigate" in client) {
            client.navigate(client.url);
          }
        });
      })
      .catch(() => {}),
  );
});
