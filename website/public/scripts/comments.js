// /store/[id] comments — Nostr kind 1111 comments (NIP-22) anchored to the
// extension's 32267 coordinate. Read via WebSocket from the relay; post via
// NIP-07 (window.nostr). Plain JS, no deps, CSP-safe (wss connect-src).
//
// Data attributes on #comments: data-coordinate, data-relay, data-ext-name.
(function () {
  var RELAY, COORDINATE, EXT_NAME, subId, ws, listEl, statusEl, form, textarea, signin, postBtn, replyTo;

  function shortNpub(hex) {
    // bech32-encode the 32-byte pubkey into npub, then truncate
    var charset = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
    var words = [];
    // 32 bytes → 52 words of 5 bits
    var i, v = 0, bits = 0;
    for (i = 0; i < 32; i++) {
      v = (v << 8) | hex.charCodeAt(i);
      bits += 8;
      while (bits >= 5) { words.push((v >> (bits - 5)) & 31); bits -= 5; }
    }
    function hrpExpand(hrp, p) {
      var out = [], j;
      for (j = 0; j < hrp.length; j++) out.push(hrp.charCodeAt(j) >> 5);
      out.push(0);
      for (j = 0; j < p.length; j++) out.push(p[j]);
      return out;
    }
    function polymod(vals) {
      var GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
      var chk = 1, j;
      for (j = 0; j < vals.length; j++) {
        var b = chk >> 25;
        chk = ((chk & 0x1ffffff) << 5) ^ vals[j];
        for (var k = 0; k < 5; k++) if ((b >> k) & 1) chk ^= GEN[k];
      }
      return chk;
    }
    var hrp = "npub";
    var values = words.concat(hrpExpand(hrp, words));
    var mod = polymod(values) ^ 1;
    var check = [];
    for (i = 0; i < 6; i++) check.push((mod >> (5 * (5 - i))) & 31);
    var full = words.concat(check);
    var out = hrp + "1";
    for (i = 0; i < full.length; i++) out += charset[full[i]];
    return out.slice(0, 12) + "…" + out.slice(-4);
  }

  var hex = ""; // set in init from data-coordinate

  function timeAgo(ts) {
    var d = Math.floor(Date.now() / 1000) - ts;
    if (d < 60) return d + "s ago";
    if (d < 3600) return Math.floor(d / 60) + "m ago";
    if (d < 86400) return Math.floor(d / 3600) + "h ago";
    return Math.floor(d / 86400) + "d ago";
  }

  function renderComments(events) {
    listEl.textContent = "";
    if (!events.length) {
      listEl.textContent = "";
      var none = document.createElement("p");
      none.className = "font-mono text-xs text-ink/60";
      none.textContent = "No comments yet.";
      listEl.appendChild(none);
      return;
    }
    events.sort(function (a, b) { return a.created_at - b.created_at; });
    events.forEach(function (ev) {
      var li = document.createElement("li");
      li.className = "bg-surface border border-ink/15 p-4 space-y-1";
      var head = document.createElement("div");
      head.className = "flex items-center justify-between gap-2 font-mono text-xs";
      var npubEl = document.createElement("span");
      npubEl.textContent = shortNpub(ev.pubkey);
      npubEl.className = "text-ink/70";
      head.appendChild(npubEl);
      var time = document.createElement("span");
      time.textContent = timeAgo(ev.created_at);
      time.className = "text-ink/50";
      head.appendChild(time);
      li.appendChild(head);
      var body = document.createElement("p");
      body.className = "text-sm leading-relaxed text-ink/80 break-words";
      body.textContent = ev.content;
      li.appendChild(body);
      listEl.appendChild(li);
    });
  }

  function fetchComments() {
    listEl.textContent = "";
    statusEl.textContent = "loading comments from relay…";
    try { if (ws) ws.close(); } catch (e) {}
    ws = new WebSocket(RELAY);
    var events = [];
    subId = "comments-" + Math.random().toString(36).slice(2);
    var gotEOSE = false;
    var t = setTimeout(function () { if (!gotEOSE) finish(); }, 8000);
    function finish() {
      clearTimeout(t);
      renderComments(events);
      try { ws.send(JSON.stringify(["CLOSE", subId])); } catch (e) {}
      try { ws.close(); } catch (e) {}
    }
    ws.onopen = function () {
      ws.send(JSON.stringify(["REQ", subId, { kinds: [1111], "#A": [COORDINATE], limit: 100 }]));
    };
    ws.onmessage = function (m) {
      var d;
      try { d = JSON.parse(m.data); } catch (e) { return; }
      if (d[0] === "EVENT" && d[2] && d[2].kind === 1111) events.push(d[2]);
      if (d[0] === "EOSE") { gotEOSE = true; finish(); }
      if (d[0] === "NOTICE") statusEl.textContent = d[1] || "";
    };
    ws.onerror = function () { clearTimeout(t); statusEl.textContent = "relay unreachable"; };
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

  function postComment() {
    var text = textarea.value.trim();
    if (!text) return;
    statusEl.textContent = "signing with your Nostr extension…";
    var event = {
      kind: 1111,
      tags: [
        ["A", COORDINATE],
        ["K", "32267"],
        ["v", EXT_NAME || ""],
      ],
      content: text,
    };
    window.nostr.signEvent(event).then(function (signed) {
      try { if (ws) ws.close(); } catch (e) {}
      ws = new WebSocket(RELAY);
      ws.onopen = function () {
        ws.send(JSON.stringify(["EVENT", signed]));
      };
      ws.onmessage = function (m) {
        var d;
        try { d = JSON.parse(m.data); } catch (e) { return; }
        if (d[0] === "OK") {
          if (d[2] === true) {
            statusEl.textContent = "";
            textarea.value = "";
            fetchComments();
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

  function init() {
    var root = document.getElementById("comments");
    if (!root) return;
    COORDINATE = root.getAttribute("data-coordinate") || "";
    RELAY = root.getAttribute("data-relay") || "wss://relay.mptfire.de";
    EXT_NAME = root.getAttribute("data-ext-name") || "";
    listEl = document.getElementById("comments-list");
    statusEl = document.getElementById("comments-status");
    form = document.getElementById("comment-form");
    textarea = document.getElementById("comment-text");
    signin = document.getElementById("comments-signin");
    postBtn = document.getElementById("comment-post");

    if (postBtn) postBtn.addEventListener("click", function () { postComment(); });

    checkNostr();
    fetchComments();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
