// M2 part 2 — from-source rebuild verification (beta acceptance test #7).
// Why: package determinism alone proves the ZIP is byte-stable; a from-source
// rebuild proves the ZIP's contents come from the tagged source commit.
//
// Steps: clean clone from Umbrel Gitea at HEAD -> npm ci (lockfile-pinned) ->
// deterministic pack -> compare SHA-256 against the current repo's dist
// artifact -> write a JSON log (date, commit, expected/actual, match, errors).
// Exit 0 = reproducible. The audit pipeline's Stage 6 hook consumes this log.
// Plain JS (.mjs). Run: npm run verify:rebuild

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const REPO = "http://192.168.8.179:8085/Steve/nbrowserext-store.git";
const WORK = "/tmp/nbre-rebuild";
const ARTIFACT = "dist/nbrowserext-installer-0.1.0-chromium.zip";
const log = { started_at: new Date().toISOString(), steps: [], errors: [] };

const step = (name, fn) => {
  const t0 = Date.now();
  try {
    const out = fn();
    log.steps.push({ name, ok: true, ms: Date.now() - t0, out: String(out ?? "").slice(0, 400) });
    console.log(`ok: ${name}`);
  } catch (err) {
    log.steps.push({ name, ok: false, ms: Date.now() - t0 });
    log.errors.push(`${name}: ${err.message}`);
    throw err;
  }
};

let expected = null;
let actual = null;
let commit = null;

try {
  step("clean workspace", () => rmSync(WORK, { recursive: true, force: true }));

  step("clone from Gitea at HEAD", () =>
    execFileSync("git", ["clone", "--quiet", REPO, WORK], { stdio: "pipe", timeout: 120000 }).toString()
  );
  commit = execFileSync("git", ["-C", WORK, "rev-parse", "HEAD"]).toString().trim();
  log.commit = commit;

  step("npm ci (lockfile-pinned)", () =>
    execFileSync("npm", ["ci", "--no-audit", "--no-fund"], {
      cwd: WORK,
      stdio: "pipe",
      timeout: 240000,
    }).toString()
  );

  step("deterministic pack in clean checkout", () =>
    execFileSync("node", ["scripts/pack.mjs", "chromium"], {
      cwd: WORK,
      stdio: "pipe",
      timeout: 120000,
    }).toString()
  );
  actual = createHash("sha256").update(readFileSync(resolve(WORK, ARTIFACT))).digest("hex");

  expected = createHash("sha256").update(readFileSync(resolve(process.cwd(), ARTIFACT))).digest("hex");
  log.expected_sha256 = expected;
  log.actual_sha256 = actual;
  log.match = expected === actual;
} catch (err) {
  log.match = false;
}

mkdirSync("dist", { recursive: true });
log.finished_at = new Date().toISOString();
const logPath = resolve("dist", "repro-log.json");
writeFileSync(logPath, JSON.stringify(log, null, 2) + "\n");
console.log(`expected: sha256:${expected ?? "n/a"}`);
console.log(`actual:   sha256:${actual ?? "n/a"}`);
console.log(`log: ${logPath}`);

if (log.match === true) {
  console.log("REPRODUCIBLE: from-source rebuild matches the published artifact");
  process.exit(0);
}
console.error("NOT REPRODUCIBLE (see log.errors)");
process.exit(1);
