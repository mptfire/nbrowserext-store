// Companion browser-side catalog verification (WebCrypto sha256 + noble schnorr).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { verifyCatalogSignatureClient } from "../extensions/chromium-companion/src/verify-client";

const PINNED = "npub1nextjenlx9wvzef8jlvdfjlxhqxj8dt3fcwfs4v484mvhuzz2qas2xpfky";
const catalog = JSON.parse(readFileSync("catalog/catalog.json", "utf8"));

describe("companion verify-client", () => {
  it("accepts the live signed catalog with the pinned npub", async () => {
    const r = await verifyCatalogSignatureClient(catalog, PINNED);
    expect(r).toEqual({ ok: true });
  });
  it("rejects a tampered payload", async () => {
    const t = { ...catalog, generated_at: "1999-01-01T00:00:00Z" };
    const r = await verifyCatalogSignatureClient(t, PINNED);
    expect(r.ok).toBe(false);
  });
  it("rejects a wrong pinned pubkey", async () => {
    const r = await verifyCatalogSignatureClient(catalog, "npub1wrong");
    expect(r.ok).toBe(false);
  });
  it("rejects a non-RFC8785 catalog", async () => {
    const r = await verifyCatalogSignatureClient({ ...catalog, canonicalization: "other" }, PINNED);
    expect(r.ok).toBe(false);
  });
});
