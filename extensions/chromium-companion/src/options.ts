// options — add/remove catalog sources (skeleton).
// Precedence rule between sources is review item M5: not yet implemented.

const input = document.getElementById("source-url") as HTMLInputElement;
const button = document.getElementById("add-source") as HTMLButtonElement;
const list = document.getElementById("sources") as HTMLUListElement;

async function getSources(): Promise<string[]> {
  const { sources } = await chrome.storage.local.get("sources");
  return Array.isArray(sources) ? (sources as string[]) : [];
}

async function render(): Promise<void> {
  list.textContent = "";
  for (const s of await getSources()) {
    const li = document.createElement("li");
    li.textContent = s;
    list.append(li);
  }
}

button.addEventListener("click", async () => {
  const url = input.value.trim();
  if (!/^https:\/\//.test(url)) return; // catalogs must be HTTPS
  const sources = await getSources();
  if (!sources.includes(url)) {
    await chrome.storage.local.set({ sources: [...sources, url] });
  }
  input.value = "";
  await render();
});

void render();

// module scope (prevents global-script collisions across companion files)
export {};
