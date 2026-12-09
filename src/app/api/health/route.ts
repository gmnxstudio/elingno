import { NextResponse } from "next/server";
import { ensureSchema, getDb } from "@/db";
import { categories } from "@/db/schema";
import { getServerEnv } from "@/lib/serverEnv";

export const runtime = "edge";

export async function GET() {
  const envStatus = {
    TURSO_DATABASE_URL: Boolean(getServerEnv("TURSO_DATABASE_URL")),
    TURSO_AUTH_TOKEN: Boolean(getServerEnv("TURSO_AUTH_TOKEN")),
    GEMINI_API_KEY: Boolean(getServerEnv("GEMINI_API_KEY")),
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: Boolean(
      getServerEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY") || getServerEnv("VAPID_PUBLIC_KEY")
    ),
    VAPID_PRIVATE_KEY: Boolean(getServerEnv("VAPID_PRIVATE_KEY")),
  };

  let dbConnected = false;
  let categoriesCount = 0;
  let dbMessage = "OK";

  try {
    await ensureSchema();
    const rows = await getDb().select({ id: categories.id }).from(categories);
    dbConnected = true;
    categoriesCount = rows.length;
  } catch (err: unknown) {
    dbConnected = false;
    dbMessage = err instanceof Error ? err.message : "Database error";
  }

  return NextResponse.json({
    ok: dbConnected,
    envConfigured: envStatus,
    database: {
      connected: dbConnected,
      categoriesCount,
      message: dbMessage,
    },
    timestamp: new Date().toISOString(),
  });
}
