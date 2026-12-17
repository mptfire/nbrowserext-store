// Verify a catalog offline: detached signature over the RFC 8785 payload with
// a PINNED catalog pubkey, then (optionally) every package hash against its
// real package_url. The "Verify it yourself" tool (handover §3.2 exit test).
//
// Usage:
//   node scripts/verify-catalog.mjs [catalog path] --pinned <npub> [--verify-packages]
//   PINNED_CATALOG_PUBKEY=<npub> node scripts/verify-catalog.mjs
// Exit 0 = signature valid (and all package hashes match, with --verify-packages).
// Plain JS (.mjs).

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";
import { canonicalize } from "json-canonicalize";

// same contract as src/verify.ts catalogSigningPayload: RFC 8785 canonical
// JSON of the catalog with `signature` removed.
const catalogSigningPayload = (catalog) => {
  const { signature: _sig, ...payload } = catalog;
  return new TextEncoder().encode(canonicalize(payload));
};

const argv = process.argv.slice(2);
const path = argv[0] && !argv[0].startsWith("--") ? argv[0] : "catalog/catalog.json";
const pinnedIdx = argv.indexOf("--pinned");
const pinned = pinnedIdx >= 0 ? argv[pinnedIdx + 1] : process.env.PINNED_CATALOG_PUBKEY;
const verifyPackages = argv.includes("--verify-packages");

if (!pinned) {
  console.error("usage: node scripts/verify-catalog.mjs [catalog] --pinned <npub> [--verify-packages]");
  process.exit(2);
}

const npubToXOnly = (npub) => {
  const d = bech32.decode(npub);
  if (d.prefix !== "npub") throw new Error("not an npub");
  return new Uint8Array(bech32.fromWords(d.words));
};

const catalog = JSON.parse(readFileSync(path, "utf8"));
if (catalog.canonicalization !== "RFC8785") {
  console.error(`canonicalization ${catalog.canonicalization} is not RFC8785`);
  process.exit(1);
}
if (catalog.catalog_pubkey !== pinned) {
  console.error(`catalog_pubkey ${catalog.catalog_pubkey} does not match pinned ${pinned}`);
  process.exit(1);
}
if (typeof catalog.signature !== "string") {
  console.error("catalog has no signature");
  process.exit(1);
}

const message = catalogSigningPayload(catalog);
const digest = createHash("sha256").update(message).digest();
const sigOk = schnorr.verify(Buffer.from(catalog.signature, "base64"), digest, npubToXOnly(pinned));
console.log(`signature: ${sigOk ? "VALID" : "INVALID"} (pinned ${pinned})`);
if (!sigOk) process.exit(1);

let failures = 0;
if (catalog.stale_after && new Date(catalog.stale_after).getTime() < Date.now()) {
  console.log(`stale: catalog expired at ${catalog.stale_after}`);
  failures++;
}
for (const ext of catalog.extensions ?? []) {
  if (ext.revoked) {
    console.log(`listing: ${ext.id} ${ext.version} — REVOKED${ext.revoked_reason ? " (" + ext.revoked_reason + ")" : ""} — skip verify`);
    continue;
  }
  console.log(`listing: ${ext.id} ${ext.version} (${ext.targets.join(",")})`);
  if (!verifyPackages) continue;
  const res = await fetch(ext.package_url);
  if (!res.ok) {
    console.log(`  package: FETCH FAILED ${res.status}`);
    failures++;
    continue;
  }
  const bytes = Buffer.from(await res.arrayBuffer());
  const actual = createHash("sha256").update(bytes).digest("hex");
  const ok = actual === ext.sha256;
  console.log(`  package: ${ok ? "HASH OK" : "HASH MISMATCH"} ${actual} (${bytes.length} bytes)`);
  if (!ok) failures++;

  // Senior review 2026-12-17: every CRX3 served by the Omaha XML must match a
  // sha256 signed in the catalog (update_channels.chromium.artifacts).
  for (const art of ext.update_channels?.chromium?.artifacts ?? []) {
    const crxRes = await fetch(art.crx_url);
    if (!crxRes.ok) {
      console.log(`  crx ${art.version}: FETCH FAILED ${crxRes.status}`);
      failures++;
      continue;
    }
    const crxBytes = Buffer.from(await crxRes.arrayBuffer());
    const crxActual = createHash("sha256").update(crxBytes).digest("hex");
    const crxOk = crxActual === art.crx_sha256;
    console.log(`  crx ${art.version}: ${crxOk ? "HASH OK" : "HASH MISMATCH"} ${crxActual} (${crxBytes.length} bytes)`);
    if (!crxOk) failures++;
  }
}

process.exit(failures === 0 ? 0 : 1);
