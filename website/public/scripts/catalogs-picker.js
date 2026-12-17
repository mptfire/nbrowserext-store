// /catalogs source picker — client-side list in localStorage (add / reorder /
// remove). Precedence: first added wins. No network requests (CSP 'self').
(function () {
  var KEY = "nbrowserext.catalogs.v1";

  function load() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || "null");
      return Array.isArray(v) ? v : null;
    } catch (e) {
      return null;
    }
  }
  function save(list) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function init() {
    var root = document.getElementById("catalog-picker");
    if (!root) return;
    var listEl = document.getElementById("catalog-list");
    var form = document.getElementById("catalog-add");
    var urlI = document.getElementById("catalog-url");
    var keyI = document.getElementById("catalog-pubkey");
    var status = document.getElementById("catalog-picker-status");

    var defaults = [
      {
        url: root.getAttribute("data-default-url") || "",
        pubkey: root.getAttribute("data-default-pubkey") || "",
        label: "Default catalog",
      },
    ];
    var list = load() || defaults;

    function render() {
      listEl.textContent = "";
      list.forEach(function (src, i) {
        var li = document.createElement("li");
        var text = document.createElement("span");
        text.textContent = (src.label ? src.label + " — " : "") + src.url + " · " + src.pubkey;
        li.appendChild(text);

        var up = document.createElement("button");
        up.type = "button";
        up.textContent = "▲";
        up.setAttribute("aria-label", "Move source up");
        up.className = "ml-2 px-1 border border-ink/30 bg-paper text-[10px]";
        up.disabled = i === 0;
        up.addEventListener("click", function () {
          if (i === 0) return;
          var t = list[i - 1];
          list[i - 1] = list[i];
          list[i] = t;
          save(list);
          render();
        });

        var down = document.createElement("button");
        down.type = "button";
        down.textContent = "▼";
        down.setAttribute("aria-label", "Move source down");
        down.className = "ml-1 px-1 border border-ink/30 bg-paper text-[10px]";
        down.disabled = i === list.length - 1;
        down.addEventListener("click", function () {
          if (i === list.length - 1) return;
          var t = list[i + 1];
          list[i + 1] = list[i];
          list[i] = t;
          save(list);
          render();
        });

        var rm = document.createElement("button");
        rm.type = "button";
        rm.textContent = "remove";
        rm.className = "ml-2 underline text-[11px]";
        rm.addEventListener("click", function () {
          list.splice(i, 1);
          save(list);
          render();
        });

        li.appendChild(up);
        li.appendChild(down);
        li.appendChild(rm);
        listEl.appendChild(li);
      });
      status.textContent = list.length + " source(s) — first added wins";
    }

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var url = (urlI.value || "").trim();
      var pk = (keyI.value || "").trim();
      if (!/^https:\/\//.test(url)) {
        status.textContent = "URL must be https://";
        return;
      }
      if (!/^npub1/.test(pk)) {
        status.textContent = "Pinned pubkey must be an npub";
        return;
      }
      list.push({ url: url, pubkey: pk, label: "Custom" });
      save(list);
      urlI.value = "";
      keyI.value = "";
      render();
    });

    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
