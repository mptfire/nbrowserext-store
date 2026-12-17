// nBrowserExt companion — popup (Catalog / Installed / Catalogs / Security).
// Fetches + verifies the signed catalog in-page (verify-client), shows listings,
// and gates install/update through a consent sheet bound to version + sha256 +
// audit report id (stale-sheet guard: the package changed while reviewing).
import { bindConsent, diffUpdates } from "./consent";
import type { Candidate, Consent, UpdateDiff } from "./consent";
import { verifyCatalogSignatureClient } from "./verify-client";

type Source = { url: string; pubkey: string; label?: string };
type Tab = "catalog" | "installed" | "catalogs" | "security";

const DEFAULT_SOURCE: Source = {
  url: "https://nbrowserextstore.mptfire.de/catalog.json",
  pubkey: "npub1nextjenlx9wvzef8jlvdfjlxhqxj8dt3fcwfs4v484mvhuzz2qas2xpfky",
  label: "Default catalog",
};

let sources: Source[] = [DEFAULT_SOURCE];
let consents: Consent[] = [];
let activeSource: Source = DEFAULT_SOURCE;
let catalog: any | null = null;
let verification: { ok: boolean; reason?: string } | null = null;
let fetchedAt: string | null = null;
let activeTab: Tab = "catalog";
let filter = "";

type SheetState = {
  ext: any;
  cand: Candidate;
  report: any | null;
  prevCandidate: Candidate | null;
  stale: { version: string; sha256: string } | null;
  done: boolean;
};
let sheet: SheetState | null = null;

function $(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error("missing #" + id);
  return e;
}

function h(tag: string, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children) el.append(c);
  return el;
}

function setStatus(text: string): void {
  $("global-status").textContent = text;
}

async function loadState(): Promise<void> {
  const r = await chrome.storage.local.get(["sources", "consents", "activeSourceUrl"]);
  sources = Array.isArray(r.sources) && r.sources.length ? (r.sources as Source[]) : [DEFAULT_SOURCE];
  consents = Array.isArray(r.consents) ? (r.consents as Consent[]) : [];
  const storedUrl = typeof r.activeSourceUrl === "string" ? r.activeSourceUrl : "";
  activeSource = sources.find((s) => s.url === storedUrl) ?? sources[0];
}

async function persist(): Promise<void> {
  await chrome.storage.local.set({
    sources,
    consents,
    activeSourceUrl: activeSource.url,
  });
}

