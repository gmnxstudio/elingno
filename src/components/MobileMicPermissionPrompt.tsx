"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, ShieldAlert, Check, X, Loader2 } from "lucide-react";
import {
  checkMicrophonePermission,
  isMobileDevice,
  requestMicrophonePermission,
  type MicPermissionState,
} from "@/lib/audioRecorder";

interface MobileMicPermissionPromptProps {
  onPermissionGranted?: () => void;
}

export function MobileMicPermissionPrompt({
  onPermissionGranted,
}: MobileMicPermissionPromptProps) {
  const [permState, setPermState] = useState<MicPermissionState>("unknown");
  const [isMobile, setIsMobile] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function detect() {
      const mobile = isMobileDevice();
      const state = await checkMicrophonePermission();
      if (!mounted) return;
      setIsMobile(mobile);
      setPermState(state);
    }

    detect();

    // Listen to live permission changes where supported (Android Chrome / modern WebKit)
    let permissionStatus: PermissionStatus | null = null;
    if (
      typeof navigator !== "undefined" &&
      navigator.permissions &&
      typeof navigator.permissions.query === "function"
    ) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          if (!mounted) return;
          permissionStatus = status;
          status.onchange = () => {
            if (!mounted) return;
            setPermState(status.state as MicPermissionState);
            if (status.state === "granted") {
              setErrorMessage(null);
              onPermissionGranted?.();
            }
          };
        })
        .catch(() => {});
    }

    return () => {
      mounted = false;
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, [onPermissionGranted]);

  const handleRequestAccess = async () => {
    setIsRequesting(true);
    setErrorMessage(null);

    const res = await requestMicrophonePermission();
    setIsRequesting(false);
    setPermState(res.state);

    if (res.granted) {
      onPermissionGranted?.();
    } else if (res.errorMessage) {
      setErrorMessage(res.errorMessage);
    }
  };

  // Show prompt on mobile devices whenever permission is not yet granted ('prompt' or 'denied')
  const shouldShow =
    isMobile &&
    !dismissed &&
    (permState === "prompt" || permState === "denied");

  if (!shouldShow) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-4 pt-4 safe-pb-sheet bg-charcoal/50 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 40, scale: 0.96 }}
          transition={{ type: "spring", damping: 26, stiffness: 320 }}
          className="w-full max-w-md bg-[#FAF9F5] border border-stone-border rounded-[28px] p-5 shadow-tactileElevated relative"
        >
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-stone-surface text-charcoal/70 hover:text-charcoal flex items-center justify-center"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3.5 pr-8">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm ${
                permState === "denied"
                  ? "bg-red-100 text-red-700 border border-red-200"
                  : "bg-charcoal text-lime"
              }`}
            >
              {permState === "denied" ? (
                <ShieldAlert className="w-6 h-6" />
              ) : (
                <Mic className="w-6 h-6" />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-charcoal tracking-tight">
                {permState === "denied"
                  ? "Izin Mikrofon Diblokir Browser"
                  : "Izinkan Akses Mikrofon HP"}
              </h3>
              <p className="text-xs text-charcoal/70 leading-relaxed">
                {permState === "denied"
                  ? "Akses mikrofon diperlukan untuk fitur Voice Memo. Buka pengaturan situs (ikon gembok di kiri alamat URL browser HP) lalu ubah izin Mikrofon ke 'Izinkan' (Allow)."
                  : "Elingno memerlukan akses mikrofon perangkat Anda agar fitur Voice Memo dapat merekam laporan suara lapangan secara langsung."}
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="mt-3.5 p-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs leading-relaxed">
              {errorMessage}
            </div>
          )}

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="px-4 py-3 rounded-2xl bg-stone-surface text-charcoal/80 font-bold text-xs hover:bg-stone-border transition-all"
            >
              Nanti
            </button>

            <button
              type="button"
              onClick={handleRequestAccess}
              disabled={isRequesting}
              className="flex-1 py-3 px-4 rounded-2xl bg-charcoal text-lime font-bold text-xs flex items-center justify-center gap-2 hover:bg-charcoal/90 active:scale-[0.98] transition-all shadow-tactile"
            >
              {isRequesting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-lime" />
                  Meminta Izin...
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[3]" />
                  {permState === "denied"
                    ? "Coba Minta Izin Lagi"
                    : "Izinkan Mikrofon"}
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
