// Query relay for kind 1111 comments on the scrapper-wallet coordinate
import { readFileSync } from "node:fs";
import { bech32 } from "@scure/base";

const RELAY = "wss://relay.mptfire.de";
const npub = "npub1nextjenlx9wvzef8jlvdfjlxhqxj8dt3fcwfs4v484mvhuzz2qas2xpfky";
const decoded = bech32.decode(npub as `${string}1${string}`);
const hexPub = Array.from(bech32.fromWords(decoded.words)).map(b => b.toString(16).padStart(2, "0")).join("");
const coord = `32267:${hexPub}:dev.nbrowserext.scrapper-wallet`;
console.log("querying coordinate:", coord);

const ws = new WebSocket(RELAY);
const events: any[] = [];
const t = setTimeout(() => {
  console.log("EOSE timeout — collected", events.length, "events");
  for (const e of events) console.log("  kind:", e.kind, "pubkey:", e.pubkey.slice(0,16), "content:", e.content?.slice(0, 60));
  ws.close(); process.exit(0);
}, 8000);
ws.onopen = () => ws.send(JSON.stringify(["REQ", "chk", { kinds: [1111], "#A": [coord], limit: 50 }]));
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d[0] === "EVENT") events.push(d[2]);
  if (d[0] === "EOSE") { clearTimeout(t); console.log("EOSE —", events.length, "comments found"); for (const e of events) console.log("  pubkey:", e.pubkey.slice(0,16), "content:", e.content?.slice(0, 60)); ws.close(); process.exit(0); }
  if (d[0] === "NOTICE") console.log("NOTICE:", d[1]);
  if (d[0] === "CLOSED") { console.log("CLOSED:", d[1]); clearTimeout(t); ws.close(); process.exit(0); }
};
