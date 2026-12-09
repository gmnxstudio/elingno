"use client";

import { useEffect } from "react";
import { ensureServiceWorkerReady, subscribeAndSyncWebPush } from "@/lib/pushClient";

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    ensureServiceWorkerReady()
      .then(() => {
        // If user already granted Notification permission previously, silently ensure
        // the PushManager subscription is active and synced to Turso DB
        if (
          "Notification" in window &&
          "PushManager" in window &&
          Notification.permission === "granted"
        ) {
          subscribeAndSyncWebPush().catch(() => {});
        }
      })
      .catch((err) => {
        console.warn("Elingno ServiceWorker registration warning:", err);
      });
  }, []);

  return null;
}
