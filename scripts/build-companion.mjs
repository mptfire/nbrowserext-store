// Bundle the companion extension (MV3): src/*.ts -> root JS so the extension
// is actually loadable unpacked and packable. Manifest expects background.js
// (module service worker), popup.js, options.js at the extension root.
// Plain JS (.mjs).

import { build } from "esbuild";

const dir = "extensions/chromium-companion";

const entries = [
  ["src/background.ts", "background.js"],
  ["src/popup.ts", "popup.js"],
  ["src/options.ts", "options.js"],
];

for (const [entry, outfile] of entries) {
  await build({
    entryPoints: [`${dir}/${entry}`],
    outfile: `${dir}/${outfile}`,
    bundle: true,
    format: "esm",
    target: "chrome120",
    sourcemap: false,
    legalComments: "none",
    logLevel: "warning",
  });
}

console.log("bundled background.js, popup.js, options.js");
