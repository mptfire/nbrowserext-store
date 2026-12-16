// OG image generator (senior-dev §3.8). Draws the 1200x630 text-first OG card:
// paper base, lowercase-n mark, headline "Extensions without a gatekeeper.",
// and a SHA-256 fragment. Output: public/og/og-1200x630.png
//
// STATUS (2026-12-17): drawing code is spec-complete, but node-canvas is NOT
// installed (heavy native dependency). Run:
//     npm install --save-dev canvas
//     npm run og
// The script exits with instructions if canvas is unavailable.
import { mkdirSync } from "node:fs";

let createCanvas;
try {
  ({ createCanvas } = await import("canvas"));
} catch {
  console.error(
    "og.mjs: the 'canvas' package is not installed.\n" +
      "Run: npm install --save-dev canvas && npm run og\n" +
      "(Deferred from the scaffold: heavy native dependency — checklist item 9.)"
  );
  process.exit(1);
}

const W = 1200;
const H = 630;

const canvas = createCanvas(W, H);
const ctx = canvas.getContext("2d");

// Paper base
ctx.fillStyle = "#F7F5EF";
ctx.fillRect(0, 0, W, H);

// Ink headline
ctx.fillStyle = "#0B1020";
ctx.font = "600 64px Inter, sans-serif";
ctx.fillText("Extensions without a gatekeeper.", 80, 300);

// Subhead
ctx.font = "400 28px Inter, sans-serif";
ctx.fillStyle = "rgba(11, 16, 32, 0.72)";
ctx.fillText("A signed, reproducible catalog for Chromium and Firefox.", 80, 360);

// Open-frame n mark (top-left), stroke 1.75 at 24px grid scaled 4x
ctx.strokeStyle = "#0B1020";
ctx.lineWidth = 7; // 1.75 * 4
ctx.beginPath();
ctx.moveTo(280, 60);
ctx.lineTo(80, 60);
ctx.lineTo(80, 180);
ctx.lineTo(280, 180);
ctx.lineTo(280, 116); // deliberate gap: no gatekeeper
ctx.stroke();

// SHA-256 fragment (mono)
ctx.fillStyle = "rgba(11, 16, 32, 0.56)";
ctx.font = "400 24px 'JetBrains Mono', monospace";
ctx.fillText("sha256:9f86d081884c7d659a2fea...", 80, 540);

mkdirSync("public/og", { recursive: true });
const { writeFileSync } = await import("node:fs");
writeFileSync("public/og/og-1200x630.png", canvas.toBuffer("image/png"));
console.log("public/og/og-1200x630.png written");
