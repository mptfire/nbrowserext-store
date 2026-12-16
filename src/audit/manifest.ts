// Manifest validation (Stage 1 skeleton). MV3 requires all executable code to
// be bundled locally — remotely hosted code is prohibited.

export interface ManifestCheck {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function validateManifest(manifest: any): ManifestCheck {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!manifest || typeof manifest !== "object") {
    return { ok: false, errors: ["manifest missing or not an object"], warnings };
  }
  if (manifest.manifest_version !== 3) {
    errors.push("manifest_version must be 3 (MV3, no remotely hosted code)");
  }
  if (typeof manifest.version !== "string") errors.push("version missing");
  if (typeof manifest.name !== "string") errors.push("name missing");

  const bg = manifest.background;
  if (bg?.service_worker && /^https?:/i.test(String(bg.service_worker))) {
    errors.push("background service_worker must be a bundled local file");
  }
  for (const cs of manifest.content_scripts ?? []) {
    for (const js of cs.js ?? []) {
      if (/^https?:/i.test(String(js))) {
        errors.push(`content script loaded from remote URL — MV3 violation: ${js}`);
      }
    }
  }
  if (manifest.update_url && !/^https:/i.test(manifest.update_url)) {
    warnings.push("update_url must be HTTPS");
  }
  if (manifest.permissions?.includes("debugger")) {
    warnings.push("debugger permission — critical, manual review required");
  }

  return { ok: errors.length === 0, errors, warnings };
}

// TODO(week 2): signing identity check (CRX3 / AMO / Nostr claim) — Stage 3.
// TODO(week 3): Firefox checks — gecko id present, update_url HTTPS,
// data_collection_permissions declared (review M3).
