import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI, SchemaType, type GenerationConfig } from "@google/generative-ai";
import { getCategoriesSafe } from "@/db";
import { getServerEnv } from "@/lib/serverEnv";

export const runtime = "edge";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function normalizeAudioMime(rawType: string, fileName?: string): string {
  const lower = (rawType || "").split(";")[0].trim().toLowerCase();
  const ext = (fileName || "").toLowerCase();
  if (lower.includes("mp4") || lower.includes("m4a") || ext.endsWith(".mp4") || ext.endsWith(".m4a")) {
    return "audio/mp4";
  }
  if (lower.includes("aac") || ext.endsWith(".aac")) return "audio/aac";
  if (lower.includes("ogg") || ext.endsWith(".ogg")) return "audio/ogg";
  if (lower.includes("wav") || ext.endsWith(".wav")) return "audio/wav";
  if (lower.startsWith("audio/")) return lower;
  return "audio/webm";
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  try {
    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Format request harus multipart/form-data dengan lampiran audio." },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const audio = formData.get("audio");
    const currentDateISO = (formData.get("currentDateISO") as string) || new Date().toISOString();
    const timezoneOffset = (formData.get("timezoneOffset") as string) || "+07:00";

    if (!audio || !(audio instanceof Blob) || audio.size === 0) {
      return NextResponse.json(
        { error: "File rekaman suara kosong atau terlalu singkat. Silakan rekam ulang minimal 1 detik." },
        { status: 400 }
      );
    }

    // 1. Fetch available categories safely and quickly
    const allCategories = await getCategoriesSafe();
    const categoryCatalog = allCategories.map((c) => ({
      id: c.id,
      name: c.name,
      keywords: c.keywords,
    }));

    const geminiApiKey = getServerEnv("GEMINI_API_KEY");

    // Graceful fallback for local dev when GEMINI_API_KEY is not yet supplied
    if (!geminiApiKey) {
      const fallbackTranscript =
        "Pemeriksaan extruder 02 suhu operasi 210°C, timbangan shift pagi menghasilkan 1250 sak karung PP 50kg, getaran motor bearing dinamo perlu dicek besok jam 09.00.";
      return NextResponse.json({
        rawTranscript: fallbackTranscript,
        title: "Pengecekan Extruder 02 Shift Pagi",
        categoryId: allCategories[0]?.id || "cat-produksi",
        formattedContent:
          "• Suhu operasi extruder 02 terpantau normal pada 210°C.\n• Hasil timbangan shift pagi: 1250 sak karung PP 50kg.\n• Terdeteksi getaran pada bearing dinamo motor pendingin; perlu inspeksi lusa.",
        priority: "high",
        dueDateISO: null,
        notice: "GEMINI_API_KEY belum disetel. Menggunakan simulasi multimodal Gemini untuk preview.",
      });
    }

    // 2. Prepare audio buffer & base64
    const audioBuffer = await audio.arrayBuffer();
    const base64Audio = arrayBufferToBase64(audioBuffer);
    const fileName = "name" in audio && typeof audio.name === "string" ? audio.name : "";
    const cleanMime = normalizeAudioMime(audio.type, fileName);

    // 3. Initialize Gemini
    const genAI = new GoogleGenerativeAI(geminiApiKey);

    const schemaConfig: GenerationConfig = {
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          rawTranscript: {
            type: SchemaType.STRING,
            description:
              "Transkripsi kata-per-kata (verbatim) bahasa Indonesia dari audio rekaman. Tulis semua angka, kuantitas, pengukuran, mata uang, dan satuan dalam format numerik presisi (contoh: 53,5 kg, 243V, 1200 sak, 300 m3, pukul 09.00, Rp 1.500.000). Istilah teknis: rafia, extruder, pelletizing, PP, PE, PET, PVC, karung, tonase, voltase, ampere, inverter, VFD, timbangan, shift, gudang, maintenance, dinamo, bearing, SIPA, SKPD.",
          },
          title: {
            type: SchemaType.STRING,
            description: "Maksimal 6 kata, judul operasional tegas, informatif, dan padat.",
          },
          categoryId: {
            type: SchemaType.STRING,
            description: "Pilih ID divisi/kategori yang paling tepat dari daftar kategori yang disediakan.",
          },
          formattedContent: {
            type: SchemaType.STRING,
            description:
              "Poin-poin markdown bahasa Indonesia yang bersih dan rapi. Hapus kata pengisi (eee, anu, terus). JANGAN PERNAH mengubah, membulatkan, atau menghilangkan angka, satuan, waktu, uang, atau kuantitas apapun.",
          },
          noteType: {
            type: SchemaType.STRING,
            format: "enum",
            enum: ["note", "task"],
            description:
              "Pilih 'task' jika audio berisi tugas tindakan, jadwal perbaikan/pengecekan, atau memiliki tenggat waktu/pengingat. Pilih 'note' jika audio hanya berupa catatan informasi biasa, log data, resep, atau arsip tanpa tenggat waktu.",
          },
          priority: {
            type: SchemaType.STRING,
            format: "enum",
            enum: ["normal", "high"],
            description: "Infer 'high' jika ada kata atau nada urgent, penting, segera, rusak, berhenti, bocor, bahaya.",
          },
          dueDateISO: {
            type: SchemaType.STRING,
            description:
              "ISO 8601 string waktu jatuh tempo (WIB +07:00). Terjemahkan ekspresi waktu relatif seperti 'besok jam 9 pagi', 'hari sabtu', 'lusa sore', atau 'tanggal 5' relatif terhadap currentDateISO. Jika tidak disebutkan batas waktu atau noteType adalah 'note', kembalikan string kosong.",
          },
        },
        required: ["rawTranscript", "title", "categoryId", "formattedContent", "noteType", "priority"],
      },
    };

    const systemInstruction = `Anda adalah sekretaris eksekutif operasional pabrik dan industri manufaktur di Indonesia ("eling'no").
Anda menerima rekaman audio suara langsung dari operator / manajer lapangan di lantai produksi yang bising.

TUGAS ANDA:
1. Dengarkan audio secara seksama dan hasilkan transkripsi kata-per-kata yang akurat (rawTranscript). Tulis semua angka, kuantitas, dan satuan ukur (kg, m3, sak, Volt, Ampere, bar, °C, RPM, ton, rupiah) dan nomor mesin/part secara numerik presisi.
2. Buat judul operasional padat (title, maksimal 6 kata).
3. Pilih divisi/kategori (categoryId) HANYA dari daftar kategori yang valid: ${JSON.stringify(categoryCatalog)}.
4. Susun catatan terstruktur (formattedContent) dalam bentuk poin-poin markdown bersih (•), singkirkan kata ragu/pengisi seperti 'eee', 'anu', 'apa itu'. PERTAHANKAN SEMUA ANGKA DAN METRIK DENGAN PRESISI 100%.
5. Tentukan priority ('normal' atau 'high' jika darurat/rusak/urgent).
6. Tentukan dueDateISO jika pekerja menyebutkan batas waktu penyelesaian, dihitung relatif terhadap currentDateISO di zona waktu Asia/Jakarta (WIB +07:00).`;

    const audioPart = {
      inlineData: {
        data: base64Audio,
        mimeType: cleanMime,
      },
    };

    const textPrompt = `Tanggal & Waktu Saat Ini: ${currentDateISO} (Timezone Offset: ${timezoneOffset})
Daftar Kategori Divisi:
${JSON.stringify(categoryCatalog, null, 2)}

Analisis audio rekaman suara operasional terlampir dan berikan output JSON terstruktur sesuai schema.`;

    const candidateModels = [
      "gemini-3.1-flash-lite-preview",
      "gemini-flash-lite-latest",
      "gemini-3.8-flash",
      "gemini-flash-latest",
    ];
    let result = null;
    let lastError: unknown = null;
    let successfulModel = "";

    for (const modelName of candidateModels) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: schemaConfig,
          systemInstruction,
        });

        // 7s per-model timeout to avoid hanging on 503 or throttled endpoints
        result = await withTimeout(
          model.generateContent([audioPart, textPrompt]),
          7000,
          modelName
        );
        if (result) {
          successfulModel = modelName;
          break;
        }
      } catch (err: unknown) {
        lastError = err;
        console.warn(`[VoicePipeline] Model ${modelName} unavailable or timed out, trying next...`, (err as Error)?.message);
      }
    }

    if (!result) {
      throw lastError || new Error("Gemini API service unavailable");
    }

    const responseText = result.response
      .text()
      .replace(/^```json\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(responseText);
    const totalMs = Date.now() - startTime;
    console.log(`[VoicePipeline] Successfully processed audio with ${successfulModel} in ${totalMs}ms`);

    // Validate categoryId
    const validCategory = allCategories.find((c) => c.id === parsed.categoryId);
    const categoryId = validCategory ? validCategory.id : (allCategories[0]?.id || "cat-umum");

    const inferredDue =
      parsed.dueDateISO && parsed.dueDateISO.trim().length > 0 ? parsed.dueDateISO : null;
    const inferredType: "note" | "task" =
      parsed.noteType === "note" && !inferredDue ? "note" : "task";

    return NextResponse.json({
      rawTranscript: parsed.rawTranscript || "",
      title: parsed.title || "Catatan Operasional",
      categoryId,
      noteType: inferredType,
      formattedContent: parsed.formattedContent || parsed.rawTranscript || "",
      priority: parsed.priority === "high" ? "high" : "normal",
      dueDateISO: inferredDue,
      processingTimeMs: totalMs,
      modelUsed: successfulModel,
    });
  } catch (error: unknown) {
    console.error("Process Voice API Error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
