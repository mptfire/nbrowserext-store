// Single source of truth for URLs and feature flags (senior-dev instructions §3.1,
// amended by the DNS correction + mptfire.de domain verdict, 2026-12-17).
// No URL literals in component markup.
//
// PUBLIC_BASE_URL: staging builds set PUBLIC_BASE_URL=https://staging.nbrowserextstore.mptfire.de
// and PUBLIC_STAGING=true; production builds use the default below. Canonical and
// og:url in index.astro respect this.
// Remaining TBDs are LAUNCH blockers, not implementation blockers:
//   repoUrl (public source repo) and the catalog signing key delivery (nsec -> KeePassXC).
const env = import.meta.env as Record<string, string | undefined>;

export const isStagingBuild = env.PUBLIC_STAGING === "true";

export const site = {
  baseUrl: env.PUBLIC_BASE_URL ?? "https://nbrowserextstore.mptfire.de",
  stagingUrl: "https://staging.nbrowserextstore.mptfire.de",

  catalogUrl: "/catalog.json", // same-origin
  docsUrl: "/docs",
  repoUrl: "https://github.com/mptfire/nbrowserext-store", // public source repo (created 2026-12-17)
  blossomUrl: "https://blossom.mptfire.de",
  relayUrl: "wss://relay.mptfire.de",

  // Dedicated catalog signing key (owner directive 2026-12-17: VANITY-mined
  // "npub1next" key; the earlier random key npub1qdxtn9... is REVOKED).
  // Owner stores the nsec in KeePassXC; only the npub lives here and in
  // catalog.json. See scripts/sign-catalog.mjs.
  catalogPubkey: "npub1nextjenlx9wvzef8jlvdfjlxhqxj8dt3fcwfs4v484mvhuzz2qas2xpfky",

  securityTxtContact: "mailto:nbrowserext@mptfire.de",
  supportUrl: "mailto:nbrowserext@mptfire.de",

  // Feature flags gate copy that is not yet shipped (§2.4/§3.10).
  // Conservative defaults: false until the corresponding audit stage ships.
  // betaBanner: the banner COMPONENT additionally requires PUBLIC_STAGING=true,
  // so local dev and production builds stay banner-free (senior-dev banner spec).
  features: {
    reproducibleBuilds: false,
    permissionScoring: false,
    dataCollectionDiff: false,
    pqAttestationExperimental: true,
    betaBanner: true,
  },
} as const;
