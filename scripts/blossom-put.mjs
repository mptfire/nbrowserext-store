// BUD-01 Blossom upload (senior ruling 2026-12-17: catalog packages are
// content-addressed on Blossom; CRX3 mirrors the static-host copy).
//
// Auth: NIP-01 event kind 24242, tags t=upload, x=<sha256>, server=<origin>,
// expiration=now+300; schnorr-signed; header "Authorization: Nostr <b64>" —
// same protocol as ~/bin/blossom-signed-probe.sh (verified working here).
//
// Usage:
//   BLOSSOM_NSEC=<nsec|hex> node scripts/blossom-put.mjs <file> [content-type] [server]
// The key is read from the environment only — never printed, never logged.
// Plain JS (.mjs).

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";

const file = process.argv[2];
const contentType = process.argv[3] ?? "application/octet-stream";
const server = (process.argv[4] ?? "https://blossom.mptfire.de").replace(/\/$/, "");
if (!file) {
  console.error("usage: BLOSSOM_NSEC=<nsec|hex> node scripts/blossom-put.mjs <file> [content-type] [server]");
  process.exit(2);
}

const rawKey = (process.env.BLOSSOM_NSEC ?? "").trim();
if (!rawKey) {
  console.error("BLOSSOM_NSEC not set (nsec or hex)");
  process.exit(2);
}
let sk;
if (rawKey.startsWith("nsec")) {
  const d = bech32.decode(rawKey);
  sk = new Uint8Array(bech32.fromWords(d.words));
} else {
  sk = new Uint8Array(rawKey.match(/../g).map((h) => parseInt(h, 16)));
}

const pk = schnorr.getPublicKey(sk);
const pubHex = Buffer.from(pk).toString("hex");
const bytes = readFileSync(file);
const hashHex = createHash("sha256").update(bytes).digest("hex");

const now = Math.floor(Date.now() / 1000);
const host = new URL(server).origin;
const event = {
  kind: 24242,
  created_at: now,
  tags: [
    ["t", "upload"],
    ["x", hashHex],
    ["server", host],
    ["expiration", String(now + 300)],
  ],
  content: `upload ${file.split("/").pop()}`,
  pubkey: pubHex,
};
event.id = createHash("sha256")
  .update(JSON.stringify([0, pubHex, event.created_at, event.kind, event.tags, event.content]))
  .digest("hex");
// NIP-01: schnorr signature over the 32-byte event id
const idBytes = Buffer.from(event.id, "hex");
event.sig = Buffer.from(schnorr.sign(idBytes, sk)).toString("hex");
const auth = "Nostr " + Buffer.from(JSON.stringify(event)).toString("base64");

const res = await fetch(`${server}/upload`, {
  method: "PUT",
  headers: {
    Authorization: auth,
    "Content-Type": contentType,
    "Content-Length": String(bytes.byteLength),
  },
  body: bytes,
});
const body = await res.text();
console.log(`HTTP ${res.status}`);
console.log(`sha256: ${hashHex}`);
console.log(`size: ${bytes.length}`);
console.log(body.slice(0, 800));
if (!res.ok) process.exit(1);
