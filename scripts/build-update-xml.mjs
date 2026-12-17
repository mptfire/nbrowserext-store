// Omaha (gupdate) XML for Chromium/Brave self-hosted extension updates.
// Senior ruling 2026-12-17: a STABLE XML URL referencing IMMUTABLE versioned
// CRX3 URLs. Chromium appends query params to the URL; the file must be
// served for any query and with no redirects.
//
// Usage:
//   node scripts/build-update-xml.mjs --id <extid> --version <0.2.0.2> \
//        --codebase <https://.../scrapper-wallet-0.2.0.2.crx> --out <file.xml>
// Plain JS (.mjs).

import { writeFileSync } from "node:fs";

// senior review 96d47d8: XML-escape attribute values
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1] ?? true]);
    return acc;
  }, [])
);

for (const req of ["id", "version", "codebase", "out"]) {
  if (!args[req]) {
    console.error(`usage: node scripts/build-update-xml.mjs --id <extid> --version <v> --codebase <crx url> --out <xml>`);
    process.exit(2);
  }
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<gupdate xmlns="http://www.google.com/update2/response" protocol="2.0">
  <app appid="${esc(args.id)}">
    <updatecheck codebase="${esc(args.codebase)}" version="${esc(args.version)}" />
  </app>
</gupdate>
`;

writeFileSync(String(args.out), xml);
console.log(`wrote ${args.out} (appid ${args.id}, version ${args.version})`);
