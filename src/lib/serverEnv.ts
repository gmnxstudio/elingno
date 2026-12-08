/**
 * Reads server-side environment variables seamlessly across:
 * 1. Cloudflare Workers / OpenNext (`globalThis[Symbol.for("__cloudflare-context__")].env`)
 * 2. Standard Node.js / Vercel / local `.env.local` (`process.env`)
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

  return "";
}
