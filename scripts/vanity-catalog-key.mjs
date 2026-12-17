// Vanity-mine the dedicated catalog signing key (owner directive 2026-12-17).
// Target: npub starting "npub1next" (nBrowserExt; bech32 charset excludes
// b/i/o so "nbrowserext" is impossible — "next" is the natural vanity stem).
// On hit: npub -> stdout, nsec -> 0600 tmpfs file. Never printed.
// Plain JS (.mjs).

import { randomBytes } from "node:crypto";
import { chmodSync, writeFileSync } from "node:fs";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";

const PREFIX = process.env.VANITY_PREFIX ?? "npub1next";
const started = Date.now();
let attempts = 0;

for (;;) {
  const priv = new Uint8Array(randomBytes(32));
  let pub;
  try {
    pub = schnorr.getPublicKey(priv);
  } catch {
    continue; // invalid scalar — regenerate
  }
  attempts++;
  const npub = bech32.encode("npub", bech32.toWords(pub));
  if (npub.startsWith(PREFIX)) {
    const nsec = bech32.encode("nsec", bech32.toWords(priv));
    const out = process.env.CATALOG_NSEC_FILE ?? "/tmp/catalog-nsec";
    writeFileSync(out, nsec + "\n");
    chmodSync(out, 0o600);
    const secs = (Date.now() - started) / 1000;
    console.log(`npub: ${npub}`);
    console.log(
      `attempts: ${attempts} in ${secs.toFixed(1)}s (~${Math.round(attempts / Math.max(secs, 0.1) / 1000)}k/s)`
    );
    console.log(`nsec: written to ${out} (0600, tmpfs = RAM).`);
    console.log("OWNER ACTION: move this nsec into KeePassXC, then delete the file.");
    process.exit(0);
  }
  if (attempts % 250000 === 0) {
    console.error(
      `... ${attempts} attempts, ${((Date.now() - started) / 1000).toFixed(0)}s`
    );
  }
}
