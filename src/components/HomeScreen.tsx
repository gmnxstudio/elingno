"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Bell,
  Settings,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Circle,
  Plus,
  Sparkles,
  Calendar,
  Search,
  LayoutGrid,
  Pencil,
  FileText,
  BellRing,
  X,
} from "lucide-react";
import { DynamicIcon } from "./DynamicIcon";
import { getContrastTextClass } from "@/lib/colorContrast";
import type { Category, Note } from "@/db/schema";

interface NoteItem extends Note {
  categoryName?: string | null;
  categoryColor?: string | null;
  categoryIcon?: string | null;
  updatesCount?: number;
}

interface HomeScreenProps {
  categories: Category[];
  notes: NoteItem[];
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  onOpenCategoriesManager: () => void;
  onOpenNotifications: () => void;
  onOpenCompletedPage: () => void;
  onSelectNote: (noteId: string) => void;
  onEditNote: (noteId: string) => void;
  onToggleNoteStatus: (note: NoteItem) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  hasTopBanner?: boolean;
}

export function HomeScreen({
  categories,
  notes,
  selectedCategoryId,
  onSelectCategory,
  onOpenCategoriesManager,
  onOpenNotifications,
  onOpenCompletedPage,
  onSelectNote,
  onEditNote,
  onToggleNoteStatus,
  searchQuery,
  onSearchChange,
  hasTopBanner = false,
}: HomeScreenProps) {
  const activeTasksRef = useRef<HTMLDivElement | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "task" | "note">("all");

  const trimmedSearch = searchQuery.trim();
  const isSearching = trimmedSearch.length > 0;

  // Instant search matches across ALL notes (active tasks, plain notes, and completed tasks)
  const searchResults = useMemo(() => {
    const q = trimmedSearch.toLowerCase();
    if (!q) return [];
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.formattedContent.toLowerCase().includes(q) ||
        (n.rawTranscript && n.rawTranscript.toLowerCase().includes(q)) ||
        (n.categoryName && n.categoryName.toLowerCase().includes(q))
    );
  }, [notes, trimmedSearch]);

  // All non-done items displayed on Beranda (both actionable tasks & plain notes)
  const unfinishedNotes = useMemo(
    () => notes.filter((n) => n.status !== "done"),
    [notes]
  );

  const completedNotesCount = useMemo(
    () => notes.filter((n) => n.status === "done").length,
    [notes]
  );

  // Per-division active counts across ALL non-done items (never resets to 0 when filtering)
  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const n of unfinishedNotes) {
      if (n.categoryId) {
        map[n.categoryId] = (map[n.categoryId] || 0) + 1;
      }
    }
    return map;
  }, [unfinishedNotes]);

  const divisionFilteredNotes = useMemo(() => {
    if (selectedCategoryId === "all") return unfinishedNotes;
    return unfinishedNotes.filter((n) => n.categoryId === selectedCategoryId);
  }, [unfinishedNotes, selectedCategoryId]);

  const divisionTasks = useMemo(
    () => divisionFilteredNotes.filter((n) => n.noteType !== "note"),
    [divisionFilteredNotes]
  );

  const divisionPlainNotes = useMemo(
    () => divisionFilteredNotes.filter((n) => n.noteType === "note"),
    [divisionFilteredNotes]
  );

  const filteredNotes = useMemo(() => {
    if (typeFilter === "task") return divisionTasks;
    if (typeFilter === "note") return divisionPlainNotes;
    return divisionFilteredNotes;
  }, [divisionFilteredNotes, divisionTasks, divisionPlainNotes, typeFilter]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  // Actionable task stats (excludes plain "Catatan" memos so task counters stay accurate)
  const totalActiveNotesCount = useMemo(
    () => unfinishedNotes.filter((n) => n.noteType !== "note").length,
    [unfinishedNotes]
  );
  const activeNotesCount = divisionTasks.length;
  const highPriorityNotes = divisionTasks.filter((n) => n.priority === "high");
  const carouselNotes =
    typeFilter === "note"
      ? []
      : highPriorityNotes.length > 0
      ? highPriorityNotes
      : divisionTasks.slice(0, 5);

  const scrollToActiveTasks = () => {
    activeTasksRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const formatShortTime = (ms: number) => {
    return new Date(ms).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="w-full pb-32 space-y-6">
      {/* Top Bar (respects iPhone 13 status bar & notch safe area) */}
      <header
        className={`px-5 ${
          hasTopBanner ? "pt-3" : "safe-pt-header"
        } flex items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Logo Badge */}
          <img
            src="/icons/icon-192x192.png"
            alt="Logo eling'no"
            width={40}
            height={40}
            className="w-10 h-10 rounded-xl object-contain shadow-sm flex-shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold text-charcoal tracking-tightDisplay leading-none truncate">
              eling&apos;no
            </h1>
            <p className="text-[10px] font-bold text-charcoal/50 uppercase tracking-wide mt-0.5 truncate">
              Catatan & Pengingat Pabrik
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {/* Category Gear (44x44px Apple HIG minimum touch target) */}
          <button
            onClick={onOpenCategoriesManager}
            className="w-11 h-11 rounded-full bg-stone-surface/80 hover:bg-stone-surface text-charcoal flex items-center justify-center transition-colors shadow-sm active:scale-95"
            title="Kelola Divisi"
            aria-label="Kelola Divisi Operasional"
          >
            <Settings className="w-4 h-4 text-charcoal/80" />
          </button>

          {/* Notification Bell (44x44px Apple HIG minimum touch target) */}
          <button
            onClick={onOpenNotifications}
            className="relative w-11 h-11 rounded-full bg-stone-surface/80 hover:bg-stone-surface text-charcoal flex items-center justify-center transition-colors shadow-sm active:scale-95"
            title="Pengingat & Notifikasi"
            aria-label="Pengingat & Notifikasi"
          >
            <Bell className="w-4 h-4 text-charcoal/80" />
            {totalActiveNotesCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-red-600 ring-2 ring-canvas" />
            )}
          </button>
        </div>
      </header>

      {/* Hero Heading & Search Bar */}
      <section className="px-5 space-y-3.5">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-charcoal tracking-tightDisplay leading-[1.15]">
          Kendalikan Tugas &<br />Catatan Hari Ini
        </h2>

        {/* Status Comparison Bento: Belum Selesai vs Sudah Selesai */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Active Card: Belum Selesai */}
          <button
            type="button"
            onClick={scrollToActiveTasks}
            className="p-3.5 rounded-2xl bg-charcoal text-white text-left shadow-sm active:scale-[0.98] transition-all flex flex-col justify-between gap-1.5 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/70">
                Belum Selesai
              </span>
              <span className="w-5 h-5 rounded-full bg-lime text-charcoal flex items-center justify-center">
                <Clock className="w-3 h-3" />
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black tabular-nums leading-none text-lime">
                {activeNotesCount}
              </span>
              <span className="text-[11px] font-bold text-white/75 truncate">
                {selectedCategory ? selectedCategory.name : "tugas aktif"}
              </span>
            </div>
          </button>

          {/* Link Card: Sudah Selesai -> Opens CompletedScreen */}
          <button
            type="button"
            onClick={onOpenCompletedPage}
            className="p-3.5 rounded-2xl bg-white border border-stone-border/80 hover:border-olive/40 text-charcoal text-left shadow-xs active:scale-[0.98] transition-all flex flex-col justify-between gap-1.5 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-charcoal/60">
                Sudah Selesai
              </span>
              <span className="w-5 h-5 rounded-full bg-stone-surface text-olive flex items-center justify-center group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black tabular-nums leading-none text-olive">
                {completedNotesCount}
              </span>
              <span className="text-[11px] font-bold text-charcoal/65">
                lihat arsip ➔
              </span>
            </div>
          </button>
        </div>

        {/* Search Input + Instant Dropdown Results right below Search Bar */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-charcoal/40 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari mesin, unit, sak, kg, nomor, atau divisi..."
              className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-white border border-stone-border text-xs font-medium text-charcoal placeholder:text-charcoal/45 outline-none focus:ring-2 focus:ring-charcoal/25 shadow-xs"
            />
            {isSearching && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-2 w-6 h-6 rounded-full bg-stone-surface hover:bg-stone-border text-charcoal/70 hover:text-charcoal flex items-center justify-center transition-colors active:scale-90"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Instant Search Suggestions / Results (Directly under Search Bar, above Pilih Divisi) */}
          {isSearching && (
            <div className="p-3 rounded-[26px] bg-white border-2 border-charcoal/15 shadow-tactileCard space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-charcoal/70 flex items-center gap-1.5">
                  <Search className="w-3 h-3 text-olive" />
                  <span>Hasil Pencarian ({searchResults.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  className="text-[11px] font-extrabold text-olive hover:text-charcoal transition-colors"
                >
                  Tutup Hasil
                </button>
              </div>

              {searchResults.length > 0 ? (
                <div className="space-y-2 max-h-[54vh] overflow-y-auto">
                  {searchResults.map((note) => {
                    const isPlainNote = note.noteType === "note";
                    const isDone = note.status === "done";
                    const badgeTextClass = getContrastTextClass(note.categoryColor);

                    return (
                      <div
                        key={note.id}
                        onClick={() => onSelectNote(note.id)}
                        className="p-3.5 rounded-[20px] bg-canvas/85 hover:bg-stone-light border border-stone-border/80 hover:border-charcoal/35 cursor-pointer transition-all active:scale-[0.99] flex items-start gap-3"
                      >
                        {isPlainNote ? (
                          <div className="mt-0.5 w-6 h-6 rounded-lg bg-stone-surface text-charcoal/80 flex items-center justify-center flex-shrink-0">
                            <FileText className="w-3.5 h-3.5" />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleNoteStatus(note);
                            }}
                            className="mt-0.5 flex-shrink-0 active:scale-90 transition-transform"
                            title={isDone ? "Buka kembali" : "Tandai selesai"}
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-5 h-5 text-olive fill-lime" />
                            ) : (
                              <Circle className="w-5 h-5 text-stone-border hover:text-olive" />
                            )}
                          </button>
                        )}

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border border-charcoal/10 ${badgeTextClass}`}
                              style={{
                                backgroundColor: note.categoryColor || "#E4F65B",
                              }}
                            >
                              {note.categoryName || "Umum"}
                            </span>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                isPlainNote
                                  ? "bg-stone-surface text-charcoal/75"
                                  : isDone
                                  ? "bg-olive text-lime"
                                  : "bg-olive/10 text-olive"
                              }`}
                            >
                              {isPlainNote ? "Catatan" : isDone ? "Selesai" : "Task"}
                            </span>

                            {!isPlainNote && !isDone && note.priority === "high" && (
                              <span className="px-1.5 py-0.2 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">
                                Urgent
                              </span>
                            )}

                            <span className="text-[10.5px] text-charcoal/45 tabular-nums ml-auto">
                              {formatShortTime(note.createdAt)}
                            </span>
                          </div>

                          <h4 className="text-xs sm:text-sm font-extrabold text-charcoal leading-snug line-clamp-1">
                            {note.title}
                          </h4>

                          <p className="text-[11.5px] text-charcoal/70 line-clamp-2 leading-relaxed">
                            {note.formattedContent.replace(/[•\n]/g, " ")}
                          </p>

                          <div className="flex items-center justify-between pt-0.5">
                            <span className="text-[10.5px] text-charcoal/50 font-semibold">
                              {!isPlainNote && note.dueDate
                                ? `Tenggat: ${new Date(note.dueDate).toLocaleDateString(
                                    "id-ID",
                                    {
                                      day: "numeric",
                                      month: "short",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    }
                                  )}`
                                : "Ketuk untuk buka detail"}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditNote(note.id);
                              }}
                              className="px-2 py-0.5 rounded-full bg-white border border-stone-border text-charcoal text-[10px] font-bold flex items-center gap-1 hover:border-charcoal/40 active:scale-95"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 px-4 rounded-2xl bg-canvas/70 border border-dashed border-stone-border text-center space-y-1">
                  <p className="text-xs font-extrabold text-charcoal">
                    Catatan &quot;{trimmedSearch}&quot; tidak ditemukan
                  </p>
                  <p className="text-[11px] text-charcoal/55">
                    Coba kata kunci lain seperti nama mesin, divisi, atau angka satuan.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Vertical Multi-Row Division Filter Buttons (Zero Horizontal Scroll + Always-Visible Counts) */}
      <section className="px-5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold text-charcoal/60 uppercase tracking-wider">
            Pilih Divisi ({categories.length})
          </span>
          <button
            type="button"
            onClick={onOpenCategoriesManager}
            className="text-[11px] font-extrabold text-olive hover:text-charcoal flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Kelola Divisi</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Semua Divisi Button */}
          <button
            type="button"
            onClick={() => onSelectCategory("all")}
            className={`px-2.5 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-1.5 min-w-0 transition-all active:scale-[0.98] ${
              selectedCategoryId === "all"
                ? "bg-charcoal text-white shadow-sm"
                : "bg-white text-charcoal border border-stone-border/80 hover:border-charcoal/40 shadow-xs"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                  selectedCategoryId === "all"
                    ? "bg-white/15 text-lime"
                    : "bg-charcoal text-lime"
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
              </span>
              <span className="truncate text-[11.5px] leading-tight text-left">
                Semua
              </span>
            </span>

            <span
              className={`min-w-[22px] h-5 px-1.5 rounded-full text-[11px] tabular-nums flex items-center justify-center flex-shrink-0 ${
                selectedCategoryId === "all"
                  ? "bg-lime text-charcoal font-black"
                  : unfinishedNotes.length > 0
                  ? "bg-lime/85 text-charcoal font-extrabold border border-charcoal/10"
                  : "bg-stone-surface text-charcoal/50 font-bold"
              }`}
            >
              {unfinishedNotes.length}
            </span>
          </button>

          {/* Per-Division Buttons */}
          {categories.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            const count = categoryCounts[cat.id] ?? 0;
            const iconTextClass = getContrastTextClass(cat.colorHex);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className={`px-2.5 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-1.5 min-w-0 transition-all active:scale-[0.98] ${
                  isSelected
                    ? "bg-charcoal text-white shadow-sm"
                    : "bg-white text-charcoal border border-stone-border/80 hover:border-charcoal/40 shadow-xs"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 border border-black/10 ${iconTextClass}`}
                    style={{ backgroundColor: cat.colorHex }}
                  >
                    <DynamicIcon name={cat.icon} size={11} />
                  </span>
                  <span className="truncate text-[11.5px] leading-tight text-left">
                    {cat.name}
                  </span>
                </span>

                <span
                  className={`min-w-[22px] h-5 px-1.5 rounded-full text-[11px] tabular-nums flex items-center justify-center flex-shrink-0 ${
                    isSelected
                      ? "bg-lime text-charcoal font-black"
                      : count > 0
                      ? "bg-lime/85 text-charcoal font-extrabold border border-charcoal/10"
                      : "bg-stone-surface text-charcoal/50 font-bold"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          {/* Add / Manage Category Button */}
          <button
            type="button"
            onClick={onOpenCategoriesManager}
            className={`px-3 py-2.5 rounded-2xl text-xs font-bold text-charcoal/65 bg-stone-surface/65 hover:bg-stone-surface border border-dashed border-charcoal/25 flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
              (categories.length + 1) % 2 === 0 ? "col-span-2" : ""
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="text-[11.5px]">Kategori</span>
          </button>
        </div>
      </section>

      {/* Featured Priority / Active Notes Carousel */}
      {carouselNotes.length > 0 && (
        <section className="space-y-2.5">
          <div className="px-5 flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-charcoal/80 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-olive" />
              Tugas Prioritas Lapangan
            </h3>
            <span className="text-[11px] font-bold text-charcoal/40 uppercase">
              Geser Kartu ➔
            </span>
          </div>

          <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory px-5 py-1">
            {carouselNotes.map((note, idx) => {
              const isLimeCard = idx === 0;
              return (
                <div
                  key={note.id}
                  onClick={() => onSelectNote(note.id)}
                  className={`snap-center flex-shrink-0 w-[84vw] max-w-sm rounded-card p-5 cursor-pointer relative overflow-hidden transition-all active:scale-[0.99] shadow-tactileCard flex flex-col justify-between ${
                    isLimeCard
                      ? "bg-lime text-charcoal border border-charcoal/15 surface-organic-wave"
                      : "bg-olive text-white border border-olive-surface"
                  }`}
                  style={{ minHeight: "220px" }}
                >
                  {/* Organic wave overlay on Acid Lime card */}
                  {isLimeCard && (
                    <div className="absolute inset-0 pointer-events-none opacity-20 surface-noise" />
                  )}

                  {/* Card Header */}
                  <div className="flex items-center justify-between relative z-10 mb-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wide flex items-center gap-1 border ${
                          isLimeCard
                            ? "bg-charcoal text-lime border-charcoal"
                            : "bg-white/10 text-lime border-white/20"
                        }`}
                      >
                        {note.status === "in_progress"
                          ? "In Progress"
                          : note.status === "done"
                          ? "Selesai"
                          : "Terbuka"}
                      </span>

                      {note.priority === "high" && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            isLimeCard
                              ? "bg-red-600 text-white"
                              : "bg-lime text-charcoal"
                          }`}
                        >
                          High
                        </span>
                      )}
                    </div>

                    {note.categoryName && (
                      <span
                        className={`text-[11px] font-bold ${
                          isLimeCard ? "text-charcoal/80" : "text-white/80"
                        }`}
                      >
                        @{note.categoryName}
                      </span>
                    )}
                  </div>

                  {/* Card Title & Snippet */}
                  <div className="relative z-10 space-y-1.5 my-auto">
                    <h4
                      className={`text-lg font-extrabold leading-snug tracking-tight line-clamp-2 ${
                        isLimeCard ? "text-charcoal" : "text-white"
                      }`}
                    >
                      {note.title}
                    </h4>
                    <p
                      className={`text-xs font-medium line-clamp-2 ${
                        isLimeCard ? "text-charcoal/75" : "text-white/75"
                      }`}
                    >
                      {note.formattedContent.replace(/[•\n]/g, " ")}
                    </p>
                  </div>

                  {/* Card Footer with Thread count + Due date & Progress */}
                  <div className="relative z-10 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        {(note.updatesCount || 0) > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isLimeCard
                                ? "bg-charcoal/10 text-charcoal"
                                : "bg-white/20 text-white"
                            }`}
                          >
                            +{note.updatesCount} update
                          </span>
                        )}
                        {note.dueDate && (
                          <span
                            className={`flex items-center gap-1 text-[11px] font-bold ${
                              isLimeCard ? "text-charcoal/80" : "text-lime"
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            {new Date(note.dueDate).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                            })}
                          </span>
                        )}
                      </div>

                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          isLimeCard ? "text-charcoal" : "text-lime"
                        }`}
                      >
                        {note.progress}%
                      </span>
                    </div>

                    {/* Diagonal striped progress bar */}
                    <div
                      className={`w-full h-2.5 rounded-full overflow-hidden p-0.5 ${
                        isLimeCard ? "bg-charcoal/20" : "bg-white/20"
                      }`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          isLimeCard
                            ? "progress-diagonal-stripes"
                            : "progress-diagonal-stripes-lime"
                        }`}
                        style={{ width: `${Math.max(6, note.progress)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Tasks & Saved Notes Feed */}
      <section ref={activeTasksRef} className="px-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-charcoal/80 uppercase tracking-wider truncate">
            {selectedCategory
              ? `${selectedCategory.name} (${filteredNotes.length})`
              : `Daftar Aktif & Catatan (${filteredNotes.length})`}
          </h3>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory("all")}
              className="text-[11px] font-extrabold text-olive hover:text-charcoal flex-shrink-0 transition-colors"
            >
              Tampilkan Semua
            </button>
          )}
        </div>

        {/* Quick Filter by Note Type: Semua vs Task/Reminder vs Catatan Biasa */}
        <div className="grid grid-cols-3 gap-1.5 bg-stone-surface/80 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={`py-2 px-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all ${
              typeFilter === "all"
                ? "bg-charcoal text-white shadow-sm"
                : "text-charcoal/65 hover:text-charcoal"
            }`}
          >
            <span>Semua</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9.5px] tabular-nums ${
                typeFilter === "all"
                  ? "bg-lime text-charcoal font-black"
                  : "bg-white/80 text-charcoal/70"
              }`}
            >
              {divisionFilteredNotes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter("task")}
            className={`py-2 px-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all ${
              typeFilter === "task"
                ? "bg-olive text-white shadow-sm"
                : "text-charcoal/65 hover:text-charcoal"
            }`}
          >
            <BellRing className="w-3 h-3 flex-shrink-0" />
            <span>Task</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9.5px] tabular-nums ${
                typeFilter === "task"
                  ? "bg-lime text-charcoal font-black"
                  : "bg-white/80 text-charcoal/70"
              }`}
            >
              {divisionTasks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter("note")}
            className={`py-2 px-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all ${
              typeFilter === "note"
                ? "bg-charcoal text-white shadow-sm"
                : "text-charcoal/65 hover:text-charcoal"
            }`}
          >
            <FileText className="w-3 h-3 flex-shrink-0" />
            <span>Catatan</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9.5px] tabular-nums ${
                typeFilter === "note"
                  ? "bg-lime text-charcoal font-black"
                  : "bg-white/80 text-charcoal/70"
              }`}
            >
              {divisionPlainNotes.length}
            </span>
          </button>
        </div>

        {filteredNotes.length > 0 ? (
          <div className="space-y-3">
            {filteredNotes.map((note) => {
              const isPlainNote = note.noteType === "note";
              const badgeTextClass = getContrastTextClass(note.categoryColor);
              return (
                <div
                  key={note.id}
                  onClick={() => onSelectNote(note.id)}
                  className="p-4 rounded-[26px] bg-white border border-stone-border/60 hover:border-charcoal/40 transition-all cursor-pointer shadow-sm active:scale-[0.99] flex items-start gap-3.5"
                >
                  {/* Left Indicator: Plain Note Icon vs Actionable Task Check Circle */}
                  {isPlainNote ? (
                    <div
                      className="mt-0.5 w-6 h-6 rounded-lg bg-stone-surface text-charcoal/80 flex items-center justify-center flex-shrink-0"
                      title="Catatan Biasa (Tanpa Tenggat)"
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleNoteStatus(note);
                      }}
                      className="mt-0.5 text-charcoal/40 hover:text-olive transition-colors flex-shrink-0 active:scale-90"
                      title="Tandai selesai & pindahkan ke halaman Selesai"
                    >
                      <Circle className="w-5 h-5 text-stone-border hover:text-olive" />
                    </button>
                  )}

                  <div className="flex-1 space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border border-charcoal/10 ${badgeTextClass}`}
                        style={{ backgroundColor: note.categoryColor || "#E4F65B" }}
                      >
                        {note.categoryName || "Umum"}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          isPlainNote
                            ? "bg-stone-surface text-charcoal/75"
                            : "bg-olive/10 text-olive"
                        }`}
                      >
                        {isPlainNote ? "Catatan" : "Task"}
                      </span>

                      {!isPlainNote && note.priority === "high" && (
                        <span className="px-1.5 py-0.2 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">
                          Urgent
                        </span>
                      )}

                      <span className="text-[11px] text-charcoal/40 tabular-nums ml-auto">
                        {formatShortTime(note.createdAt)}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-charcoal leading-snug line-clamp-1">
                      {note.title}
                    </h4>

                    <p className="text-xs text-charcoal/70 line-clamp-2 leading-relaxed">
                      {note.formattedContent.replace(/[•\n]/g, " ")}
                    </p>

                    {/* Meta bar + Quick Edit */}
                    <div className="flex items-center gap-2.5 pt-1 text-[11px] text-charcoal/50 font-medium">
                      {(note.updatesCount || 0) > 0 && (
                        <span>+{note.updatesCount} update</span>
                      )}
                      {!isPlainNote && note.dueDate && (
                        <span className="flex items-center gap-1 font-semibold text-charcoal/75">
                          <Calendar className="w-3 h-3 text-olive" />
                          {new Date(note.dueDate).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                      <div className="ml-auto flex items-center gap-2">
                        {!isPlainNote && note.progress > 0 && (
                          <span className="tabular-nums font-bold text-charcoal/70">
                            {note.progress}%
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditNote(note.id);
                          }}
                          className="px-2 py-0.5 rounded-full bg-stone-surface/80 hover:bg-stone-surface text-charcoal text-[10.5px] font-bold flex items-center gap-1 transition-colors active:scale-95"
                          title="Edit Catatan"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-8 rounded-[28px] bg-white border border-dashed border-stone-border text-center space-y-2.5">
            <p className="text-sm font-bold text-charcoal">
              {typeFilter === "note"
                ? "Belum ada catatan biasa tersimpan"
                : selectedCategory
                ? `Tidak ada item di divisi ${selectedCategory.name}`
                : completedNotesCount > 0
                ? "Semua task operasional telah selesai!"
                : "Belum ada catatan atau task"}
            </p>
            <p className="text-xs text-charcoal/60 max-w-xs mx-auto leading-relaxed">
              {typeFilter === "note"
                ? "Tekan tombol Catat di bawah lalu pilih Catatan Biasa untuk menyimpan judul & isi catatan tanpa tenggat."
                : completedNotesCount > 0
                ? "Pekerjaan aktif saat ini sudah tuntas. Anda dapat melihat riwayat tugas selesai atau membuat catatan baru."
                : "Tekan tombol mikrofon di bawah untuk merekam catatan atau task lapangan."}
            </p>
            {typeFilter !== "note" && completedNotesCount > 0 && (
              <button
                type="button"
                onClick={onOpenCompletedPage}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-olive text-lime text-xs font-extrabold shadow-xs active:scale-95 transition-transform"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Lihat {completedNotesCount} Tugas Selesai</span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
