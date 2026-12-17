// Acceptance test #2 (handover §7): verifyPackage rejects a SHA-256 mismatch.
// Fully offline — fetch is mocked, no network.
// Updated for the H2 API change: verifyCatalogSignature now takes the pinned
// expected pubkey as the second argument (bounded fix, logged in the report).

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyPackage, verifyCatalogSignature } from "../src/verify";

const payload = Buffer.from("nBrowserExt beta payload");
const goodSha = createHash("sha256").update(payload).digest("hex");

const okFetch: typeof fetch = (async () =>
  new Response(payload)) as unknown as typeof fetch;

describe("verifyPackage", () => {
  it("returns the bytes when the sha256 matches", async () => {
    const out = await verifyPackage({
      packageUrl: "https://blossom.example/pkg.zip",
      expectedSha256: goodSha,
      fetchImpl: okFetch,
    });
    expect(out.equals(payload)).toBe(true);
  });

  it("rejects a sha256 mismatch (acceptance test #2)", async () => {
    await expect(
      verifyPackage({
        packageUrl: "https://blossom.example/pkg.zip",
        expectedSha256: "f".repeat(64),
        fetchImpl: okFetch,
      })
    ).rejects.toThrow(/sha256 mismatch/);
  });

  it("rejects a failed fetch", async () => {
    const bad: typeof fetch = (async () =>
      new Response(null, { status: 404 })) as unknown as typeof fetch;
    await expect(
      verifyPackage({
        packageUrl: "https://blossom.example/pkg.zip",
        expectedSha256: goodSha,
        fetchImpl: bad,
      })
    ).rejects.toThrow(/fetch failed: 404/);
  });
});

describe("verifyCatalogSignature (H2 API: pinned pubkey)", () => {
  const signed = {
    catalog_pubkey: "npub1catalog",
    canonicalization: "RFC8785",
    schema: 1,
    generated_at: "2026-12-17T00:00:00Z",
    signature: Buffer.from([1, 2, 3]).toString("base64"),
  };

  it("passes with the pinned pubkey and a valid signature", () => {
    expect(
      verifyCatalogSignature(signed, "npub1catalog", () => true)
    ).toBe(true);
  });

  it("rejects a wrong pinned pubkey before trusting any signature", () => {
    expect(
      verifyCatalogSignature(signed, "npub1other", () => true)
    ).toBe(false);
  });
});
