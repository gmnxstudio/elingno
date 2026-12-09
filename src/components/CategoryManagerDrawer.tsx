"use client";

import React, { useState } from "react";
import { X, Plus, Trash2, Check, Pencil } from "lucide-react";
import { DynamicIcon } from "./DynamicIcon";
import { SwipeableBottomSheet } from "./SwipeableBottomSheet";
import { getContrastTextClass } from "@/lib/colorContrast";
import type { Category } from "@/db/schema";

interface CategoryManagerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  onCategoriesChanged: () => void;
}

const PALETTE = [
  "#E4F65B", // Lime
  "#223309", // Forest Olive
  "#1A1B18", // Charcoal
  "#D97706", // Amber
  "#0284C7", // Sky
  "#DC2626", // Red
  "#9333EA", // Purple
  "#0D9488", // Teal
];

const AVAILABLE_ICONS = [
  "Factory",
  "Wrench",
  "Package",
  "Zap",
  "Users",
  "ClipboardList",
  "Truck",
  "Gauge",
  "Shield",
  "AlertOctagon",
  "Settings",
  "Activity",
];

export function CategoryManagerDrawer({
  isOpen,
  onClose,
  categories,
  onCategoriesChanged,
}: CategoryManagerDrawerProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [colorHex, setColorHex] = useState(PALETTE[0]);
  const [icon, setIcon] = useState(AVAILABLE_ICONS[0]);
  const [keywords, setKeywords] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setName("");
    setColorHex(PALETTE[0]);
    setIcon(AVAILABLE_ICONS[0]);
    setKeywords("");
    setErrorMsg(null);
  };

  const handleOpenCreate = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setEditingId(cat.id);
    setName(cat.name);
    setColorHex(cat.colorHex || PALETTE[0]);
    setIcon(cat.icon || AVAILABLE_ICONS[0]);
    setKeywords(cat.keywords || "");
    setErrorMsg(null);
    setIsFormOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg("Nama divisi/kategori wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const isEdit = Boolean(editingId);
      const res = await fetch("/api/categories", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? { id: editingId } : {}),
          name: name.trim(),
          colorHex,
          icon,
          keywords: keywords.trim(),
        }),
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => null);
        throw new Error(
          errPayload?.error ||
            `Gagal menyimpan divisi (HTTP ${res.status}).`
        );
      }

      resetForm();
      onCategoriesChanged();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan divisi";
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (
      confirm(
        "Hapus divisi ini? Catatan yang menggunakannya akan dialihkan ke Umum."
      )
    ) {
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/categories?id=${encodeURIComponent(id)}`,
          {
            method: "DELETE",
          }
        );
        if (!res.ok) {
          const errPayload = await res.json().catch(() => null);
          throw new Error(
            errPayload?.error ||
              `Gagal menghapus divisi (HTTP ${res.status}).`
          );
        }
        onCategoriesChanged();
      } catch (err: unknown) {
        console.error("Delete category error:", err);
        setErrorMsg(
          err instanceof Error ? err.message : "Gagal menghapus divisi."
        );
      }
    }
  };

  const parseKeywords = (raw?: string | null): string[] => {
    if (!raw) return [];
    return raw
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
  };

  return (
    <SwipeableBottomSheet
      isOpen={isOpen}
      onClose={() => {
        resetForm();
        onClose();
      }}
      bodyClassName="px-5 py-4 safe-pb-sheet space-y-4"
      header={
        <div className="px-5 py-2.5 flex items-center justify-between border-b border-stone-border/40">
          <h3 className="text-base sm:text-lg font-extrabold text-charcoal tracking-tight flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-lime border border-charcoal/20 flex-shrink-0" />
            <span className="truncate">
              {isFormOpen
                ? editingId
                  ? "Ubah Divisi Operasional"
                  : "Tambah Divisi Baru"
                : "Kelola Divisi Operasional"}
            </span>
          </h3>
          <button
            type="button"
            onClick={() => {
              resetForm();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-stone-surface text-charcoal/70 hover:text-charcoal flex items-center justify-center flex-shrink-0"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      }
    >
      {errorMsg && (
        <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {!isFormOpen ? (
        <div className="space-y-3.5">
          {/* Clean Summary & Single-Line Action Bar */}
          <div className="p-3.5 rounded-2xl bg-stone-surface/65 border border-stone-border/50 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-charcoal leading-tight">
                {categories.length} Divisi Terdaftar
              </p>
              <p className="text-[11px] text-charcoal/60 leading-snug mt-0.5">
                Auto-routing catatan suara oleh AI berdasarkan kata kunci.
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-3.5 py-2 rounded-full bg-charcoal text-lime text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 shadow-sm active:scale-95 transition-all"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Tambah Divisi</span>
            </button>
          </div>

          {/* Structured Division Cards (zero horizontal overflow) */}
          <div className="space-y-2.5">
            {categories.map((cat) => {
              const kwList = parseKeywords(cat.keywords);
              const visibleKws = kwList.slice(0, 3);
              const extraKwCount = Math.max(0, kwList.length - 3);
              const iconContrast = getContrastTextClass(cat.colorHex);

              return (
                <div
                  key={cat.id}
                  onClick={() => handleOpenEdit(cat)}
                  className="w-full p-3.5 rounded-[22px] bg-white border border-stone-border/70 hover:border-charcoal/30 flex items-center gap-3 shadow-xs transition-all cursor-pointer active:scale-[0.99]"
                >
                  {/* High-Contrast Division Icon Badge */}
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-xs border border-black/5 ${iconContrast}`}
                    style={{ backgroundColor: cat.colorHex }}
                  >
                    <DynamicIcon name={cat.icon} size={18} />
                  </div>

                  {/* Division Title & Neat Keyword Chips */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <h4 className="text-sm font-extrabold text-charcoal truncate">
                        {cat.name}
                      </h4>
                    </div>

                    {visibleKws.length > 0 ? (
                      <div className="flex items-center gap-1 mt-1.5 overflow-hidden">
                        {visibleKws.map((kw, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded-md bg-stone-surface/75 text-[10px] font-semibold text-charcoal/75 truncate max-w-[96px]"
                          >
                            {kw}
                          </span>
                        ))}
                        {extraKwCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-charcoal/8 text-[10px] font-bold text-charcoal/60 flex-shrink-0 tabular-nums">
                            +{extraKwCount}
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-charcoal/40 mt-0.5 truncate">
                        Belum ada kata kunci pembias AI
                      </p>
                    )}
                  </div>

                  {/* Contained Action Buttons */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEdit(cat);
                      }}
                      className="w-8 h-8 rounded-full bg-stone-surface/60 text-charcoal/65 hover:text-charcoal hover:bg-stone-surface flex items-center justify-center transition-colors"
                      title="Ubah divisi"
                      aria-label={`Ubah divisi ${cat.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCategory(cat.id);
                      }}
                      className="w-8 h-8 rounded-full text-charcoal/40 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                      title="Hapus divisi"
                      aria-label={`Hapus divisi ${cat.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* Create / Edit Form */
        <form onSubmit={handleSaveCategory} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-charcoal/80 mb-1.5">
              Nama Divisi / Bagian
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Gilingan Basah / Mekanik"
              className="w-full px-4 py-3 rounded-2xl bg-white border border-stone-border text-sm font-semibold text-charcoal outline-none focus:ring-2 focus:ring-charcoal/20 shadow-xs"
            />
          </div>

          {/* Color Swatch */}
          <div>
            <label className="block text-xs font-bold text-charcoal/80 mb-2">
              Warna Aksen Divisi
            </label>
            <div className="grid grid-cols-8 gap-2 bg-white p-3 rounded-2xl border border-stone-border/70">
              {PALETTE.map((c) => {
                const isSelected = colorHex.toUpperCase() === c.toUpperCase();
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColorHex(c)}
                    className={`w-8 h-8 mx-auto rounded-full transition-transform flex items-center justify-center border border-black/10 ${
                      isSelected
                        ? "scale-110 ring-2 ring-offset-2 ring-charcoal"
                        : "hover:scale-105"
                    }`}
                    style={{ backgroundColor: c }}
                  >
                    {isSelected && (
                      <Check
                        className={`w-3.5 h-3.5 stroke-[3] ${getContrastTextClass(
                          c
                        )}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Icon Picker */}
          <div>
            <label className="block text-xs font-bold text-charcoal/80 mb-2">
              Ikon Divisi
            </label>
            <div className="grid grid-cols-6 gap-2">
              {AVAILABLE_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`p-3 rounded-2xl border flex items-center justify-center transition-all ${
                    icon === ic
                      ? "bg-charcoal text-lime border-charcoal shadow-sm"
                      : "bg-white text-charcoal/70 border-stone-border hover:border-charcoal/30"
                  }`}
                >
                  <DynamicIcon name={ic} size={18} />
                </button>
              ))}
            </div>
          </div>

          {/* Industrial Keywords */}
          <div>
            <label className="block text-xs font-bold text-charcoal/80 mb-1.5">
              Kata Kunci Pembias AI (Pisahkan dengan koma)
            </label>
            <textarea
              rows={3}
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="Contoh: gilingan basah, srowol, sentrik, propeler, pisau, bearing"
              className="w-full px-4 py-3 rounded-2xl bg-white border border-stone-border text-xs font-medium text-charcoal leading-relaxed outline-none focus:ring-2 focus:ring-charcoal/20 shadow-xs"
            />
          </div>

          {/* Buttons */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="flex-1 py-3.5 rounded-2xl bg-stone-surface text-charcoal font-bold text-xs hover:bg-stone-border transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-3.5 rounded-2xl bg-charcoal text-lime font-extrabold text-xs shadow-tactile flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
            >
              {isSubmitting
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Divisi"}
            </button>
          </div>
        </form>
      )}
    </SwipeableBottomSheet>
  );
}
