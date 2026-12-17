// Stage 3 (signing identity via CRX3 artifacts) + Stage 6 (reproducibility log hook).
import { zipSync, strToU8 } from "fflate";
import { createHash, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { auditExtension } from "../src/audit/report";
import { packCrx3 } from "../src/crx3";

const manifest = {
  manifest_version: 3,
  name: "signed-ext",
  version: "0.2.0.1",
  update_url: "https://staging.nbrowserextstore.mptfire.de/updates/scrapper-wallet.xml",
};

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const spki = publicKey.export({ type: "spki", format: "der" });
const pkcs8 = privateKey.export({ type: "pkcs8", format: "der" });

const crx = packCrx3({ "manifest.json": strToU8(JSON.stringify(manifest)) }, Buffer.from(pkcs8), {
  version: "0.2.0.1",
});
const crxSha = createHash("sha256").update(crx).digest("hex");

// derive the extension id from the SPKI (same math as crx3.ts)
function extIdOf(spkiDer: Buffer): string {
  const id = createHash("sha256").update(spkiDer).digest().subarray(0, 16);
  return [...id.toString("hex")].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
}
const EXT_ID = extIdOf(Buffer.from(spki));

const pkgZip = zipSync({ "manifest.json": strToU8(JSON.stringify(manifest)) });

function fetchServing(): typeof fetch {
  return (async (url: string | URL) => {
    const u = String(url);
    return new Response(new Uint8Array(u.endsWith(".crx") ? crx : pkgZip));
  }) as unknown as typeof fetch;
}

describe("Stage 3 — signing identity via CRX3 artifacts", () => {
  it("verifies when the CRX3 signature and id match the declared channel", async () => {
    const report = await auditExtension({
      id: "t", version: "0.2.0.1",
      packageUrl: "https://blossom.example/pkg.zip",
      expectedSha256: createHash("sha256").update(pkgZip).digest("hex"),
      updateChannels: { chromium: { id: EXT_ID, xml_url: "https://x/updates.xml", artifacts: [{ version: "0.2.0.1", crx_url: "https://blossom.example/pkg.crx", crx_sha256: crxSha }] } },
      fetchImpl: fetchServing(),
    } as any);
    expect(report.signingIdentity).toBe("verified");
    expect(report.status).toBe("passed");
  });

  it("reports mismatch when the declared id does not match the CRX3", async () => {
    const report = await auditExtension({
      id: "t", version: "0.2.0.1",
      packageUrl: "https://blossom.example/pkg.zip",
      expectedSha256: createHash("sha256").update(pkgZip).digest("hex"),
      updateChannels: { chromium: { id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", xml_url: "https://x/updates.xml", artifacts: [{ version: "0.2.0.1", crx_url: "https://blossom.example/pkg.crx", crx_sha256: crxSha }] } },
      fetchImpl: fetchServing(),
    } as any);
    expect(report.signingIdentity).toBe("mismatch");
    expect(report.status).toBe("failed");
    expect(report.criticalFindings.some((f) => f.includes("does not match declared"))).toBe(true);
  });

  it("reports discrepancy when the CRX inner manifest version differs from the artifact version", async () => {
    const report = await auditExtension({
      id: "t", version: "0.2.0.9",
      packageUrl: "https://blossom.example/pkg.zip",
      expectedSha256: createHash("sha256").update(pkgZip).digest("hex"),
      updateChannels: { chromium: { id: EXT_ID, xml_url: "https://x/updates.xml", artifacts: [{ version: "0.2.0.2", crx_url: "https://blossom.example/pkg.crx", crx_sha256: crxSha }] } },
      fetchImpl: fetchServing(),
    } as any);
    expect(report.signingIdentity).toBe("verified");
    expect(report.discrepancies.some((d) => d.includes("inner manifest version is 0.2.0.1"))).toBe(true);
  });
});

describe("Stage 6 — reproducibility log hook", () => {
  const zip = zipSync({ "manifest.json": strToU8(JSON.stringify(manifest)) });
  const sha = createHash("sha256").update(zip).digest("hex");

  it("marks reproducible when the published log says match: true", async () => {
    const fetchImpl = (async (url: string | URL) =>
      new Response(String(url).endsWith(".json")
        ? JSON.stringify({ match: true, commit: "abc" })
        : new Uint8Array(zip))) as unknown as typeof fetch;
    const report = await auditExtension({
      id: "t", version: "1", packageUrl: "https://blossom.example/pkg.zip",
      expectedSha256: sha, reproducibilityLogUrl: "https://x/repro.json", fetchImpl,
    } as any);
    expect(report.reproducibility).toBe("reproducible");
  });

  it("marks not_reproducible + discrepancy when the log says match: false", async () => {
    const fetchImpl = (async (url: string | URL) =>
      new Response(String(url).endsWith(".json")
        ? JSON.stringify({ match: false, errors: ["hash differs"] })
        : new Uint8Array(zip))) as unknown as typeof fetch;
    const report = await auditExtension({
      id: "t", version: "1", packageUrl: "https://blossom.example/pkg.zip",
      expectedSha256: sha, reproducibilityLogUrl: "https://x/repro.json", fetchImpl,
    } as any);
    expect(report.reproducibility).toBe("not_reproducible");
    expect(report.discrepancies.some((d) => d.includes("match: false"))).toBe(true);
  });
});
