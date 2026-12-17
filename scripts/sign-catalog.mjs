// Sign the live catalog with the dedicated catalog key (owner decision
// 2026-12-17, beta signing method: LOCAL signing, not the bunker).
//
// Signature = base64(BIP-340 schnorr over sha256(catalogSigningPayload(catalog)))
// where catalogSigningPayload = RFC 8785 canonical JSON of the catalog with
// `signature` removed (src/verify.ts). The catalog_pubkey IS covered — it is
// part of the signed payload — and clients must pin it per catalog source.
//
// Usage:
//   CATALOG_NSEC=$(cat /tmp/catalog-nsec) npx tsx scripts/sign-catalog.mjs [path]
// or set CATALOG_NSEC_FILE=/tmp/catalog-nsec
// The nsec is never echoed, logged, or committed.

import { readFileSync, writeFileSync } from "node:fs";
import { canonicalize } from "json-canonicalize";
import { catalogSigningPayload } from "../src/verify";
import {
  bytesToNpub,
  nsecToPrivateKey,
  schnorrPublicKey,
  schnorrSignBase64,
  schnorrVerifyBase64,
} from "../src/schnorr";

const path = process.argv[2] ?? "catalog/catalog.json";

const nsec = process.env.CATALOG_NSEC ?? readFileSync(process.env.CATALOG_NSEC_FILE ?? "/tmp/catalog-nsec", "utf8").trim();
const priv = nsecToPrivateKey(nsec);
const pub = schnorrPublicKey(priv);

const catalog = JSON.parse(readFileSync(path, "utf8"));
const npub = bytesToNpub(pub);
catalog.catalog_pubkey = npub;
delete catalog.signature;
catalog.canonicalization = "RFC8785";

const signature = schnorrSignBase64(catalogSigningPayload(catalog), priv);
catalog.signature = signature;

writeFileSync(path, JSON.stringify(catalog, null, 2) + "\n");

// Verify immediately with the pinned-pubkey path a client would use.
// catalogSigningPayload strips `signature` itself — pass the object as-is.
const recheck = JSON.parse(readFileSync(path, "utf8"));
const ok = schnorrVerifyBase64(
  recheck.signature,
  catalogSigningPayload(recheck),
  pub
);
console.log(`catalog_pubkey: ${npub}`);
console.log(`signature: ${signature.slice(0, 24)}... (base64, ${signature.length} chars)`);
console.log(`self-verify: ${ok ? "OK" : "FAILED"}`);
if (!ok) process.exit(1);
