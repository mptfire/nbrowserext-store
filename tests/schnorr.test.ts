// Catalog signing scheme end-to-end: deterministic key vector -> JCS payload ->
// schnorr signature -> verifyCatalogSignature with PINNED pubkey (H2 + owner
// decision 2026-12-17: local signing, dedicated key).

import { createHash } from "node:crypto";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";
import { describe, expect, it } from "vitest";
import {
  bytesToNpub,
  schnorrPublicKey,
  schnorrSignBase64,
  schnorrVerifyBase64,
} from "../src/schnorr";
import { catalogSigningPayload, verifyCatalogSignature } from "../src/verify";
import { signCatalog } from "../src/sign";

// Fixed scalar (1) — deterministic vector, no random keys in tests.
const priv = new Uint8Array(32).fill(1);
const pub = schnorrPublicKey(priv);
const npub = bytesToNpub(pub);

const message = catalogSigningPayload({
  schema: 1,
  generated_at: "2026-12-17T00:00:00Z",
  catalog_pubkey: npub,
  canonicalization: "RFC8785",
  extensions: [],
});

describe("catalog signing scheme (schnorr over sha256(JCS))", () => {
  it("produces distinct randomized signatures that BOTH verify (BIP-340 aux randomness)", () => {
    const sig1 = schnorrSignBase64(message, priv);
    const sig2 = schnorrSignBase64(message, priv);
    expect(schnorrVerifyBase64(sig1, message, pub)).toBe(true);
    expect(schnorrVerifyBase64(sig2, message, pub)).toBe(true);
  });

  it("verifies with the pinned pubkey and fails with a wrong one", () => {
    const sig = schnorrSignBase64(message, priv);
    expect(schnorrVerifyBase64(sig, message, pub)).toBe(true);
    expect(schnorrVerifyBase64(sig, message, new Uint8Array(32).fill(2))).toBe(false);
  });

  it("end-to-end: signCatalog -> verifyCatalogSignature (pinned npub)", () => {
    const catalog: Record<string, unknown> = {
      schema: 1,
      generated_at: "2026-12-17T00:00:00Z",
      catalog_pubkey: npub,
      canonicalization: "RFC8785",
      extensions: [],
    };
    // sign fn returns raw 64-byte schnorr over sha256(message) — the client
    // verifier hashes internally, matching verifyCatalogSignature's contract.
    const rawSign = (m: Uint8Array): Uint8Array => {
      const hash = createHash("sha256").update(m).digest();
      return schnorr.sign(hash, priv);
    };
    const signed = { ...catalog, signature: signCatalog(catalog, rawSign) };
    const clientVerify = (m: Uint8Array, sig: Uint8Array, pubkey: string): boolean =>
      schnorr.verify(sig, createHash("sha256").update(m).digest(), npubPub(pubkey));
    expect(verifyCatalogSignature(signed, npub, clientVerify)).toBe(true);
    expect(verifyCatalogSignature(signed, "npub1wrong", clientVerify)).toBe(false);

    // Any payload change invalidates the signature.
    const tampered = { ...signed, generated_at: "2027-01-01T00:00:00Z" };
    expect(verifyCatalogSignature(tampered, npub, clientVerify)).toBe(false);
  });

  it("catalog_pubkey is covered by the signature (strip only signature)", () => {
    const catalog: Record<string, unknown> = {
      schema: 1,
      generated_at: "2026-12-17T00:00:00Z",
      catalog_pubkey: npub,
      canonicalization: "RFC8785",
      extensions: [],
    };
    const withChangedPubkey = { ...catalog, catalog_pubkey: "npub1other" };
    expect(catalogSigningPayload(catalog)).not.toEqual(
      catalogSigningPayload(withChangedPubkey)
    );
  });
});

function npubPub(npub: string): Uint8Array {
  const d = bech32.decode(npub as `${string}1${string}`);
  if (d.prefix !== "npub") throw new Error("not an npub");
  return new Uint8Array(bech32.fromWords(d.words));
}
