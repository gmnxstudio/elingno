"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { HomeScreen } from "@/components/HomeScreen";
import { CompletedScreen } from "@/components/CompletedScreen";
import { TimelineScreen } from "@/components/TimelineScreen";
import { FloatingActionDock, type AppTab } from "@/components/FloatingActionDock";
import { VoiceRecorderSheet } from "@/components/VoiceRecorderSheet";
import { NoteDetailDrawer } from "@/components/NoteDetailDrawer";
import { CategoryManagerDrawer } from "@/components/CategoryManagerDrawer";
import { NotificationRemindersDrawer } from "@/components/NotificationRemindersDrawer";
import { MobileMicPermissionPrompt } from "@/components/MobileMicPermissionPrompt";
import { TactileToast, type TactileToastData } from "@/components/TactileToast";
import { getAudioFileExtension } from "@/lib/audioRecorder";
import { getPendingAudioList, removePendingAudio, updateAudioStatus } from "@/lib/offlineQueue";
import type { Category, Note } from "@/db/schema";

interface NoteItem extends Note {
  categoryName?: string | null;
  categoryColor?: string | null;
  categoryIcon?: string | null;
  updatesCount?: number;
}

export default function Page() {
  const [activeTab, setActiveTab] = useState<AppTab>("home");
  const [categories, setCategories] = useState<Category[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Drawers
  const [isVoiceRecorderOpen, setIsVoiceRecorderOpen] = useState(false);
  const [immediateRecording, setImmediateRecording] = useState(false);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [openNoteInEditMode, setOpenNoteInEditMode] = useState<boolean>(false);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // Offline queue & global themed toast alert
  const [offlinePendingCount, setOfflinePendingCount] = useState<number>(0);
  const [dbError, setDbError] = useState<string | null>(null);
  const [toast, setToast] = useState<TactileToastData | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (variant: "edit" | "delete", title: string, message: string) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      setToast({
        id: Date.now(),
        variant,
        title,
        message,
      });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3400);
    },
    []
  );

  // Fetch categories
  const loadCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/categories");
      if (res.ok) {
        const data = await res.json();
        setCategories(data.categories || []);
        setDbError(null);
      } else {
        const errData = await res.json().catch(() => null);
        if (errData?.error) {
          setDbError(errData.error);
        }
      }
    } catch (err) {
      console.error("Failed to load categories:", err);
    }
  }, []);

  // Fetch all notes (division, status & search filtering are handled client-side so counts stay 100% accurate & instant)
  const loadNotes = useCallback(async () => {
    try {
      const res = await fetch("/api/notes");
      if (res.ok) {
        const data = await res.json();
        setNotes(data.notes || []);
      }
    } catch (err) {
      console.error("Failed to load notes:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Trigger due-date Web Push reminder check silently
  const checkDueReminders = useCallback(() => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    fetch("/api/cron/reminders", { method: "POST" }).catch(() => {});
  }, []);

  // Initial load + deep-link from push notification (?noteId=...)
  useEffect(() => {
    loadCategories();
    loadNotes();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const deepNoteId = params.get("noteId");
      if (deepNoteId) {
        setSelectedNoteId(deepNoteId);
      }
    }
  }, [loadCategories, loadNotes]);

  // Periodic & foreground visibility due-date reminder sweep
  useEffect(() => {
    const initialTimer = setTimeout(checkDueReminders, 2500);
    const interval = setInterval(checkDueReminders, 60000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        checkDueReminders();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [checkDueReminders]);

  // Check and process offline audio queue
  const processOfflineQueue = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.onLine) return;

    try {
      const pending = await getPendingAudioList();
      setOfflinePendingCount(pending.length);

      for (const item of pending) {
        if (!item.id) continue;
        await updateAudioStatus(item.id, "processing");

        try {
          // 1. Single Unified Gemini Multimodal Processing
          const ext = getAudioFileExtension(item.blob.type);
          const formData = new FormData();
          formData.append("audio", item.blob, `offline-voice.${ext}`);
          formData.append("currentDateISO", new Date().toISOString());
          formData.append("timezoneOffset", "+07:00");

          const processRes = await fetch("/api/process-voice", { method: "POST", body: formData });
          if (!processRes.ok) {
            await updateAudioStatus(item.id, "pending");
            continue;
          }

          const structured = await processRes.json();
          const safeContent =
            structured.formattedContent ||
            structured.rawTranscript ||
            "Catatan suara lapangan (tersinkronisasi otomatis)";

          // 2. If this audio was queued as a follow-up note update
          if (item.noteId) {
            const upRes = await fetch(`/api/notes/${item.noteId}/updates`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                content: safeContent,
                sourceType: "voice",
              }),
            });
            if (!upRes.ok) {
              await updateAudioStatus(item.id, "pending");
              continue;
            }
          } else {
            // Otherwise save as new parent note
            let dueMs: number | null = null;
            if (structured.dueDateISO) {
              const d = new Date(structured.dueDateISO);
              if (!isNaN(d.getTime())) dueMs = d.getTime();
            }

            const saveRes = await fetch("/api/notes", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                title: structured.title || "Catatan Sinkronisasi",
                categoryId: structured.categoryId || null,
                noteType: structured.noteType === "note" ? "note" : "task",
                formattedContent: safeContent,
                rawTranscript: structured.rawTranscript || null,
                priority: structured.priority || "normal",
                dueDate: structured.noteType === "note" ? null : dueMs,
              }),
            });
            if (!saveRes.ok) {
              await updateAudioStatus(item.id, "pending");
              continue;
            }
          }

          // Remove from Dexie
          await removePendingAudio(item.id);
        } catch {
          await updateAudioStatus(item.id, "pending");
        }
      }

      const remaining = await getPendingAudioList();
      setOfflinePendingCount(remaining.length);
      loadNotes();
    } catch (err) {
      console.error("Offline sync error:", err);
    }
  }, [loadNotes]);

  useEffect(() => {
    processOfflineQueue();
    window.addEventListener("online", processOfflineQueue);
    return () => window.removeEventListener("online", processOfflineQueue);
  }, [processOfflineQueue]);

  // Quick toggle note status from card
  const handleToggleNoteStatus = async (note: NoteItem) => {
    const newStatus = note.status === "done" ? "open" : "done";
    const newProgress = newStatus === "done" ? 100 : 0;
    const nowMs = Date.now();

    // Optimistic update
    setNotes((prev) =>
      prev.map((n) =>
        n.id === note.id
          ? { ...n, status: newStatus, progress: newProgress, updatedAt: nowMs }
          : n
      )
    );

    try {
      await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus, progress: newProgress }),
      });
    } catch (err) {
      console.error("Toggle status error:", err);
      loadNotes();
    }
  };

  // Quick delete note (e.g. swipe-right-to-delete on CompletedScreen)
  const handleDeleteNote = async (noteId: string) => {
    const deletedItem = notes.find((n) => n.id === noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    if (selectedNoteId === noteId) {
      setSelectedNoteId(null);
      setOpenNoteInEditMode(false);
    }

    showToast(
      "delete",
      "Catatan Dihapus",
      deletedItem?.title
        ? `"${deletedItem.title}" telah dihapus dari daftar.`
        : "Catatan telah berhasil dihapus."
    );

    try {
      const res = await fetch(`/api/notes/${noteId}`, { method: "DELETE" });
      if (!res.ok) {
        loadNotes();
      }
    } catch (err) {
      console.error("Delete note error:", err);
      loadNotes();
    }
  };

  const handleOpenVoiceRecorder = (immediate = false) => {
    setImmediateRecording(immediate);
    setIsVoiceRecorderOpen(true);
  };

  const hasTopBanner = offlinePendingCount > 0 || Boolean(dbError);

  return (
    <main className="min-h-screen bg-canvas text-charcoal max-w-lg mx-auto relative overflow-hidden flex flex-col">
      {/* Global Theme-Matched Tactile Alert Toast (Edit Save & Delete Notifications) */}
      <TactileToast toast={toast} onDismiss={() => setToast(null)} />
      {/* Top Safe-Area Banner Container (if offline sync or DB notice active) */}
      {hasTopBanner && (
        <div className="safe-pt-banner space-y-2">
          {offlinePendingCount > 0 && (
            <div className="bg-amber-600 text-white px-4 py-1.5 text-center text-[11px] font-bold">
              ⚡ {offlinePendingCount} rekaman offline menunggu sinkronisasi otomatis
            </div>
          )}

          {dbError && (
            <div className="mx-5 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold leading-snug">
              ⚠️ {dbError}
            </div>
          )}
        </div>
      )}

      {/* Screen 1 (Belum Selesai), Screen 2 (Tugas Selesai), or Screen 3 (Jadwal) */}
      {activeTab === "home" ? (
        <HomeScreen
          categories={categories}
          notes={notes}
          selectedCategoryId={selectedCategoryId}
          onSelectCategory={(id) => setSelectedCategoryId(id)}
          onOpenCategoriesManager={() => setIsCategoryManagerOpen(true)}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          onOpenCompletedPage={() => setActiveTab("completed")}
          onSelectNote={(id) => {
            setOpenNoteInEditMode(false);
            setSelectedNoteId(id);
          }}
          onEditNote={(id) => {
            setOpenNoteInEditMode(true);
            setSelectedNoteId(id);
          }}
          onToggleNoteStatus={handleToggleNoteStatus}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          hasTopBanner={hasTopBanner}
        />
      ) : activeTab === "completed" ? (
        <CompletedScreen
          categories={categories}
          notes={notes}
          onSelectNote={(id) => {
            setOpenNoteInEditMode(false);
            setSelectedNoteId(id);
          }}
          onEditNote={(id) => {
            setOpenNoteInEditMode(true);
            setSelectedNoteId(id);
          }}
          onToggleNoteStatus={handleToggleNoteStatus}
          onDeleteNote={handleDeleteNote}
          onSwitchToActive={() => setActiveTab("home")}
          onOpenCategoriesManager={() => setIsCategoryManagerOpen(true)}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          hasTopBanner={hasTopBanner}
        />
      ) : (
        <TimelineScreen
          notes={notes}
          onSelectNote={(id) => {
            setOpenNoteInEditMode(false);
            setSelectedNoteId(id);
          }}
          hasTopBanner={hasTopBanner}
        />
      )}

      {/* Minimalist Icon-Only Floating Bottom Action Dock */}
      <FloatingActionDock
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onOpenVoiceRecorder={handleOpenVoiceRecorder}
      />

      {/* Slide-up Voice / Manual Capture Sheet */}
      <VoiceRecorderSheet
        isOpen={isVoiceRecorderOpen}
        onClose={() => {
          setIsVoiceRecorderOpen(false);
          setImmediateRecording(false);
        }}
        categories={categories}
        onNoteCreated={() => {
          loadNotes();
          checkDueReminders();
        }}
        initialRecording={immediateRecording}
      />

      {/* Note Detail & Follow-up Thread Drawer */}
      <NoteDetailDrawer
        noteId={selectedNoteId}
        categories={categories}
        initialEditMode={openNoteInEditMode}
        onClose={() => {
          setSelectedNoteId(null);
          setOpenNoteInEditMode(false);
        }}
        onUpdated={() => {
          loadNotes();
          checkDueReminders();
        }}
        onEditSaved={(noteTitle) =>
          showToast(
            "edit",
            "Perubahan Tersimpan",
            `"${noteTitle}" berhasil diperbarui.`
          )
        }
        onNoteDeleted={(noteTitle) =>
          showToast(
            "delete",
            "Catatan Dihapus",
            `"${noteTitle}" telah dihapus permanen.`
          )
        }
      />

      {/* Category Manager Drawer */}
      <CategoryManagerDrawer
        isOpen={isCategoryManagerOpen}
        onClose={() => setIsCategoryManagerOpen(false)}
        categories={categories}
        onCategoriesChanged={() => {
          loadCategories();
          loadNotes();
        }}
      />

      {/* Notifications Drawer */}
      <NotificationRemindersDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notes={notes}
        onSelectNote={(id) => setSelectedNoteId(id)}
      />

      {/* Mobile Device Microphone Permission Prompt */}
      <MobileMicPermissionPrompt />
    </main>
  );
}
