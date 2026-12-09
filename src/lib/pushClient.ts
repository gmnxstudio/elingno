export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Registers `/sw.js` immediately if not yet registered and waits for an active
 * ServiceWorkerRegistration with a bounded timeout so UI calls never hang indefinitely.
 */
export async function ensureServiceWorkerReady(
  timeoutMs = 8000
): Promise<ServiceWorkerRegistration> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("Service Worker tidak didukung pada browser ini.");
  }

  let reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) {
    reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } else {
    // Trigger non-blocking update check in background
    reg.update().catch(() => {});
  }

  if (reg.active) {
    return reg;
  }

  // Wait until installing/waiting worker becomes active, or navigator.serviceWorker.ready resolves
  const waitActive = new Promise<ServiceWorkerRegistration>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (reg?.active) {
        resolve(reg);
      } else {
        reject(new Error("Service Worker membutuhkan waktu terlalu lama. Muat ulang halaman lalu coba lagi."));
      }
    }, timeoutMs);

    navigator.serviceWorker.ready
      .then((readyReg) => {
        clearTimeout(timer);
        resolve(readyReg);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });

  return waitActive;
}

export async function getVapidPublicKey(): Promise<string> {
  const inlined = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  if (inlined.trim().length > 0) {
    return inlined.trim();
  }

  try {
    const res = await fetch("/api/push/subscribe");
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.publicKey === "string" && data.publicKey.trim().length > 0) {
        return data.publicKey.trim();
      }
    }
  } catch {
    // Ignore lookup error
  }

  return "";
}

/**
 * Subscribes (or reuses existing subscription) with PushManager and persists to `/api/push/subscribe`.
 */
export async function subscribeAndSyncWebPush(): Promise<{
  endpoint: string;
}> {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    throw new Error(
      "Web Push belum didukung di tab browser ini. Di iPhone, buka eling'no melalui ikon Home Screen (Add to Home Screen)."
    );
  }

  const registration = await ensureServiceWorkerReady();
  const vapidKey = await getVapidPublicKey();

  if (!vapidKey) {
    throw new Error("Kunci VAPID server belum tersedia.");
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const appServerKey = urlBase64ToUint8Array(vapidKey);
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey.buffer.slice(
        appServerKey.byteOffset,
        appServerKey.byteOffset + appServerKey.byteLength
      ) as ArrayBuffer,
    });
  }

  const subJSON = subscription.toJSON();
  if (!subJSON.endpoint || !subJSON.keys?.p256dh || !subJSON.keys?.auth) {
    throw new Error("Data langganan Web Push dari browser tidak lengkap.");
  }

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: subJSON.endpoint,
      keys: subJSON.keys,
      deviceLabel: navigator.userAgent.slice(0, 80),
    }),
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(errData?.error || "Gagal menyimpan langganan push ke database.");
  }

  return { endpoint: subJSON.endpoint };
}
