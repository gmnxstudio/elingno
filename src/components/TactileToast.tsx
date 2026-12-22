"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Trash2, X } from "lucide-react";

export interface TactileToastData {
  id: number;
  variant: "edit" | "delete";
  title: string;
  message: string;
}

interface TactileToastProps {
  toast: TactileToastData | null;
  onDismiss: () => void;
}

export function TactileToast({ toast, onDismiss }: TactileToastProps) {
  return (
    <div className="fixed inset-x-0 top-0 z-[90] safe-pt-header px-4 pointer-events-none flex justify-center">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -28, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 28 }}
            className={`pointer-events-auto w-full max-w-md px-4 py-3.5 rounded-[24px] shadow-tactileElevated flex items-center gap-3 border ${
              toast.variant === "edit"
                ? "bg-olive text-white border-lime/45"
                : "bg-charcoal text-white border-lime/35"
            }`}
            role="status"
            aria-live="polite"
          >
            {/* Theme-colored Tactile Icon Badge */}
            <div className="w-9 h-9 rounded-2xl bg-lime text-charcoal flex items-center justify-center flex-shrink-0 shadow-sm">
              {toast.variant === "edit" ? (
                <Check className="w-4 h-4 stroke-[3]" />
              ) : (
                <Trash2 className="w-4 h-4 stroke-[2.5]" />
              )}
            </div>

            {/* Text Content */}
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-lime leading-none">
                {toast.title}
              </p>
              <p className="text-xs font-semibold text-white/90 leading-snug mt-1 line-clamp-2">
                {toast.message}
              </p>
            </div>

            {/* Dismiss Button */}
            <button
              type="button"
              onClick={onDismiss}
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center flex-shrink-0 transition-colors active:scale-90"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