async function fetchReport(ext: any): Promise<any | null> {
  const url = ext?.audit?.report_url;
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function candidateOf(ext: any, report: any | null): Candidate {
  const perms: string[] = [];
  for (const r of (report?.permissionReasons ?? []) as string[]) {
    const name = String(r).split(":")[0].trim();
    if (name) perms.push(name);
  }
  const reportId = ext?.audit?.report_url ? String(ext.audit.report_url).split("/").pop() : undefined;
  return {
    id: ext.id,
    version: ext.version,
    sha256: ext.sha256,
    reportId,
    permissions: perms,
    dataCategories: Array.isArray(report?.declaredData) ? (report.declaredData as string[]).map(String) : [],
    publisher: ext?.publisher?.nostr_pubkey,
    auditStatus: ext?.audit?.status,
    reproducibility: ext?.audit?.reproducibility,
  };
}

function currentListing(id: string): any | null {
  if (!catalog || !Array.isArray(catalog.extensions)) return null;
  return catalog.extensions.find((e: any) => e.id === id) ?? null;
}

async function refreshCatalog(): Promise<void> {
  setStatus("Fetching catalog…");
  verification = null;
  catalog = null;
  try {
    const res = await fetch(activeSource.url, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const json = await res.json();
    const v = await verifyCatalogSignatureClient(json, activeSource.pubkey);
    verification = v;
    if (v.ok) {
      catalog = json;
      fetchedAt = new Date().toISOString();
    }
  } catch (e) {
    verification = { ok: false, reason: (e as Error).message };
  }
  setStatus(verification?.ok ? "" : "catalog not verified");
  renderAll();
}

function gate(ext: any): "revoked" | "failed" | null {
  if (ext.revoked) return "revoked";
  if (ext?.audit?.status === "failed") return "failed";
  return null;
}

function renderCatalog(): void {
  const meta = $("catalog-meta");
  meta.textContent = "";
  if (verification?.ok && catalog) {
    meta.append(
      h("span", { class: "ok" }, "✓ signature valid"),
      " · " + (catalog.extensions?.length ?? 0) + " listing(s)"
    );
  } else if (verification) {
    meta.append(h("span", { class: "bad" }, "✗ " + (verification.reason ?? "verification failed")));
  }

  const list = $("ext-list");
  list.textContent = "";
  const exts: any[] = catalog?.extensions ?? [];
  const q = filter.trim().toLowerCase();

  for (const ext of exts) {
    const hay = `${ext.id} ${ext.name} ${ext.summary ?? ""} ${ext.sha256}`.toLowerCase();
    if (q && !hay.includes(q)) continue;

    const status = String(ext?.audit?.status ?? "unknown");
    const score = ext?.audit?.permission_risk_score;
    const item = h("li", { class: "item" },
      h("div", { class: "row", style: "justify-content: space-between" },
        h("strong", {}, `${ext.name} `, h("span", { class: "mono muted" }, `v${ext.version}`)),
        h("span", { class: "badge " + status }, "audit: " + status)
      ),
      ext.summary ? h("p", { class: "muted", style: "margin:4px 0" }, String(ext.summary)) : h("span", {}),
      h("div", { class: "row mono muted" },
        h("span", {}, `score ${score ?? "—"}`),
        ext.update_channels?.chromium ? h("span", {}, "· update channel") : h("span", {}, ""),
        ext.revoked ? h("span", { class: "bad" }, "· REVOKED") : h("span", {}, "")
      ),
      h("div", { class: "row", style: "margin-top:6px" },
        h("button", { class: "primary", onclick: () => void openSheet(ext) }, "Review & consent")
      )
    );
    list.append(item);
  }
  if (exts.length === 0) {
    list.append(h("li", { class: "mono muted" }, catalog ? "No listings." : "No verified catalog loaded."));
  }
}

async function renderInstalled(): Promise<void> {
  const list = $("installed-list");
  list.textContent = "";
  if (consents.length === 0) {
    list.append(h("li", { class: "mono muted" }, "No consent records yet."));
    return;
  }
  for (const c of [...consents].sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))) {
    const ext = currentListing(c.id);
    const item = h("li", { class: "item" },
      h("div", { class: "row", style: "justify-content: space-between" },
        h("strong", { class: "mono" }, c.id),
        h("span", { class: "mono muted" }, `v${c.version}`)
      ),
      h("div", { class: "mono muted sha" }, "sha256 " + c.sha256),
      h("div", { class: "mono muted" }, "consented " + c.grantedAt)
    );

    if (ext && (ext.version !== c.version || ext.sha256 !== c.sha256)) {
      item.append(h("div", { class: "mono", style: "margin-top:4px" }, `catalog has v${ext.version}`));
      const btn = h("button", { class: "primary", onclick: () => void openSheet(ext, c) }, "Review update");
      item.append(h("div", { class: "row", style: "margin-top:6px" }, btn));
    } else if (ext) {
      item.append(h("div", { class: "mono ok", style: "margin-top:4px" }, "current with catalog — no update"));
    } else {
      item.append(h("div", { class: "mono muted", style: "margin-top:4px" }, "not in the current catalog"));
    }

    item.append(
      h("div", { class: "row", style: "margin-top:6px" },
        h("button", { class: "ghost", onclick: () => void forgetConsent(c.id) }, "Forget record")
      )
    );
    list.append(item);
  }
}

async function forgetConsent(id: string): Promise<void> {
  consents = consents.filter((c) => c.id !== id);
  await persist();
  void renderInstalled();
}

