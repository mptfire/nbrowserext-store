// Week 5 tests: consent bound to version + sha256 + report id; permission
// widening needs explicit consent; stale prompt can never install a newer version.
import { describe, expect, it } from "vitest";
import {
  bindConsent,
  consentValidForUpdate,
  diffUpdates,
  isConsentCurrent,
  isStaleConsent,
  type Candidate,
} from "../extensions/chromium-companion/src/consent";

const v1: Candidate = {
  id: "dev.nbrowserext.demo",
  version: "1.0.0",
  sha256: "a".repeat(64),
  reportId: "r1",
  permissions: ["storage"],
  dataCategories: [],
  publisher: "npub1pub",
  auditStatus: "passed",
  reproducibility: "not_attempted",
};

const v2Widened: Candidate = {
  ...v1,
  version: "1.1.0",
  sha256: "b".repeat(64),
  reportId: "r2",
  permissions: ["storage", "history"],
};

const v2SamePerms: Candidate = { ...v1, version: "1.0.1", sha256: "c".repeat(64), reportId: "r3" };

describe("update diff + consent binding", () => {
  it("detects permission widening and requires explicit consent", () => {
    const d = diffUpdates(v1, v2Widened);
    expect(d.permissionsAdded).toEqual(["history"]);
    expect(d.requiresExplicitConsent).toBe(true);
  });

  it("a same-permission bump needs no explicit consent flag", () => {
    const d = diffUpdates(v1, v2SamePerms);
    expect(d.permissionsAdded).toEqual([]);
    expect(d.requiresExplicitConsent).toBe(false);
  });

  it("a consent bound to v1 can never authorize v2 (stale prompt / TOCTOU)", () => {
    const consentV1 = bindConsent(v1);
    expect(isStaleConsent(consentV1, v2Widened)).toBe(true);
    const r = consentValidForUpdate(consentV1, v1, v2Widened);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/stale/);
  });

  it("explicit consent bound to v2 authorizes the widening update", () => {
    const consentV2 = bindConsent(v2Widened);
    expect(isConsentCurrent(consentV2, v2Widened)).toBe(true);
    expect(consentValidForUpdate(consentV2, v1, v2Widened).ok).toBe(true);
  });

  it("a consent for the right version but wrong sha256 is rejected", () => {
    const consent = { ...bindConsent(v2Widened), sha256: "d".repeat(64) };
    expect(consentValidForUpdate(consent, v1, v2Widened).ok).toBe(false);
  });

  it("publisher change also forces explicit consent", () => {
    const swapped = { ...v2SamePerms, publisher: "npub1other" };
    const d = diffUpdates(v1, swapped);
    expect(d.publisherChanged).toBe(true);
    expect(d.requiresExplicitConsent).toBe(true);
  });

  it("reports data-category and audit/repro changes", () => {
    const changed = { ...v2SamePerms, dataCategories: ["telemetry"], auditStatus: "conditional", reproducibility: "reproducible" };
    const d = diffUpdates(v1, changed);
    expect(d.dataCategoriesAdded).toEqual(["telemetry"]);
    expect(d.auditStatusChanged).toBe(true);
    expect(d.reproducibilityChanged).toBe(true);
  });
});
