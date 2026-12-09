"use client";

import { useEffect } from "react";
import { checkMicrophonePermission } from "@/lib/audioRecorder";

/**
 * Passively syncs microphone permission status in the background without
 * popping up any modal or calling getUserMedia() on app launch.
 * Actual microphone access is requested strictly on-demand when the user taps Record.
 */
export function MobileMicPermissionPrompt() {
  useEffect(() => {
    checkMicrophonePermission().catch(() => {});
  }, []);

  return null;
}
