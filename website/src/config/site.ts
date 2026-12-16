// Single source of truth for URLs and feature flags (senior-dev instructions §3.1,
// amended by the DNS correction 2026-12-17). No URL literals in component markup.
// Remaining TBDs are LAUNCH blockers, not implementation blockers:
//   repoUrl (public source repo), catalog signing pubkey, securityTxtContact/support.
export const site = {
  baseUrl: "https://nbrowserextstore.firewisp.de",
  stagingUrl: "https://staging.nbrowserextstore.firewisp.de",

  catalogUrl: "/catalog.json", // same-origin
  docsUrl: "/docs",
  repoUrl: "#top", // TODO(launch): public source repo TBD — footer/nav links use this
  blossomUrl: "https://blossom.firewisp.de",
  relayUrl: "wss://relay.firewisp.de",

  securityTxtContact: "mailto:TBD@firewisp.de", // TODO(launch): real firewisp.de mailbox
  supportUrl: "mailto:TBD@firewisp.de", // TODO(launch): real firewisp.de mailbox

  // Feature flags gate copy that is not yet shipped (§2.4/§3.10).
  // Conservative defaults: false until the corresponding audit stage ships.
  features: {
    reproducibleBuilds: false,
    permissionScoring: false,
    dataCollectionDiff: false,
    pqAttestationExperimental: true,
  },
} as const;
