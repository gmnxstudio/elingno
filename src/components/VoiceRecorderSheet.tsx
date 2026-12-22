"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  Mic,
  Square,
  Pause,
  Play,
  Type,
  X,
  Check,
  AlertCircle,
  Loader2,
  Calendar,
  Sparkles,
  WifiOff,
  ShieldCheck,
  FileText,
  BellRing,
  Tag,
} from "lucide-react";
import {
  FactoryAudioRecorder,
  checkMicrophonePermission,
  formatMicrophoneError,
  getAudioFileExtension,
  requestMicrophonePermission,
  type MicPermissionState,
} from "@/lib/audioRecorder";
import { enqueueAudio } from "@/lib/offlineQueue";
import { WaveformVisualizer } from "./WaveformVisualizer";
import { DynamicIcon } from "./DynamicIcon";
import { SwipeableBottomSheet } from "./SwipeableBottomSheet";
import { getContrastTextClass } from "@/lib/colorContrast";
import type { Category } from "@/db/schema";

interface VoiceRecorderSheetProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  onNoteCreated: () => void;
  initialRecording?: boolean;
}

function toLocalDateTimeInputValue(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function VoiceRecorderSheet({
  isOpen,
  onClose,
  categories,
  onNoteCreated,
  initialRecording = false,
}: VoiceRecorderSheetProps) {
  const [mode, setMode] = useState<"voice" | "manual">("voice");
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [durationMs, setDurationMs] = useState(0);
  const [waveformData, setWaveformData] = useState<Uint8Array | null>(null);

  // Pipeline states
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isOfflineSaved, setIsOfflineSaved] = useState(false);
  const [micPermission, setMicPermission] = useState<MicPermissionState>("unknown");
  const [isRequestingMic, setIsRequestingMic] = useState(false);

  // Review & Create state
  const [reviewReady, setReviewReady] = useState(false);
  const [noteType, setNoteType] = useState<"note" | "task">("task");
  const [userPickedTypeBeforeAudio, setUserPickedTypeBeforeAudio] = useState(false);
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [formattedContent, setFormattedContent] = useState("");
  const [rawTranscript, setRawTranscript] = useState("");
  const [priority, setPriority] = useState<"normal" | "high">("normal");
  const [dueDateStr, setDueDateStr] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  const recorderRef = useRef<FactoryAudioRecorder | null>(null);

  useEffect(() => {
    if (categories.length > 0 && !categoryId) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  // Check microphone permission when sheet opens & handle auto-start safely on mobile
  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    checkMicrophonePermission().then((state) => {
      if (!active) return;
      setMicPermission(state);

      if (initialRecording && !isRecording && !reviewReady) {
        if (state === "granted") {
          startRecording();
        }
      }
    });

    return () => {
      active = false;
    };
  }, [isOpen, initialRecording]);

  // Cleanup on close
  useEffect(() => {
    if (!isOpen) {
      resetState();
    }
  }, [isOpen]);

  const resetState = () => {
    if (recorderRef.current && isRecording) {
      recorderRef.current.stop().catch(() => {});
    }
    recorderRef.current = null;
    setMode("voice");
    setIsRecording(false);
    setIsPaused(false);
    setDurationMs(0);
    setWaveformData(null);
    setIsProcessing(false);
    setErrorMsg(null);
    setIsOfflineSaved(false);
    setReviewReady(false);
    setNoteType("task");
    setUserPickedTypeBeforeAudio(false);
    setTitle("");
    setFormattedContent("");
    setRawTranscript("");
    setPriority("normal");
    setDueDateStr("");
    setIsSaving(false);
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
    setDueDateStr(toLocalDateTimeInputValue(target.getTime()));
  };

  const handleRequestMicAccess = async () => {
    setIsRequestingMic(true);
    setErrorMsg(null);
    const res = await requestMicrophonePermission();
    setIsRequestingMic(false);
    setMicPermission(res.state);
    if (!res.granted && res.errorMessage) {
      setErrorMsg(res.errorMessage);
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setIsOfflineSaved(false);
    try {
      const recorder = new FactoryAudioRecorder();
      recorderRef.current = recorder;

      recorder.onTimeUpdate = (ms) => {
        setDurationMs(ms);
      };

      recorder.onWaveformData = (data) => {
        setWaveformData(data);
      };

      await recorder.start();
      setMicPermission("granted");
      setIsRecording(true);
      setIsPaused(false);
    } catch (err: unknown) {
      console.error("Mic access error:", err);
      const formatted = formatMicrophoneError(err);
      setMicPermission(formatted.state);
      setErrorMsg(formatted.message);
      setIsRecording(false);
    }
  };

  const togglePause = () => {
    if (!recorderRef.current) return;
    if (isPaused) {
      recorderRef.current.resume();
      setIsPaused(false);
    } else {
      recorderRef.current.pause();
      setIsPaused(true);
    }
  };

  const stopAndProcess = async () => {
    if (!recorderRef.current) return;

    try {
      setIsProcessing(true);

      const { blob, durationMs: finalDuration, mimeType } =
        await recorderRef.current.stop();
      setIsRecording(false);
      setIsPaused(false);

      if (!blob || blob.size < 100) {
        setIsProcessing(false);
        setErrorMsg("Rekaman terlalu singkat. Silakan bicara minimal 1 detik.");
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueAudio(blob, finalDuration);
        setIsOfflineSaved(true);
        setIsProcessing(false);
        return;
      }

      const ext = getAudioFileExtension(mimeType || blob.type);
      const formData = new FormData();
      formData.append("audio", blob, `factory-voice.${ext}`);
      formData.append("currentDateISO", new Date().toISOString());
      formData.append("timezoneOffset", "+07:00");

      const processRes = await fetch("/api/process-voice", {
        method: "POST",
        body: formData,
      });

      if (!processRes.ok) {
        const errPayload = await processRes.json().catch(() => null);
        throw new Error(
          errPayload?.error || "Gagal memproses suara dengan Gemini AI. Coba lagi."
        );
      }

      const structured = await processRes.json();

      setRawTranscript(structured.rawTranscript || "");
      setTitle(structured.title || "Catatan Lapangan");
      setCategoryId(structured.categoryId || categories[0]?.id || "");
      setFormattedContent(structured.formattedContent || structured.rawTranscript || "");
      setPriority(structured.priority === "high" ? "high" : "normal");

      let detectedDueStr = "";
      if (structured.dueDateISO) {
        const d = new Date(structured.dueDateISO);
        if (!Number.isNaN(d.getTime())) {
          detectedDueStr = toLocalDateTimeInputValue(d.getTime());
          setDueDateStr(detectedDueStr);
        }
      }

      // Auto-select noteType from Gemini detection unless the user explicitly picked one beforehand
      if (!userPickedTypeBeforeAudio) {
        if (detectedDueStr) {
          setNoteType("task");
        } else {
          setNoteType(structured.noteType === "note" ? "note" : "task");
        }
      }

      setIsProcessing(false);
      setReviewReady(true);
    } catch (err: unknown) {
      console.error("Pipeline error:", err);
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan sistem";
      setErrorMsg(msg);
      setIsProcessing(false);
    }
  };

  const handleSaveNote = async () => {
    if (!title.trim() || !formattedContent.trim()) {
      setErrorMsg("Judul dan isi catatan wajib diisi.");
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      let dueDateMs: number | null = null;
      if (noteType === "task" && dueDateStr) {
        const d = new Date(dueDateStr);
        if (!Number.isNaN(d.getTime())) {
          dueDateMs = d.getTime();
        }
      }

      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          categoryId: categoryId || null,
          noteType,
          formattedContent: formattedContent.trim(),
          rawTranscript: rawTranscript || null,
          status: "open",
          priority: noteType === "task" ? priority : "normal",
          progress: 0,
          dueDate: noteType === "task" ? dueDateMs : null,
        }),
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => null);
        throw new Error(errPayload?.error || "Gagal menyimpan catatan.");
      }

      onNoteCreated();
      onClose();
    } catch (err: unknown) {
      console.error("Save note error:", err);
      const msg = err instanceof Error ? err.message : "Gagal menyimpan";
      setErrorMsg(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const formatTimer = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const renderNoteTypeSelector = (isBeforeAudio = false) => (
    <div className="w-full space-y-1.5 text-left">
      <label className="block text-[11px] font-extrabold text-charcoal/70 uppercase tracking-wider">
        Pilih Jenis Simpanan
      </label>
      <div className="grid grid-cols-2 gap-2">
        {/* Option 1: Plain Note ("Catatan") */}
        <button
          type="button"
          onClick={() => {
            setNoteType("note");
            if (isBeforeAudio) setUserPickedTypeBeforeAudio(true);
          }}
          className={`p-3 rounded-2xl border text-left transition-all active:scale-[0.98] flex flex-col gap-1 ${
            noteType === "note"
              ? "bg-charcoal text-white border-charcoal shadow-sm"
              : "bg-white text-charcoal border-stone-border hover:border-charcoal/40"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                noteType === "note"
                  ? "bg-lime text-charcoal"
                  : "bg-stone-surface text-charcoal"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
            </span>
            {noteType === "note" && (
              <Check className="w-3.5 h-3.5 text-lime stroke-[3]" />
            )}
          </div>
          <span className="text-xs font-extrabold leading-tight mt-0.5">
            Catatan Biasa
          </span>
          <span
            className={`text-[10.5px] leading-snug ${
              noteType === "note" ? "text-white/75" : "text-charcoal/55"
            }`}
          >
            Judul & isi saja tanpa tenggat
          </span>
        </button>

        {/* Option 2: Actionable Task / Reminder */}
        <button
          type="button"
          onClick={() => {
            setNoteType("task");
            if (isBeforeAudio) setUserPickedTypeBeforeAudio(true);
          }}
          className={`p-3 rounded-2xl border text-left transition-all active:scale-[0.98] flex flex-col gap-1 ${
            noteType === "task"
              ? "bg-olive text-white border-olive shadow-sm"
              : "bg-white text-charcoal border-stone-border hover:border-charcoal/40"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                noteType === "task"
                  ? "bg-lime text-charcoal"
                  : "bg-stone-surface text-olive"
              }`}
            >
              <BellRing className="w-3.5 h-3.5" />
            </span>
            {noteType === "task" && (
              <Check className="w-3.5 h-3.5 text-lime stroke-[3]" />
            )}
          </div>
          <span className="text-xs font-extrabold leading-tight mt-0.5">
            Task / Reminder
          </span>
          <span
            className={`text-[10.5px] leading-snug ${
              noteType === "task" ? "text-white/75" : "text-charcoal/55"
            }`}
          >
            Dengan tenggat & pengingat
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <SwipeableBottomSheet
      isOpen={isOpen}
      onClose={onClose}
      bodyClassName="p-6 safe-pb-sheet flex flex-col"
      header={
        <div className="px-6 py-2 flex items-center justify-between border-b border-stone-border/40">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-lime border border-charcoal/20" />
            <h3 className="text-lg font-bold text-charcoal tracking-tight">
              {reviewReady
                ? mode === "voice"
                  ? "Tinjau Hasil Suara"
                  : "Tulis Baru"
                : "Buat Catatan / Task"}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {!isRecording && !isProcessing && (
              <div className="flex items-center bg-stone-surface p-1 rounded-full text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setMode("voice");
                    if (!rawTranscript) {
                      setReviewReady(false);
                    }
                  }}
                  className={`px-3 py-1 rounded-full transition-all flex items-center gap-1 ${
                    mode === "voice" && !reviewReady
                      ? "bg-charcoal text-white shadow-sm"
                      : "text-charcoal/70 hover:text-charcoal"
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  Suara
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("manual");
                    setReviewReady(true);
                  }}
                  className={`px-3 py-1 rounded-full transition-all flex items-center gap-1 ${
                    mode === "manual" && reviewReady
                      ? "bg-charcoal text-white shadow-sm"
                      : "text-charcoal/70 hover:text-charcoal"
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  Ketik
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-stone-surface flex items-center justify-center text-charcoal/70 hover:text-charcoal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      }
    >
      {errorMsg && (
        <div className="mb-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600 mt-0.5" />
          <span className="leading-snug">{errorMsg}</span>
        </div>
      )}

      {isOfflineSaved && (
        <div className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3">
          <WifiOff className="w-5 h-5 flex-shrink-0 text-amber-700 mt-0.5" />
          <div>
            <p className="font-bold">Koneksi Internet Terputus</p>
            <p className="text-xs text-amber-800 mt-0.5">
              Catatan suara Anda telah diamankan di antrean offline lokal dan otomatis diproses saat sinyal kembali normal.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-3 px-4 py-1.5 bg-amber-800 text-white rounded-full text-xs font-bold"
            >
              Tutup Antrean
            </button>
          </div>
        </div>
      )}

      {/* RECORDING / AI STATE */}
      {!reviewReady && !isOfflineSaved && (
        <div className="flex-1 flex flex-col items-center justify-center py-3 text-center space-y-5">
          {isProcessing ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-4">
              <div className="relative">
                <div className="w-20 h-20 rounded-full bg-lime/40 animate-ping absolute inset-0" />
                <div className="w-20 h-20 rounded-full bg-charcoal flex items-center justify-center text-lime shadow-tactile relative">
                  <Sparkles className="w-8 h-8 animate-pulse" />
                </div>
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-base text-charcoal">
                  Menganalisis Suara & Menata Teks...
                </h4>
                <p className="text-xs text-charcoal/60">
                  Setelah selesai, Anda dapat memilih menyimpannya sebagai Catatan Biasa atau Task / Reminder
                </p>
              </div>
            </div>
          ) : isRecording ? (
            <div className="w-full flex flex-col items-center space-y-6">
              <div className="space-y-1">
                <div className="text-4xl font-extrabold text-charcoal tabular-nums tracking-tight">
                  {formatTimer(durationMs)}
                </div>
                <p className="text-xs font-semibold text-charcoal/60 flex items-center justify-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                  {isPaused ? "Rekaman Dijeda" : "Merekam Suara Lapangan"}
                </p>
              </div>

              <WaveformVisualizer
                dataArray={waveformData}
                isRecording={isRecording}
                isPaused={isPaused}
              />

              <p className="text-xs text-charcoal/60 max-w-xs leading-relaxed px-2">
                Sebutkan catatan atau instruksi tugas. Contoh: <em>&quot;Extruder 2 suhu 210C, 1200 sak, cek besok jam 9 pagi.&quot;</em>
              </p>

              <div className="flex items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={togglePause}
                  className="w-14 h-14 rounded-full bg-stone-surface text-charcoal flex items-center justify-center hover:bg-stone-border active:scale-95 transition-all shadow-sm"
                  title={isPaused ? "Lanjutkan" : "Jeda"}
                >
                  {isPaused ? (
                    <Play className="w-5 h-5 ml-0.5" />
                  ) : (
                    <Pause className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={stopAndProcess}
                  className="w-20 h-20 rounded-full bg-charcoal text-lime flex items-center justify-center hover:bg-charcoal/90 active:scale-95 transition-all shadow-tactile"
                  title="Selesai & Konversi ke Teks"
                >
                  <Square className="w-7 h-7 fill-lime" />
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center space-y-5 py-2">
              {/* Pre-select Catatan vs Task/Reminder even before speaking */}
              {renderNoteTypeSelector(true)}

              {micPermission === "granted" ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-lime/40 border border-olive/20 text-[11px] font-bold text-olive">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Mikrofon Perangkat Siap Digunakan
                </span>
              ) : micPermission === "denied" ? (
                <button
                  type="button"
                  onClick={handleRequestMicAccess}
                  disabled={isRequestingMic}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-xs font-bold shadow-sm hover:bg-red-700 active:scale-95 transition-all"
                >
                  {isRequestingMic ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  Izin Mikrofon Diblokir — Ketuk Coba Lagi
                </button>
              ) : null}

              <div className="space-y-1">
                <h4 className="text-lg font-extrabold text-charcoal">
                  {noteType === "note"
                    ? "Rekam Catatan Biasa"
                    : "Rekam Task / Pengingat"}
                </h4>
                <p className="text-xs text-charcoal/60 max-w-xs">
                  Tekan mikrofon untuk mulai bicara. Anda tetap bisa mengganti jenis catatan setelah teks muncul.
                </p>
              </div>

              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={startRecording}
                className="w-22 h-22 p-6 rounded-full bg-charcoal text-lime flex items-center justify-center shadow-tactile relative group"
              >
                <div className="absolute inset-0 rounded-full bg-lime/20 animate-pulse group-hover:scale-110 transition-transform" />
                <Mic className="w-9 h-9 relative z-10" />
              </motion.button>
            </div>
          )}
        </div>
      )}

      {/* INSTANT REVIEW (AFTER AUDIO -> TEXT) & MANUAL FORM */}
      {reviewReady && (
        <div className="space-y-4">
          {/* 1. Prominent Note Type Choice: Catatan vs Task/Reminder */}
          {renderNoteTypeSelector(false)}

          {/* 2. Title */}
          <div>
            <label className="block text-xs font-bold text-charcoal/80 mb-1">
              {noteType === "note" ? "Judul Catatan" : "Judul Task / Pengingat"}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                noteType === "note"
                  ? "Contoh: Data Campuran Bahan Peletan Shift 1"
                  : "Contoh: Ganti Bearing Extruder 02"
              }
              className="w-full px-4 py-3 rounded-2xl bg-white border border-stone-border text-charcoal font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-charcoal/30 shadow-sm"
            />
          </div>

          {/* 3. Formatted Content */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-charcoal/80">
                {noteType === "note" ? "Isi Catatan" : "Isi / Rincian Task"}
              </label>
              {rawTranscript && (
                <span className="text-[11px] text-olive font-semibold">
                  ✓ Hasil konversi suara AI
                </span>
              )}
            </div>
            <textarea
              rows={5}
              value={formattedContent}
              onChange={(e) => setFormattedContent(e.target.value)}
              placeholder={
                noteType === "note"
                  ? "Tulis isi catatan yang ingin disimpan..."
                  : "• Rincian pekerjaan lapangan\n• Parameter teknis / langkah tindak lanjut"
              }
              className="w-full p-4 rounded-2xl bg-white border border-stone-border text-charcoal text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-charcoal/30 shadow-sm font-sans"
            />
          </div>

          {/* 4. Division Selector (Vertical 2-Column Grid) */}
          <div>
            <label className="block text-xs font-bold text-charcoal/80 mb-1.5">
              Divisi Operasional
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {categories.map((cat) => {
                const isSelected = categoryId === cat.id;
                const iconTextClass = getContrastTextClass(cat.colorHex);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`px-2.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-2 min-w-0 transition-all active:scale-[0.98] ${
                      isSelected
                        ? "bg-charcoal text-white shadow-sm"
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

              <button
                type="button"
                onClick={() => setCategoryId("")}
                className={`px-2.5 py-2 rounded-2xl text-xs font-bold flex items-center gap-2 min-w-0 transition-all active:scale-[0.98] ${
                  categoryId === ""
                    ? "bg-charcoal text-white shadow-sm"
                    : "bg-white text-charcoal/75 border border-stone-border/80 hover:border-charcoal/40"
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-stone-surface text-charcoal flex items-center justify-center flex-shrink-0">
                  <Tag className="w-3 h-3" />
                </span>
                <span className="truncate text-[11.5px] text-left flex-1">
                  Umum
                </span>
                {categoryId === "" && (
                  <Check className="w-3.5 h-3.5 text-lime flex-shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* 5. Task-Only Section: Tenggat Waktu & Prioritas (Hidden when "Catatan Biasa") */}
          {noteType === "task" && (
            <div className="p-3.5 rounded-2xl bg-white border border-stone-border/80 space-y-3 shadow-sm">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-charcoal/85 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-olive" />
                    <span>Tenggat Waktu & Pengingat</span>
                  </label>
                  {dueDateStr && (
                    <button
                      type="button"
                      onClick={() => setDueDateStr("")}
                      className="text-[11px] font-bold text-red-600 hover:text-red-700"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <input
                  type="datetime-local"
                  value={dueDateStr}
                  onChange={(e) => setDueDateStr(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-stone-light border border-stone-border text-charcoal text-xs font-bold focus:outline-none focus:ring-2 focus:ring-charcoal/25"
                />

                <div className="flex flex-wrap items-center gap-1.5">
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

              <div>
                <label className="block text-xs font-bold text-charcoal/85 mb-1">
                  Prioritas Task
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-stone-surface p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setPriority("normal")}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      priority === "normal"
                        ? "bg-white text-charcoal shadow-sm"
                        : "text-charcoal/60"
                    }`}
                  >
                    Biasa
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriority("high")}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      priority === "high"
                        ? "bg-red-600 text-white shadow-sm"
                        : "text-charcoal/60"
                    }`}
                  >
                    Penting / Urgent
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Save Button */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleSaveNote}
              disabled={isSaving}
              className="w-full py-3.5 rounded-2xl bg-charcoal text-lime font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-charcoal/90 active:scale-[0.98] transition-all shadow-tactile"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-lime" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>
                    {noteType === "note"
                      ? "Simpan Catatan"
                      : "Simpan Task / Reminder"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </SwipeableBottomSheet>
  );
}
