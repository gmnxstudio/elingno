export interface AudioRecorderState {
  isRecording: boolean;
  isPaused: boolean;
  durationMs: number;
}

export type MicPermissionState =
  | "unknown"
  | "prompt"
  | "granted"
  | "denied"
  | "unsupported";

// Persistent + session flags for browsers (especially iOS Safari / Standalone PWA)
// where navigator.permissions.query('microphone') returns 'prompt' on every new app launch
// even after the user already granted microphone access.
const MIC_AUTH_STORAGE_KEY = "elingno_mic_authorized";
const MIC_PROMPT_DISMISSED_KEY = "elingno_mic_prompt_dismissed";

let sessionMicGranted = false;

export function hasPersistedMicAuthorization(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MIC_AUTH_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isMicPromptDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(MIC_PROMPT_DISMISSED_KEY) === "1" ||
      window.localStorage.getItem(MIC_AUTH_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function markMicPromptDismissed(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MIC_PROMPT_DISMISSED_KEY, "1");
  } catch {
    // Ignore private-mode storage restrictions
  }
}

export function markMicAuthorized(): void {
  sessionMicGranted = true;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MIC_AUTH_STORAGE_KEY, "1");
    window.localStorage.setItem(MIC_PROMPT_DISMISSED_KEY, "1");
  } catch {
    // Ignore private-mode storage restrictions
  }
}

export function clearMicAuthorized(): void {
  sessionMicGranted = false;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(MIC_AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isMobileDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const ua = navigator.userAgent || "";
  const isTouchMac =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const isMobileUA =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
      ua
    );
  const isCoarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches &&
    window.innerWidth <= 1024;

  return isMobileUA || isTouchMac || isCoarsePointer;
}

export function getAudioFileExtension(mimeType: string): string {
  const clean = (mimeType || "").toLowerCase();
  if (clean.includes("mp4") || clean.includes("aac") || clean.includes("m4a")) {
    return "mp4";
  }
  if (clean.includes("ogg")) {
    return "ogg";
  }
  if (clean.includes("wav")) {
    return "wav";
  }
  return "webm";
}

export function formatMicrophoneError(err: unknown): {
  state: MicPermissionState;
  message: string;
} {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return {
      state: "unsupported",
      message:
        "Akses mikrofon di perangkat mobile wajib menggunakan koneksi aman (HTTPS). Buka aplikasi melalui domain HTTPS resmi.",
    };
  }

  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    return {
      state: "unsupported",
      message:
        "Browser ini tidak mendukung perekaman mikrofon atau belum berjalan di koneksi HTTPS.",
    };
  }

  const name = err instanceof DOMException ? err.name : (err as Error)?.name || "";
  const msg = (err as Error)?.message || "";

  if (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    /permission|denied|not allowed/i.test(msg)
  ) {
    clearMicAuthorized();
    return {
      state: "denied",
      message:
        "Izin mikrofon ditolak atau belum diberikan. Ketuk ikon gembok/pengaturan di bilah alamat browser HP Anda → pilih Izin (Permissions) → ubah Mikrofon menjadi 'Izinkan' (Allow), lalu coba lagi.",
    };
  }

  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return {
      state: "unsupported",
      message: "Perangkat mikrofon tidak ditemukan pada perangkat Anda.",
    };
  }

  if (name === "NotReadableError" || name === "TrackStartError") {
    return {
      state: "prompt",
      message:
        "Mikrofon sedang digunakan oleh aplikasi lain (seperti panggilan telepon/WhatsApp). Tutup aplikasi tersebut lalu coba rekam lagi.",
    };
  }

  return {
    state: "prompt",
    message:
      "Gagal mengakses mikrofon perangkat. Pastikan izin mikrofon telah diaktifkan di pengaturan browser HP Anda.",
  };
}