function renderCatalogs(): void {
  const list = $("sources-list");
  list.textContent = "";
  sources.forEach((s, i) => {
    const isActive = s.url === activeSource.url;
    list.append(
      h("li", { class: "item" },
        h("div", { class: "row", style: "justify-content: space-between" },
          h("strong", { class: "mono" }, (s.label ?? "source") + (isActive ? " · active" : "")),
          h("span", { class: "mono" }, "#" + (i + 1))
        ),
        h("div", { class: "mono muted sha" }, s.url),
        h("div", { class: "mono muted sha" }, s.pubkey),
        h("div", { class: "row", style: "margin-top:6px" },
          h("button", {
            class: "ghost",
            disabled: i === 0,
            onclick: () => void moveSource(i, -1),
          }, "▲"),
          h("button", {
            class: "ghost",
            disabled: i === sources.length - 1,
            onclick: () => void moveSource(i, 1),
          }, "▼"),
          isActive
            ? h("span", { class: "mono muted" }, "in use")
            : h("button", { class: "ghost", onclick: () => void useSource(i) }, "Use"),
          h("button", { class: "ghost", onclick: () => void removeSource(i) }, "Remove")
        )
      )
    );
  });
}

async function moveSource(i: number, dir: -1 | 1): Promise<void> {
  const j = i + dir;
  if (j < 0 || j >= sources.length) return;
  const t = sources[i];
  sources[i] = sources[j];
  sources[j] = t;
  await persist();
  renderCatalogs();
}

async function useSource(i: number): Promise<void> {
  activeSource = sources[i];
  await persist();
  renderCatalogs();
  await refreshCatalog();
}

async function removeSource(i: number): Promise<void> {
  if (sources.length <= 1) return;
  const wasActive = sources[i].url === activeSource.url;
  sources.splice(i, 1);
  if (wasActive) activeSource = sources[0];
  await persist();
  renderCatalogs();
  if (wasActive) await refreshCatalog();
}

function renderSecurity(): void {
  const list = $("security-list");
  list.textContent = "";
  const rows: [string, string][] = [
    ["source", activeSource.url],
    ["pinned key", activeSource.pubkey],
    ["canonicalization", String(catalog?.canonicalization ?? "—")],
    ["generated_at", String(catalog?.generated_at ?? "—")],
    ["signature", verification ? (verification.ok ? "VALID (pinned key)" : "INVALID — " + (verification.reason ?? "")) : "not verified"],
    ["fetched_at", fetchedAt ?? "—"],
  ];
  for (const [k, v] of rows) {
    list.append(h("li", { class: "item mono" }, h("span", { class: "muted" }, k + ": "), h("span", { class: "sha" }, v)));
  }
  for (const ext of (catalog?.extensions ?? []) as any[]) {
    list.append(
      h("li", { class: "item mono" },
        h("strong", {}, ext.id),
        h("div", { class: "muted" }, `audit ${ext.audit?.status ?? "?"} · score ${ext.audit?.permission_risk_score ?? "—"} · repro ${ext.audit?.reproducibility ?? "—"}`),
        h("div", { class: "muted sha" }, String(ext.audit?.report_url ?? "no report"))
      )
    );
  }
}

function renderAll(): void {
  renderCatalog();
  void renderInstalled();
  renderCatalogs();
  renderSecurity();
}

function setTab(t: Tab): void {
  activeTab = t;
  document.querySelectorAll<HTMLButtonElement>("nav button[role=tab]").forEach((b) => {
    b.setAttribute("aria-selected", String(b.dataset.tab === t));
  });
  for (const [id, name] of [
    ["panel-catalog", "catalog"],
    ["panel-installed", "installed"],
    ["panel-catalogs", "catalogs"],
    ["panel-security", "security"],
  ] as [string, Tab][]) {
    ($(id) as HTMLElement).hidden = name !== t;
  }
  if (t === "installed") void renderInstalled();
  if (t === "security") renderSecurity();
  if (t === "catalogs") renderCatalogs();
}

// ---------- Consent sheet ------------------------------------------------

