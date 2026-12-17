// Update a catalog copy so its update_channels artifacts match the CRX3 files
// actually shipped for a given base URL (deploy-prod.sh uses this before
// re-signing: prod CRX3 are re-packed with the prod update_url, so their
// sha256 differ from the staging artifacts).
//
// Usage: node scripts/update-catalog-artifacts.mjs <catalog.json> <packages-dir> <base-url>
// - keeps only artifacts whose scrapper-wallet-<version>.crx exists in packages-dir
// - sets crx_sha256 from the file, crx_url = <base>/packages/<file>
// - sets xml_url = <base>/updates/scrapper-wallet.xml
// Plain JS (.mjs).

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

for (const ext of catalog.extensions ?? []) {
  const ch = ext.update_channels?.chromium;
  if (!ch) continue;
  ch.xml_url = `${base}/updates/scrapper-wallet.xml`;
  const kept = [];
  for (const art of ch.artifacts ?? []) {
    const f = join(packagesDir, `scrapper-wallet-${art.version}.crx`);
    if (!existsSync(f)) {
      console.log(`dropped artifact ${art.version} (no file shipped for this base)`);
      continue;
    }
    const sha = createHash("sha256").update(readFileSync(f)).digest("hex");
    kept.push({
      version: art.version,
      crx_url: `${base}/packages/scrapper-wallet-${art.version}.crx`,
      crx_sha256: sha,
    });
    console.log(`artifact ${art.version}: crx_sha256 ${sha}`);
  }
  ch.artifacts = kept;
}

writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
console.log(`updated ${catalogPath} (xml_url ${base}/updates/scrapper-wallet.xml)`);
