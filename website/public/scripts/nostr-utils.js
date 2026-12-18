// Nostr utilities — verified BIP-173 bech32 encoding, local identicons.
// Zero dependencies, zero third-party requests. Senior-dev code from 96d47d8 review.
const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function polymod(values) {
  var chk = 1;
  for (var i = 0; i < values.length; i++) {
    var top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ values[i];
    for (var j = 0; j < 5; j++) {
      if ((top >>> j) & 1) chk ^= BECH32_GEN[j];
    }
  }
  return chk;
}

function hrpExpand(hrp) {
  var out = [];
  for (var i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) >>> 5);
  out.push(0);
  for (var i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) & 31);
  return out;
}

function convertBits(data, fromBits, toBits, pad) {
  var acc = 0, bits = 0, ret = [];
  var maxv = (1 << toBits) - 1;
  for (var i = 0; i < data.length; i++) {
    acc = (acc << fromBits) | data[i];
    bits += fromBits;
    while (bits >= toBits) { bits -= toBits; ret.push((acc >>> bits) & maxv); }
  }
  if (pad && bits > 0) ret.push((acc << (toBits - bits)) & maxv);
  return ret;
}

function isValidHexPubkey(hex) {
  return typeof hex === "string" && /^[0-9a-f]{64}$/i.test(hex);
}

function hexToNpub(hex) {
  if (!isValidHexPubkey(hex)) return null;
  var bytes = [];
  for (var i = 0; i < 64; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  var data = convertBits(bytes, 8, 5, true);
  var hrp = "npub";
  var mod = polymod(hrpExpand(hrp).concat(data).concat([0, 0, 0, 0, 0, 0])) ^ 1;
  var checksum = [];
  for (var p = 0; p < 6; p++) checksum.push((mod >>> (5 * (5 - p))) & 31);
  return hrp + "1" + data.concat(checksum).map(function (d) { return BECH32_CHARSET[d]; }).join("");
}

function shortNpub(hex) {
  var npub = hexToNpub(hex);
  return npub ? npub.slice(0, 12) + "\u2026" + npub.slice(-6) : hex.slice(0, 8) + "\u2026" + hex.slice(-4);
}

/** Deterministic local identicon (data:image/svg+xml) — zero third-party requests. */
function identiconDataUri(hex) {
  var safe = isValidHexPubkey(hex) ? hex.toLowerCase() : "0".repeat(64);
  var hue = parseInt(safe.slice(0, 4), 16) % 360;
  var fg = "hsl(" + hue + ", 70%, 62%)";
  var cells = [];
  for (var y = 0; y < 5; y++) {
    for (var x = 0; x < 3; x++) {
      var bit = parseInt(safe[(y * 3 + x) % 64], 16) & 1;
      if (bit) {
        cells.push("<rect x='" + (x * 8 + 4) + "' y='" + (y * 8 + 4) + "' width='8' height='8' fill='" + fg + "'/>");
        if (x < 2) cells.push("<rect x='" + ((4 - x) * 8 + 4) + "' y='" + (y * 8 + 4) + "' width='8' height='8' fill='" + fg + "'/>");
      }
    }
  }
  var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'><rect width='48' height='48' fill='#0B1020'/>" + cells.join("") + "</svg>";
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}