async function openSheet(ext: any, prevConsent?: Consent): Promise<void> {
  const report = await fetchReport(ext);
  const cand = candidateOf(ext, report);
  let prevCandidate: Candidate | null = null;
  if (prevConsent) {
    prevCandidate = {
      ...cand,
      version: prevConsent.version,
      sha256: prevConsent.sha256,
    };
  }
  sheet = { ext, cand, report, prevCandidate, stale: null, done: false };
  renderSheet();
  const dlg = $("sheet") as HTMLDialogElement;
  if (!dlg.open) dlg.showModal();
}

function diffSummary(diff: UpdateDiff): string[] {
  const out: string[] = [];
  if (diff.permissionsAdded.length) out.push("+ permissions: " + diff.permissionsAdded.join(", "));
  if (diff.permissionsRemoved.length) out.push("− permissions: " + diff.permissionsRemoved.join(", "));
  if (diff.dataCategoriesAdded.length) out.push("+ data categories: " + diff.dataCategoriesAdded.join(", "));
  if (diff.dataCategoriesRemoved.length) out.push("− data categories: " + diff.dataCategoriesRemoved.join(", "));
  if (diff.publisherChanged) out.push("! publisher changed");
  if (diff.auditStatusChanged) out.push("! audit status changed");
  if (diff.reproducibilityChanged) out.push("! reproducibility status changed");
  return out;
}

function renderSheet(): void {
  const inner = $("sheet-inner");
  inner.textContent = "";
  const dlg = $("sheet") as HTMLDialogElement;
  if (!sheet) return;
  const { ext, cand, report, stale, done } = sheet;

  if (stale) {
    inner.append(
      h("h2", {}, "Package changed while you were reviewing it"),
      h("p", { class: "mono" },
        "This package changed while you were reviewing it. You were consenting to",
        ` v${cand.version} · sha256 ${cand.sha256.slice(0, 16)}… — the catalog now has`,
        ` v${stale.version} · ${stale.sha256.slice(0, 16)}….`
      ),
      h("p", { class: "mono bad" }, "Re-review the new version before continuing."),
      h("div", { class: "row" },
        h("button", { class: "primary", onclick: () => void reReview() }, "Review the new version"),
        h("button", { class: "ghost", onclick: () => closeSheet() }, "Cancel")
      )
    );
    return;
  }

  inner.append(
    h("h2", {}, `${ext.name} v${ext.version}`),
    h("div", { class: "mono muted sha" }, "sha256 " + cand.sha256)
  );

  if (sheet.prevCandidate) {
    const diff = diffUpdates(sheet.prevCandidate, sheet.cand);
    const lines = diffSummary(diff);
    inner.append(h("h3", {}, "Update diff"));
    if (lines.length === 0) {
      inner.append(h("div", { class: "mono muted" }, "no permission / publisher / data changes"));
    } else {
      const ul = h("ul", { style: "list-style: none; padding: 0; margin: 4px 0" });
      for (const line of lines) {
        const li = h("li", { style: "padding: 3px 6px; margin: 2px 0; font-family: ui-monospace, monospace; font-size: 11px; border: 1px solid rgba(11,16,32,.14)" });
        li.style.background = line.startsWith("+") || line.startsWith("!") ? "rgba(255,184,107,.2)" : "rgba(124,255,178,.2)";
        li.textContent = line;
        ul.append(li);
      }
      inner.append(ul);
    }
    inner.append(
      diff.requiresExplicitConsent
        ? h("div", { class: "mono bad", style: "padding: 4px 6px; border: 1px solid #a81b3a; background: rgba(255,92,122,.12); margin-top: 4px" },
            "⚠ Explicit consent required (permission widening or publisher change).")
        : h("span", {})
    );
  }

  const audit = String(ext?.audit?.status ?? "unknown");
  inner.append(
    h("h3", {}, "Audit"),
    h("div", { class: "mono" }, `status: ${audit} · score: ${ext?.audit?.permission_risk_score ?? "—"} · repro: ${ext?.audit?.reproducibility ?? "—"}`),
    ext?.audit?.report_url
      ? h("div", { class: "mono muted sha" }, "report: " + String(ext.audit.report_url))
      : h("span", {}),
    audit === "failed"
      ? h("div", { class: "mono bad" }, "Audit failed — installing requires an explicit override.")
      : h("span", {}),
    ext.revoked ? h("div", { class: "mono bad" }, "Revoked listing — do not install.") : h("span", {}),
    h("p", { class: "mono muted" },
      "Your consent is bound to this exact version + sha256 + audit report. If the package changes while this sheet is open, it is discarded and must be reviewed again."
    )
  );

  if (done) {
    const ch = ext.update_channels?.chromium;
    inner.append(
      h("h3", {}, "Consented"),
      h("div", { class: "mono ok" }, "Consent recorded for this exact version + sha256."),
      h("div", { class: "row", style: "margin-top:6px" },
        h("button", { class: "primary", onclick: () => { void chrome.tabs.create({ url: String(ext.package_url) }); } }, "Open package download")
      )
    );
    if (ch) {
      const snippet = JSON.stringify({ external_update_url: ch.xml_url });
      inner.append(
        h("h3", {}, "Self-hosted update channel (Linux Brave/Chromium)"),
        h("pre", { class: "snippet" }, snippet),
        h("div", { class: "mono muted" },
          `Save as External Extensions/${ch.id}.json then restart Brave.`)
      );
    }
    inner.append(
      h("div", { class: "row", style: "margin-top:8px" },
        h("button", { class: "ghost", onclick: () => closeSheet() }, "Close")
      )
    );
    return;
  }

  inner.append(
    h("div", { class: "row", style: "margin-top:8px" },
      h("button", { class: "primary", onclick: () => void confirmSheet() }, "Confirm consent"),
      h("button", { class: "ghost", onclick: () => closeSheet() }, "Cancel")
    )
  );
}

