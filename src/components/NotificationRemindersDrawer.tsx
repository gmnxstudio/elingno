"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  BellRing,
  Clock,
  Check,
  Loader2,
  Send,
} from "lucide-react";
import {
  ensureServiceWorkerReady,
  subscribeAndSyncWebPush,
} from "@/lib/pushClient";
import type { Note } from "@/db/schema";

interface NotificationRemindersDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notes: Array<
    Note & {
      categoryName?: string | null;
      categoryColor?: string | null;
      updatesCount?: number;
    }
  >;
  onSelectNote: (noteId: string) => void;
}

export function NotificationRemindersDrawer({
  isOpen,
  onClose,
  notes,
  onSelectNote,
}: NotificationRemindersDrawerProps) {
  const [filter, setFilter] = useState<"all" | "due" | "updates">("all");
  const [pushEnabled, setPushEnabled] = useState<boolean>(false);
  const [isSubscribing, setIsSubscribing] = useState<boolean>(false);
  const [isTestingPush, setIsTestingPush] = useState<boolean>(false);
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [pushError, setPushError] = useState<boolean>(false);

  // Check current subscription state every time drawer opens
  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;
    let active = true;

    async function syncState() {
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        if (active) {
          setPushEnabled(false);
          setPushError(true);
          setPushStatusMsg(
            "Di iPhone/iOS, buka Elingno dari ikon Home Screen (Add to Home Screen) agar fitur Web Push aktif."
          );
        }
        return;
      }

      if (Notification.permission === "denied") {
        if (active) {
          setPushEnabled(false);
          setPushError(true);
          setPushStatusMsg(
            "Izin notifikasi diblokir di pengaturan perangkat. Aktifkan Notifikasi untuk Elingno di Pengaturan HP Anda."
          );
        }
        return;
      }

      if (Notification.permission === "granted") {
        try {
          const reg = await ensureServiceWorkerReady();
          const existingSub = await reg.pushManager.getSubscription();
          if (existingSub) {
            // Ensure subscription is synced to Turso DB
            const synced = await subscribeAndSyncWebPush();
            if (active) {
              setPushEnabled(true);
              setCurrentEndpoint(synced.endpoint);
              setPushError(false);
              setPushStatusMsg("Push Notifikasi aktif & terhubung ke server.");
            }
          } else {
            // Permission was granted earlier, complete PushManager registration automatically
            const synced = await subscribeAndSyncWebPush();
            if (active) {
              setPushEnabled(true);
              setCurrentEndpoint(synced.endpoint);
              setPushError(false);
              setPushStatusMsg("Push Notifikasi berhasil disinkronkan ke server.");
            }
          }
        } catch (err: unknown) {
          if (active) {
            setPushEnabled(false);
            setPushError(true);
            setPushStatusMsg(
              err instanceof Error ? err.message : "Gagal memeriksa status langganan push."
            );
          }
        }
      }
    }

    syncState();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleEnablePush = async () => {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setPushError(true);
      setPushStatusMsg(
        "Web Push hanya aktif pada mode PWA Home Screen di iPhone (iOS 16.4+) atau browser Android/Desktop."
      );
      return;
    }

    setIsSubscribing(true);
    setPushError(false);
    setPushStatusMsg("Meminta izin & menghubungkan ke server push...");

    try {
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();

      if (permission !== "granted") {
        setPushEnabled(false);
        setPushError(true);
        setPushStatusMsg(
          "Izin notifikasi belum diberikan. Izinkan notifikasi di Pengaturan HP Anda."
        );
        return;
      }

      const { endpoint } = await subscribeAndSyncWebPush();
      setCurrentEndpoint(endpoint);
      setPushEnabled(true);
      setPushError(false);
      setPushStatusMsg("Terhubung! Mengirim notifikasi konfirmasi ke HP Anda...");

      // Send immediate confirmation push so the user sees & hears it works
      const testRes = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });

      if (testRes.ok) {
        setPushStatusMsg(
          "Notifikasi Web Push aktif! Pesan konfirmasi telah dikirim ke perangkat Anda."
        );
      } else {
        setPushStatusMsg("Notifikasi Web Push aktif & tersimpan di server.");
      }
    } catch (err: unknown) {
      console.error("Push subscribe error:", err);
      const msg =
        err instanceof Error ? err.message : "Gagal mengaktifkan push notifikasi";
      setPushError(true);
      setPushStatusMsg(msg);
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleSendTestPush = async () => {
    setIsTestingPush(true);
    setPushError(false);
    setPushStatusMsg("Mengirim notifikasi tes ke perangkat Anda...");

    try {
      let endpoint = currentEndpoint;
      if (!endpoint) {
        const synced = await subscribeAndSyncWebPush();
        endpoint = synced.endpoint;
        setCurrentEndpoint(endpoint);
      }

      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data?.error || "Gagal mengirim notifikasi tes.");
      }

      // Also check any pending due reminders right away
      fetch("/api/cron/reminders", { method: "POST" }).catch(() => {});

      setPushError(false);
      setPushStatusMsg(
        "Notifikasi tes berhasil dikirim! Periksa banner notifikasi di layar atas HP Anda."
      );
    } catch (err: unknown) {
      setPushError(true);
      setPushStatusMsg(
        err instanceof Error ? err.message : "Gagal mengirim notifikasi tes."
      );
    } finally {
      setIsTestingPush(false);
    }
  };

  const getRelativeTime = (ms: number) => {
    const diffMin = Math.floor((Date.now() - ms) / 60000);
    if (diffMin < 1) return "Baru saja";
    if (diffMin < 60) return `${diffMin}m lalu`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}j lalu`;
    return `${Math.floor(diffHours / 24)}h lalu`;
  };

  // Filter notes
  const filteredNotes = notes.filter((n) => {
    if (filter === "due")
      return n.dueDate && n.dueDate > 0 && n.status !== "done";
    if (filter === "updates") return (n.updatesCount || 0) > 0;
    return true;
  });

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-charcoal/60 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Drawer */}
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 28, stiffness: 300 }}
          className="relative w-full max-w-lg bg-[#FAF9F5] rounded-t-[36px] shadow-tactileElevated overflow-hidden safe-sheet-max-h flex flex-col z-10"
        >
          {/* Grab Handle */}
          <div className="w-full flex items-center justify-center pt-3 pb-2">
            <div className="w-12 h-1.5 rounded-full bg-charcoal/20" />
          </div>

          {/* Header */}
          <div className="px-6 py-2.5 flex items-center justify-between border-b border-stone-border/40">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-lime border border-charcoal/20" />
              <h3 className="text-lg font-bold text-charcoal tracking-tight">
                Pengingat & Notifikasi
              </h3>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-stone-surface text-charcoal/70 hover:text-charcoal flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Web Push Banner */}
          <div className="p-4 mx-6 mt-4 rounded-2xl bg-olive text-white flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-lime text-charcoal flex items-center justify-center flex-shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-tight flex items-center gap-1.5">
                  <span>Web Push Notification</span>
                  {pushEnabled && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-lime/20 text-lime text-[10px] font-extrabold">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                      Aktif
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-white/70 mt-0.5">
                  Dapatkan bunyi & getar saat tugas mendekati jatuh tempo.
                </p>
              </div>
            </div>

            {pushEnabled ? (
              <button
                type="button"
                onClick={handleSendTestPush}
                disabled={isTestingPush}
                className="px-3.5 py-2 rounded-full bg-lime text-charcoal font-extrabold text-xs shadow-sm hover:bg-lime/90 active:scale-95 transition-all flex-shrink-0 flex items-center gap-1.5"
              >
                {isTestingPush ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Mengirim...
                  </>
                ) : (
                  <>
                    <Send className="w-3 h-3" />
                    Tes Push
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={isSubscribing}
                className="px-3.5 py-2 rounded-full bg-lime text-charcoal font-extrabold text-xs shadow-sm hover:bg-lime/90 active:scale-95 transition-all flex-shrink-0 flex items-center gap-1.5"
              >
                {isSubscribing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Proses...
                  </>
                ) : (
                  "Aktifkan"
                )}
              </button>
            )}
          </div>

          {pushStatusMsg && (
            <div
              className={`mx-6 mt-2.5 px-3 py-2 rounded-xl text-[11px] font-semibold leading-snug ${
                pushError
                  ? "bg-red-50 text-red-800 border border-red-200"
                  : "bg-lime/30 text-olive border border-olive/15"
              }`}
            >
              {pushStatusMsg}
            </div>
          )}

          {/* Filter Pills */}
          <div className="px-6 pt-3 pb-1 flex items-center gap-2">
            <button
              onClick={() => setFilter("all")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                filter === "all"
                  ? "bg-charcoal text-white shadow-sm"
                  : "bg-white text-charcoal/70 border border-stone-border"
              }`}
            >
              Semua
            </button>
            <button
              onClick={() => setFilter("due")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                filter === "due"
                  ? "bg-charcoal text-white shadow-sm"
                  : "bg-white text-charcoal/70 border border-stone-border"
              }`}
            >
              Jatuh Tempo
            </button>
            <button
              onClick={() => setFilter("updates")}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                filter === "updates"
                  ? "bg-charcoal text-white shadow-sm"
                  : "bg-white text-charcoal/70 border border-stone-border"
              }`}
            >
              Update Thread
            </button>
          </div>

          {/* List */}
          <div className="p-6 safe-pb-sheet overflow-y-auto flex-1 space-y-2.5">
            {filteredNotes.length > 0 ? (
              filteredNotes.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    onSelectNote(n.id);
                    onClose();
                  }}
                  className="p-4 rounded-[24px] bg-white border border-stone-border/60 hover:border-charcoal/40 transition-all cursor-pointer shadow-sm active:scale-[0.99] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-charcoal border border-charcoal/10"
                      style={{ backgroundColor: n.categoryColor || "#E4F65B" }}
                    >
                      @{n.categoryName || "Umum"}
                    </span>
                    <span className="text-charcoal/50 tabular-nums">
                      {getRelativeTime(n.updatedAt)}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-charcoal line-clamp-1">
                    {n.title}
                  </h4>

                  {n.dueDate && (
                    <div className="flex items-center gap-1.5 text-xs text-charcoal/70 font-semibold pt-0.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>
                        Batas:{" "}
                        {new Date(n.dueDate).toLocaleString("id-ID", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="py-12 text-center text-xs text-charcoal/50">
                Tidak ada notifikasi atau pengingat aktif dalam filter ini.
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
