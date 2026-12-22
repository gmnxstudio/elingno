import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI, SchemaType, type GenerationConfig } from "@google/generative-ai";
import { getCategoriesSafe } from "@/db";
import { getServerEnv } from "@/lib/serverEnv";

export const runtime = "edge";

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
    const body = await req.json();
    const { transcript, currentDateISO, timezoneOffset } = body;

    if (!transcript || typeof transcript !== "string") {
      return NextResponse.json({ error: "Missing or invalid transcript" }, { status: 400 });
    }

    // 1. Fetch available categories safely and quickly
    const allCategories = await getCategoriesSafe();
    const categoryCatalog = allCategories.map((c) => ({
      id: c.id,
      name: c.name,
      keywords: c.keywords,
    }));

    const geminiApiKey = getServerEnv("GEMINI_API_KEY");

    // Fallback if GEMINI_API_KEY is not configured yet
    if (!geminiApiKey) {
      const lower = transcript.toLowerCase();
      let matchedCategory = allCategories[0]?.id || "cat-umum";

      for (const cat of allCategories) {
        const kws = (cat.keywords || "").split(",").map((k) => k.trim().toLowerCase());
        if (kws.some((k) => k && lower.includes(k))) {
          matchedCategory = cat.id;
          break;
        }
      }

      const isHighPriority =
        lower.includes("urgent") ||
        lower.includes("penting") ||
        lower.includes("segera") ||
        lower.includes("rusak") ||
        lower.includes("berhenti") ||
        lower.includes("bocor");

      return NextResponse.json({
        title: transcript.slice(0, 45) + (transcript.length > 45 ? "..." : ""),
        categoryId: matchedCategory,
        formattedContent: `• Transkrip: ${transcript}\n• Status operasional dicatat secara presisi.`,
        priority: isHighPriority ? "high" : "normal",
        dueDateISO: null,
        notice: "GEMINI_API_KEY belum disetel. Menggunakan penataan heuristik lokal.",
      });
    }

    const genAI = new GoogleGenerativeAI(geminiApiKey);

    const schemaConfig: GenerationConfig = {
      responseMimeType: "application/json",
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          title: {
            type: SchemaType.STRING,
            description: "Maksimal 6 kata, judul operasional tegas dan padat.",
          },
          categoryId: {
            type: SchemaType.STRING,
            description: "Pilih ID divisi/kategori yang paling tepat dari daftar yang disediakan.",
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
              "Pilih 'task' jika teks berisi tugas tindakan atau tenggat waktu/pengingat. Pilih 'note' jika hanya catatan informasi biasa tanpa tenggat waktu.",
          },
          priority: {
            type: SchemaType.STRING,
            format: "enum",
            enum: ["normal", "high"],
            description: "Infer 'high' jika ada kata urgent, penting, segera, rusak, berhenti, bahaya.",
          },
          dueDateISO: {
            type: SchemaType.STRING,
            description:
              "ISO 8601 string waktu jatuh tempo (WIB +07:00). Terjemahkan ekspresi waktu relatif seperti 'besok jam 9 pagi', 'hari sabtu', 'lusa sore', atau 'tanggal 5' relatif terhadap currentDateISO. Jika tidak disebutkan batas waktu, kembalikan string kosong.",
          },
        },
        required: ["title", "categoryId", "formattedContent", "noteType", "priority"],
      },
    };

    const systemInstruction = `Anda adalah sekretaris eksekutif operasional pabrik dan industri manufaktur di Indonesia ("eling'no").
Tugas Anda merapikan transkrip suara kasar pekerja/manajer pabrik menjadi catatan kerja terstruktur dan presisi.

ATURAN WAJIB:
1. Angka, kuantitas, satuan ukur (kg, m3, sak, Volt, Ampere, bar, °C, RPM, ton, rupiah) dan nomor mesin/part HARUS DIPERTAHANKAN 100% PERSIS DAN PRESISI.
2. Format formattedContent dalam bullet points (•) bahasa Indonesia profesional tanpa kata-kata ragu (eee, anu, mmm, apa itu).
3. dueDateISO: jika diucapkan waktu (misal "tolong dicek besok sebelum jam 10 pagi", "selesaikan hari jumat"), hitung tanggal ISO dari currentDateISO di zona waktu Asia/Jakarta (WIB). Jika tidak ada batas waktu, kosongkan.
4. Pilih categoryId HANYA dari daftar kategori yang valid: ${JSON.stringify(categoryCatalog)}.`;

    const prompt = `Tanggal & Waktu Saat Ini: ${currentDateISO || new Date().toISOString()} (Timezone Offset: ${timezoneOffset || "+07:00"})
Daftar Kategori Tersedia:
${JSON.stringify(categoryCatalog, null, 2)}

Transkrip Suara:
"${transcript}"`;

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

        result = await withTimeout(model.generateContent(prompt), 7000, modelName);
        if (result) {
          successfulModel = modelName;
          break;
        }
      } catch (err: unknown) {
        lastError = err;
        console.warn(`[StructurePipeline] Model ${modelName} unavailable or timed out, falling back...`, (err as Error)?.message);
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

    // Validate categoryId
    const validCategory = allCategories.find((c) => c.id === parsed.categoryId);
    const categoryId = validCategory ? validCategory.id : (allCategories[0]?.id || "cat-umum");

    const inferredDue =
      parsed.dueDateISO && parsed.dueDateISO.trim().length > 0 ? parsed.dueDateISO : null;
    const inferredType: "note" | "task" =
      parsed.noteType === "note" && !inferredDue ? "note" : "task";

    return NextResponse.json({
      rawTranscript: transcript,
      title: parsed.title || "Catatan Operasional",
      categoryId,
      noteType: inferredType,
      formattedContent: parsed.formattedContent || transcript,
      priority: parsed.priority === "high" ? "high" : "normal",
      dueDateISO: inferredDue,
      processingTimeMs: totalMs,
      modelUsed: successfulModel,
    });
  } catch (error: unknown) {
    console.error("Structure API Error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
