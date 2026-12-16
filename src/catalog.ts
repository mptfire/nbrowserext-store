// Catalog loading with minimal shape checks.
// TODO(review H1): replace shape checks with ajv validation against
// schemas/catalog.schema.json, then verify the detached signature per source.

import { readFile } from "node:fs/promises";
import type { Catalog } from "./types";

export async function loadCatalog(path: string): Promise<Catalog> {
  const raw: unknown = JSON.parse(await readFile(path, "utf8"));
  assertCatalogShape(raw);
  return raw as Catalog;
}

export function assertCatalogShape(raw: unknown): void {
  if (!raw || typeof raw !== "object") throw new Error("catalog must be a JSON object");
  const c = raw as Record<string, unknown>;
  if (c.schema !== 1) throw new Error(`unsupported catalog schema: ${String(c.schema)}`);
  if (typeof c.generated_at !== "string") throw new Error("catalog.generated_at must be a string");
  if (typeof c.catalog_pubkey !== "string") throw new Error("catalog.catalog_pubkey must be a string");
  if (!Array.isArray(c.extensions)) throw new Error("catalog.extensions must be an array");
}
