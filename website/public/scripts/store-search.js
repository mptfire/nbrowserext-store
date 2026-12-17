// /store local search — pure client-side text filter over the listing cards.
// No network requests; search terms never leave the page (SEC-04).
(function () {
  function init() {
    var input = document.getElementById("store-search");
    if (!input) return;
    var items = Array.prototype.slice.call(document.querySelectorAll("[data-store-item]"));
    var status = document.getElementById("store-search-status");
    var empty = document.getElementById("store-empty");

    function apply() {
      var q = input.value.trim().toLowerCase();
      var shown = 0;
      items.forEach(function (el) {
        var hay = (el.textContent || "").toLowerCase();
        var match = q === "" || hay.indexOf(q) !== -1;
        el.hidden = !match;
        if (match) shown++;
      });
      if (status) status.textContent = q ? shown + " of " + items.length + " listed" : "";
      if (empty) empty.hidden = shown !== 0;
    }

    input.addEventListener("input", apply);
    apply();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
