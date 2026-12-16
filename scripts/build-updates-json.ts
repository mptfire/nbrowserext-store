import { mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";

const catalog = JSON.parse(await readFile("catalog/catalog.json", "utf8"));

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

mkdirSync("dist", { recursive: true });
await writeFile("dist/updates.json", JSON.stringify({ addons }, null, 2) + "\n");

// TODO(review M3): also emit a Firefox checklist report — gecko id inside the
// XPI manifest, update_url HTTPS, data_collection_permissions declared.
