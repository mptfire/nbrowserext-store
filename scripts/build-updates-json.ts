import { mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { buildUpdates } from "../src/firefox-updates";

const catalog = JSON.parse(await readFile("catalog/catalog.json", "utf8"));
const addons = buildUpdates(catalog);

mkdirSync("dist", { recursive: true });
mkdirSync("website/public", { recursive: true });
const json = JSON.stringify({ addons }, null, 2) + "\n";
await writeFile("dist/updates.json", json);
await writeFile("website/public/updates.json", json);
