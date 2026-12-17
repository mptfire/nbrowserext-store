// M3 Firefox checklist tests: gecko id required; HTTPS update_url; data_collection_permissions.
import { zipSync, strToU8 } from "fflate";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { auditExtension } from "../src/audit/report";
import { firefoxChecklist, buildUpdates } from "../src/firefox-updates";

function z(manifest: unknown) {
  const bytes = zipSync({ "manifest.json": strToU8(JSON.stringify(manifest)) });
  const sha = createHash("sha256").update(bytes).digest("hex");
  const fetchImpl = (async () => new Response(bytes)) as unknown as typeof fetch;
  return { bytes, sha, fetchImpl };
}

describe("Firefox checklist (M3)", () => {
  it("firefoxChecklist reads gecko id, https update_url, data_collection_permissions", () => {
    const c = firefoxChecklist({
      browser_specific_settings: {
        gecko: {
          id: "x@y",
          update_url: "https://example.org/updates.json",
          data_collection_permissions: { required: ["none"] },
        },
      },
    });
    expect(c).toEqual({
      hasGeckoId: true,
      updateUrl: "https://example.org/updates.json",
      updateUrlHttps: true,
      dataCollectionPermissions: true,
    });
  });

  it("missing gecko id => critical (failed); missing update_url + dcp => conditional with discrepancies", async () => {
    const m1 = { manifest_version: 3, name: "x", version: "1.0", browser_specific_settings: { gecko: {} } };
    const a = z(m1);
    const r1 = await auditExtension({ id: "t", version: "1", packageUrl: "u", expectedSha256: a.sha, fetchImpl: a.fetchImpl } as any);
    expect(r1.status).toBe("failed");
    expect(r1.criticalFindings.some((f) => f.includes("gecko.id"))).toBe(true);

    const m2 = {
      manifest_version: 3, name: "x", version: "1.0",
      browser_specific_settings: { gecko: { id: "x@y" } },
    };
    const b = z(m2);
    const r2 = await auditExtension({ id: "t", version: "1", packageUrl: "u", expectedSha256: b.sha, fetchImpl: b.fetchImpl } as any);
    expect(r2.status).toBe("conditional");
    expect(r2.discrepancies.some((d) => d.includes("update_url"))).toBe(true);
    expect(r2.discrepancies.some((d) => d.includes("data_collection_permissions"))).toBe(true);
  });

  it("http update_url is a critical finding", async () => {
    const m = {
      manifest_version: 3, name: "x", version: "1.0",
      browser_specific_settings: { gecko: { id: "x@y", update_url: "http://insecure.example/u.json" } },
    };
    const a = z(m);
    const r = await auditExtension({ id: "t", version: "1", packageUrl: "u", expectedSha256: a.sha, fetchImpl: a.fetchImpl } as any);
    expect(r.status).toBe("failed");
    expect(r.criticalFindings.some((f) => f.includes("HTTPS"))).toBe(true);
  });

  it("buildUpdates uses firefox_package_url / firefox_sha256 when present", () => {
    const u = buildUpdates({
      schema: 1, generated_at: "x", catalog_pubkey: "n",
      extensions: [{
        id: "a", name: "A", version: "1.0", targets: ["chromium", "firefox"],
        package_url: "https://x/a.zip", sha256: "a".repeat(64),
        firefox_id: "g@x", firefox_package_url: "https://x/a.xpi", firefox_sha256: "b".repeat(64),
        publisher: { nostr_pubkey: "n" }, audit: { status: "passed" }, source: { repo: "r" },
      }],
    } as any);
    expect((u["g@x"] as any).updates[0].update_link).toBe("https://x/a.xpi");
    expect((u["g@x"] as any).updates[0].update_hash).toBe(`sha256:${"b".repeat(64)}`);
  });
});
