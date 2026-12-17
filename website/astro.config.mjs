// @ts-check
import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";

// Static-only, no analytics, no third-party requests (handover §3.1).
// Tailwind is compiled at build time (mockup's CDN script removed, §3.3).
// Staging builds: PUBLIC_BASE_URL=https://staging.nbrowserextstore.mptfire.de PUBLIC_STAGING=true npm run build
export default defineConfig({
  site: process.env.PUBLIC_BASE_URL ?? "https://nbrowserextstore.mptfire.de",
  integrations: [tailwind()],
});
