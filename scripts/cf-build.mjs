import { execSync } from "node:child_process";

const isCloudflarePagesOuterBuild =
  process.env.CF_PAGES === "1" &&
  process.env.VERCEL !== "1" &&
  process.env.__CF_NOP_ACTIVE !== "1";

if (isCloudflarePagesOuterBuild) {
  console.log("[cf-build] Cloudflare Pages detected -> building .vercel/output/static via @cloudflare/next-on-pages...");
  execSync("npx @cloudflare/next-on-pages", {
    stdio: "inherit",
    env: {
      ...process.env,
      __CF_NOP_ACTIVE: "1",
    },
  });
} else {
  execSync("npx next build", {
    stdio: "inherit",
  });
}
