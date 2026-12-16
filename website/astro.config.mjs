// @ts-check
import { defineConfig } from "astro/config";

// Static-only, no analytics, no third-party requests (handover §3.1).
// TODO(review L2): host must support custom response headers so the strict
// CSP from handover §3.1 ships in production (Cloudflare Pages _headers / nginx).
export default defineConfig({
  site: "https://nbrowserext.example",
});
