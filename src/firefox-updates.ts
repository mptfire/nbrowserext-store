// Firefox gecko updates.json builder (refactored from the script so the
// fail-fast on missing firefox_id is unit-testable — Week 2 slice).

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
          update_link: ext.package_url,
          update_hash: `sha256:${ext.sha256}`,
        },
      ],
    };
  }

  return addons;
}

// TODO(review M3): also emit a Firefox checklist report — gecko id inside the
// XPI manifest, update_url HTTPS, data_collection_permissions declared.
