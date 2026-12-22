"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Calendar,
  Clock,
  Send,
  Mic,
  Trash2,
  FileText,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Sparkles,
  Pencil,
  Check,
  Loader2,
  Tag,
  BellRing,
} from "lucide-react";
import { DynamicIcon } from "./DynamicIcon";
import { SwipeableBottomSheet } from "./SwipeableBottomSheet";
import { getContrastTextClass } from "@/lib/colorContrast";
import {
  FactoryAudioRecorder,
  formatMicrophoneError,
  getAudioFileExtension,
} from "@/lib/audioRecorder";
import { enqueueAudio } from "@/lib/offlineQueue";
import type { Category, Note, NoteUpdate } from "@/db/schema";

interface NoteDetailDrawerProps {
  noteId: string | null;
  categories: Category[];
  initialEditMode?: boolean;
  onClose: () => void;
  onUpdated: () => void;
  onEditSaved?: (noteTitle: string) => void;
  onNoteDeleted?: (noteTitle: string) => void;
}

interface NoteWithDetails extends Note {
  categoryName?: string | null;
  categoryColor?: string | null;
  categoryIcon?: string | null;
  updates?: NoteUpdate[];
}

function toLocalDateTimeInputValue(ms: number | null | undefined): string {
  if (!ms) return "";
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function NoteDetailDrawer({
  noteId,
  categories,
  initialEditMode = false,
  onClose,
  onUpdated,
  onEditSaved,
  onNoteDeleted,
}: NoteDetailDrawerProps) {
  const [note, setNote] = useState<NoteWithDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingNote, setIsDeletingNote] = useState(false);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editNoteType, setEditNoteType] = useState<"note" | "task">("task");
  const [editTitle, setEditTitle] = useState("");
  const [editCategoryId, setEditCategoryId] = useState<string>("");
  const [editContent, setEditContent] = useState("");
  const [editDueDateStr, setEditDueDateStr] = useState("");
  const [editPriority, setEditPriority] = useState<"normal" | "high">("normal");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editErrorMsg, setEditErrorMsg] = useState<string | null>(null);
  const [justSavedBanner, setJustSavedBanner] = useState(false);

  // Follow-up update state
  const [newUpdateText, setNewUpdateText] = useState("");
  const [isSubmittingUpdate, setIsSubmittingUpdate] = useState(false);
  const [isVoiceUpdateActive, setIsVoiceUpdateActive] = useState(false);
  const [voiceRecorder, setVoiceRecorder] = useState<FactoryAudioRecorder | null>(null);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [voiceErrorMsg, setVoiceErrorMsg] = useState<string | null>(null);

  const populateEditFields = (target: NoteWithDetails) => {
    setEditNoteType(target.noteType === "note" ? "note" : "task");
    setEditTitle(target.title || "");
    setEditCategoryId(target.categoryId || "");
    setEditContent(target.formattedContent || "");
    setEditDueDateStr(toLocalDateTimeInputValue(target.dueDate));
    setEditPriority(target.priority === "high" ? "high" : "normal");
    setEditErrorMsg(null);
  };

  useEffect(() => {
    setVoiceErrorMsg(null);
    setEditErrorMsg(null);
    setJustSavedBanner(false);
    setShowDeleteConfirm(false);
    if (noteId) {
      fetchNoteDetails(noteId, initialEditMode);
    } else {
      setNote(null);
      setIsEditing(false);
    }
  }, [noteId, initialEditMode]);

  const fetchNoteDetails = async (id: string, startInEdit = false) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/notes/${id}`);
      if (res.ok) {
        const data = await res.json();
        setNote(data.note);
        populateEditFields(data.note);
        setIsEditing(startInEdit);
      }
    } catch (err) {
      console.error("Error fetching note:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleEnterEditMode = () => {
    if (!note) return;
    populateEditFields(note);
    setJustSavedBanner(false);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    if (note) {
      populateEditFields(note);
    }
    setEditErrorMsg(null);
    setIsEditing(false);
  };

  const applyQuickDuePreset = (preset: "plus2h" | "tomorrow8" | "dayAfter8") => {
    const now = new Date();
    let target: Date;
    if (preset === "plus2h") {
      target = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    } else if (preset === "tomorrow8") {
      target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 8, 0, 0);
    } else {
      target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 8, 0, 0);
    }
    setEditDueDateStr(toLocalDateTimeInputValue(target.getTime()));
  };

  const handleSaveEdit = async () => {
    if (!note) return;

    const trimmedTitle = editTitle.trim();
    const trimmedContent = editContent.trim();

    if (!trimmedTitle) {
      setEditErrorMsg("Judul catatan tidak boleh kosong.");
      return;
    }
    if (!trimmedContent) {
      setEditErrorMsg("Isi rincian catatan tidak boleh kosong.");
      return;
    }

    let dueMs: number | null = null;
    if (editNoteType === "task" && editDueDateStr.trim()) {
      const parsed = new Date(editDueDateStr).getTime();
      if (Number.isNaN(parsed)) {
        setEditErrorMsg("Format tenggat waktu tidak valid.");
        return;
      }
      dueMs = parsed;
    }

    setIsSavingEdit(true);
    setEditErrorMsg(null);

    try {
      const nextCategoryId = editCategoryId.trim() ? editCategoryId.trim() : null;
      const nextPriority = editNoteType === "task" ? editPriority : "normal";
      const res = await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteType: editNoteType,
          title: trimmedTitle,
          categoryId: nextCategoryId,
          formattedContent: trimmedContent,
          dueDate: editNoteType === "task" ? dueMs : null,
          priority: nextPriority,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setEditErrorMsg(errData?.error || "Gagal menyimpan perubahan catatan.");
        return;
      }

      const matchedCat = categories.find((c) => c.id === nextCategoryId) || null;
      const updatedNote: NoteWithDetails = {
        ...note,
        noteType: editNoteType,
        title: trimmedTitle,
        categoryId: nextCategoryId,
        categoryName: matchedCat ? matchedCat.name : null,
        categoryColor: matchedCat ? matchedCat.colorHex : null,
        categoryIcon: matchedCat ? matchedCat.icon : null,
        formattedContent: trimmedContent,
        dueDate: editNoteType === "task" ? dueMs : null,
        priority: nextPriority,
        status: editNoteType === "note" ? "open" : note.status,
        progress: editNoteType === "note" ? 0 : note.progress,
        updatedAt: Date.now(),
      };

      setNote(updatedNote);
      setIsEditing(false);
      setJustSavedBanner(true);
      setTimeout(() => setJustSavedBanner(false), 3000);
      onEditSaved?.(trimmedTitle);
      onUpdated();
    } catch (err) {
      console.error("Failed to save note edit:", err);
      setEditErrorMsg("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const updateStatus = async (newStatus: "open" | "in_progress" | "done") => {
    if (!note) return;
    const newProgress = newStatus === "done" ? 100 : note.progress === 100 ? 0 : note.progress;
    setNote({ ...note, status: newStatus, progress: newProgress });

    try {
      await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus, progress: newProgress }),
      });
      onUpdated();
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const updateProgress = async (newProgress: number) => {
    if (!note) return;
    const newStatus = newProgress === 100 ? "done" : newProgress > 0 ? "in_progress" : "open";
    setNote({ ...note, progress: newProgress, status: newStatus });

    try {
      await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progress: newProgress, status: newStatus }),
      });
      onUpdated();
    } catch (err) {
      console.error("Failed to update progress:", err);
    }
  };

  const handleAddUpdate = async (content: string, sourceType: "voice" | "manual" = "manual") => {
    if (!note || !content.trim()) return;
    setIsSubmittingUpdate(true);

    try {
      const res = await fetch(`/api/notes/${note.id}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: content.trim(), sourceType }),
      });

      if (res.ok) {
        const data = await res.json();
        setNote((prev) =>
          prev
            ? {
                ...prev,
                updates: [...(prev.updates || []), data.update],
              }
            : null
        );
        setNewUpdateText("");
        onUpdated();
      }
    } catch (err) {
      console.error("Failed to append update:", err);
    } finally {
      setIsSubmittingUpdate(false);
    }
  };

  const handleStartVoiceUpdate = async () => {
    setVoiceErrorMsg(null);
    try {
      const recorder = new FactoryAudioRecorder();
      await recorder.start();
      setVoiceRecorder(recorder);
      setIsVoiceUpdateActive(true);
    } catch (err) {
      console.error("Voice update mic error:", err);
      const formatted = formatMicrophoneError(err);
      setVoiceErrorMsg(formatted.message);
      setIsVoiceUpdateActive(false);
    }
  };

  const handleStopVoiceUpdate = async () => {
    if (!voiceRecorder) return;
    try {
      setIsProcessingVoice(true);
      const { blob, durationMs, mimeType } = await voiceRecorder.stop();
      setIsVoiceUpdateActive(false);

      if (!blob || blob.size < 100) {
        setVoiceErrorMsg("Rekaman terlalu singkat. Silakan bicara minimal 1 detik.");
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine && note) {
        await enqueueAudio(blob, durationMs, note.id);
        setVoiceErrorMsg(
          "Perangkat sedang offline. Update suara disimpan di antrean lokal dan akan otomatis dikirim saat online."
        );
        return;
      }

      const ext = getAudioFileExtension(mimeType || blob.type);
      const formData = new FormData();
      formData.append("audio", blob, `followup.${ext}`);
      formData.append("currentDateISO", new Date().toISOString());
      formData.append("timezoneOffset", "+07:00");

      const res = await fetch("/api/process-voice", {
        method: "POST",
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        const updateContent = data.formattedContent || data.rawTranscript || "";
        if (updateContent) {
          await handleAddUpdate(updateContent, "voice");
        }
      } else {
        setVoiceErrorMsg("Gagal memproses rekaman suara dengan AI. Silakan coba lagi.");
      }
    } catch (err) {
      console.error("Voice update transcription error:", err);
      setVoiceErrorMsg("Gagal memproses rekaman suara. Periksa koneksi Anda.");
    } finally {
      setIsProcessingVoice(false);
      setVoiceRecorder(null);
    }
  };

  const handleDeleteNote = () => {
    if (!note) return;
    setShowDeleteConfirm(true);
  };

  const confirmDeleteNote = async () => {
    if (!note || isDeletingNote) return;
    const deletedTitle = note.title;
    setIsDeletingNote(true);
    try {
      const res = await fetch(`/api/notes/${note.id}`, { method: "DELETE" });
      if (res.ok) {
        setShowDeleteConfirm(false);
        onNoteDeleted?.(deletedTitle);
        onUpdated();
        onClose();
      }
    } catch (err) {
      console.error("Delete note error:", err);
    } finally {
      setIsDeletingNote(false);
    }
  };

  const formatDateTime = (ms: number | null) => {
    if (!ms) return null;
    const d = new Date(ms);
    return d.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <SwipeableBottomSheet
      isOpen={Boolean(noteId)}
      onClose={onClose}
      roundedClassName="rounded-t-[34px]"
      bodyClassName="p-6 space-y-5"
      header={
        <div className="px-6 py-2.5 flex items-center justify-between border-b border-stone-border/40 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {isEditing ? (
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-lime border border-charcoal/25" />
                <span className="text-sm font-extrabold text-charcoal tracking-tight">
                  Edit Catatan
                </span>
              </div>
            ) : (
              <>
                {note && (
                  <button
                    type="button"
                    onClick={handleEnterEditMode}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 border border-charcoal/10 truncate active:scale-95 transition-transform ${getContrastTextClass(
                      note.categoryColor
                    )}`}
                    style={{ backgroundColor: note.categoryColor || "#E4F65B" }}
                    title="Ketuk untuk ubah divisi kategori"
                  >
                    <DynamicIcon name={note.categoryIcon || "Tag"} size={10} />
                    <span className="truncate">{note.categoryName || "Umum"}</span>
                  </button>
                )}
                {note && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide flex items-center gap-1 flex-shrink-0 ${
                      note.noteType === "note"
                        ? "bg-stone-surface text-charcoal"
                        : "bg-olive/15 text-olive"
                    }`}
                  >
                    {note.noteType === "note" ? (
                      <>
                        <FileText className="w-2.5 h-2.5" />
                        <span>Catatan</span>
                      </>
                    ) : (
                      <>
                        <BellRing className="w-2.5 h-2.5" />
                        <span>Task</span>
                      </>
                    )}
                  </span>
                )}
                {note && note.noteType !== "note" && note.priority === "high" && (
                  <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wider flex-shrink-0">
                    Penting!
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {note && !isEditing && (
              <button
                type="button"
                onClick={handleEnterEditMode}
                className="h-8 px-3 rounded-full bg-charcoal text-lime text-xs font-extrabold flex items-center gap-1.5 hover:bg-charcoal/90 active:scale-95 transition-all shadow-2xs"
                title="Edit Catatan, Divisi, atau Tenggat Waktu"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            )}

            {note && (
              <button
                type="button"
                onClick={handleDeleteNote}
                className="w-8 h-8 rounded-full bg-stone-surface text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                title="Hapus Catatan"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-stone-surface text-charcoal/70 hover:text-charcoal flex items-center justify-center"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      }
      footer={
        note ? (
          isEditing ? (
            <div className="bg-white border-t border-stone-border/50 px-5 pt-3 safe-pb-bar flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSavingEdit}
                className="px-5 py-3 rounded-2xl bg-stone-surface text-charcoal font-bold text-xs hover:bg-stone-border/70 active:scale-[0.98] transition-all"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSavingEdit}
                className="flex-1 py-3 rounded-2xl bg-charcoal text-lime font-extrabold text-xs flex items-center justify-center gap-1.5 hover:bg-charcoal/90 active:scale-[0.98] transition-all shadow-tactile disabled:opacity-50"
              >
                {isSavingEdit ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>Simpan Perubahan</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="bg-white border-t border-stone-border/50">
              {voiceErrorMsg && (
                <div className="px-4 pt-3">
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                    <span className="leading-snug flex-1">{voiceErrorMsg}</span>
                    <button
                      type="button"
                      onClick={() => setVoiceErrorMsg(null)}
                      className="text-red-500 hover:text-red-800"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
              <div className="px-4 pt-3 safe-pb-bar flex items-center gap-2">
                {isVoiceUpdateActive ? (
                  <div className="flex-1 flex items-center justify-between bg-charcoal text-lime px-4 py-2.5 rounded-full">
                    <span className="text-xs font-bold flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                      Merekam follow-up suara...
                    </span>
                    <button
                      type="button"
                      onClick={handleStopVoiceUpdate}
                      className="px-3 py-1 bg-lime text-charcoal font-bold text-xs rounded-full"
                    >
                      Selesai
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      value={newUpdateText}
                      onChange={(e) => setNewUpdateText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleAddUpdate(newUpdateText, "manual");
                        }
                      }}
                      placeholder="Tulis update lapangan..."
                      className="flex-1 px-4 py-2.5 rounded-full bg-stone-surface/70 border border-transparent focus:border-stone-border focus:bg-white text-xs font-medium text-charcoal outline-none transition-all"
                    />

                    <button
                      type="button"
                      onClick={handleStartVoiceUpdate}
                      disabled={isProcessingVoice}
                      className="w-10 h-10 rounded-full bg-stone-surface text-charcoal flex items-center justify-center hover:bg-stone-border active:scale-95 transition-all flex-shrink-0"
                      title="Rekam update suara"
                    >
                      {isProcessingVoice ? (
                        <span className="w-4 h-4 rounded-full border-2 border-charcoal border-t-transparent animate-spin" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAddUpdate(newUpdateText, "manual")}
                      disabled={!newUpdateText.trim() || isSubmittingUpdate}
                      className="w-10 h-10 rounded-full bg-charcoal text-lime disabled:opacity-40 flex items-center justify-center hover:bg-charcoal/90 active:scale-95 transition-all flex-shrink-0 shadow-sm"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        ) : null
      }
    >
      {loading ? (
        <div className="py-12 flex justify-center items-center">
          <div className="w-8 h-8 rounded-full border-2 border-charcoal border-t-lime animate-spin" />
        </div>
      ) : note ? (
        <>
          {/* Themed Tactile Delete Confirmation Card */}
          {showDeleteConfirm && (
            <div className="p-4 rounded-[24px] bg-charcoal text-white border border-lime/35 shadow-tactileCard space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-2xl bg-lime text-charcoal flex items-center justify-center flex-shrink-0">
                  <Trash2 className="w-4 h-4 stroke-[2.5]" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-lime">
                    Konfirmasi Hapus Catatan
                  </p>
                  <p className="text-xs text-white/85 leading-relaxed">
                    Hapus <span className="font-bold text-white">&quot;{note.title}&quot;</span> secara permanen? Tindakan ini tidak dapat dibatalkan.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeletingNote}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteNote}
                  disabled={isDeletingNote}
                  className="px-4 py-2 rounded-xl bg-lime text-charcoal text-xs font-extrabold flex items-center gap-1.5 hover:bg-lime-dark active:scale-95 transition-all"
                >
                  {isDeletingNote ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menghapus...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Ya, Hapus</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {isEditing ? (
          /* ================= EDIT NOTE FORM ================= */
          <div className="space-y-4">
            {editErrorMsg && (
              <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                <span>{editErrorMsg}</span>
              </div>
            )}

            {/* 0. Edit Note Type: Catatan Biasa vs Task / Reminder */}
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-charcoal/80 uppercase tracking-wider">
                Jenis Simpanan
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditNoteType("note")}
                  className={`p-2.5 rounded-2xl border text-left transition-all flex items-center gap-2 ${
                    editNoteType === "note"
                      ? "bg-charcoal text-white border-charcoal shadow-sm"
                      : "bg-white text-charcoal border-stone-border/80"
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                      editNoteType === "note"
                        ? "bg-lime text-charcoal"
                        : "bg-stone-surface text-charcoal"
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight">Catatan</div>
                    <div
                      className={`text-[10px] truncate ${
                        editNoteType === "note" ? "text-white/70" : "text-charcoal/55"
                      }`}
                    >
                      Tanpa tenggat
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setEditNoteType("task")}
                  className={`p-2.5 rounded-2xl border text-left transition-all flex items-center gap-2 ${
                    editNoteType === "task"
                      ? "bg-olive text-white border-olive shadow-sm"
                      : "bg-white text-charcoal border-stone-border/80"
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                      editNoteType === "task"
                        ? "bg-lime text-charcoal"
                        : "bg-stone-surface text-olive"
                    }`}
                  >
                    <BellRing className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight">
                      Task / Reminder
                    </div>
                    <div
                      className={`text-[10px] truncate ${
                        editNoteType === "task" ? "text-white/70" : "text-charcoal/55"
                      }`}
                    >
                      Dengan tenggat
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* 1. Edit Title */}
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-charcoal/80 uppercase tracking-wider">
                {editNoteType === "note" ? "Judul Catatan" : "Judul Task / Pengingat"}
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Judul catatan..."
                className="w-full px-4 py-3 rounded-2xl bg-white border border-stone-border text-charcoal font-bold text-sm focus:outline-none focus:ring-2 focus:ring-charcoal/25 shadow-sm"
              />
            </div>

            {/* 2. Edit Content */}
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-charcoal/80 uppercase tracking-wider">
                {editNoteType === "note" ? "Isi Catatan" : "Isi & Rincian Task"}
              </label>
              <textarea
                rows={6}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                placeholder="• Rincian catatan..."
                className="w-full p-4 rounded-2xl bg-white border border-stone-border text-charcoal text-sm leading-relaxed font-medium focus:outline-none focus:ring-2 focus:ring-charcoal/25 shadow-sm"
              />
            </div>

            {/* 3. Edit Division / Category (Vertical 2-Column Grid) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-charcoal/80 uppercase tracking-wider">
                Divisi Kategori
              </label>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((cat) => {
                  const isSelected = editCategoryId === cat.id;
                  const iconTextClass = getContrastTextClass(cat.colorHex);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setEditCategoryId(cat.id)}
                      className={`px-2.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 min-w-0 transition-all active:scale-[0.98] ${
                        isSelected
                          ? "bg-charcoal text-white shadow-sm ring-2 ring-charcoal/20"
                          : "bg-white text-charcoal border border-stone-border/80 hover:border-charcoal/40"
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 border border-black/10 ${iconTextClass}`}
                        style={{ backgroundColor: cat.colorHex }}
                      >
                        <DynamicIcon name={cat.icon} size={11} />
                      </span>
                      <span className="truncate text-[11.5px] text-left flex-1">
                        {cat.name}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-lime flex-shrink-0" />
                      )}
                    </button>
                  );
                })}

                {/* Umum / Tanpa Divisi Option */}
                <button
                  type="button"
                  onClick={() => setEditCategoryId("")}
                  className={`px-2.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 min-w-0 transition-all active:scale-[0.98] ${
                    editCategoryId === ""
                      ? "bg-charcoal text-white shadow-sm ring-2 ring-charcoal/20"
                      : "bg-white text-charcoal/75 border border-stone-border/80 hover:border-charcoal/40"
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-stone-surface text-charcoal flex items-center justify-center flex-shrink-0">
                    <Tag className="w-3 h-3" />
                  </span>
                  <span className="truncate text-[11.5px] text-left flex-1">
                    Umum
                  </span>
                  {editCategoryId === "" && (
                    <Check className="w-3.5 h-3.5 text-lime flex-shrink-0" />
                  )}
                </button>
              </div>
            </div>

            {/* 4. Task-Only Fields: Due Date & Priority */}
            {editNoteType === "task" && (
              <>
                <div className="p-3.5 rounded-2xl bg-white border border-stone-border/80 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-extrabold text-charcoal/80 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-olive" />
                      <span>Tenggat Waktu (Pengingat)</span>
                    </label>
                    {editDueDateStr && (
                      <button
                        type="button"
                        onClick={() => setEditDueDateStr("")}
                        className="text-[11px] font-bold text-red-600 hover:text-red-700"
                      >
                        Hapus Tenggat
                      </button>
                    )}
                  </div>

                  <input
                    type="datetime-local"
                    value={editDueDateStr}
                    onChange={(e) => setEditDueDateStr(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-stone-light border border-stone-border text-charcoal text-xs font-bold focus:outline-none focus:ring-2 focus:ring-charcoal/25"
                  />

                  {/* Quick Reschedule Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => applyQuickDuePreset("plus2h")}
                      className="px-2.5 py-1 rounded-full bg-stone-surface/80 hover:bg-stone-surface text-charcoal text-[11px] font-bold transition-colors"
                    >
                      +2 Jam
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickDuePreset("tomorrow8")}
                      className="px-2.5 py-1 rounded-full bg-stone-surface/80 hover:bg-stone-surface text-charcoal text-[11px] font-bold transition-colors"
                    >
                      Besok 08:00
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickDuePreset("dayAfter8")}
                      className="px-2.5 py-1 rounded-full bg-stone-surface/80 hover:bg-stone-surface text-charcoal text-[11px] font-bold transition-colors"
                    >
                      Lusa 08:00
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-charcoal/80 uppercase tracking-wider">
                    Tingkat Prioritas
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-stone-surface p-1 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => setEditPriority("normal")}
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        editPriority === "normal"
                          ? "bg-white text-charcoal shadow-sm"
                          : "text-charcoal/65"
                      }`}
                    >
                      Biasa
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditPriority("high")}
                      className={`py-2 rounded-xl text-xs font-bold transition-all ${
                        editPriority === "high"
                          ? "bg-red-600 text-white shadow-sm"
                          : "text-charcoal/65"
                      }`}
                    >
                      Penting / Urgent
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          /* ================= VIEW NOTE DETAILS ================= */
          <>
            {justSavedBanner && (
              <div className="px-3.5 py-2 rounded-2xl bg-lime/55 border border-olive/20 text-olive text-xs font-extrabold flex items-center gap-2">
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Perubahan catatan berhasil disimpan</span>
              </div>
            )}

            {/* Title & Timestamps */}
            <div className="space-y-2">
              <h2 className="text-xl font-extrabold text-charcoal leading-snug tracking-tight">
                {note.title}
              </h2>

              <div className="flex flex-wrap items-center gap-2 text-xs text-charcoal/60">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Dibuat {formatDateTime(note.createdAt)}
                </span>

                {note.noteType !== "note" && (
                  <button
                    type="button"
                    onClick={handleEnterEditMode}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors active:scale-95 ${
                      note.dueDate
                        ? "bg-lime/50 text-charcoal border border-charcoal/15"
                        : "bg-stone-surface/75 text-charcoal/70 hover:bg-stone-surface"
                    }`}
                    title="Ketuk untuk mengubah tenggat waktu"
                  >
                    <Calendar className="w-3 h-3" />
                    <span>
                      {note.dueDate
                        ? `Tenggat: ${formatDateTime(note.dueDate)}`
                        : "+ Atur Tenggat Waktu"}
                    </span>
                    <Pencil className="w-2.5 h-2.5 opacity-65 ml-0.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Status Switcher & Progress Slider (Task Only) */}
            {note.noteType !== "note" && (
              <div className="p-4 rounded-2xl bg-white border border-stone-border/70 space-y-3.5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-charcoal/70 uppercase tracking-wide">
                    Status Pekerjaan
                  </span>
                  <span className="text-xs font-extrabold text-charcoal tabular-nums">
                    {note.progress}% Selesai
                  </span>
                </div>

                {/* Status Pills */}
                <div className="grid grid-cols-3 gap-1.5 bg-stone-surface p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => updateStatus("open")}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      note.status === "open"
                        ? "bg-white text-charcoal shadow-sm"
                        : "text-charcoal/60"
                    }`}
                  >
                    Belum Selesai
                  </button>
                  <button
                    type="button"
                    onClick={() => updateStatus("in_progress")}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      note.status === "in_progress"
                        ? "bg-lime text-charcoal shadow-sm"
                        : "text-charcoal/60"
                    }`}
                  >
                    Proses
                  </button>
                  <button
                    type="button"
                    onClick={() => updateStatus("done")}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      note.status === "done"
                        ? "bg-olive text-white shadow-sm"
                        : "text-charcoal/60"
                    }`}
                  >
                    Selesai
                  </button>
                </div>

                {/* Progress Range Slider */}
                <div className="space-y-1 pt-1">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={note.progress}
                    onChange={(e) => updateProgress(Number(e.target.value))}
                    className="w-full accent-charcoal cursor-pointer"
                  />
                  <div className="w-full bg-stone-surface h-2 rounded-full overflow-hidden">
                    <div
                      className="h-full progress-diagonal-stripes rounded-full"
                      style={{ width: `${note.progress}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Formatted Content Card */}
            <div className="p-4 rounded-2xl bg-white border border-stone-border/70 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-charcoal/70 uppercase tracking-wider">
                  {note.noteType === "note" ? "Isi Catatan" : "Instruksi & Log Lapangan"}
                </span>
                <button
                  type="button"
                  onClick={handleEnterEditMode}
                  className="text-[11px] font-extrabold text-olive hover:text-charcoal flex items-center gap-1 transition-colors"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Ubah Isi</span>
                </button>
              </div>
              <div className="text-sm text-charcoal/90 leading-relaxed whitespace-pre-line font-sans font-medium">
                {note.formattedContent}
              </div>
            </div>

            {/* Raw Transcript Accordion */}
            {note.rawTranscript && (
              <div className="border border-stone-border/60 rounded-2xl overflow-hidden bg-white/60">
                <button
                  type="button"
                  onClick={() => setShowRaw(!showRaw)}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-charcoal/70 hover:bg-stone-surface/30 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    Transkrip Suara Mentah (Verbatim)
                  </span>
                  {showRaw ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {showRaw && (
                  <div className="px-4 pb-3 pt-1 text-xs text-charcoal/80 font-mono bg-stone-light/50 border-t border-stone-border/30">
                    {note.rawTranscript}
                  </div>
                )}
              </div>
            )}

            {/* Chronological Follow-Up Updates Thread */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-charcoal uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-olive" />
                  Catatan Lanjutan (Thread Update)
                </h4>
                <span className="text-xs font-bold text-charcoal/50">
                  {note.updates?.length || 0} entri
                </span>
              </div>

              {note.updates && note.updates.length > 0 ? (
                <div className="space-y-2.5 relative before:absolute before:top-2 before:bottom-2 before:left-3 before:w-0.5 before:bg-stone-border/60">
                  {note.updates.map((up) => (
                    <div
                      key={up.id}
                      className="relative pl-7 pr-3 py-2.5 rounded-2xl bg-white border border-stone-border/60 text-xs shadow-sm"
                    >
                      <div className="absolute left-2 top-3.5 w-2.5 h-2.5 rounded-full bg-charcoal border-2 border-white ring-1 ring-stone-border" />
                      <div className="flex items-center justify-between text-[11px] text-charcoal/50 mb-1">
                        <span className="font-semibold text-charcoal/80">
                          {up.sourceType === "voice"
                            ? "🎤 Catatan Suara"
                            : "✍️ Ketikan Manual"}
                        </span>
                        <span className="tabular-nums">
                          {formatDateTime(up.createdAt)}
                        </span>
                      </div>
                      <p className="text-charcoal/90 leading-relaxed font-medium">
                        {up.content}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-white border border-dashed border-stone-border text-center text-xs text-charcoal/50">
                  Belum ada catatan tindak lanjut. Tambahkan pembaruan kondisi di bawah.
                </div>
              )}
            </div>
          </>
          )}
        </>
      ) : null}
    </SwipeableBottomSheet>
  );
}
