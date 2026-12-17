// Diagnostic: publish a kind 1111 NIP-22 comment to relay.mptfire.de.
// Root scope: uppercase A (address coordinate) + K (root kind). No lowercase
// e/k (those are for direct-parent replies, and e requires 64-hex).
import { createHash } from "node:crypto";
import { schnorr } from "@noble/curves/secp256k1.js";

const seckeyHex = process.env.PROBE_KEY!.trim();
const sk = new Uint8Array(seckeyHex.match(/../g)!.map((h) => parseInt(h, 16)));
const pk = Buffer.from(schnorr.getPublicKey(sk)).toString("hex");
const now = Math.floor(Date.now() / 1000);
const ev = {
  pubkey: pk, created_at: now, kind: 1111,
  tags: [["A", "32267:testroot:relelay"], ["K", "32267"]],
  content: "relay write-policy test comment (safe to delete)",
};
ev.id = createHash("sha256").update(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content])).digest("hex");
ev.sig = Buffer.from(schnorr.sign(Buffer.from(ev.id, "hex"), sk)).toString("hex");

const ws = new WebSocket("wss://relay.mptfire.de");
const t = setTimeout(() => { console.log("TIMEOUT"); process.exit(1); }, 15000);
ws.onopen = () => ws.send(JSON.stringify(["EVENT", ev]));
ws.onmessage = (m) => { const d = JSON.parse(m.data); console.log("reply:", JSON.stringify(d).slice(0, 300)); clearTimeout(t); ws.close(); process.exit(0); };
ws.onerror = () => { console.log("WS ERROR"); clearTimeout(t); process.exit(1); };
