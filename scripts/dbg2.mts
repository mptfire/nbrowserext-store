import { readFileSync, writeFileSync } from "node:fs";
import { unzipSync } from "fflate";
import { packCrx3, sha256Hex } from "../src/crx3.ts";

const zip = new Uint8Array(readFileSync("pilot/scrapper-wallet-0.2.0-beta.1-chromium.zip"));
const entries: Record<string, Uint8Array> = {};
for (const [name, data] of Object.entries(unzipSync(zip))) entries[name] = data;
const pkcs8 = Buffer.from(process.env.KEY_B64!.trim(), "base64");
console.log("pkcs8 bytes:", pkcs8.length, "starts 30 82:", pkcs8[0] === 0x30 && pkcs8[1] === 0x82);

const crx = packCrx3(entries, pkcs8, { version: "0.2.0.2", updateUrl: "https://staging.nbrowserextstore.mptfire.de/updates/scrapper-wallet.xml" });
console.log("crx len:", crx.length, "head hex:", Buffer.from(crx.subarray(0, 12)).toString("hex"), "ascii:", Buffer.from(crx.subarray(0, 4)).toString("ascii"));
writeFileSync("/tmp/dbg2.crx", crx);
