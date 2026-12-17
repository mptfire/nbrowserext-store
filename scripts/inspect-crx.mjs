// Inspect a CRX3: prints extension id, manifest version, update_url, sha256.
// Used by deploy-prod.sh as a guard (no staging URL in a prod CRX3) and for
// review evidence. Plain JS (.mjs).
//
// Usage: node scripts/inspect-crx.mjs <file.crx>

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/inspect-crx.mjs <file.crx>");
  process.exit(2);
}
const crx = readFileSync(file);
if (crx.subarray(0, 4).toString("ascii") !== "Cr24") throw new Error("not a CRX3 (bad magic)");
const version = crx.readUInt32LE(4);
const headerLen = crx.readUInt32LE(8);
const zip = crx.subarray(12 + headerLen);
const manifest = JSON.parse(strFromU8(unzipSync(new Uint8Array(zip))["manifest.json"]));
console.log(
  JSON.stringify(
    {
      file,
      crx_version: version,
      crx_sha256: createHash("sha256").update(crx).digest("hex"),
      manifest_version: manifest.version,
      update_url: manifest.update_url ?? null,
      key_present: Boolean(manifest.key),
    },
    null,
    2
  )
);
