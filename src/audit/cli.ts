import { readFile } from "node:fs/promises";
import { auditExtension } from "./report";

const catalogPath = process.argv.includes("--catalog")
  ? process.argv[process.argv.indexOf("--catalog") + 1]
  : "catalog/catalog.json";

const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
let failures = 0;

for (const entry of catalog.extensions) {
  const report = await auditExtension({
    id: entry.id,
    version: entry.version,
    packageUrl: entry.package_url,
    expectedSha256: entry.sha256,
    manifest: entry.manifest,
    previousReport: entry.previous_audit_report,
  });

  console.log(JSON.stringify(report, null, 2));

  if (report.status === "failed") failures++;
  if (report.criticalFindings.length > 0) failures++;
}

process.exit(failures === 0 ? 0 : 1);
