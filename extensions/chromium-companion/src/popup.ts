// popup bootstrap — lists catalog sources (skeleton; Week 3 adds the full
// Catalog / Installed / Catalogs / Security tabs from handover §4.3).

const list = document.getElementById("catalog-list") as HTMLUListElement | null;

async function render(): Promise<void> {
  if (!list) return;
  const { sources } = await chrome.storage.local.get("sources");
  const count = Array.isArray(sources) ? sources.length : 0;
  list.textContent = "";
  const li = document.createElement("li");
  li.textContent =
    count > 0
      ? `${count} catalog source(s) configured — fetch not wired yet (beta skeleton).`
      : "No catalog sources configured. Open Options to add one.";
  list.append(li);
}

void render();

// module scope (prevents global-script collisions across companion files)
export {};
