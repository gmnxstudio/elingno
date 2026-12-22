import { createClient, type Client } from "@libsql/client/web";
import { drizzle } from "drizzle-orm/libsql/web";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { getServerEnv } from "@/lib/serverEnv";

type DatabaseInstance = LibSQLDatabase<typeof schema> & { $client: Client };

/**
 * Creates a lightweight stateless HTTP client per invocation to respect
 * Cloudflare Workers (`workerd`) per-request I/O isolation rules.
 */
export function getClient(): Client {
  const url = getServerEnv("TURSO_DATABASE_URL");
  const authToken = getServerEnv("TURSO_AUTH_TOKEN");

  if (!url) {
    throw new Error(
      "TURSO_DATABASE_URL belum diatur di Cloudflare Workers. Buka Cloudflare Dashboard → Workers & Pages → elingno → Settings → Variables and Secrets, tambahkan TURSO_DATABASE_URL & TURSO_AUTH_TOKEN, lalu klik Deploy."
    );
  }

  return createClient({
    url,
    authToken: authToken.length > 0 ? authToken : undefined,
  });
}

export function getDb(): DatabaseInstance {
  return drizzle(getClient(), { schema });
}

// Lazy proxy so top-level module imports never crash serverless cold-starts or static build steps
export const db = new Proxy({} as DatabaseInstance, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

let isSchemaEnsured = false;

export async function getCategoriesSafe() {
  await ensureSchema();
  return await getDb().select().from(schema.categories);
}

export async function ensureSchema() {
  if (isSchemaEnsured) return;

  const c = getClient();

  // Fast-path: 1 lightweight query when schema, note_type column & categories already exist
  let needsInitOrSeed = false;
  try {
    const catCheck = await c.execute("SELECT COUNT(*) as count FROM categories;");
    const count = Number(catCheck.rows[0]?.count ?? 0);
    if (count > 0) {
      try {
        await c.execute("SELECT note_type FROM notes LIMIT 1;");
      } catch (colErr: unknown) {
        const colMsg = colErr instanceof Error ? colErr.message : String(colErr);
        if (/no such column/i.test(colMsg)) {
          await c.execute(
            "ALTER TABLE notes ADD COLUMN note_type TEXT NOT NULL DEFAULT 'task';"
          );
          await c.execute(
            "CREATE INDEX IF NOT EXISTS notes_type_idx ON notes(note_type);"
          );
        } else if (/no such table/i.test(colMsg)) {
          needsInitOrSeed = true;
        } else {
          throw colErr;
        }
      }
      if (!needsInitOrSeed) {
        isSchemaEnsured = true;
        return;
      }
    } else {
      needsInitOrSeed = true;
    }
  } catch (checkErr: unknown) {
    const msg = checkErr instanceof Error ? checkErr.message : String(checkErr);
    if (/no such table/i.test(msg)) {
      needsInitOrSeed = true;
    } else {
      console.error("Turso DB connection check failed:", checkErr);
      throw new Error(`Koneksi database Turso gagal: ${msg}`);
    }
  }

  if (!needsInitOrSeed) return;

  // Create schema tables & indexes in a single batch round-trip
  await c.batch(
    [
      `CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color_hex TEXT NOT NULL,
        icon TEXT NOT NULL,
        keywords TEXT,
        created_at INTEGER NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
        note_type TEXT NOT NULL DEFAULT 'task',
        title TEXT NOT NULL,
        raw_transcript TEXT,
        formatted_content TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        priority TEXT NOT NULL DEFAULT 'normal',
        progress INTEGER NOT NULL DEFAULT 0,
        due_date INTEGER,
        reminder_sent INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS note_updates (
        id TEXT PRIMARY KEY,
        note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'voice',
        created_at INTEGER NOT NULL
      );`,
      `CREATE TABLE IF NOT EXISTS push_subscriptions (
        id TEXT PRIMARY KEY,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        device_label TEXT,
        created_at INTEGER NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS notes_status_idx ON notes(status);`,
      `CREATE INDEX IF NOT EXISTS notes_type_idx ON notes(note_type);`,
      `CREATE INDEX IF NOT EXISTS notes_due_date_idx ON notes(due_date);`,
      `CREATE INDEX IF NOT EXISTS notes_category_idx ON notes(category_id);`,
      `CREATE INDEX IF NOT EXISTS note_updates_note_id_idx ON note_updates(note_id);`,
    ],
    "write"
  );

  // Seed default categories if table is empty
  const catCheck = await c.execute("SELECT COUNT(*) as count FROM categories;");
  const count = Number(catCheck.rows[0]?.count ?? 0);

  if (count === 0) {
    const now = Date.now();
    const defaultCategories = [
      {
        id: "cat-produksi",
        name: "Produksi",
        colorHex: "#E4F65B",
        icon: "Factory",
        keywords: "mesin, extruder, pelletizing, tonase, shift, output, sak, kg, rafia, pe, pp",
        createdAt: now,
      },
      {
        id: "cat-maintenance",
        name: "Maintenance",
        colorHex: "#D97706",
        icon: "Wrench",
        keywords: "dinamo, bearing, vfd, inverter, motor, rusak, oli, pelumas, overhaul, baut, sparepart",
        createdAt: now + 1,
      },
      {
        id: "cat-gudang",
        name: "Gudang & Stok",
        colorHex: "#0284C7",
        icon: "Package",
        keywords: "karung, stok, pallet, forklift, muat, kirim, raw material, penerimaan, barang jadi",
        createdAt: now + 2,
      },
      {
        id: "cat-kelistrikan",
        name: "Kelistrikan",
        colorHex: "#DC2626",
        icon: "Zap",
        keywords: "voltase, ampere, panel, trafo, mcb, pln, genset, kabel, korslet, tegangan, daya",
        createdAt: now + 3,
      },
      {
        id: "cat-hr",
        name: "HR & Personalia",
        colorHex: "#223309",
        icon: "Users",
        keywords: "operator, lembur, absensi, izin, sakit, seragam, safety, k3, shift kerja, pengawas",
        createdAt: now + 4,
      },
      {
        id: "cat-umum",
        name: "Umum & Legal",
        colorHex: "#1A1B18",
        icon: "ClipboardList",
        keywords: "kebersihan, sipa, skpd, limbah, audit, tamu, kantor, inspeksi, dokumen",
        createdAt: now + 5,
      },
    ];

    await c.batch(
      defaultCategories.map((cat) => ({
        sql: `INSERT OR IGNORE INTO categories (id, name, color_hex, icon, keywords, created_at)
              VALUES (?, ?, ?, ?, ?, ?);`,
        args: [cat.id, cat.name, cat.colorHex, cat.icon, cat.keywords, cat.createdAt],
      })),
      "write"
    );
  }

  isSchemaEnsured = true;
}
