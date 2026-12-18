// Update a catalog copy for prod deployment: replace staging host prefix with
// prod host in all URLs, prune staging-test CRX artifacts, recompute shas.
// deploy-prod.sh uses this before re-signing.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [catalogPath, packagesDir, baseUrl] = process.argv.slice(2);
if (!catalogPath || !packagesDir || !baseUrl) {
  console.error("usage: node scripts/update-catalog-artifacts.mjs <catalog.json> <packages-dir> <base-url>");
  process.exit(2);
}
const base = baseUrl.replace(/\/$/, "");
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));

// Replace all staging.nbrowserextstore.mptfire.de with nbrowserextstore.mptfire.de
// in every URL field recursively (simple host swap — paths stay correct).
function fixUrls(obj) {
  for (const key in obj) {
    if (typeof obj[key] === "string" && obj[key].includes("staging.nbrowserextstore.mptfire.de")) {
      obj[key] = obj[key].replace(/staging\.nbrowserextstore\.mptfire\.de/g, "nbrowserextstore.mptfire.de");
    } else if (typeof obj[key] === "object" && obj[key] !== null) {
      fixUrls(obj[key]);
    }
  }
}
fixUrls(catalog);

// Prune CRX artifacts to only the version matching the listing, recompute sha from prod files
for (const ext of catalog.extensions ?? []) {
  const ch = ext.update_channels?.chromium;
  if (!ch?.artifacts) continue;
  const prodArt = ch.artifacts.find((a) => a.version === ext.version) ?? ch.artifacts[0];
  const localCrx = join(packagesDir, "scrapper-wallet-" + prodArt.version + ".crx");
  if (existsSync(localCrx)) {
    prodArt.crx_sha256 = createHash("sha256").update(readFileSync(localCrx)).digest("hex");
  }
  ch.artifacts = [prodArt]; // prune to a single prod artifact
  console.log("artifact " + prodArt.version + " -> " + prodArt.crx_sha256.slice(0, 16));
}

writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
console.log("updated " + catalogPath + " (base " + base + ")");
