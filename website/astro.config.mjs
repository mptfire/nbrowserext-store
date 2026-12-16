// @ts-check
import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";

// Static-only, no analytics, no third-party requests (handover §3.1).
// Tailwind is compiled at build time (mockup's CDN script removed, §3.3).
export default defineConfig({
  site: "https://nbrowserextstore.firewisp.de",
  integrations: [tailwind()],
});
