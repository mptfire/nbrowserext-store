// @ts-check
import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import path from "node:path";

// Static-only, no analytics, no third-party requests (handover §3.1).
// Tailwind is compiled at build time (mockup's CDN script removed, §3.3).
// Staging builds: PUBLIC_BASE_URL=https://staging.nbrowserextstore.mptfire.de PUBLIC_STAGING=true npm run build
// Prod builds (deploy-prod.sh): PUBLIC_DIR=<assembled public> PUBLIC_BASE_URL=https://nbrowserextstore.mptfire.de
const publicDir = process.env.PUBLIC_DIR ? path.resolve(process.env.PUBLIC_DIR) : undefined;

export default defineConfig({
  site: process.env.PUBLIC_BASE_URL ?? "https://nbrowserextstore.mptfire.de",
  trailingSlash: "always",
  ...(publicDir ? { publicDir } : {}),
  integrations: [tailwind()],
});
