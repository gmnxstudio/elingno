const CACHE_NAME = "elingno-v10";
const OFFLINE_URLS = [
  "/",
  "/manifest.json",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/icons/icon-192x192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(OFFLINE_URLS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  // Always let API requests go directly to network
  if (event.request.url.includes("/api/") || event.request.method !== "GET") {
    return;
  }

  // Network-first for HTML page navigations so new deployments appear immediately on iPhone/Android,
  // falling back to offline cache when factory signal drops
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((networkRes) => {
          const copy = networkRes.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("/", copy)).catch(() => {});
          return networkRes;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match("/")))
    );
    return;
  }

  // Stale-while-revalidate / cache fallback for static assets & icons
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200 && event.request.url.startsWith(self.location.origin)) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

// Push notification receiver
self.addEventListener("push", (event) => {
  let data = {
    title: "eling'no — Pengingat Tugas",
    body: "Ada catatan operasional yang membutuhkan perhatian Anda.",
    data: { url: "/" },
  };

  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || "/icons/icon-192x192.png",
    badge: data.badge || "/favicon-96x96.png",
    tag: data.tag || `elingno-${Date.now()}`,
    vibrate: [200, 100, 200],
    data: data.data || { url: "/" },
  };

  event.waitUntil(
    self.registration
      .showNotification(data.title || "eling'no — Pengingat Tugas", options)
      .catch(() =>
        self.registration.showNotification(data.title || "eling'no — Pengingat Tugas", {
          body: data.body,
          icon: "/icons/icon-192x192.png",
          data: data.data || { url: "/" },
        })
      )
  );
});

// Notification click event handler
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "dismiss") {
    return;
  }

  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          return client.focus().then((focusedClient) => {
            if ("navigate" in focusedClient) {
              return focusedClient.navigate(targetUrl);
            }
          });
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
