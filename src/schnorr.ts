// Schnorr helpers for the catalog signing scheme (H2, beta).
// Signature = BIP-340 secp256k1 schnorr over sha256(RFC 8785 canonical JSON of
// the catalog with `signature` removed), base64-encoded. The npub/nsec pair is
// NIP-19 bech32. The nsec NEVER lives in the repo or CI; see README "Publishing".

import { createHash } from "node:crypto";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";

export function schnorrSignBase64(message: Uint8Array, privKey: Uint8Array): string {
  const hash = createHash("sha256").update(message).digest();
  return Buffer.from(schnorr.sign(hash, privKey)).toString("base64");
}

export function schnorrVerifyBase64(
  sigB64: string,
  message: Uint8Array,
  pubXOnly: Uint8Array
): boolean {
  // senior review 96d47d8: malformed base64 returns false, never throws
  const sig = Buffer.from(sigB64, "base64");
  if (sig.length !== 64) return false;
  const hash = createHash("sha256").update(message).digest();
  try {
    return schnorr.verify(sig, hash, pubXOnly);
  } catch {
    return false;
  }
}

export function schnorrPublicKey(privKey: Uint8Array): Uint8Array {
  return schnorr.getPublicKey(privKey);
}

export function bytesToNpub(pubXOnly: Uint8Array): string {
  return bech32.encode("npub", bech32.toWords(pubXOnly));
}

export function nsecToPrivateKey(nsec: string): Uint8Array {
  const decoded = bech32.decode(nsec as `${string}1${string}`);
  if (decoded.prefix !== "nsec") throw new Error("not an nsec");
  return new Uint8Array(bech32.fromWords(decoded.words));
}

export function npubToPublicKey(npub: string): Uint8Array {
  const decoded = bech32.decode(npub as `${string}1${string}`);
  if (decoded.prefix !== "npub") throw new Error("not an npub");
  return new Uint8Array(bech32.fromWords(decoded.words));
}
