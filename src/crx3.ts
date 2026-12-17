// CRX3 parse / verify / pack (shared by pack-crx.mjs, inspect-crx.mjs and the
// audit pipeline Stage 3 — signing identity check).
//
// CRX3 layout: "Cr24" + u32le(3) + u32le(header_len) + CrxFileHeader + zip
// Signed content: "CRX3 SignedData\0" + u32le(len(signed_header_data)) +
//                 signed_header_data + zip
// crx_id (16 bytes) = sha256(SPKI DER)[:16]; extension id = hex→a-p map.
import { createHash, createPrivateKey, createPublicKey, sign as cryptoSign, verify as cryptoVerify } from "node:crypto";
import { strToU8, strFromU8, zipSync, unzipSync } from "fflate";

const MTIME_MS = 1767225600 * 1000; // 2026-01-01T00:00:00Z (deterministic)

function varint(n: number): Buffer {
  const out: number[] = [];
  let v = Number(n);
  while (v > 127) {
    out.push((v & 127) | 128);
    v = Math.floor(v / 128);
  }
  out.push(v);
  return Buffer.from(out);
}

function fieldBytes(no: number, buf: Buffer): Buffer {
  return Buffer.concat([varint((no << 3) | 2), varint(buf.length), buf]);
}

export function crxIdToExtId(crxId: Uint8Array): string {
  return [...Buffer.from(crxId).toString("hex")]
    .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
    .join("");
}

export interface ParsedCrx3 {
  crxId: Buffer;
  spkiDer: Buffer;
  signatureValid: boolean;
  zip: Uint8Array;
  manifest: any;
}

/** Parse + verify a CRX3: RSA signature over signed content, id derivation, manifest. */
export function parseCrx3(crx: Uint8Array): ParsedCrx3 {
  // Normalize: a plain Uint8Array's toString("ascii") joins bytes with commas —
  // always operate on a Buffer (found via the 2026-12-17 "bad magic" bug).
  const buf = Buffer.from(crx);
  if (buf.subarray(0, 4).toString("ascii") !== "Cr24") throw new Error("not a CRX3 (bad magic)");
  const ver = buf.readUInt32LE(4);
  if (ver !== 3) throw new Error(`unsupported CRX version ${ver}`);
  const hlen = buf.readUInt32LE(8);
  const header = buf.subarray(12, 12 + hlen);
  const zip = buf.subarray(12 + hlen);

  const readFields = (buf: Uint8Array): [number, Buffer][] => {
    const out: [number, Buffer][] = [];
    let i = 0;
    const varint = () => {
      let r = 0, s = 0, b: number;
      do {
        b = buf[i++];
        r += (b & 127) * 2 ** s;
        s += 7;
      } while (b & 128);
      return r;
    };
    while (i < buf.length) {
      const t = varint();
      const f = t >> 3;
      const w = t & 7;
      if (w !== 2) throw new Error(`unexpected wire type ${w} for field ${f}`);
      const l = varint();
      out.push([f, Buffer.from(buf.subarray(i, i + l))]);
      i += l;
    }
    return out;
  };

  const hfields = readFields(header);
  const proof = hfields.find(([f]) => f === 2)?.[1];
  const signedHeaderData = hfields.find(([f]) => f === 10000)?.[1];
  const crxId = hfields.find(([f]) => f === 10001)?.[1];
  if (!proof || !signedHeaderData || !crxId) throw new Error("CRX3 header missing required fields");

  const pfields = readFields(proof);
  const spki = pfields.find(([f]) => f === 1)?.[1];
  const sig = pfields.find(([f]) => f === 2)?.[1];
  if (!spki || !sig) throw new Error("CRX3 proof missing spki/signature");

  const pub = createPublicKey({ key: Buffer.from(spki), format: "der", type: "spki" });
  const len = Buffer.alloc(4);
  len.writeUInt32LE(signedHeaderData.length);
  const signedContent = Buffer.concat([
    Buffer.from("CRX3 SignedData\0", "utf8"),
    len,
    Buffer.from(signedHeaderData),
    Buffer.from(zip),
  ]);
  const signatureValid = cryptoVerify("sha256", Buffer.from(signedContent), pub, Buffer.from(sig));

  const manifest = JSON.parse(strFromU8(unzipSync(zip)["manifest.json"]));
  return { crxId: Buffer.from(crxId), spkiDer: Buffer.from(spki), signatureValid, zip, manifest };
}

/** Deterministic CRX3 pack: manifest injection (key/update_url/version), sorted zip, fixed mtimes. */
export function packCrx3(
  entries: Record<string, Uint8Array>,
  pkcs8Der: Buffer,
  opts: { version?: string; updateUrl?: string } = {}
): Buffer {
  const privKey = createPrivateKey({ key: Buffer.from(pkcs8Der), format: "der", type: "pkcs8" });
  const spkiDer = createPublicKey(privKey).export({ type: "spki", format: "der" }) as Buffer;
  const crxId = createHash("sha256").update(spkiDer).digest().subarray(0, 16);

  const manifest = JSON.parse(strFromU8(entries["manifest.json"]));
  if (opts.version) manifest.version = String(opts.version);
  manifest.key = Buffer.from(spkiDer).toString("base64");
  if (opts.updateUrl) manifest.update_url = String(opts.updateUrl);
  entries = { ...entries, "manifest.json": strToU8(JSON.stringify(manifest, null, 2)) };

  const packed: Record<string, [Uint8Array, { mtime: number }]> = {};
  for (const name of Object.keys(entries).sort()) {
    packed[name] = [entries[name], { mtime: MTIME_MS }];
  }
  const zipBytes = Buffer.from(zipSync(packed, { level: 6 }));

  const signedData = fieldBytes(1, Buffer.from(crxId));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(signedData.length);
  const signedContent = Buffer.concat([
    Buffer.from("CRX3 SignedData\0", "utf8"),
    len,
    signedData,
    zipBytes,
  ]);
  const sig = cryptoSign("sha256", signedContent, privKey);
  const proof = Buffer.concat([fieldBytes(1, Buffer.from(spkiDer)), fieldBytes(2, sig)]);
  const header = Buffer.concat([
    fieldBytes(2, proof),
    fieldBytes(10000, signedData),
    fieldBytes(10001, Buffer.from(crxId)),
  ]);
  const head = Buffer.alloc(12);
  head.write("Cr24", 0, "ascii");
  head.writeUInt32LE(3, 4);
  head.writeUInt32LE(header.length, 8);
  return Buffer.concat([head, header, zipBytes]);
}

export function sha256Hex(data: Uint8Array | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}
