// Generate the dedicated catalog signing key (owner decision 2026-12-17).
// The npub goes to stdout + site config + catalog.json. The nsec is written to
// a 0600 file on RAM-backed tmpfs (/tmp) for the OWNER to move into KeePassXC.
// The nsec is never printed, never committed, never sent to CI (H3).
// Plain JS (.mjs) — no TypeScript annotations in script entries.

import { randomBytes } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";

let priv;
for (;;) {
  priv = new Uint8Array(randomBytes(32));
  try {
    schnorr.getPublicKey(priv); // validates the scalar
    break;
  } catch {
    /* astronomically unlikely; regenerate */
  }
}

const pub = schnorr.getPublicKey(priv);
const npub = bech32.encode("npub", bech32.toWords(pub));
const nsec = bech32.encode("nsec", bech32.toWords(priv));

const out = process.env.CATALOG_NSEC_FILE ?? "/tmp/catalog-nsec";
writeFileSync(out, nsec + "\n");
chmodSync(out, 0o600);

console.log(`npub: ${npub}`);
console.log(`nsec: written to ${out} (mode 0600, tmpfs = RAM).`);
console.log("OWNER ACTION: move this nsec into KeePassXC, then delete the file.");
console.log("The nsec is not printed anywhere and must never enter the repo or CI.");
