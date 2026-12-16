// Catalog builder (skeleton): validates the live catalog minimally and emits
// dist/catalog.json for the website. Real validation = ajv against
// schemas/catalog.schema.json (review H1); signing = review H2.

import { mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { assertCatalogShape } from "../src/catalog";

const catalog: unknown = JSON.parse(await readFile("catalog/catalog.json", "utf8"));
assertCatalogShape(catalog);

await mkdirSync("dist", { recursive: true });
await writeFile("dist/catalog.json", JSON.stringify(catalog, null, 2) + "\n");
console.log("dist/catalog.json written (ajv validation TODO — review H1)");
