"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";
import { LayoutGrid, CheckCircle2, Calendar, Mic } from "lucide-react";

export type AppTab = "home" | "completed" | "timeline";

interface FloatingActionDockProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onOpenVoiceRecorder: (immediateRecord?: boolean) => void;
}

export function FloatingActionDock({
  activeTab,
  onChangeTab,
  onOpenVoiceRecorder,
}: FloatingActionDockProps) {
  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef(false);

  const handleStartPress = () => {
    isLongPressRef.current = false;
    pressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(50);
      }
      onOpenVoiceRecorder(true);
    }, 450);
  };

  const handleEndPress = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const handleClickMic = () => {
    if (!isLongPressRef.current) {
      onOpenVoiceRecorder(false);
    }
  };

  return (
    <div className="fixed safe-bottom-dock inset-x-0 z-40 flex items-center justify-center px-4 pointer-events-none">
      <nav
        aria-label="Menu Navigasi Utama"
        className="pointer-events-auto flex items-center gap-2 p-1.5 rounded-full bg-[#E5E4DE]/90 backdrop-blur-md border border-white/70 shadow-tactileElevated"
      >
        {/* Tab 1: Beranda (Icon Only) */}
        <button
          type="button"
          onClick={() => onChangeTab("home")}
          aria-label="Beranda"
          title="Beranda"
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 ${
            activeTab === "home"
              ? "bg-white text-charcoal shadow-sm"
              : "text-charcoal/65 hover:text-charcoal"
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
        </button>

        {/* Tab 2: Tugas Selesai (Icon Only) */}
        <button
          type="button"
          onClick={() => onChangeTab("completed")}
          aria-label="Tugas Selesai"
          title="Tugas Selesai"
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 ${
            activeTab === "completed"
              ? "bg-olive text-lime shadow-sm"
              : "text-charcoal/65 hover:text-charcoal"
          }`}
        >
          <CheckCircle2 className="w-5 h-5" />
        </button>

        {/* Center Hero Mic Button (Icon Only) */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.93 }}
          onMouseDown={handleStartPress}
          onMouseUp={handleEndPress}
          onMouseLeave={handleEndPress}
          onTouchStart={handleStartPress}
          onTouchEnd={handleEndPress}
          onTouchCancel={handleEndPress}
          onContextMenu={(e) => e.preventDefault()}
          onClick={handleClickMic}
          style={{ WebkitTouchCallout: "none" }}
          aria-label="Buat Catatan atau Rekaman Suara"
          title="Ketuk untuk mencatat, tahan untuk langsung rekam suara"
          className="w-12 h-12 rounded-full bg-charcoal text-lime shadow-tactile flex items-center justify-center transition-all select-none flex-shrink-0"
        >
          <Mic className="w-5 h-5 text-lime animate-pulseSubtle" />
        </motion.button>

        {/* Tab 3: Jadwal / Timeline (Icon Only) */}
        <button
          type="button"
          onClick={() => onChangeTab("timeline")}
          aria-label="Jadwal"
          title="Jadwal"
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 ${
            activeTab === "timeline"
              ? "bg-white text-charcoal shadow-sm"
              : "text-charcoal/65 hover:text-charcoal"
          }`}
        >
          <Calendar className="w-5 h-5" />
        </button>
      </nav>
    </div>
  );
}
