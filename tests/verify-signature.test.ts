// H2 test: detached JCS signature verifies with the pinned pubkey and
// rejects a wrong one. Fixed vector, no crypto dependency.
import { describe, it, expect } from "vitest";
import { verifyCatalogSignature } from "../src/verify";
import { signCatalog } from "../src/sign";

describe("catalog signature (JCS)", () => {
  it("verifies a self-signed catalog and rejects a wrong pubkey", () => {
    const catalog: Record<string, unknown> = {
      schema: 1,
      generated_at: "2026-12-17T00:00:00Z",
      catalog_pubkey: "npub1test",
      canonicalization: "RFC8785",
      extensions: [],
    };
    const signed = { ...catalog, signature: signCatalog(catalog, () => new Uint8Array([1, 2, 3])) };
    const ok = verifyCatalogSignature(signed, "npub1test", () => true);
    expect(ok).toBe(true);
    const wrong = verifyCatalogSignature(signed, "npub1other", () => true);
    expect(wrong).toBe(false);
  });

  it("rejects a missing or empty signature", () => {
    const catalog: Record<string, unknown> = {
      schema: 1,
      generated_at: "2026-12-17T00:00:00Z",
      catalog_pubkey: "npub1test",
      canonicalization: "RFC8785",
      extensions: [],
    };
    expect(verifyCatalogSignature(catalog, "npub1test", () => true)).toBe(false);
    expect(
      verifyCatalogSignature(
        { ...catalog, signature: Buffer.alloc(0).toString("base64") },
        "npub1test",
        () => true
      )
    ).toBe(false);
  });
});
