// Firefox gecko updates.json builder (M3).
// Keyed by gecko id; update_link/update_hash come from the per-target Firefox
// package (firefox_package_url / firefox_sha256), falling back to the shared
// package fields when no separate Firefox package is declared.

import type { Catalog } from "./types";

export function buildUpdates(catalog: Catalog): Record<string, unknown> {
  const addons: Record<string, unknown> = {};

  for (const ext of catalog.extensions) {
    if (!ext.targets.includes("firefox")) continue;

    const geckoId = ext.firefox_id;
    if (!geckoId) throw new Error(`missing firefox_id for ${ext.id}`);

    addons[geckoId] = {
      updates: [
        {
          version: ext.version,
          update_link: ext.firefox_package_url ?? ext.package_url,
          update_hash: `sha256:${ext.firefox_sha256 ?? ext.sha256}`,
        },
      ],
    };
  }

  return addons;
}

// Firefox checklist used by the audit pipeline (M3): gecko id present, HTTPS
// update_url, data_collection_permissions declared.
export interface FirefoxChecklist {
  hasGeckoId: boolean;
  updateUrl: string | null;
  updateUrlHttps: boolean;
  dataCollectionPermissions: boolean;
}

export function firefoxChecklist(manifest: any): FirefoxChecklist {
  const gecko = manifest?.browser_specific_settings?.gecko;
  const updateUrl = gecko?.update_url ? String(gecko.update_url) : null;
  return {
    hasGeckoId: Boolean(gecko?.id),
    updateUrl,
    updateUrlHttps: updateUrl ? /^https:\/\//i.test(updateUrl) : false,
    dataCollectionPermissions: Boolean(gecko?.data_collection_permissions),
  };
}
