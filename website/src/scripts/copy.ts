// Clipboard + toast handling — replaces all inline onclick handlers (§2.2).
// Delegated listeners only; CSP stays script-src 'self' (no 'unsafe-inline').

function toastEl(): HTMLElement | null {
  return document.getElementById("status-toast");
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

function showToast(message: string): void {
  const toast = toastEl();
  const text = document.getElementById("status-toast-text");
  if (!toast || !text) return;
  text.textContent = message;
  toast.classList.remove("hidden");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 3200);
}

function fallbackCopy(text: string): void {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      /* fall through to fallback */
    }
  }
  fallbackCopy(text);
}

document.addEventListener("click", (ev) => {
  const target = ev.target as HTMLElement | null;
  if (!target) return;

  const dismiss = target.closest<HTMLElement>("[data-toast-dismiss]");
  if (dismiss) {
    toastEl()?.classList.add("hidden");
    return;
  }

  const btn = target.closest<HTMLElement>("[data-copy-target]");
  if (!btn) return;

  const selector = btn.getAttribute("data-copy-target");
  const snippet = selector ? document.querySelector(selector) : null;
  const text = snippet?.textContent?.trim() ?? "";
  if (!text) return;

  void copyText(text).then(() => showToast("Copied to clipboard."));
});

export {};
