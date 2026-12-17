// /store view switcher — List (detailed) / Grid (compact cards).
// aria-pressed toggle, persisted in localStorage. No network requests.
(function () {
  var KEY = "nbrowserext.storeView";

  function init() {
    var ul = document.getElementById("store-list");
    if (!ul) return;
    var btns = Array.prototype.slice.call(document.querySelectorAll("[data-view]"));

    function apply(view) {
      ul.classList.toggle("store-grid", view === "grid");
      btns.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-view") === view));
      });
    }

    var saved = "list";
    try {
      var v = localStorage.getItem(KEY);
      if (v === "grid" || v === "list") saved = v;
    } catch (e) {}
    apply(saved);

    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        var v = b.getAttribute("data-view");
        apply(v);
        try {
          localStorage.setItem(KEY, v);
        } catch (e) {}
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
