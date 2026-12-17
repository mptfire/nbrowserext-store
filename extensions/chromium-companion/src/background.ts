// nBrowserExt companion — service worker (defaults + periodic refresh hook).
// The popup does fetch + verify + consent; the worker seeds storage defaults
// and keeps the alarm so the browser has a stable background context.

const DEFAULT_SOURCE = {
  url: "https://nbrowserextstore.mptfire.de/catalog.json",
  pubkey: "npub1nextjenlx9wvzef8jlvdfjlxhqxj8dt3fcwfs4v484mvhuzz2qas2xpfky",
  label: "Default catalog",
};

chrome.runtime.onInstalled.addListener(async () => {
  const { sources, consents } = await chrome.storage.local.get(["sources", "consents"]);
  if (!Array.isArray(sources) || sources.length === 0) {
    await chrome.storage.local.set({ sources: [DEFAULT_SOURCE] });
  }
  if (!Array.isArray(consents)) {
    await chrome.storage.local.set({ consents: [] });
  }
});

chrome.alarms.create("catalog-refresh", { periodInMinutes: 360 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "catalog-refresh") {
    console.log("catalog refresh tick (popup refreshes on open)");
  }
});

export {};
