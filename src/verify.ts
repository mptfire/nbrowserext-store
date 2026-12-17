import { createHash } from "node:crypto";
import { canonicalize } from "json-canonicalize";

export interface VerifyInput {
  packageUrl: string;
  expectedSha256: string;
  fetchImpl?: typeof fetch;
}

export async function verifyPackage(input: VerifyInput): Promise<Buffer> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const res = await fetchImpl(input.packageUrl);
  if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const actual = createHash("sha256").update(bytes).digest("hex");
  if (actual !== input.expectedSha256) {
    throw new Error(`sha256 mismatch: expected ${input.expectedSha256}, got ${actual}`);
  }
  return bytes;
}

/** RFC 8785 canonical bytes of the catalog with `signature` removed. */
export function catalogSigningPayload(catalog: Record<string, unknown>): Uint8Array {
  const { signature: _sig, ...payload } = catalog;
  return new TextEncoder().encode(canonicalize(payload));
}

/**
 * Verify a detached catalog signature.
 *
 * - `expectedPubkey` must be pinned by the caller (per catalog source); a
 *   valid signature over an attacker-supplied pubkey proves nothing.
 * - `verify` receives (message, signature, pubkey) and returns true on a valid
 *   signature. For Nostr/secp256k1, pass a schnorr verifier over sha256(message).
 * - The signature covers `catalog_pubkey` because it is part of the payload.
 */
export function verifyCatalogSignature(
  catalog: unknown,
  expectedPubkey: string,
  verify: (message: Uint8Array, signature: Uint8Array, pubkey: string) => boolean
): boolean {
  const obj = catalog as Record<string, unknown>;
  if (typeof obj.signature !== "string") return false;
  // senior review 96d47d8: only RFC 8785 canonicalization is accepted
  if (obj.canonicalization !== "RFC8785") return false;
  if (obj.catalog_pubkey !== expectedPubkey) return false;

  let sig: Buffer;
  try {
    sig = Buffer.from(obj.signature, "base64");
  } catch {
    return false;
  }
  if (sig.length === 0) return false;

  const message = catalogSigningPayload(obj);
  return verify(message, new Uint8Array(sig), expectedPubkey);
}
