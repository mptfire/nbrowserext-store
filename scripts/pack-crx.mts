// CRX3 packer — uses the shared src/crx3.ts module (same code the audit
// pipeline Stage 3 verifies). Runs via tsx (TS import).
//
// Usage:
//   CRX_KEY_B64=<base64 pkcs8 DER> npx tsx scripts/pack-crx.mjs \
//     --src <zip> --out <file.crx> [--version <x>] [--update-url <url>]

import { readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { unzipSync } from "fflate";
import { packCrx3, parseCrx3, crxIdToExtId, sha256Hex } from "../src/crx3.ts";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : ""]);
    return acc;
  }, [])
);

const src = resolve(String(args.src ?? ""));
const out = resolve(String(args.out ?? ""));
if (!args.src || !args.out) {
  console.error("usage: CRX_KEY_B64=... npx tsx scripts/pack-crx.mjs --src <zip> --out <out.crx> [--version X] [--update-url URL]");
  process.exit(2);
}

const keyB64 = process.env.CRX_KEY_B64;
if (!keyB64) {
  console.error("CRX_KEY_B64 not set (base64 PKCS8 DER)");
  process.exit(2);
}
const pkcs8 = Buffer.from(keyB64, "base64");

const zip = new Uint8Array(readFileSync(src));
const entries: Record<string, Uint8Array> = {};
for (const [name, data] of Object.entries(unzipSync(zip))) entries[name] = data;

const crx = packCrx3(entries, pkcs8, {
  version: args.version,
  updateUrl: args["update-url"],
});
writeFileSync(out, crx);

const parsed = parseCrx3(crx);
const extId = crxIdToExtId(parsed.crxId);

console.log(`extension_id: ${extId}`);
console.log(`manifest_version: ${parsed.manifest.version}`);
console.log(`update_url: ${parsed.manifest.update_url ?? "(none)"}`);
console.log(`zip_sha256: ${sha256Hex(parsed.zip)}`);
console.log(`crx_sha256: ${sha256Hex(new Uint8Array(crx))}`);
console.log(`crx_size: ${crx.length}`);
console.log(`out: ${basename(out)}`);
