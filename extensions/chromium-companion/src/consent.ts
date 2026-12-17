// Consent + update-diff model (Week 5).
// Consent is bound to version + sha256 (+ audit report id) so a stale sheet for
// version A can never authorize version B — the Chromium stale-prompt TOCTOU
// failure mode. Pure functions; no chrome APIs.

export interface Candidate {
  id: string;
  version: string;
  sha256: string;
  reportId?: string;
  permissions?: string[];
  dataCategories?: string[];
  publisher?: string;
  auditStatus?: string;
  reproducibility?: string;
}

export interface Consent {
  id: string;
  version: string;
  sha256: string;
  reportId?: string;
  grantedAt: string;
}

export interface UpdateDiff {
  permissionsAdded: string[];
  permissionsRemoved: string[];
  dataCategoriesAdded: string[];
  dataCategoriesRemoved: string[];
  publisherChanged: boolean;
  auditStatusChanged: boolean;
  reproducibilityChanged: boolean;
  requiresExplicitConsent: boolean;
}

const uniqSorted = (xs: string[] = []): string[] => [...new Set(xs)].sort();

export function bindConsent(ext: Candidate, now: string = new Date().toISOString()): Consent {
  return {
    id: ext.id,
    version: ext.version,
    sha256: ext.sha256,
    reportId: ext.reportId,
    grantedAt: now,
  };
}

/** true only when the consent matches the exact candidate being installed. */
export function isConsentCurrent(consent: Consent | null | undefined, current: Candidate): boolean {
  if (!consent) return false;
  if (consent.id !== current.id) return false;
  if (consent.version !== current.version) return false;
  if (consent.sha256 !== current.sha256) return false;
  if (current.reportId !== undefined && consent.reportId !== undefined && consent.reportId !== current.reportId) {
    return false;
  }
  return true;
}

/** Design-time visual marker: does the consent belong to an older listing? */
export function isStaleConsent(consent: Consent | null | undefined, current: Candidate): boolean {
  if (!consent) return false;
  return consent.version !== current.version || consent.sha256 !== current.sha256;
}

export function diffUpdates(prev: Candidate | null, next: Candidate): UpdateDiff {
  const prevPerms = uniqSorted(prev?.permissions ?? []);
  const nextPerms = uniqSorted(next.permissions ?? []);
  const added = nextPerms.filter((p) => !prevPerms.includes(p));
  const removed = prevPerms.filter((p) => !nextPerms.includes(p));

  const prevData = uniqSorted(prev?.dataCategories ?? []);
  const nextData = uniqSorted(next.dataCategories ?? []);
  const dataAdded = nextData.filter((d) => !prevData.includes(d));
  const dataRemoved = prevData.filter((d) => !nextData.includes(d));

  const publisherChanged = Boolean(prev && prev.publisher !== next.publisher);
  const auditStatusChanged = Boolean(prev && prev.auditStatus !== next.auditStatus);
  const reproducibilityChanged = Boolean(prev && prev.reproducibility !== next.reproducibility);

  return {
    permissionsAdded: added,
    permissionsRemoved: removed,
    dataCategoriesAdded: dataAdded,
    dataCategoriesRemoved: dataRemoved,
    publisherChanged,
    auditStatusChanged,
    reproducibilityChanged,
    requiresExplicitConsent: added.length > 0 || publisherChanged,
  };
}

export interface ConsentDecision {
  ok: boolean;
  reason?: string;
}

/**
 * Gate an update/install: the consent must be current for `next`, and when
 * permissions widened (or the publisher changed) an explicit consent bound to
 * the new version+sha is required. A consent for an older version fails.
 */
export function consentValidForUpdate(
  consent: Consent | null | undefined,
  prev: Candidate | null,
  next: Candidate
): ConsentDecision {
  const diff = diffUpdates(prev, next);
  if (isStaleConsent(consent, next)) {
    return { ok: false, reason: "stale consent: listing changed while reviewing — re-render the sheet" };
  }
  if (diff.requiresExplicitConsent) {
    if (!isConsentCurrent(consent, next)) {
      return { ok: false, reason: "permission widening or publisher change requires explicit consent for this exact version" };
    }
  }
  if (consent && !isConsentCurrent(consent, next)) {
    return { ok: false, reason: "consent does not match the exact version/sha256 being installed" };
  }
  return { ok: true };
}
