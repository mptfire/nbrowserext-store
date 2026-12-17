// Reproducibility check (M2): pack three times into temp dirs and compare
// SHA-256. PASS = byte-identical output. This proves PACKAGE determinism —
// the "reproducible" audit claim additionally needs a from-source rebuild
// (M2 remaining half) and stays gated in site.features until then.
// Plain JS (.mjs).

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";

const pack = (dir) => {
  rmSync(dir, { recursive: true, force: true });
  execFileSync("node", ["scripts/pack.mjs", "chromium"], {
    env: { ...process.env, PACK_DIST: dir },
    stdio: "pipe",
  });
  const file = `${dir}/nbrowserext-installer-0.1.0-chromium.zip`;
  return createHash("sha256").update(readFileSync(file)).digest("hex");
};

const hashes = [pack("/tmp/repro-a"), pack("/tmp/repro-b"), pack("/tmp/repro-c")];
hashes.forEach((h, i) => console.log(`pack ${i + 1}: sha256:${h}`));

for (const d of ["/tmp/repro-a", "/tmp/repro-b", "/tmp/repro-c"]) {
  rmSync(d, { recursive: true, force: true });
}

if (hashes[0] === hashes[1] && hashes[1] === hashes[2]) {
  console.log("REPRODUCIBLE: three packs byte-identical");
  process.exit(0);
}
console.error("NOT REPRODUCIBLE");
process.exit(1);