export async function checkMicrophonePermission(): Promise<MicPermissionState> {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "unknown";
  }

  if (
    !window.isSecureContext ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    return "unsupported";
  }

  // 1. Query standard Permissions API where accurate
  if (navigator.permissions && typeof navigator.permissions.query === "function") {
    try {
      const status = await navigator.permissions.query({
        name: "microphone" as PermissionName,
      });
      if (status.state === "granted") {
        markMicAuthorized();
        return "granted";
      }
      if (status.state === "denied") {
        clearMicAuthorized();
        return "denied";
      }
    } catch {
      // Older iOS WebKit may throw TypeError for 'microphone' query
    }
  }

  // 2. Silent device label check (never triggers an OS prompt; non-empty label proves permission is granted)
  if (typeof navigator.mediaDevices.enumerateDevices === "function") {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const hasLabeledMic = devices.some(
        (d) => d.kind === "audioinput" && d.label && d.label.trim().length > 0
      );
      if (hasLabeledMic) {
        markMicAuthorized();
        return "granted";
      }
    } catch {
      // Ignore enumerateDevices errors
    }
  }

  // 3. Respect persisted authorization on iOS Standalone PWA across app restarts
  if (sessionMicGranted || hasPersistedMicAuthorization()) {
    sessionMicGranted = true;
    return "granted";
  }

  return "prompt";
}

/**
 * Triggers the native mobile/desktop OS microphone permission prompt.
 * MUST be invoked directly inside a user gesture handler (onClick / onTouchEnd).
 */
export async function requestMicrophonePermission(): Promise<{
  granted: boolean;
  state: MicPermissionState;
  errorMessage?: string;
}> {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { granted: false, state: "unknown" };
  }

  if (
    !window.isSecureContext ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    const formatted = formatMicrophoneError(new Error("Unsupported context"));
    return {
      granted: false,
      state: formatted.state,
      errorMessage: formatted.message,
    };
  }

  try {
    // Request audio stream directly on user gesture to trigger native OS prompt
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Release stream immediately so microphone hardware isn't held open idle
    stream.getTracks().forEach((track) => track.stop());
    markMicAuthorized();
    return { granted: true, state: "granted" };
  } catch (err: unknown) {
    const formatted = formatMicrophoneError(err);
    return {
      granted: false,
      state: formatted.state,
      errorMessage: formatted.message,
    };
  }
}

export function getSupportedMimeType(): string {
  if (typeof window === "undefined" || !("MediaRecorder" in window)) {
    return "audio/webm";
  }
  const types = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/wav",
  ];
  for (const type of types) {
    try {
      if (MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    } catch {
      // Ignore browser quirks on isTypeSupported
    }
  }
  return "";
}

