// Deterministic packer (M2, Week 1 research finding: reproducibility needs a
// deterministic-packaging spec). Recipe:
//   1. bundle companion TS -> root JS (esbuild)
//   2. stage a copy EXCLUDING src/*.ts and sourcemaps
//   3. fix all file mtimes to SOURCE_DATE_EPOCH (default 2026-01-01T00:00:00Z)
//   4. fixed LC_ALL=C sorted file order
//   5. zip -X (no extra fields)
// Output dir overridable via PACK_DIST (repro-check packs to temp dirs).
// Same input -> byte-identical zip/xpi. Verify with: npm run verify:pack

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const target = process.argv[2];
if (target !== "chromium" && target !== "firefox") {
  console.error("usage: node scripts/pack.mjs <chromium|firefox>");
  process.exit(2);
}

const { build } = await import("esbuild");

const extDir = "extensions/chromium-companion";
const dist = process.env.PACK_DIST ?? "dist";

// 1. bundle (built JS are gitignored; pack is self-contained)
for (const [entry, outfile] of [
  ["src/background.ts", "background.js"],
  ["src/popup.ts", "popup.js"],
  ["src/options.ts", "options.js"],
]) {
  await build({
    entryPoints: [`${extDir}/${entry}`],
    outfile: `${extDir}/${outfile}`,
    bundle: true,
    format: "esm",
    target: "chrome120",
    sourcemap: false,
    legalComments: "none",
    logLevel: "silent",
  });
}

const manifest = JSON.parse(readFileSync(`${extDir}/manifest.json`, "utf8"));
const base = manifest.name.replace(/\s+/g, "-").toLowerCase();
const epoch = process.env.SOURCE_DATE_EPOCH ?? "1767225600"; // 2026-01-01T00:00:00Z

// 2. stage deterministic copy
const stage = ".pack-stage";
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
cpSync(extDir, stage, {
  recursive: true,
  filter: (src) => {
    if (src === extDir) return true;
    const rel = src.slice(extDir.length + 1);
    return rel !== "src" && !rel.startsWith("src/") && !rel.endsWith(".ts") && !rel.endsWith(".map");
  },
});

// 3. fixed mtimes (dirs irrelevant: zip stores file entries only)
execFileSync("find", [stage, "-type", "f", "-exec", "touch", "--no-dereference", "-d", `@${epoch}`, "{}", "+"]);

// 4+5. sorted order + zip -X
const list = execFileSync("bash", ["-c", `cd ${stage} && find . -type f | sed 's|^\\./||' | LC_ALL=C sort`]).toString();
mkdirSync(dist, { recursive: true });
const out = resolve(
  dist,
  target === "chromium" ? `${base}-${manifest.version}-chromium.zip` : `${base}-${manifest.version}-firefox.xpi`
);
rmSync(out, { force: true }); // zip -@ UPDATES existing archives — never pack on top of a stale one
execFileSync("zip", ["-X", "-q", out, "-@"], { cwd: stage, input: list });

rmSync(stage, { recursive: true, force: true });
console.log(`packed ${out} (deterministic: staged copy, mtime=${epoch}, sorted, zip -X)`);
