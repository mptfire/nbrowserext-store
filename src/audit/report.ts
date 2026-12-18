// Audit pipeline — real Stage 0/1/2/4 (Week 2 first slice, senior-dev order §7.4).
// Stages 3 (signing identity), 5 (data-collection diff) and 6 (reproducibility)
// are deliberately NOT implemented and their report fields stay honest
// ("unknown" / empty / "not_attempted") until those stages land.
//
// Senior review 2026-12-17 (b7289f5): a report with warnings (discrepancies)
// and no critical findings is now "conditional", never "passed" — passed is
// reserved for clean reports. Stage 4 discrepancies name the matched URLs so
// the reader can classify them (endpoints vs remote code loading). The report
// carries permissionReasons (score breakdown) and optional analyst notes.

import { createHash } from "node:crypto";
import { verifyPackage } from "../verify";
import { strFromU8, unzipSync } from "fflate";
import { validateManifest } from "./manifest";
import { scorePermissions } from "./permissions";
import { parseCrx3, crxIdToExtId } from "../crx3";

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
  observedEndpoints: string[];
  observedApis: string[];
  unusedPermissions: string[];
  discrepancies: string[];
  criticalFindings: string[];
  permissionReasons: string[];
  notes: string[];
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
  notes?: string[]; // analyst notes recorded in the report (e.g. discrepancy classification)
  updateChannels?: any; // catalog update_channels — enables Stage 3 CRX3 identity verification
  reproducibilityLogUrl?: string; // published rebuild log — enables Stage 6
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

  // Firefox checklist (M3): gecko id, HTTPS update_url, data_collection_permissions.
  const bs = manifest?.browser_specific_settings;
  if (bs) {
    const gecko = bs.gecko;
    if (!gecko?.id) {
      criticalFindings.push("firefox: missing browser_specific_settings.gecko.id");
    }
    const uu = gecko?.update_url ? String(gecko.update_url) : null;
    if (uu && !/^https:\/\//i.test(uu)) {
      criticalFindings.push("firefox: update_url must be HTTPS");
    }
    if (!uu) {
      discrepancies.push(
        "firefox: no update_url in manifest — self-hosted Firefox updates need an HTTPS update_url inside the signed manifest"
      );
    }
    if (!gecko?.data_collection_permissions) {
      discrepancies.push("firefox: data_collection_permissions not declared (required for new AMO submissions)");
    }
  }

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

  // Stage 3: signing identity — verify CRX3 update artifacts against the
  // declared channel id (signature + id derivation). No artifacts => unknown.
  let signingIdentity: AuditReport["signingIdentity"] = "unknown";
  const ch = input.updateChannels?.chromium;
  if (ch?.artifacts?.length) {
    let allOk = true;
    let checked = 0;
    for (const art of ch.artifacts) {
      try {
        const res = await (input.fetchImpl ?? fetch)(art.crx_url);
        if (!res.ok) {
          criticalFindings.push(`CRX3 ${art.version}: fetch failed ${res.status}`);
          allOk = false;
          continue;
        }
        const crxBytes = new Uint8Array(await res.arrayBuffer());
        const actualCrxSha = createHash("sha256").update(crxBytes).digest("hex");
        if (actualCrxSha !== art.crx_sha256) {
          criticalFindings.push(`CRX3 ${art.version}: sha256 mismatch (expected ${art.crx_sha256}, got ${actualCrxSha})`);
          allOk = false;
        }
        const parsed = parseCrx3(crxBytes);
        if (!parsed.signatureValid) {
          criticalFindings.push(`CRX3 ${art.version}: RSA signature invalid`);
          allOk = false;
        }
        const extId = crxIdToExtId(parsed.crxId);
        if (extId !== ch.id) {
          criticalFindings.push(
            `CRX3 ${art.version}: extension id ${extId} does not match declared ${ch.id}`
          );
          allOk = false;
        }
        if (parsed.manifest.version !== art.version) {
          discrepancies.push(
            `CRX3 ${art.version}: inner manifest version is ${parsed.manifest.version}`
          );
        }
        checked++;
      } catch (err) {
        criticalFindings.push(`CRX3 ${art.version}: parse error ${(err as Error).message}`);
        allOk = false;
      }
    }
    if (checked > 0) signingIdentity = allOk ? "verified" : "mismatch";
  }

  // Stage 4: remote-code / obfuscation check (basic heuristics over bundled JS).
  const observedApis = new Set<string>();
  const observedEndpoints = new Set<string>();
  for (const [name, data] of Object.entries(files)) {
    if (!name.endsWith(".js")) continue;
    const code = strFromU8(data);
    const urls = [...new Set(code.match(/https?:\/\/[^\s"'`<>)\]},;]+/g) ?? [])];
    if (urls.length > 0) {
      const shown = urls.slice(0, 4).join(", ");
      discrepancies.push(
        `remote URL reference in bundled script ${name} (${urls.length} unique: ${shown}${
          urls.length > 4 ? ", …" : ""
        }) — review for remotely hosted code (MV3)`
      );
    }
    if (/\beval\s*\(/.test(code) || /new\s+Function\s*\(/.test(code)) {
      discrepancies.push(
        `dynamic code evaluation in bundled script ${name} — obfuscation/remote-exec hint`
      );
    }
    for (const m of code.matchAll(/\b(?:chrome|browser)\s*(?:\?\.|\.)\s*([a-zA-Z]+)/g)) observedApis.add(m[1]);
    for (const m of code.matchAll(/(?:fetch|open|WebSocket)\s*\(\s*[`'"]?((?:https?|wss?):\/\/[^"'`\s)]+)/g)) {
      observedEndpoints.add(m[1]);
    }
  }

  // Stage 5: declared vs observed (static). Observed = what the bundled JS
  // references; dynamic runtime analysis is out of beta scope. Checks:
  //  a) sensitive permission declared but its API never referenced (over-declaration)
  //  b) fetch/WebSocket endpoints not covered by declared host_permissions
  const PERMISSION_APIS: Record<string, string[]> = {
    storage: ["storage"],
    alarms: ["alarms"],
    notifications: ["notifications"],
    windows: ["windows"],
    offscreen: ["offscreen"],
    sidePanel: ["sidePanel"],
    history: ["history"],
    bookmarks: ["bookmarks"],
    downloads: ["downloads"],
    cookies: ["cookies"],
    identity: ["identity"],
    tabs: ["tabs"],
    scripting: ["scripting"],
    webRequest: ["webRequest"],
    webNavigation: ["webNavigation"],
    nativeMessaging: ["nativeMessaging"],
    debugger: ["debugger"],
  };
  const unusedPermissions = permissions.filter((p) => {
    const apis = PERMISSION_APIS[p];
    if (!apis) return false;
    return !apis.some((api) => observedApis.has(api));
  });
  for (const p of unusedPermissions) {
    discrepancies.push(
      `permission '${p}' declared but ${PERMISSION_APIS[p].map((a) => `chrome.${a}`).join(" / ")} never referenced in bundled JS (possible over-declaration)`
    );
  }
  for (const url of observedEndpoints) {
    const covered = hostPermissions.some((h) => urlCoveredByHostPattern(url, h));
    if (!covered) {
      discrepancies.push(
        `bundle fetches ${url} — not covered by declared host_permissions`
      );
    }
  }

  // Stage 6: reproducibility — consume a published rebuild log when present.
  let reproducibility: AuditReport["reproducibility"] = "not_attempted";
  if (input.reproducibilityLogUrl) {
    try {
      const r = await (input.fetchImpl ?? fetch)(input.reproducibilityLogUrl, { cache: "no-store" });
      if (r.ok) {
        const logData = await r.json();
        if (logData.match === true) {
          reproducibility = "reproducible";
        } else {
          reproducibility = "not_reproducible";
          discrepancies.push("reproducibility log reports match: false");
        }
      } else {
        discrepancies.push(`reproducibility log fetch failed: ${r.status}`);
      }
    } catch (err) {
      discrepancies.push(`reproducibility log fetch error: ${(err as Error).message}`);
    }
  }

  const declaredData: string[] = Array.isArray(manifest?.data_collection_permissions)
    ? manifest.data_collection_permissions.map(String)
    : [];

  // Warnings without critical findings => conditional (never rubber-stamped passed).
  const status: AuditReport["status"] =
    criticalFindings.length > 0 ? "failed" : discrepancies.length > 0 ? "conditional" : "passed";

  return {
    id: input.id,
    version: input.version,
    status,
    permissionRiskScore: score.score,
    overprivilegeRatio,
    signingIdentity,
    reproducibility,
    declaredData,
    observedData: [],
    observedEndpoints: [...observedEndpoints].sort(),
    observedApis: [...observedApis].sort(),
    unusedPermissions,
    discrepancies,
    criticalFindings,
    permissionReasons: score.reasons,
    notes: input.notes ?? [],
    generatedAt: new Date().toISOString(),
  };
}

/** Does the URL fall under a host_permissions pattern (scheme + host prefix, e.g. an api host with a trailing wildcard path)? */
export function urlCoveredByHostPattern(url: string, pattern: string): boolean {
  const m = pattern.match(/^(\*|https?|wss?):\/\/([^/]+)\//i);
  if (!m) return false;
  const scheme = m[1] === "*" ? "(?:https?|wss?)" : m[1].toLowerCase();
  const escapedHost = m[2]
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/^\*\\./, "(?:[^.]+\\.)?")
    .replace(/^\*$/, "[^/]+");
  const re = new RegExp(`^${scheme}:\\/\\/${escapedHost}(?::\\d+)?\\/`, "i");
  return re.test(url);
}
