import { createHash } from "node:crypto";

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

export function verifyCatalogSignature(
  catalog: unknown,
  verify: (message: Uint8Array, signature: Uint8Array) => boolean
): boolean {
  // Beta: verify a detached signature over canonical JSON (RFC 8785).
  // PQC: optionally verify an ML-DSA attestation alongside the Nostr signature.
  //
  // REVIEW (2026-12-17, H2): JSON.stringify is NOT RFC 8785 canonical JSON —
  // it is key-order and number-format sensitive, so a detached signature made
  // by another implementation will not verify. Swap in a JCS library (e.g.
  // json-canonicalize) and pin the expected catalog_pubkey per source before
  // trusting this function. The schema also has no `signature` property yet.
  const { catalog_pubkey, ...payload } = catalog as Record<string, unknown>;
  const message = new TextEncoder().encode(JSON.stringify(payload));
  const signature = (catalog as any).signature as Uint8Array;
  return verify(message, signature);
}
