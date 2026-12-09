const PUBLIC_NON_SECRET_DEFAULTS: Record<string, string> = {
  TURSO_DATABASE_URL: "libsql://elingno-gmnxstudio.aws-ap-southeast-1.turso.io",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY:
    "BAzyH4p1wFbW-saQ-Kgx7dHZcdkDQN3mA5PM7am7T0qo1UB_TtCpBvuues291fyJwhc_xAb8eXDxnaujUw-ReAM",
  VAPID_SUBJECT: "mailto:gmnx.studio@gmail.com",
};

const CLOUDFLARE_CONTEXT_SYMBOLS = [
  "__cloudflare-request-context__", // @cloudflare/next-on-pages (Cloudflare Pages)
  "__cloudflare-context__", // @opennextjs/cloudflare (Cloudflare Workers)
];

/**
 * Reads server-side environment variables seamlessly across:
 * 1. Cloudflare Pages (`Symbol.for("__cloudflare-request-context__").env`)
 * 2. Cloudflare Workers (`Symbol.for("__cloudflare-context__").env`)
 * 3. Standard Node.js / Vercel / Edge `process.env`
 * 4. Non-secret public configuration defaults
 *
 * Strips accidental surrounding quotes ("..." or '...') and whitespace.
 */
export function getServerEnv(key: string): string {
  for (const symName of CLOUDFLARE_CONTEXT_SYMBOLS) {
    try {
      const sym = Symbol.for(symName);
      const ctx = (
        globalThis as unknown as Record<
          symbol,
          { env?: Record<string, unknown> } | undefined
        >
      )[sym];
      const val = ctx?.env?.[key];
      if (typeof val === "string" && val.trim().length > 0) {
        return val.trim().replace(/^["']+|["']+$/g, "").trim();
      }
    } catch {
      // Ignore outside Cloudflare runtime
    }
  }

  if (typeof process !== "undefined" && process.env) {
    const procVal = process.env[key];
    if (typeof procVal === "string" && procVal.trim().length > 0) {
      return procVal.trim().replace(/^["']+|["']+$/g, "").trim();
    }
  }

  return PUBLIC_NON_SECRET_DEFAULTS[key] || "";
}
