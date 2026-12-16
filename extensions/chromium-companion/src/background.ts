// nBrowserExt companion — service worker (beta skeleton).
// Contract (handover §2.7): fetch catalog -> verify hash -> show install/
// update sheet -> open package URL or guide the user through manual install.
// This companion can NEVER silently install another extension.

const DEFAULT_SOURCES: string[] = [];

chrome.runtime.onInstalled.addListener(async () => {
  const { sources } = await chrome.storage.local.get("sources");
  if (!sources) await chrome.storage.local.set({ sources: DEFAULT_SOURCES });
});

chrome.alarms.create("catalog-refresh", { periodInMinutes: 360 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "catalog-refresh") {
    // TODO(week 3): for each source: fetch catalog JSON, verify detached
    // signature (pinned pubkey, review H2), re-hash packages at install
    // click time (review M4), then raise install/update sheets with
    // version+SHA-256-bound consent.
    console.log("catalog refresh tick (skeleton)");
  }
});

// module scope (prevents global-script collisions across companion files)
export {};