function closeSheet(): void {
  const dlg = $("sheet") as HTMLDialogElement;
  if (dlg.open) dlg.close();
  sheet = null;
}

async function reReview(): Promise<void> {
  if (!sheet) return;
  const id = sheet.ext.id;
  const fresh = currentListing(id);
  if (!fresh) {
    closeSheet();
    return;
  }
  await openSheet(fresh);
}

async function confirmSheet(): Promise<void> {
  if (!sheet) return;
  // stale-sheet guard: re-check the CURRENT catalog listing at confirm time
  const now = currentListing(sheet.ext.id);
  if (!now || now.version !== sheet.ext.version || now.sha256 !== sheet.ext.sha256) {
    sheet.stale = now
      ? { version: String(now.version), sha256: String(now.sha256) }
      : { version: "removed", sha256: "" };
    renderSheet();
    return;
  }
  const c = bindConsent(sheet.cand);
  consents = consents.filter((x) => x.id !== c.id);
  consents.push(c);
  await persist();
  sheet.done = true;
  renderSheet();
  void renderInstalled();
}

// ---------- init -----------------------------------------------------------

async function init(): Promise<void> {
  await loadState();
  document.querySelectorAll<HTMLButtonElement>("nav button[role=tab]").forEach((b) => {
    b.addEventListener("click", () => setTab(b.dataset.tab as Tab));
  });
  $("btn-refresh").addEventListener("click", () => void refreshCatalog());
  $("search-input").addEventListener("input", (ev) => {
    filter = (ev.target as HTMLInputElement).value;
    renderCatalog();
  });
  $("add-source").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const url = ($("add-url") as HTMLInputElement).value.trim();
    const pk = ($("add-pubkey") as HTMLInputElement).value.trim();
    const st = $("add-status");
    if (!/^https:\/\//.test(url)) {
      st.textContent = "URL must be https://";
      return;
    }
    if (!/^npub1/.test(pk)) {
      st.textContent = "Pinned pubkey must be an npub";
      return;
    }
    sources.push({ url, pubkey: pk, label: "Custom" });
    void persist().then(() => {
      ($("add-url") as HTMLInputElement).value = "";
      ($("add-pubkey") as HTMLInputElement).value = "";
      st.textContent = "source added";
      renderCatalogs();
    });
  });
  const dlg = $("sheet") as HTMLDialogElement;
  dlg.addEventListener("close", () => { sheet = null; });

  renderAll();
  await refreshCatalog();
}

void init();
