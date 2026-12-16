// Publisher-side signing helper (H2). The signature is a detached
// secp256k1 schnorr signature over the RFC 8785 canonical JSON of the
// catalog with `signature` removed, base64-encoded. Clients must pin the
// expected `catalog_pubkey` per catalog source.

import { catalogSigningPayload } from "./verify";

export function signCatalog(
  catalog: Record<string, unknown>,
  sign: (message: Uint8Array) => Uint8Array
): string {
  const message = catalogSigningPayload(catalog);
  return Buffer.from(sign(message)).toString("base64");
}
