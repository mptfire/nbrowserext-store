// Inspect a CRX3: extension id, manifest version, update_url, signature validity, sha256.
// Uses the shared src/crx3.ts parser (same code the audit pipeline Stage 3 uses).
// Usage: npx tsx scripts/inspect-crx.mjs <file.crx>

import { readFileSync } from "node:fs";
import { parseCrx3, crxIdToExtId, sha256Hex } from "../src/crx3.ts";

const file = process.argv[2];
if (!file) {
  console.error("usage: npx tsx scripts/inspect-crx.mjs <file.crx>");
  process.exit(2);
}
const crx = new Uint8Array(readFileSync(file));
const parsed = parseCrx3(crx);
console.log(
  JSON.stringify(
    {
      file,
      crx_version: 3,
      crx_sha256: sha256Hex(crx),
      extension_id: crxIdToExtId(parsed.crxId),
      signature_valid: parsed.signatureValid,
      manifest_version: parsed.manifest.version,
      update_url: parsed.manifest.update_url ?? null,
      key_present: Boolean(parsed.manifest.key),
    },
    null,
    2
  )
);
