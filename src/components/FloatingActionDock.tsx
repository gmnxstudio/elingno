"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";
import { LayoutGrid, CheckCircle2, Calendar, Mic } from "lucide-react";

export type AppTab = "home" | "completed" | "timeline";

interface FloatingActionDockProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onOpenVoiceRecorder: (immediateRecord?: boolean) => void;
  activeCount?: number;
  completedCount?: number;
}

export function FloatingActionDock({
  activeTab,
  onChangeTab,
  onOpenVoiceRecorder,
  activeCount = 0,
  completedCount = 0,
}: FloatingActionDockProps) {
  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressRef = useRef(false);

  const handleStartPress = () => {
    isLongPressRef.current = false;
    pressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      // Trigger instant hands-free recording on long press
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
    <div className="fixed safe-bottom-dock inset-x-0 z-40 flex items-center justify-center px-3 pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-[#E5E4DE]/92 backdrop-blur-md border border-white/60 shadow-tactileElevated max-w-full">
        {/* Tab 1: Home / Belum Selesai */}
        <button
          type="button"
          onClick={() => onChangeTab("home")}
          className={`relative min-w-[64px] min-h-[44px] px-3 py-1 rounded-full transition-all flex flex-col items-center justify-center gap-0.5 ${
            activeTab === "home"
              ? "bg-white text-charcoal shadow-sm"
              : "text-charcoal/70 hover:text-charcoal"
          }`}
          title="Tugas Belum Selesai"
        >
          <div className="relative flex items-center justify-center">
            <LayoutGrid className="w-4 h-4" />
            {activeCount > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[9.5px] font-black tabular-nums leading-tight ${
                  activeTab === "home"
                    ? "bg-charcoal text-lime"
                    : "bg-charcoal/12 text-charcoal"
                }`}
              >
                {activeCount}
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-extrabold leading-none">
            Beranda
          </span>
        </button>

        {/* Tab 2: Completed / Sudah Selesai */}
        <button
          type="button"
          onClick={() => onChangeTab("completed")}
          className={`relative min-w-[64px] min-h-[44px] px-3 py-1 rounded-full transition-all flex flex-col items-center justify-center gap-0.5 ${
            activeTab === "completed"
              ? "bg-olive text-white shadow-sm"
              : "text-charcoal/70 hover:text-charcoal"
          }`}
          title="Arsip Tugas Selesai"
        >
          <div className="relative flex items-center justify-center">
            <CheckCircle2
              className={`w-4 h-4 ${
                activeTab === "completed" ? "text-lime" : ""
              }`}
            />
            {completedCount > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[9.5px] font-black tabular-nums leading-tight ${
                  activeTab === "completed"
                    ? "bg-lime text-charcoal"
                    : "bg-olive/15 text-olive"
                }`}
              >
                {completedCount}
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-extrabold leading-none">
            Selesai
          </span>
        </button>

        {/* Tactile Hero Mic Button */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          onMouseDown={handleStartPress}
          onMouseUp={handleEndPress}
          onMouseLeave={handleEndPress}
          onTouchStart={handleStartPress}
          onTouchEnd={handleEndPress}
          onTouchCancel={handleEndPress}
          onContextMenu={(e) => e.preventDefault()}
          onClick={handleClickMic}
          style={{ WebkitTouchCallout: "none" }}
          className="min-h-[44px] px-4 py-2.5 rounded-full bg-charcoal text-lime shadow-tactile flex items-center justify-center gap-1.5 active:scale-95 transition-all select-none flex-shrink-0"
          title="Ketuk untuk buka rekaman suara, tahan untuk langsung rekam"
        >
          <Mic className="w-4 h-4 text-lime animate-pulseSubtle" />
          <span className="text-xs font-extrabold tracking-tight">Catat</span>
        </motion.button>

        {/* Tab 3: Timeline / Jadwal */}
        <button
          type="button"
          onClick={() => onChangeTab("timeline")}
          className={`min-w-[60px] min-h-[44px] px-3 py-1 rounded-full transition-all flex flex-col items-center justify-center gap-0.5 ${
            activeTab === "timeline"
              ? "bg-white text-charcoal shadow-sm"
              : "text-charcoal/70 hover:text-charcoal"
          }`}
          title="Jadwal & Garis Waktu"
        >
          <Calendar className="w-4 h-4" />
          <span className="text-[10.5px] font-extrabold leading-none">
            Jadwal
          </span>
        </button>
      </div>
    </div>
  );
}
