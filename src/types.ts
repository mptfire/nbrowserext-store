// Shared catalog types. Mirrors schemas/catalog.schema.json.
// REVIEW (2026-12-17, H1): the JSON Schema does not yet declare the beta-only
// optional fields below (firefox_id, manifest, previous_audit_report) nor a
// `signature` property on the catalog itself. Schema, types and code must be
// reconciled before Week 1's exit test — see nbrowserext-store-review-2026-12-17.md.

export type Target = "chromium" | "firefox";

export interface Publisher {
  nostr_pubkey: string;
  display_name?: string;
  claimed?: boolean;
}

export interface AuditInfo {
  status: "pending" | "passed" | "failed" | "conditional";
  report_url?: string;
  permission_risk_score?: number;
  overprivilege_ratio?: number;
  reproducibility?: "reproducible" | "not_reproducible" | "not_attempted";
  reproducibility_log_url?: string;
}

export interface SourceInfo {
  repo: string;
  commit?: string;
  license?: string;
}

export interface PqAttestation {
  status?: "none" | "experimental" | "verified";
  algorithm?: string;
  attestation_url?: string;
}

export interface Extension {
  id: string;
  name: string;
  summary?: string;
  version: string;
  targets: Target[];
  package_url: string;
  sha256: string;
  publisher: Publisher;
  audit: AuditInfo;
  source: SourceInfo;
  anti_features?: string[];
  pq_attestation?: PqAttestation;

  // Beta tooling fields (NOT yet in the JSON Schema — review H1):
  firefox_id?: string;               // gecko id used by scripts/build-updates-json.ts
  manifest?: unknown;                // optional inline manifest for the audit CLI
  previous_audit_report?: unknown;   // previous AuditReport for over-privilege diff
}

export interface Catalog {
  schema: 1;
  generated_at: string;
  catalog_pubkey: string;
  extensions: Extension[];
  // REVIEW (H2): src/verify.ts reads a `signature` property that the schema
  // does not define. Until canonical JSON (RFC 8785) is introduced, treat any
  // signature as advisory only.
}
