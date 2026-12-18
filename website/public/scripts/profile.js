// /profile?pk=<hex> — Nostr profile + comments by author.
// Strict pk validation, zero innerHTML (textContent only), NIP-05 shown as unverified.
// Zapstore-style: published extensions from the catalog shown above comments.
(function () {
  var RELAY = "wss://relay.mptfire.de";
  var pk = new URLSearchParams(window.location.search).get("pk");
  if (!pk || !/^[0-9a-f]{64}$/i.test(pk)) {
    showError("No valid pubkey provided. URL format: /profile/?pk=<64-char hex pubkey>");
    return;
  }

  function $(id) { return document.getElementById(id); }
  function showError(msg) {
    $("profile-loading").hidden = true;
    $("profile-content").hidden = true;
    var err = $("profile-error"); err.hidden = false; err.textContent = msg;
  }

  var npub = (function (hex) {
    var charset = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
    var bytes = [];
    for (var i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
    var words = [];
    var v = 0, bits = 0;
    for (var i = 0; i < bytes.length; i++) {
      v = (v << 8) | bytes[i]; bits += 8;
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
    for (var i = 0; i < 6; i++) check.push((mod >> (5 * (5 - i))) & 31);
    var full = words.concat(check);
    var out = hrp + "1";
    for (var i = 0; i < full.length; i++) out += charset[full[i]];
    return out;
  })(pk);

  var profiles = {};
  function avatarColor(hex) {
    var h = 0;
    for (var i = 0; i < 8; i++) h = (h * 31 + parseInt(hex[i], 16)) | 0;
    return "hsl(" + (Math.abs(h) % 360) + ", 55%, 25%)";
  }

  function renderProfile(profileEvent) {
    $("profile-loading").hidden = true;
    $("profile-content").hidden = false;
    var meta = {};
    try { meta = JSON.parse(profileEvent.content); } catch (e) {}
    var name = meta.display_name || meta.name || shorten(pk);
    var nip05 = meta.nip05 || "";
    var about = meta.about || "";
    var picture = meta.picture || "";

    var avatar = $("profile-avatar");
    avatar.style.background = avatarColor(pk);
    avatar.textContent = (name.charAt(0) || "?").toUpperCase();
    // Senior ruling: do NOT fetch external kind 0 picture URLs (CSP img-src self,
    // prevents IP leak to third-party image hosts). Show local identicon fallback.
    $("profile-name").textContent = name;
    // NIP-05 shown as plain unverified text — no checkmark (senior ruling)
    if (nip05) { $("profile-nip05").textContent = nip05 + " (unverified)"; }
    $("profile-npub").textContent = npub;
    if (about) $("profile-about").textContent = about;
    $("profile-njump").href = "https://njump.me/" + npub;
  }

  function shorten(hex) { return hex.slice(0, 8) + "\u2026" + hex.slice(-4); }
  function renderComments(events) {
    var list = $("profile-comments-list"); list.textContent = "";
    if (!events.length) {
      var p = document.createElement("p"); p.className = "font-mono text-xs text-ink/50";
      p.textContent = "No comments by this user."; list.appendChild(p); return;
    }
    events.sort(function (a, b) { return b.created_at - a.created_at; });
    events.forEach(function (ev) {
      var li = document.createElement("li");
      li.className = "bg-surface border border-ink/15 p-3 text-sm";
      var extId = "";
      for (var j = 0; j < ev.tags.length; j++) {
        if (ev.tags[j][0] === "A") { extId = (ev.tags[j][1].split(":"))[2] || ""; break; }
      }
      var link = document.createElement("a");
      link.href = "/store/" + extId + "/";
      link.className = "font-mono text-[10px] text-ink/50 hover:underline";
      link.textContent = extId;
      li.appendChild(link);
      var body = document.createElement("p");
      body.className = "text-ink/80 break-words mt-1";
      body.textContent = ev.content;
      li.appendChild(body);
      list.appendChild(li);
    });
  }

  // fetch kind 0 + kind 1111 in one relay session
  var profileEvent = null, commentEvents = [];
  var ws = new WebSocket(RELAY);
  var subId = "profile-" + Math.random().toString(36).slice(2);
  var t = setTimeout(function () { done(); }, 8000);
  ws.onopen = function () {
    ws.send(JSON.stringify(["REQ", subId,
      { kinds: [0], authors: [pk], limit: 1 },
      { kinds: [1111], authors: [pk], limit: 50 }
    ]));
  };
  ws.onmessage = function (m) {
    var d;
    try { d = JSON.parse(m.data); } catch (e) { return; }
    if (d[0] === "EVENT" && d[2]) {
      if (d[2].kind === 0 && !profileEvent) { profileEvent = d[2]; renderProfile(d[2]); }
      if (d[2].kind === 1111) commentEvents.push(d[2]);
    }
    if (d[0] === "EOSE") { clearTimeout(t); done(); }
  };
  ws.onerror = function () { clearTimeout(t); done(); };
  function done() {
    renderComments(commentEvents);
    try { ws.close(); } catch (e) {}
  }

  // show published extensions from /catalog.json where publisher matches this pk
  fetch("/catalog.json").then(function (r) { return r.json(); }).then(function (catalog) {
    var matches = (catalog.extensions || []).filter(function (e) {
      return e.publisher && e.publisher.nostr_pubkey === npub;
    });
    if (matches.length > 0) {
      var section = document.createElement("div");
      section.className = "space-y-3";
      var h = document.createElement("h2");
      h.className = "text-lg font-semibold tracking-tight text-ink";
      h.textContent = "Published extensions";
      section.appendChild(h);
      matches.forEach(function (e) {
        var link = document.createElement("a");
        link.href = "/store/" + e.id + "/";
        link.className = "block bg-surface border border-ink/15 p-3 text-sm font-semibold text-ink hover:border-ink/40";
        link.textContent = e.name + " v" + e.version;
        section.appendChild(link);
      });
      $("profile-comments").parentNode.insertBefore(section, $("profile-comments"));
    }
  }).catch(function () {});
})();
