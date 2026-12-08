const PUBLIC_NON_SECRET_DEFAULTS: Record<string, string> = {
  TURSO_DATABASE_URL: "libsql://elingno-gmnxstudio.aws-ap-southeast-1.turso.io",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY:
    "BAzyH4p1wFbW-saQ-Kgx7dHZcdkDQN3mA5PM7am7T0qo1UB_TtCpBvuues291fyJwhc_xAb8eXDxnaujUw-ReAM",
  VAPID_SUBJECT: "mailto:gmnx.studio@gmail.com",
};

/**
 * Reads server-side environment variables seamlessly across:
 * 1. Cloudflare Workers / OpenNext (`globalThis[Symbol.for("__cloudflare-context__")].env`)
 * 2. Standard Node.js / Vercel / local `.env.local` (`process.env`)
 * 3. Non-secret public configuration defaults (immune to Wrangler plaintext var resets)
 *
 * Also strips accidental surrounding quotes ("..." or '...') and whitespace.
 */
export function getServerEnv(key: string): string {
  try {
    const cfSymbol = Symbol.for("__cloudflare-context__");
    const cfContext = (
      globalThis as unknown as Record<
        symbol,
        { env?: Record<string, unknown> } | undefined
      >
    )[cfSymbol];
    const cfVal = cfContext?.env?.[key];
    if (typeof cfVal === "string" && cfVal.trim().length > 0) {
      return cfVal.trim().replace(/^["']+|["']+$/g, "").trim();
    }
  } catch {
    // Ignore when running outside Cloudflare Workers context
  }

  if (typeof process !== "undefined" && process.env) {
    const procVal = process.env[key];
    if (typeof procVal === "string" && procVal.trim().length > 0) {
      return procVal.trim().replace(/^["']+|["']+$/g, "").trim();
    }
  }

  return PUBLIC_NON_SECRET_DEFAULTS[key] || "";
}
