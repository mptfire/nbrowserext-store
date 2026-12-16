# nBrowserExt Store (beta scaffold)

Git/NGit-native extension catalog and distribution network: a static storefront, an audit
pipeline, a Chromium companion/installer, and a Firefox signed-update channel. Not a replacement
for AMO or the Chrome Web Store.

- Beta scope, code contracts, and honest-claims rules: see the handover note
  (`~/Blitzwolf/dev/notes/nbrowserext-store-handover-2026-12-17.md`).
- Pre-implementation review with findings H1–H3, M1–M5, L1–L4:
  `~/Blitzwolf/dev/notes/nbrowserext-store-review-2026-12-17.md`.
- Release substrate: ngit 3.3.0 `release` command group (NIP-82), `.ngit/release.yaml`
  auto-discovered; assets verified by SHA-256 against Blossom servers.

## Quickstart

```bash
npm install          # dev tooling only (typescript, tsx, vitest); no runtime deps
npm run typecheck    # tsc --noEmit, strict
npm test             # vitest: acceptance test #2 (sha256 mismatch rejection)
npm run audit -- --catalog catalog/catalog.json
npm run build:updates   # dist/updates.json for Firefox gecko update_url
npm run pack:chromium   # deterministic zip of the companion (skeleton)
npm run pack:firefox    # same content as .xpi
```

## Layout

- `catalog/` — signed catalog (live `catalog.json` starts empty; `catalog.example.json` is reference data)
- `schemas/` — JSON Schema for the catalog
- `src/` — catalog loader, hash verifier, audit pipeline skeleton (permissions, manifest, report)
- `scripts/` — packer, updates.json builder, catalog builder
- `extensions/chromium-companion/` — MV3 companion (never silently installs anything)
- `extensions/firefox-update-example/` — Firefox `updates.json` shape
- `website/` — Astro static site placeholder (separate install; no analytics, ever)
- `.ngit/release.yaml` — NGit/NIP-82 release manifest template (uBlock Lite example)

## Beta deviations logged during scaffolding

- `tsconfig.json`, devDependencies, `.gitignore`, tests, popup/options HTML stubs, LICENSE (MIT,
  owner can change), security.txt body added — needed for CI scripts to run; handover omitted them.
- `src/types.ts` includes optional beta fields (`firefox_id`, `manifest`) so the handover code
  typechecks verbatim; the JSON Schema itself is kept exactly as handed over (review H1).
- `verifyCatalogSignature` still uses `JSON.stringify`, not RFC 8785 — flagged as review H2, not
  silently "fixed". Canonicalization library choice is an owner-visible decision.

## Catalog signatures

Catalog signatures are detached secp256k1 schnorr signatures over RFC 8785 canonical JSON of the
catalog with `signature` removed, base64-encoded. Clients must pin the expected `catalog_pubkey`
per catalog source. See `src/verify.ts` (verify) and `src/sign.ts` (publish).

## Publishing (manual, beta)

CI runs typecheck, tests, audit, and build. It does not sign or publish.

To publish a release:

    npm run build:catalog
    npm run build:updates
    npm run pack:chromium
    npm run pack:firefox
    ngit release publish <tag> --manifest .ngit/release.yaml --json

Run `ngit release publish --help` before the first publish to confirm the
exact flags and asset schema.

Signing identity is provided by the firewisp-release-bunker NIP-46 profile.
Do not add signing keys to GitHub Actions secrets.

### ngit asset schema (verified locally against ngit 3.3.0, 2026-12-17)

- `ngit release publish [VERSION]` — version defaults to the exact Git tag without the leading `v`;
  `--manifest` discovers a checked-in `.ngit/release.yaml`.
- Assets go via `--file <[PLATFORM=]PATH>` / `--asset <PLATFORM=URL>`, repeatable; platform-agnostic
  assets via `--platform-agnostic-file <PATH>` / `--platform-agnostic-asset <URL>`, with
  `--accept-platform-agnostic-assets` for reused asset events without platform tags.
- Publication targets: `--blossom-server <URL>` (overrides kind-10063 discovery) and
  `--relay <URL>`; `--zapstore-relay` also publishes to the Zapstore catalog relay.
- A YAML `platform_agnostic:` key is NOT documented in the publish help — the CLI exposes
  platform-agnostic assets as flags instead. If the YAML key is silently ignored at first publish,
  pass `--platform-agnostic-file dist/audit-report.json` explicitly. MIME type remains the source
  of truth for the browser runtime: `application/x-chrome-extension` (.zip) vs
  `application/x-xpinstall` (.xpi); add `software_target` only if MIME + filename cannot
  distinguish assets for clients.

## Honest claims (do not violate)

No one-click install on stock Chrome. No unsigned installs on release Firefox. Nothing is
"fully post-quantum secure" — events are secp256k1-signed, ML-DSA attestation is experimental.
"Audited" always links a machine-readable report. Not "decentralized" until ≥2 catalog sources
with a documented precedence rule.