export class FactoryAudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private stream: MediaStream | null = null;
  private startTime = 0;
  private elapsedBeforePause = 0;
  private currentMimeType = "audio/webm";

  public onTimeUpdate?: (elapsedMs: number) => void;
  public onWaveformData?: (dataArray: Uint8Array) => void;

  async start(): Promise<void> {
    this.audioChunks = [];
    this.elapsedBeforePause = 0;

    if (
      typeof window === "undefined" ||
      !window.isSecureContext ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      throw new Error(
        formatMicrophoneError(new Error("Unsupported context")).message
      );
    }

    // Request microphone access (triggers native Android / iOS permission dialog if not yet granted).
    // Fallback to basic { audio: true } if mobile hardware rejects specific constraints.
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err: unknown) {
      const errName = err instanceof DOMException ? err.name : "";
      if (
        errName === "OverconstrainedError" ||
        errName === "ConstraintNotSatisfiedError" ||
        err instanceof TypeError
      ) {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
      } else {
        throw err;
      }
    }

    markMicAuthorized();

    // Set up Web Audio Analyser (optional enhancement; never block recording if AudioContext fails on mobile)
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioContextClass) {
        this.audioContext = new AudioContextClass();
        if (this.audioContext.state === "suspended") {
          await this.audioContext.resume().catch(() => {});
        }
        this.analyser = this.audioContext.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.8;

        this.sourceNode = this.audioContext.createMediaStreamSource(
          this.stream
        );
        this.sourceNode.connect(this.analyser);
      }
    } catch (audioCtxErr) {
      console.warn("Web Audio analyser skipped on mobile device:", audioCtxErr);
    }

    const mime = getSupportedMimeType();
    this.currentMimeType = mime;

    // Progressive MediaRecorder fallback for iOS Safari (audio/mp4) & Android Chrome (audio/webm)
    try {
      const options: MediaRecorderOptions = {
        audioBitsPerSecond: 24000, // 24 kbps speech-optimized
      };
      if (mime) {
        options.mimeType = mime;
      }
      this.mediaRecorder = new MediaRecorder(this.stream, options);
    } catch {
      try {
        this.mediaRecorder = mime
          ? new MediaRecorder(this.stream, { mimeType: mime })
          : new MediaRecorder(this.stream);
      } catch {
        this.mediaRecorder = new MediaRecorder(this.stream);
      }
    }

    if (this.mediaRecorder.mimeType) {
      this.currentMimeType = this.mediaRecorder.mimeType;
    }

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.audioChunks.push(event.data);
      }
    };

    try {
      this.mediaRecorder.start(250); // 250ms timeslice
    } catch {
      this.mediaRecorder.start();
    }
    this.startTime = Date.now();

    this.startAnimationLoop();
  }

  private startAnimationLoop() {
    const dataArray = new Uint8Array(
      this.analyser ? this.analyser.frequencyBinCount : 32
    );

    const tick = () => {
      if (!this.mediaRecorder || this.mediaRecorder.state === "inactive") return;

      if (this.mediaRecorder.state === "recording") {
        if (this.analyser) {
          this.analyser.getByteFrequencyData(dataArray);
          this.onWaveformData?.(dataArray);
        }

        const currentElapsed =
          this.elapsedBeforePause + (Date.now() - this.startTime);
        this.onTimeUpdate?.(currentElapsed);
      }

      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  pause() {
    if (this.mediaRecorder && this.mediaRecorder.state === "recording") {
      this.mediaRecorder.pause();
      this.elapsedBeforePause += Date.now() - this.startTime;
    }
  }

  resume() {
    if (this.mediaRecorder && this.mediaRecorder.state === "paused") {
      this.mediaRecorder.resume();
      this.startTime = Date.now();
    }
  }

  stop(): Promise<{ blob: Blob; durationMs: number; mimeType: string }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error("MediaRecorder not initialized"));
        return;
      }

      const totalDuration =
        this.elapsedBeforePause +
        (this.mediaRecorder.state === "recording"
          ? Date.now() - this.startTime
          : 0);

      const resolvedMime =
        this.mediaRecorder.mimeType || this.currentMimeType || "audio/webm";

      this.mediaRecorder.onstop = () => {
        const finalBlob = new Blob(this.audioChunks, {
          type: resolvedMime,
        });

        // Clean up stream & audio context
        if (this.stream) {
          this.stream.getTracks().forEach((track) => track.stop());
          this.stream = null;
        }
        if (this.sourceNode) {
          this.sourceNode.disconnect();
          this.sourceNode = null;
        }
        if (this.audioContext && this.audioContext.state !== "closed") {
          this.audioContext.close().catch(() => {});
          this.audioContext = null;
        }

        resolve({
          blob: finalBlob,
          durationMs: totalDuration,
          mimeType: resolvedMime,
        });
      };

      if (this.mediaRecorder.state !== "inactive") {
        if (this.mediaRecorder.state === "recording") {
          try {
            this.mediaRecorder.requestData();
          } catch {
            // Ignore if browser flushes automatically on stop
          }
        }
        this.mediaRecorder.stop();
      }
    });
  }
}
