// Clipboard + toast handling (external file — CSP script-src 'self' blocks
// Astro-inlined module scripts). Delegated listeners only.
(function () {
  function toastEl() {
    return document.getElementById("status-toast");
  }

  var toastTimer;

  function showToast(message) {
    var toast = toastEl();
    var text = document.getElementById("status-toast-text");
    if (!toast || !text) return;
    text.textContent = message;
    toast.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.add("hidden");
    }, 3200);
  }

  function fallbackCopy(text) {
    var textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        fallbackCopy(text);
      });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }

  document.addEventListener("click", function (ev) {
    var target = ev.target;
    if (!target || !target.closest) return;

    var dismiss = target.closest("[data-toast-dismiss]");
    if (dismiss) {
      var t = toastEl();
      if (t) t.classList.add("hidden");
      return;
    }

    var btn = target.closest("[data-copy-target]");
    if (!btn) return;

    var selector = btn.getAttribute("data-copy-target");
    var snippet = selector ? document.querySelector(selector) : null;
    var text = snippet && snippet.textContent ? snippet.textContent.trim() : "";
    if (!text) return;

    copyText(text).then(function () {
      showToast("Copied to clipboard.");
    });
  });
})();
