// /store/[id] comments — Nostr kind 1111 (NIP-22) + kind 0 (profiles).
// Two-phase render: comments appear immediately, then profiles enrich them.
// Avatars: deterministic colour from pubkey hash + initial (CSP img-src self).
(function () {
  var RELAY, COORDINATE, EXT_NAME, listEl, statusEl, textarea, signin, postBtn;
  var profiles = {};
  var comments = [];
  var ws;

  function esc(s) { var d = document.createElement("span"); d.textContent = s; return d.innerHTML; }
  function shortNpub(hex) {
    var charset = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
    var bytes = [];
    for (var i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
    var words = [];
    var v = 0, bits = 0, i2;
    for (i2 = 0; i2 < bytes.length; i2++) {
      v = (v << 8) | bytes[i2]; bits += 8;
      while (bits >= 5) { words.push((v >> (bits - 5)) & 31); bits -= 5; }
    }
    if (bits > 0) words.push((v << (5 - bits)) & 31);
    function hrpExp(hrp) {
      var o = [];
      for (var j = 0; j < hrp.length; j++) o.push(hrp.charCodeAt(j) >> 5);
      o.push(0);
      for (var j = 0; j < hrp.length; j++) o.push(hrp.charCodeAt(j) & 31);
      return o;
    }
    function poly(vals) {
      var GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
      var chk = 1;
      for (var j = 0; j < vals.length; j++) {
        var b = chk >> 25; chk = ((chk & 0x1ffffff) << 5) ^ vals[j];
        for (var k = 0; k < 5; k++) if ((b >> k) & 1) chk ^= GEN[k];
      }
      return chk;
    }
    var hrp = "npub";
    var mod = poly(hrpExp(hrp).concat(words)) ^ 1;
    var check = [];
    for (i2 = 0; i2 < 6; i2++) check.push((mod >> (5 * (5 - i2))) & 31);
    var full = words.concat(check);
    var out = hrp + "1";
    for (i2 = 0; i2 < full.length; i2++) out += charset[full[i2]];
    return out;
  }

  function displayName(pubkeyHex) {
    var p = profiles[pubkeyHex];
    if (p && (p.display_name || p.name)) return p.display_name || p.name;
    if (p && p.nip05) return p.nip05;
    return shortNpub(pubkeyHex).slice(0, 16) + "\u2026";
  }

  function avatarColor(pubkeyHex) {
    var h = 0;
    for (var i = 0; i < 8; i++) h = (h * 31 + parseInt(pubkeyHex[i], 16)) | 0;
    return "hsl(" + (Math.abs(h) % 360) + ", 55%, 25%)";
  }

  function avatarInitial(pubkeyHex) {
    var p = profiles[pubkeyHex];
    var name = (p && (p.display_name || p.name)) || shortNpub(pubkeyHex).slice(5, 6);
    return name.charAt(0).toUpperCase();
  }

  function timeAgo(ts) {
    var d = Math.floor(Date.now() / 1000) - ts;
    if (d < 60) return d + "s ago";
    if (d < 3600) return Math.floor(d / 60) + "m ago";
    if (d < 86400) return Math.floor(d / 3600) + "h ago";
    return Math.floor(d / 86400) + "d ago";
  }

  function createAvatar(pubkeyHex, size) {
    var el = document.createElement("span");
    el.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:" + size + "px;height:" + size + "px;border-radius:50%;flex-shrink:0;background:" + avatarColor(pubkeyHex) + ";color:#f7f5ef;font-weight:600;font-size:" + Math.round(size * 0.45) + "px;border:1px solid rgba(11,16,32,.2)";
    el.textContent = avatarInitial(pubkeyHex);
    el.title = shortNpub(pubkeyHex);
    return el;
  }

  function renderComments() {
    listEl.textContent = "";
    if (!comments.length) {
      var none = document.createElement("p");
      none.className = "font-mono text-xs text-ink/60";
      none.textContent = "No comments yet.";
      listEl.appendChild(none);
      return;
    }
    comments.sort(function (a, b) { return b.created_at - a.created_at; });
    comments.forEach(function (ev) {
      var li = document.createElement("li");
      li.className = "bg-surface border border-ink/15 p-4 space-y-1";

      var head = document.createElement("div");
      head.className = "flex items-center gap-2.5";

      var npub = shortNpub(ev.pubkey);
      var profileUrl = "/profile/?pk=" + ev.pubkey;

      var avatarLink = document.createElement("a");
      avatarLink.href = profileUrl;
      avatarLink.setAttribute("aria-label", "View profile");
      avatarLink.appendChild(createAvatar(ev.pubkey, 32));
      head.appendChild(avatarLink);

      var nameCol = document.createElement("div");
      var nameLink = document.createElement("a");
      nameLink.href = profileUrl;
      var nameEl = document.createElement("span");
      nameEl.textContent = displayName(ev.pubkey);
      nameEl.className = "font-semibold text-sm text-ink hover:underline underline-offset-4 decoration-ink/40";
      nameLink.appendChild(nameEl);
      nameCol.appendChild(nameLink);
      if (profiles[ev.pubkey] && profiles[ev.pubkey].nip05) {
        var nip = document.createElement("span");
        nip.textContent = " \u2713 " + profiles[ev.pubkey].nip05;
        nip.className = "font-mono text-[10px] text-ink/50";
        nameCol.appendChild(nip);
      }
      head.appendChild(nameCol);

      var time = document.createElement("span");
      time.textContent = timeAgo(ev.created_at);
      time.className = "ml-auto font-mono text-xs text-ink/50";
      head.appendChild(time);

      li.appendChild(head);

      var body = document.createElement("p");
      body.className = "text-sm leading-relaxed text-ink/80 break-words";
      body.textContent = ev.content;
      li.appendChild(body);

      var idEl = document.createElement("div");
      idEl.className = "font-mono text-[10px] text-ink/50 break-all mt-1";
      var idCode = document.createElement("code");
      idCode.textContent = shortNpub(ev.pubkey);
      idCode.title = "Click to copy npub";
      idCode.style.cursor = "pointer";
      idCode.addEventListener("click", function () {
        try {
          navigator.clipboard.writeText(npub).then(function () {
            idCode.textContent = "copied!";
            setTimeout(function () { idCode.textContent = shortNpub(ev.pubkey); }, 2000);
          });
        } catch (e) {}
      });
      idEl.appendChild(idCode);
      li.appendChild(idEl);

      listEl.appendChild(li);
    });
  }

  function fetchProfiles(pubkeys) {
    return new Promise(function (resolve) {
      try { if (ws) ws.close(); } catch (e) {}
      ws = new WebSocket(RELAY);
      var found = {};
      var subId = "profiles-" + Math.random().toString(36).slice(2);
      var t = setTimeout(function () { resolve(found); try { ws.close(); } catch (e) {} }, 5000);
      ws.onopen = function () {
        ws.send(JSON.stringify(["REQ", subId, { kinds: [0], authors: pubkeys, limit: pubkeys.length }]));
      };
      ws.onmessage = function (m) {
        var d;
        try { d = JSON.parse(m.data); } catch (e) { return; }
        if (d[0] === "EVENT" && d[2] && d[2].kind === 0) {
          try {
            var meta = JSON.parse(d[2].content);
            found[d[2].pubkey] = {
              display_name: meta.display_name || meta.name || "",
              picture: meta.picture || "",
              nip05: meta.nip05 || ""
            };
          } catch (e) {}
        }
        if (d[0] === "EOSE") { clearTimeout(t); resolve(found); try { ws.close(); } catch (e) {} }
      };
      ws.onerror = function () { clearTimeout(t); resolve(found); };
    });
  }

  function fetchComments() {
    listEl.textContent = "";
    statusEl.textContent = "loading comments from relay\u2026";
    try { if (ws) ws.close(); } catch (e) {}
    ws = new WebSocket(RELAY);
    comments = [];
    var subId = "comments-" + Math.random().toString(36).slice(2);
    var t = setTimeout(function () { finishFetch(); }, 8000);
    function finishFetch() {
      clearTimeout(t);
      statusEl.textContent = "";
      // Render comments IMMEDIATELY (don't wait for profiles)
      renderComments();
      // Then enrich with profiles asynchronously
      var pubkeys = [];
      for (var i = 0; i < comments.length; i++) {
        if (pubkeys.indexOf(comments[i].pubkey) === -1) pubkeys.push(comments[i].pubkey);
      }
      if (pubkeys.length > 0) {
        fetchProfiles(pubkeys).then(function (found) {
          for (var k in found) profiles[k] = found[k];
          renderComments();
        });
      }
    }
    ws.onopen = function () {
      ws.send(JSON.stringify(["REQ", subId, { kinds: [1111], "#A": [COORDINATE], limit: 100 }]));
    };
    ws.onmessage = function (m) {
      var d;
      try { d = JSON.parse(m.data); } catch (e) { return; }
      if (d[0] === "EVENT" && d[2] && d[2].kind === 1111) comments.push(d[2]);
      if (d[0] === "EOSE") { clearTimeout(t); finishFetch(); }
      if (d[0] === "NOTICE") statusEl.textContent = d[1] || "";
    };
    ws.onerror = function () { clearTimeout(t); statusEl.textContent = "relay unreachable"; };
  }

  function postComment() {
    var text = textarea.value.trim();
    if (!text) return;
    statusEl.textContent = "signing with your Nostr extension\u2026";
    var event = { kind: 1111, tags: [["A", COORDINATE], ["K", "32267"]], content: text };
    window.nostr.signEvent(event).then(function (signed) {
      try { if (ws) ws.close(); } catch (e) {}
      ws = new WebSocket(RELAY);
      ws.onopen = function () { ws.send(JSON.stringify(["EVENT", signed])); };
      ws.onmessage = function (m) {
        var d;
        try { d = JSON.parse(m.data); } catch (e) { return; }
        if (d[0] === "OK") {
          if (d[2] === true) {
            statusEl.textContent = "";
            textarea.value = "";
            comments.push(signed);
            renderComments();
            fetchProfiles([signed.pubkey]).then(function (found) {
              for (var k in found) profiles[k] = found[k];
              renderComments();
            });
          } else {
            statusEl.textContent = "relay rejected: " + (d[3] || "unknown");
          }
          try { ws.close(); } catch (e) {}
        }
      };
    }).catch(function (e) {
      statusEl.textContent = "signing failed: " + (e.message || "rejected");
    });
  }

  function checkNostr() {
    if (window.nostr && window.nostr.signEvent) {
      textarea.hidden = false;
      postBtn.hidden = false;
      signin.hidden = true;
    } else {
      textarea.hidden = true;
      postBtn.hidden = true;
      signin.hidden = false;
    }
  }

  function init() {
    var root = document.getElementById("comments");
    if (!root) return;
    COORDINATE = root.getAttribute("data-coordinate") || "";
    RELAY = root.getAttribute("data-relay") || "wss://relay.mptfire.de";
    EXT_NAME = root.getAttribute("data-ext-name") || "";
    listEl = document.getElementById("comments-list");
    statusEl = document.getElementById("comments-status");
    textarea = document.getElementById("comment-text");
    signin = document.getElementById("comments-signin");
    postBtn = document.getElementById("comment-post");
    if (postBtn) postBtn.addEventListener("click", function () { postComment(); });
    checkNostr();
    fetchComments();
  }

  var COORDINATE, EXT_NAME;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
