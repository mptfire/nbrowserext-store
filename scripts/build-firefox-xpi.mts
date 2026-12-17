// Firefox XPI builder — injects browser_specific_settings.gecko.update_url into
// the manifest and repacks deterministically (sorted entries, fixed mtimes).
// The unsigned XPI installs on Firefox with xpinstall.signatures.required=false
// (Dev/Nightly/ESR or per-profile); release Firefox requires AMO signing.
//
// Usage:
//   npx tsx scripts/build-firefox-xpi.mts --src <xpi> --out <out.xpi> \
//     --update-url <https://…/updates.json> [--version <gecko version>]

import { readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";
import { sha256Hex } from "../src/crx3.ts";

const MTIME_MS = 1767225600 * 1000; // 2026-01-01T00:00:00Z

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc: [string, string][], a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : ""]);
    return acc;
  }, [])
);

const src = resolve(String(args.src ?? ""));
const out = resolve(String(args.out ?? ""));
if (!args.src || !args.out || !args["update-url"]) {
  console.error("usage: npx tsx scripts/build-firefox-xpi.mts --src <xpi> --out <out.xpi> --update-url <url> [--version v]");
  process.exit(2);
}

const zip = new Uint8Array(readFileSync(src));
const entries: Record<string, Uint8Array> = {};
for (const [name, data] of Object.entries(unzipSync(zip))) entries[name] = data;

const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
manifest.browser_specific_settings = manifest.browser_specific_settings ?? {};
manifest.browser_specific_settings.gecko = manifest.browser_specific_settings.gecko ?? {};
manifest.browser_specific_settings.gecko.update_url = String(args["update-url"]);
if (args.version) manifest.version = String(args.version);
manifest.data_collection_permissions =
  manifest.data_collection_permissions ??
  manifest.browser_specific_settings.gecko.data_collection_permissions ??
  { required: ["none"] };
entries["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));

const packed: Record<string, [Uint8Array, { mtime: number }]> = {};
for (const name of Object.keys(entries).sort()) packed[name] = [entries[name], { mtime: MTIME_MS }];
const xpi = Buffer.from(zipSync(packed, { level: 6 }));
writeFileSync(out, xpi);

const gecko = manifest.browser_specific_settings.gecko;
console.log(`gecko_id: ${gecko.id}`);
console.log(`update_url: ${gecko.update_url}`);
console.log(`manifest_version: ${manifest.version}`);
console.log(`dcp: ${gecko.data_collection_permissions ? JSON.stringify(gecko.data_collection_permissions) : "(absent)"}`);
console.log(`xpi_sha256: ${sha256Hex(new Uint8Array(xpi))}`);
console.log(`xpi_size: ${xpi.length}`);
console.log(`out: ${basename(out)}`);
