// Publish NIP-82 application events (kind 32267) for every catalog listing to
// relay.mptfire.de, signed with the catalog key. These are the comment anchors
// (NIP-22: kind 1111 comments reference the 32267 coordinate via A/K tags).
// NSEC comes from the environment — never printed.
// Plain JS (.mts) — no TS annotations in entry scripts.

import { createHash } from "node:crypto";
import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32 } from "@scure/base";
import { readFileSync } from "node:fs";

const RELAY = process.env.RELAY_URL ?? "wss://relay.mptfire.de";
const nsec = (process.env.CATALOG_NSEC ?? readFileSync(process.env.CATALOG_NSEC_FILE ?? "/tmp/catalog-nsec", "utf8")).trim();
const dd = bech32.decode(nsec);
if (dd.prefix !== "nsec") throw new Error("not an nsec");
const sk = new Uint8Array(bech32.fromWords(dd.words));
const pk = Buffer.from(schnorr.getPublicKey(sk)).toString("hex");

const catalog = JSON.parse(readFileSync("catalog/catalog.json", "utf8"));

function signAndPublish(event) {
  return new Promise((resolve, reject) => {
    event.pubkey = pk;
    event.created_at = Math.floor(Date.now() / 1000);
    event.id = createHash("sha256").update(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content])).digest("hex");
    event.sig = Buffer.from(schnorr.sign(Buffer.from(event.id, "hex"), sk)).toString("hex");
    const ws = new WebSocket(RELAY);
    const t = setTimeout(() => { ws.close(); reject(new Error("relay timeout")); }, 15000);
    ws.onopen = () => ws.send(JSON.stringify(["EVENT", event]));
    ws.onmessage = (m) => {
      const res = JSON.parse(m.data);
      clearTimeout(t); ws.close();
      resolve(JSON.stringify(res));
    };
    ws.onerror = () => { clearTimeout(t); reject(new Error("ws error")); };
  });
}

for (const ext of catalog.extensions) {
  const ev = {
    kind: 32267,
    tags: [
      ["d", ext.id],
      ["name", ext.name],
      ["summary", ext.summary ?? ""],
      ["t", "browser-extension"],
    ],
    content: JSON.stringify({ id: ext.id, name: ext.name, version: ext.version, targets: ext.targets }),
  };
  const reply = await signAndPublish(ev);
  console.log(`${ext.id} -> ${reply.slice(0, 120)}`);
}
console.log("comment anchor prefix: 32267:" + pk + ":<ext-id>");
