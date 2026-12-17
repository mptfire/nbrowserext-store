// Browser-side catalog signature verification (companion).
// WebCrypto SHA-256 + @noble/curves schnorr + json-canonicalize (no node:crypto).
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";
import { canonicalize } from "json-canonicalize";

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function npubToBytes(npub: string): Uint8Array {
  const d = bech32.decode(npub as `${string}1${string}`);
  if (d.prefix !== "npub") throw new Error("not an npub");
  return new Uint8Array(bech32.fromWords(d.words));
}

export async function sha256Bytes(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", data as unknown as BufferSource));
}

export async function verifyCatalogSignatureClient(
  catalog: unknown,
  pinnedPubkey: string
): Promise<{ ok: boolean; reason?: string }> {
  try {
    if (!catalog || typeof catalog !== "object") return { ok: false, reason: "catalog is not an object" };
    const c = catalog as Record<string, unknown>;
    if (c.canonicalization !== "RFC8785") return { ok: false, reason: "canonicalization is not RFC8785" };
    if (c.catalog_pubkey !== pinnedPubkey) return { ok: false, reason: "catalog_pubkey does not match the pinned key" };
    if (typeof c.signature !== "string") return { ok: false, reason: "missing signature" };

    const { signature, ...payload } = c;
    const msg = new TextEncoder().encode(canonicalize(payload));
    const digest = await sha256Bytes(msg);
    const sig = b64ToBytes(signature as string);
    if (sig.length !== 64) return { ok: false, reason: "signature is not 64 bytes" };
    const ok = schnorr.verify(sig, digest, npubToBytes(pinnedPubkey));
    return ok ? { ok: true } : { ok: false, reason: "signature invalid" };
  } catch (e) {
    return { ok: false, reason: String((e as Error)?.message ?? e) };
  }
}
