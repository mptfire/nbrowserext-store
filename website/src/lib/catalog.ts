// Build-time catalog loader for the store pages. Prefers the deployment's own
// catalog (PUBLIC_DIR/catalog.json for prod builds, website/public/catalog.json
// for staging builds), falling back to the repo catalog.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

export function loadCatalog(): any {
  const candidates = [
    process.env.PUBLIC_DIR ? path.join(process.env.PUBLIC_DIR, "catalog.json") : null,
    path.join(process.cwd(), "public", "catalog.json"),
    path.join(process.cwd(), "..", "catalog", "catalog.json"),
  ].filter(Boolean) as string[];
  for (const p of candidates) if (existsSync(p)) return JSON.parse(readFileSync(p, "utf8"));
  throw new Error("catalog.json not found at build time");
}
