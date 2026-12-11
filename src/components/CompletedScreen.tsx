"use client";

import React, { useMemo, useState } from "react";
import {
  Bell,
  Settings,
  CheckCircle2,
  RotateCcw,
  Search,
  LayoutGrid,
  ArrowUpRight,
  Clock,
  Sparkles,
  X,
  Pencil,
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

interface CompletedScreenProps {
  categories: Category[];
  notes: NoteItem[];
  onSelectNote: (noteId: string) => void;
  onEditNote: (noteId: string) => void;
  onToggleNoteStatus: (note: NoteItem) => void;
  onSwitchToActive: () => void;
  onOpenCategoriesManager: () => void;
  onOpenNotifications: () => void;
  hasTopBanner?: boolean;
}

export function CompletedScreen({
  categories,
  notes,
  onSelectNote,
  onEditNote,
  onToggleNoteStatus,
  onSwitchToActive,
  onOpenCategoriesManager,
  onOpenNotifications,
  hasTopBanner = false,
}: CompletedScreenProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [localSearch, setLocalSearch] = useState<string>("");

  // Separate finished vs unfinished across all notes
  const allCompletedNotes = useMemo(
    () =>
      notes
        .filter((n) => n.status === "done")
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [notes]
  );

  const unfinishedCount = useMemo(
    () => notes.filter((n) => n.status !== "done").length,
    [notes]
  );

  const totalCount = notes.length;
  const completionRate =
    totalCount > 0 ? Math.round((allCompletedNotes.length / totalCount) * 100) : 0;

  // Apply local search before division counts so searching updates division counts accurately,
  // while selecting a division NEVER resets other divisions' completed counts to 0
  const searchedCompletedNotes = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    if (!q) return allCompletedNotes;
    return allCompletedNotes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.formattedContent.toLowerCase().includes(q) ||
        (n.rawTranscript && n.rawTranscript.toLowerCase().includes(q)) ||
        (n.categoryName && n.categoryName.toLowerCase().includes(q))
    );
  }, [allCompletedNotes, localSearch]);

  const completedCategoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const n of searchedCompletedNotes) {
      if (n.categoryId) {
        map[n.categoryId] = (map[n.categoryId] || 0) + 1;
      }
    }
    return map;
  }, [searchedCompletedNotes]);

  const filteredCompletedNotes = useMemo(() => {
    if (selectedCategoryId === "all") return searchedCompletedNotes;
    return searchedCompletedNotes.filter((n) => n.categoryId === selectedCategoryId);
  }, [searchedCompletedNotes, selectedCategoryId]);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  // Group completed notes chronologically (Hari Ini, Kemarin, Riwayat Sebelumnya)
  const groupedCompletedNotes = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    const yesterdayStart = todayStart - 24 * 60 * 60 * 1000;

    const today: NoteItem[] = [];
    const yesterday: NoteItem[] = [];
    const older: NoteItem[] = [];

    for (const note of filteredCompletedNotes) {
      const ts = note.updatedAt || note.createdAt;
      if (ts >= todayStart) {
        today.push(note);
      } else if (ts >= yesterdayStart) {
        yesterday.push(note);
      } else {
        older.push(note);
      }
    }

    const groups: Array<{ label: string; items: NoteItem[] }> = [];
    if (today.length > 0) groups.push({ label: "Selesai Hari Ini", items: today });
    if (yesterday.length > 0)
      groups.push({ label: "Selesai Kemarin", items: yesterday });
    if (older.length > 0)
      groups.push({ label: "Riwayat Sebelumnya", items: older });
    return groups;
  }, [filteredCompletedNotes]);

  const formatCompletionDate = (ms: number) => {
    return new Date(ms).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="w-full pb-32 space-y-5">
      {/* Curved Forest Olive Header (respects iPhone 13 safe area) */}
      <div
        className={`bg-olive text-white rounded-b-[36px] px-5 ${
          hasTopBanner ? "pt-4" : "safe-pt-timeline"
        } pb-6 shadow-tactileCard space-y-4`}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/icons/icon-192x192.png"
              alt="Logo eling'no"
              width={38}
              height={38}
              className="w-9.5 h-9.5 rounded-xl object-contain shadow-sm flex-shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-lg font-extrabold text-white tracking-tightDisplay leading-none truncate">
                  Tugas Selesai
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-lime text-charcoal text-[10px] font-black tabular-nums">
                  {completionRate}%
                </span>
              </div>
              <p className="text-[10px] font-bold text-white/60 uppercase tracking-wide mt-1 truncate">
                eling&apos;no · Arsip Catatan Tuntas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={onOpenCategoriesManager}
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 text-white flex items-center justify-center transition-colors active:scale-95"
              title="Kelola Divisi"
              aria-label="Kelola Divisi Operasional"
            >
              <Settings className="w-4 h-4 text-white/85" />
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative w-10 h-10 rounded-full bg-white/10 hover:bg-white/15 text-white flex items-center justify-center transition-colors active:scale-95"
              title="Pengingat & Notifikasi"
              aria-label="Pengingat & Notifikasi"
            >
              <Bell className="w-4 h-4 text-white/85" />
              {unfinishedCount > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-lime ring-2 ring-olive" />
              )}
            </button>
          </div>
        </div>

        {/* Status Comparison Cards: Sudah Selesai vs Belum Selesai */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Active Card: Sudah Selesai */}
          <div className="p-3.5 rounded-2xl bg-lime text-charcoal shadow-sm flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-charcoal/75">
                Sudah Selesai
              </span>
              <CheckCircle2 className="w-4 h-4 text-olive" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black tabular-nums leading-none">
                {allCompletedNotes.length}
              </span>
              <span className="text-[11px] font-bold text-charcoal/75">
                catatan tuntas
              </span>
            </div>
          </div>

          {/* Link Card: Belum Selesai -> Jumps to Beranda */}
          <button
            type="button"
            onClick={onSwitchToActive}
            className="p-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-left transition-all active:scale-[0.98] flex flex-col justify-between gap-1.5 group"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-white/75">
                Belum Selesai
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-lime group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black tabular-nums leading-none text-lime">
                {unfinishedCount}
              </span>
              <span className="text-[11px] font-bold text-white/75">
                lihat aktif ➔
              </span>
            </div>
          </button>
        </div>

        {/* Search Completed Notes */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-white/50" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Cari tugas selesai, mesin, sak, kg, atau divisi..."
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-white/12 border border-white/15 text-xs font-medium text-white placeholder:text-white/50 outline-none focus:bg-white/18 focus:border-lime/60 transition-colors"
          />
          {localSearch && (
            <button
              type="button"
              onClick={() => setLocalSearch("")}
              className="absolute right-3 top-2.5 w-5 h-5 rounded-full bg-white/15 text-white flex items-center justify-center"
              aria-label="Hapus pencarian"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Vertical Multi-Row Division Filter Grid for Completed Notes */}
      <section className="px-5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold text-charcoal/60 uppercase tracking-wider">
            Filter Selesai per Divisi
          </span>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => setSelectedCategoryId("all")}
              className="text-[11px] font-extrabold text-olive hover:text-charcoal transition-colors"
            >
              Tampilkan Semua
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Semua Divisi */}
          <button
            type="button"
            onClick={() => setSelectedCategoryId("all")}
            className={`px-2.5 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-1.5 min-w-0 transition-all active:scale-[0.98] ${
              selectedCategoryId === "all"
                ? "bg-olive text-white shadow-sm"
                : "bg-white text-charcoal border border-stone-border/80 hover:border-charcoal/40 shadow-xs"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${
                  selectedCategoryId === "all"
                    ? "bg-white/15 text-lime"
                    : "bg-olive text-lime"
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
                  : searchedCompletedNotes.length > 0
                  ? "bg-lime/85 text-charcoal font-extrabold border border-charcoal/10"
                  : "bg-stone-surface text-charcoal/50 font-bold"
              }`}
            >
              {searchedCompletedNotes.length}
            </span>
          </button>

          {/* Per-Division Completed Counts */}
          {categories.map((cat) => {
            const isSelected = selectedCategoryId === cat.id;
            const count = completedCategoryCounts[cat.id] ?? 0;
            const iconTextClass = getContrastTextClass(cat.colorHex);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`px-2.5 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-1.5 min-w-0 transition-all active:scale-[0.98] ${
                  isSelected
                    ? "bg-olive text-white shadow-sm"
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
        </div>
      </section>

      {/* Grouped Completed Notes Feed */}
      <section className="px-5 space-y-5">
        {groupedCompletedNotes.length > 0 ? (
          groupedCompletedNotes.map((group) => (
            <div key={group.label} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-charcoal/75 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-olive" />
                  <span>
                    {group.label} ({group.items.length})
                  </span>
                </h3>
              </div>

              <div className="space-y-3">
                {group.items.map((note) => {
                  const badgeTextClass = getContrastTextClass(note.categoryColor);
                  return (
                    <div
                      key={note.id}
                      onClick={() => onSelectNote(note.id)}
                      className="p-4 rounded-[26px] bg-white border border-stone-border/70 hover:border-olive/40 transition-all cursor-pointer shadow-sm active:scale-[0.99] flex items-start gap-3.5"
                    >
                      {/* Completed Check Icon (Tap to reopen) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleNoteStatus(note);
                        }}
                        className="mt-0.5 flex-shrink-0 active:scale-90 transition-transform"
                        title="Kembalikan ke Belum Selesai"
                      >
                        <CheckCircle2 className="w-5 h-5 text-olive fill-lime" />
                      </button>

                      <div className="flex-1 space-y-1.5 min-w-0">
                        {/* Badges & Completion Timestamp */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border border-charcoal/10 ${badgeTextClass}`}
                            style={{
                              backgroundColor: note.categoryColor || "#E4F65B",
                            }}
                          >
                            {note.categoryName || "Umum"}
                          </span>

                          <span className="px-2 py-0.5 rounded-full bg-olive/10 text-olive text-[10px] font-extrabold">
                            Selesai 100%
                          </span>

                          <span className="text-[10.5px] text-charcoal/45 tabular-nums ml-auto flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {formatCompletionDate(note.updatedAt || note.createdAt)}
                          </span>
                        </div>

                        {/* Title */}
                        <h4 className="text-sm font-extrabold text-charcoal leading-snug line-clamp-1">
                          {note.title}
                        </h4>

                        {/* Content Snippet */}
                        <p className="text-xs text-charcoal/70 line-clamp-2 leading-relaxed">
                          {note.formattedContent.replace(/[•\n]/g, " ")}
                        </p>

                        {/* Footer Meta + Reopen Action */}
                        <div className="flex items-center justify-between pt-1.5">
                          <div className="flex items-center gap-2.5 text-[11px] text-charcoal/50 font-semibold">
                            {(note.updatesCount || 0) > 0 ? (
                              <span>+{note.updatesCount} catatan lanjutan</span>
                            ) : (
                              <span>Ketuk untuk detail</span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditNote(note.id);
                              }}
                              className="px-2.5 py-1 rounded-full bg-stone-surface/70 hover:bg-stone-surface text-charcoal text-[10.5px] font-bold flex items-center gap-1 transition-colors active:scale-95"
                              title="Edit Catatan"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleNoteStatus(note);
                              }}
                              className="px-2.5 py-1 rounded-full bg-stone-surface/80 hover:bg-stone-surface text-charcoal text-[10.5px] font-bold flex items-center gap-1 transition-colors active:scale-95"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Buka Kembali</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        ) : (
          <div className="p-8 rounded-[28px] bg-white border border-dashed border-stone-border text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-stone-surface/80 text-olive flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-charcoal">
              {selectedCategory
                ? `Belum ada tugas selesai di divisi ${selectedCategory.name}`
                : localSearch
                ? "Tidak ada tugas selesai yang cocok dengan pencarian"
                : "Belum ada tugas atau catatan yang selesai"}
            </p>
            <p className="text-xs text-charcoal/60 max-w-xs mx-auto leading-relaxed">
              Centang lingkaran pada tugas di halaman Beranda saat pekerjaan lapangan telah tuntas, dan riwayatnya akan tersimpan rapi di sini.
            </p>
            {unfinishedCount > 0 && (
              <button
                type="button"
                onClick={onSwitchToActive}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-charcoal text-lime text-xs font-extrabold shadow-xs active:scale-95 transition-transform"
              >
                <span>Lihat {unfinishedCount} Tugas Belum Selesai</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
