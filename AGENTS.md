# eling'no — Workspace Engineering & UX Rules

## Branding & Design Invariants
- Visible app name must always be written as **`eling'no`** (lowercase with apostrophe).
- Preserve the Tactile Organic-Neo-Brutalism palette (`#F4F3EE` canvas, `#E4F65B` lime, `#223309` forest olive, `#1A1B18` charcoal, `#E5E4DE` stone) and self-hosted `Plus Jakarta Sans` (`next/font/local` `.woff2`). Never reintroduce `next/font/google`.
- Always compute badge text contrast dynamically via `getContrastTextClass(colorHex)` from `src/lib/colorContrast.ts` whenever rendering user-colored division chips or icons.

## Mobile / iPhone 13 Standalone PWA UX
- Keep all scrollbars hidden globally (`globals.css`) for a native app feel.
- Respect iOS notch and Home Indicator safe areas using `.safe-pt-header`, `.safe-pt-timeline`, `.safe-bottom-dock`, `.safe-pb-sheet`, and `.safe-sheet-max-h` whenever `viewportFit: "cover"` is active. Keep mobile form inputs at `>= 16px` on `< 640px` screens to prevent iOS auto-zoom.
- Wrap all bottom drawers/modals in `SwipeableBottomSheet` (`src/components/SwipeableBottomSheet.tsx`) so users can swipe down to dismiss without pressing `X`.
- Division filter buttons on `HomeScreen` must stay in a vertical multi-row layout (no horizontal scroll) with persistent per-division note counts computed client-side across all relevant notes (never reset other divisions' counts to `0` when filtering).
- Never auto-open microphone permission prompts on app launch. Request microphone access only on explicit user action and persist grant state in `localStorage`.

## Cloudflare Pages Edge & Deployment Guardrails
- Every route under `src/app/api/**` must export `export const runtime = "edge";`.
- Database access must use `@libsql/client/web` and `drizzle-orm/libsql/web` with per-request client creation (`src/db/index.ts`) and environment resolution via `getServerEnv()` (`src/lib/serverEnv.ts`).
- Web Push sending on the server must use Web Crypto (`src/lib/edgeWebPush.ts`), never Node's `web-push` module inside Edge routes.
- Whenever modifying static UI or caching behavior, increment `CACHE_NAME` in `public/sw.js`.
- Before pushing to `origin/main`, verify `npm run build` succeeds and `package.json` / `package-lock.json` are in sync for Cloudflare Pages `npm ci`.
