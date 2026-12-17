// Week 2 slice tests: audit pipeline stages 0/1/2/4.
// Packages are built in-memory with fflate — no network.

import { zipSync, strToU8 } from "fflate";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { auditExtension } from "../src/audit/report";

const cleanManifest = {
  manifest_version: 3,
  name: "clean-ext",
  version: "1.0.0",
  permissions: ["storage", "alarms"],
};

function zipWith(entries: Record<string, string>): Uint8Array {
  const mapped: Record<string, Uint8Array> = {};
  for (const [k, v] of Object.entries(entries)) mapped[k] = strToU8(v);
  return zipSync(mapped);
}

function fetchReturning(bytes: Uint8Array): typeof fetch {
  return (async () =>
    new Response(bytes as unknown as BodyInit)) as unknown as typeof fetch;
}

async function audit(entries: Record<string, string>, opts: { tamper?: boolean } = {}) {
  const bytes = zipWith(entries);
  const sha = createHash("sha256").update(bytes).digest("hex");
  return auditExtension({
    id: "test.ext",
    version: "1.0.0",
    packageUrl: "https://blossom.example/pkg.zip",
    expectedSha256: opts.tamper ? "a".repeat(64) : sha,
    fetchImpl: fetchReturning(bytes),
  } as any);
}

describe("auditExtension (M1 slice)", () => {
  it("passes a clean package: manifest valid, permissions scored, no critical findings", async () => {
    const report = await audit({
      "manifest.json": JSON.stringify(cleanManifest),
      "background.js": "chrome.storage.local.set({x:1}); chrome.alarms.create('t', { periodInMinutes: 360 });",
    });
    expect(report.status).toBe("passed");
    expect(report.criticalFindings).toHaveLength(0);
    expect(report.permissionRiskScore).toBeGreaterThan(0);
    expect(report.signingIdentity).toBe("unknown"); // stage 3 not claimed
    expect(report.reproducibility).toBe("not_attempted"); // stage 6 not claimed
  });

  it("fails a tampered package (hash mismatch) — acceptance test #1 surface", async () => {
    const report = await audit(
      { "manifest.json": JSON.stringify(cleanManifest) },
      { tamper: true }
    );
    expect(report.status).toBe("failed");
    expect(
      report.criticalFindings.some((f) => f.includes("sha256 mismatch"))
    ).toBe(true);
  });

  it("fails when debugger + nativeMessaging are combined", async () => {
    const report = await audit({
      "manifest.json": JSON.stringify({
        ...cleanManifest,
        permissions: ["debugger", "nativeMessaging"],
      }),
    });
    expect(report.status).toBe("failed");
    expect(
      report.criticalFindings.some((f) => f.includes("debugger + nativeMessaging"))
    ).toBe(true);
  });

  it("fails a package without manifest.json at archive root", async () => {
    const report = await audit({ "background.js": "console.log(1);" });
    expect(report.status).toBe("failed");
    expect(
      report.criticalFindings.some((f) => f.includes("no manifest.json"))
    ).toBe(true);
  });

  it("flags remote URLs and eval() in bundled JS as discrepancies: status conditional, never passed", async () => {
    const report = await audit({
      "manifest.json": JSON.stringify(cleanManifest),
      "remote.js": "fetch('https://cdn.example/lib.js'); eval(atob('x'));",
    });
    // Senior review 2026-12-17: warnings without critical findings => conditional.
    expect(report.status).toBe("conditional");
    expect(report.discrepancies.some((d) => d.includes("remote URL reference"))).toBe(true);
    expect(report.discrepancies.some((d) => d.includes("https://cdn.example/lib.js"))).toBe(true);
    expect(report.discrepancies.some((d) => d.includes("dynamic code evaluation"))).toBe(true);
    expect(report.permissionReasons.length).toBeGreaterThan(0);
  });

  it("computes overprivilege ratio against a previous report", async () => {
    const report = await audit({ "manifest.json": JSON.stringify(cleanManifest) });
    const bytes2 = zipWith({
      "manifest.json": JSON.stringify({
        ...cleanManifest,
        permissions: ["storage", "alarms", "history"],
      }),
    });
    const higher = await auditExtension({
      id: "test.ext",
      version: "1.1.0",
      packageUrl: "https://blossom.example/pkg.zip",
      expectedSha256: createHash("sha256").update(bytes2).digest("hex"),
      fetchImpl: fetchReturning(bytes2),
      previousReport: report,
    } as any);
    // history is declared but its API is never referenced → over-declaration warning
    expect(higher.status).toBe("conditional");
    expect(higher.discrepancies.some((d) => d.includes("over-declaration"))).toBe(true);
    expect(higher.overprivilegeRatio).toBeGreaterThan(0);
  });
});
