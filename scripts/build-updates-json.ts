import { mkdirSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { buildUpdates } from "../src/firefox-updates";

const catalog = JSON.parse(await readFile("catalog/catalog.json", "utf8"));
const addons = buildUpdates(catalog);

mkdirSync("dist", { recursive: true });
await writeFile("dist/updates.json", JSON.stringify({ addons }, null, 2) + "\n");
