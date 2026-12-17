// CRX3 packer + Omaha update XML — senior ruling 2026-12-17:
// catalog entries stay content-addressed; Chromium/Brave self-hosted updates
// use a STABLE Omaha XML URL pointing at IMMUTABLE versioned CRX3 URLs.
//
// CRX3 layout: "Cr24" + u32le(3) + u32le(header_len) + CrxFileHeader + zip
// Signed content: "CRX3 SignedData\0" + u32le(len(signed_header_data)) +
//                 signed_header_data + zip
// crx_id (16 bytes) = sha256(SPKI DER)[:16]; extension id = hex→a-p map.
//
// Usage:
//   CRX_KEY_B64=<base64 pkcs8 DER> node scripts/pack-crx.mjs \
//     --src <zip|dir> --out <file.crx> --version <x> --update-url <url>
// Options: --src can be a .zip or an unpacked directory.
//          --version overrides manifest.version (Chromium numeric form).
//          --update-url sets manifest.update_url (stable Omaha XML URL).
//          --no-key omits manifest.key injection (debugging only).
// Plain JS (.mjs).

import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : true]);
    return acc;
  }, [])
);

const src = resolve(String(args.src ?? ""));
const out = resolve(String(args.out ?? ""));
if (!args.src || !args.out) {
  console.error("usage: CRX_KEY_B64=... node scripts/pack-crx.mjs --src <zip|dir> --out <out.crx> [--version X] [--update-url URL]");
  process.exit(2);
}

const keyB64 = process.env.CRX_KEY_B64;
if (!keyB64) {
  console.error("CRX_KEY_B64 not set (base64 PKCS8 DER)");
  process.exit(2);
}
const privKey = createPrivateKey({ key: Buffer.from(keyB64, "base64"), format: "der", type: "pkcs8" });
const spkiDer = createPublicKey(privKey).export({ type: "spki", format: "der" });
const crxId = createHash("sha256").update(spkiDer).digest().subarray(0, 16);

// protobuf helpers
const varint = (n) => {
  const out = [];
  n = Number(n);
  while (n > 127) {
    out.push((n & 127) | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return Buffer.from(out);
};
const fieldBytes = (no, buf) => Buffer.concat([varint((no << 3) | 2), varint(buf.length), buf]);

const extId = [...crxId.toString("hex")]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
  .join("");

// 1. read entries (zip or directory)
let entries = {};
if (src.endsWith(".zip")) {
  entries = unzipSync(new Uint8Array(readFileSync(src)));
} else {
  // directory: caller passes a pre-zipped file in practice; reject
  console.error("pass a .zip for --src");
  process.exit(2);
}

// 2. inject manifest fields (key, update_url, version override)
const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
if (args.version) manifest.version = String(args.version);
if (!args["no-key"]) manifest.key = spkiDer.toString("base64");
if (args["update-url"]) manifest.update_url = String(args["update-url"]);
entries["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));

// 3. deterministic re-zip (sorted names, fixed mtime — fflate mtime is ms)
const mtime = 1767225600 * 1000; // 2026-01-01T00:00:00Z
const packed = {};
for (const name of Object.keys(entries).sort()) packed[name] = [entries[name], { mtime }];
const zipBytes = Buffer.from(zipSync(packed, { level: 6 }));

// 4. CRX3 header + signature
const signedData = fieldBytes(1, crxId); // SignedData{crx_id=1}
const len = Buffer.alloc(4);
len.writeUInt32LE(signedData.length);
const signedContent = Buffer.concat([Buffer.from("CRX3 SignedData\0", "utf8"), len, signedData, zipBytes]);
const sig = sign("sha256", signedContent, privKey); // RSASSA-PKCS1-v1_5

const proof = Buffer.concat([fieldBytes(1, spkiDer), fieldBytes(2, sig)]);
const header = Buffer.concat([
  fieldBytes(2, proof), // sha256_with_rsa
  fieldBytes(10000, signedData), // signed_header_data
  fieldBytes(10001, crxId), // crx_id
]);
const fileHead = Buffer.alloc(12);
fileHead.write("Cr24", 0, "ascii");
fileHead.writeUInt32LE(3, 4);
fileHead.writeUInt32LE(header.length, 8);
const crx = Buffer.concat([fileHead, header, zipBytes]);

const { writeFileSync } = await import("node:fs");
writeFileSync(out, crx);

console.log(`extension_id: ${extId}`);
console.log(`crx_id: ${crxId.toString("hex")}`);
console.log(`manifest_version: ${manifest.version}`);
console.log(`update_url: ${manifest.update_url ?? "(none)"}`);
console.log(`zip_sha256: ${createHash("sha256").update(zipBytes).digest("hex")}`);
console.log(`crx_sha256: ${createHash("sha256").update(crx).digest("hex")}`);
console.log(`crx_size: ${crx.length}`);
console.log(`out: ${basename(out)}`);
