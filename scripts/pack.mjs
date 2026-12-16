// Deterministic ZIP/XPI packer (beta skeleton).
// Determinism is best-effort here: zip -X drops extra fields; full
// reproducibility needs a SOURCE_DATE_EPOCH recipe and fixed compression
// (review M2). CRX3 signing for Chromium self-hosted updates is TODO.

import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const target = process.argv[2];
if (target !== "chromium" && target !== "firefox") {
  console.error("usage: node scripts/pack.mjs <chromium|firefox>");
  process.exit(2);
}

const extDir = "extensions/chromium-companion";
const manifest = JSON.parse(await readFile(`${extDir}/manifest.json`, "utf8"));
const base = manifest.name.replace(/\s+/g, "-").toLowerCase();
const out =
  target === "chromium"
    ? `dist/${base}-${manifest.version}-chromium.zip`
    : `dist/${base}-${manifest.version}-firefox.xpi`;

mkdirSync("dist", { recursive: true });

const epoch = process.env.SOURCE_DATE_EPOCH ?? "1767225600"; // 2026-01-01T00:00:00Z
execFileSync("zip", ["-X", "-r", "-q", resolve(out), "."], {
  cwd: extDir,
  env: { ...process.env, TZ: "UTC", SOURCE_DATE_EPOCH: epoch },
});

console.log(`packed ${out} (determinism: best-effort, review M2)`);
