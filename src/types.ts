// Shared catalog types. Mirrors schemas/catalog.schema.json.
// H1 (2026-12-17): schema and code are in lockstep — signature,
// canonicalization, firefox_id, manifest and previous_audit_report are now
// declared in the JSON Schema, and tests/catalog-schema.test.ts keeps them
// aligned. The M1 note below stays until Week 2 reshapes the audit input.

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

export interface ChromiumUpdateArtifact {
  version: string;
  crx_url: string;
  crx_sha256: string;
}

export interface ChromiumUpdateChannel {
  id: string; // Chrome extension ID (sha256(SPKI)[:16] mapped a-p)
  xml_url: string; // stable Omaha gupdate XML URL
  artifacts: ChromiumUpdateArtifact[];
}

export interface UpdateChannels {
  chromium?: ChromiumUpdateChannel;
}

export interface Extension {
  id: string;
  name: string;
  summary?: string;
  icon_url?: string;
  screenshots?: string[];
  version: string;
  targets: Target[];
  package_url: string;
  sha256: string;
  publisher: Publisher;
  audit: AuditInfo;
  source: SourceInfo;
  revoked?: boolean;
  revoked_reason?: string;
  anti_features?: string[];
  pq_attestation?: PqAttestation;

  // Beta tooling fields (declared in the JSON Schema since H1, 2026-12-17):
  firefox_id?: string;               // gecko id; REQUIRED when targets includes firefox
  firefox_package_url?: string;      // XPI URL when targets includes firefox
  firefox_sha256?: string;
  manifest?: unknown;                // optional inline manifest for the audit CLI
  previous_audit_report?: unknown;   // previous AuditReport for over-privilege diff

  // Senior review 2026-12-17 (CRX3 hash split): every CRX3 served by the
  // Omaha XML must have its exact sha256 signed here.
  update_channels?: UpdateChannels;
}

export interface Catalog {
  schema: 1;
  generated_at: string;
  catalog_pubkey: string;
  extensions: Extension[];
  // H2: detached signature over RFC 8785 canonical JSON of the catalog with
  // `signature` removed; base64-encoded. Clients must pin the expected
  // catalog_pubkey per catalog source (see src/verify.ts).
  signature?: string;
  canonicalization?: "RFC8785";
  stale_after?: string;
}
