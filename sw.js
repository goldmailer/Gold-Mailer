self.options = {
    "domain": "5gvci.com",
    "zoneId": 11894953
}
self.lary = ""
importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw')

// ── Web Push Notification Listeners for Tasks & Reminders ──
self.addEventListener("push", function (event) {
  let title = "New Task Available";
  let message = "A new task is waiting for you on PayGigs. Complete it now to earn rewards.";
  let url = "/tasks";

  if (event.data) {
    try {
      const data = event.data.json();
      title = data.title || title;
      message = data.message || message;
      url = data.url || url;
    } catch {
      message = event.data.text() || message;
    }
  }

  const options = {
    body: message,
    icon: "/icon-192.png?v=paygigs2",
    badge: "/icon-192.png?v=paygigs2",
    data: { url: url },
    vibrate: [100, 50, 100],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  const urlToOpen = event.notification.data?.url || "/tasks";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (clientList) {
      for (const client of clientList) {
        if (client.url.includes(urlToOpen) && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});
