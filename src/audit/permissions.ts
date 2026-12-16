// Permission risk scoring (Week 2 will wire this into audit/report.ts).

export interface PermissionScore {
  score: number;
  level: "low" | "medium" | "high" | "critical";
  reasons: string[];
}

const WEIGHTS: Record<string, number> = {
  storage: 1,
  alarms: 1,
  unlimitedStorage: 3,
  activeTab: 2,
  bookmarks: 4,
  tabs: 4,
  scripting: 6,
  downloads: 6,
  declarativeNetRequest: 6,
  webRequest: 8,
  history: 10,
  clipboardRead: 10,
  cookies: 12,
  proxy: 10,
  webRequestBlocking: 12,
  nativeMessaging: 15,
  debugger: 18,
};

export function scorePermissions(
  permissions: string[] = [],
  hostPermissions: string[] = []
): PermissionScore {
  const reasons: string[] = [];
  let score = 0;

  for (const p of permissions) {
    const w = WEIGHTS[p] ?? 3;
    score += w;
    reasons.push(`${p}: +${w}`);
    if (p === "debugger" || p === "nativeMessaging") {
      reasons.push(`${p}: critical permission — manual review required`);
    }
  }

  for (const h of hostPermissions) {
    if (h === "<all_urls>" || h === "https://*/*" || h === "*://*/*") {
      score += 15;
      reasons.push(`host ${h}: broad host access +15`);
    } else {
      score += 3;
      reasons.push(`host ${h}: scoped host access +3`);
    }
  }

  const level = score >= 30 ? "critical" : score >= 18 ? "high" : score >= 8 ? "medium" : "low";
  return { score, level, reasons };
}

// TODO(week 2): over-privilege diff vs the previous manifest version
// (permissions added/removed), feeding AuditReport.overprivilegeRatio.
