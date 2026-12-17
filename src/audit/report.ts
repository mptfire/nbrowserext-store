// Audit pipeline — real Stage 0/1/2/4 (Week 2 first slice, senior-dev order §7.4).
// Stages 3 (signing identity), 5 (data-collection diff) and 6 (reproducibility)
// are deliberately NOT implemented and their report fields stay honest
// ("unknown" / empty / "not_attempted") until those stages land.

import { verifyPackage } from "../verify";
import { strFromU8, unzipSync } from "fflate";
import { validateManifest } from "./manifest";
import { scorePermissions } from "./permissions";

export interface AuditReport {
  id: string;
  version: string;
  status: "passed" | "failed" | "conditional" | "pending";
  permissionRiskScore: number;
  overprivilegeRatio: number;
  signingIdentity: "verified" | "mismatch" | "unknown";
  reproducibility: "reproducible" | "not_reproducible" | "not_attempted";
  declaredData: string[];
  observedData: string[];
  discrepancies: string[];
  criticalFindings: string[];
  generatedAt: string;
}

export async function auditExtension(input: {
  id: string;
  version: string;
  packageUrl: string;
  expectedSha256: string;
  manifest?: any; // optional inline convenience; preferred source is the package
  previousReport?: AuditReport;
  fetchImpl?: typeof fetch; // injectable for tests; defaults to global fetch
}): Promise<AuditReport> {
  const criticalFindings: string[] = [];
  const discrepancies: string[] = [];
  let manifest: any = input.manifest;
  let files: Record<string, Uint8Array> = {};

  // Stage 0: fetch + hash-verify the package (acceptance test #1 surface).
  try {
    const bytes = await verifyPackage({
      packageUrl: input.packageUrl,
      expectedSha256: input.expectedSha256,
      fetchImpl: input.fetchImpl,
    });
    files = unzipSync(new Uint8Array(bytes));
    const manifestBytes = files["manifest.json"];
    if (!manifestBytes) {
      criticalFindings.push("package has no manifest.json at archive root");
    } else {
      manifest = JSON.parse(strFromU8(manifestBytes));
    }
  } catch (err) {
    criticalFindings.push(`package fetch/hash failed: ${(err as Error).message}`);
  }

  // Stage 1: manifest validation (MV3, no remotely hosted code).
  const check = validateManifest(manifest);
  for (const e of check.errors) criticalFindings.push(`manifest: ${e}`);
  for (const w of check.warnings) discrepancies.push(`manifest: ${w}`);

  // Stage 2: permission scoring + over-privilege comparison.
  const permissions: string[] = Array.isArray(manifest?.permissions)
    ? manifest.permissions.map(String)
    : [];
  const hostPermissions: string[] = Array.isArray(manifest?.host_permissions)
    ? manifest.host_permissions.map(String)
    : [];
  const score = scorePermissions(permissions, hostPermissions);
  if (permissions.includes("debugger") && permissions.includes("nativeMessaging")) {
    criticalFindings.push(
      "critical permission combination: debugger + nativeMessaging — blocks audited status"
    );
  }

  let overprivilegeRatio = 0;
  if (input.previousReport) {
    const prev = input.previousReport.permissionRiskScore;
    overprivilegeRatio =
      score.score > prev
        ? Number(((score.score - prev) / Math.max(score.score, 1)).toFixed(3))
        : 0;
  }

  // Stage 3: signing identity check — TODO (report stays "unknown").

  // Stage 4: remote-code / obfuscation check (basic heuristics over bundled JS).
  for (const [name, data] of Object.entries(files)) {
    if (!name.endsWith(".js")) continue;
    const code = strFromU8(data);
    if (/https?:\/\//i.test(code)) {
      discrepancies.push(
        `remote URL reference in bundled script ${name} — review for remotely hosted code (MV3)`
      );
    }
    if (/\beval\s*\(/.test(code) || /new\s+Function\s*\(/.test(code)) {
      discrepancies.push(
        `dynamic code evaluation in bundled script ${name} — obfuscation/remote-exec hint`
      );
    }
  }

  // Stage 5: declared-vs-observed data collection — TODO (observedData stays empty).
  const declaredData: string[] = Array.isArray(manifest?.data_collection_permissions)
    ? manifest.data_collection_permissions.map(String)
    : [];

  // Stage 6: reproducibility rebuild hook — TODO (stays "not_attempted").

  return {
    id: input.id,
    version: input.version,
    status: criticalFindings.length > 0 ? "failed" : "passed",
    permissionRiskScore: score.score,
    overprivilegeRatio,
    signingIdentity: "unknown",
    reproducibility: "not_attempted",
    declaredData,
    observedData: [],
    discrepancies,
    criticalFindings,
    generatedAt: new Date().toISOString(),
  };
}
