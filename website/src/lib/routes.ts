// Single source of truth for all nBrowserExt Store routes and navigation links.
// Convention: Astro build.format = "directory" + trailingSlash = "always".
// Every page URL ends with "/" so Caddy file_server serves 200 directly (zero 301 hops).

export interface NavItem {
  label: string;
  href: string;
  external?: boolean;
}

export const SITE_ORIGIN =
  import.meta.env.PUBLIC_SITE_ORIGIN ?? "https://nbrowserextstore.mptfire.de";

export const ROUTES = {
  home: "/",
  store: "/store/",
  security: "/security/",
  reproducibility: "/reproducibility/",
  postQuantum: "/post-quantum/",
  publish: "/publish/",
  catalogs: "/catalogs/",
  privacy: "/privacy/",
  docs: "/docs/",
  about: "/about/",
  profile: "/profile/",
  catalogJson: "/catalog.json",
  catalogSchema: "/schemas/catalog.schema.json",
  securityTxt: "/.well-known/security.txt",
} as const;

export const PRIMARY_NAV: NavItem[] = [
  { label: "Catalog", href: ROUTES.store },
  { label: "Publish", href: ROUTES.publish },
  { label: "Security", href: ROUTES.security },
  { label: "Post-quantum", href: ROUTES.postQuantum },
  { label: "Docs", href: ROUTES.docs },
];

export const FOOTER_GROUPS: { heading: string; links: NavItem[] }[] = [
  {
    heading: "Store",
    links: [
      { label: "Home", href: ROUTES.home },
      { label: "Browse catalog", href: ROUTES.store },
      { label: "Catalogs & federation", href: ROUTES.catalogs },
      { label: "Publish an extension", href: ROUTES.publish },
    ],
  },
  {
    heading: "Verification",
    links: [
      { label: "Security model", href: ROUTES.security },
      { label: "Reproducible builds", href: ROUTES.reproducibility },
      { label: "Post-quantum roadmap", href: ROUTES.postQuantum },
      { label: "Catalog JSON", href: ROUTES.catalogJson },
    ],
  },
  {
    heading: "Project",
    links: [
      { label: "Docs", href: ROUTES.docs },
      { label: "About", href: ROUTES.about },
      { label: "Privacy", href: ROUTES.privacy },
      { label: "security.txt", href: ROUTES.securityTxt },
      { label: "GitHub", href: "https://github.com/mptfire/nbrowserext-store", external: true },
    ],
  },
];

export function extensionSlug(idOrExt: string | { id: string; slug?: string }): string {
  if (typeof idOrExt !== "string") {
    if (idOrExt.slug) return idOrExt.slug;
    idOrExt = idOrExt.id;
  }
  const parts = idOrExt.split(".");
  return parts[parts.length - 1] || idOrExt;
}

export function extensionHref(idOrExt: string | { id: string; slug?: string }): string {
  return `/store/${extensionSlug(idOrExt)}/`;
}

export function profileHref(hexPubkey: string): string {
  return `/profile/#pk=${encodeURIComponent(hexPubkey.toLowerCase())}`;
}

export function isCurrentPath(currentPathname: string, targetHref: string): boolean {
  const norm = (p: string) => (p === "/" ? "/" : p.endsWith("/") ? p : `${p}/`);
  const cur = norm(currentPathname);
  const tgt = norm(targetHref);
  if (tgt === "/") return cur === "/";
  return cur === tgt || (tgt === ROUTES.store && cur.startsWith(ROUTES.store));
}

export function canonicalUrl(pathname: string): string {
  const clean = pathname === "/" || /\.[a-z0-9]+$/i.test(pathname) || pathname.endsWith("/")
    ? pathname
    : `${pathname}/`;
  return new URL(clean, SITE_ORIGIN).toString();
}
