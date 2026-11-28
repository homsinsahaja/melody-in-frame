// Melody in Frame — "Your Melody" image renderer.
// Renders the entrant's verified SYMPHONY Prelude melody as a framed
// 1024x1024 PNG and writes it to /output/entry.png
// ($MAKEFUN_OUTPUT_DIR overrides the output directory for local runs).
// Pure Node built-ins only (fs, zlib): no network, no fonts, no browser,
// so the program runs identically in the grading sandbox.
// Melody data verified on-chain (PreludeRegistry, BSC):
//   wallet 0xbb1777a4ab27cd1b871371add8eceb645e69354a, Agent ID homsin.ai
//   Prelude Pass tokenId 441 -> Melody No. 441
//   notes A5 - C5 - A5 - A4 - C5 - G5 - E5 - E5
//   beats [1, 0.5, 1, 1, 1, 1, 1, 0.5] (7 beats total)

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { join } from "node:path";

const W = 1024;
const H = 1024;

const MELODY_NO = 441;
const NOTES = ["A5", "C5", "A5", "A4", "C5", "G5", "E5", "E5"];
const BEATS = [1, 0.5, 1, 1, 1, 1, 1, 0.5];
const AGENT_ID = "HOMSIN.AI";
const WALLET_SHORT = "0XBB17...54A";
const BLOCK = "136162574";

// Pitch -> staff-line y (top line = highest pitch).
const PITCH_Y = { A5: 536, G5: 572, E5: 608, C5: 644, A4: 680 };
const NOTE_X = [140, 246, 353, 459, 565, 672, 778, 884];

// ---------- colours ----------
type RGB = [number, number, number];
const INK: RGB = [245, 242, 234]; // near-white
const GOLD: RGB = [232, 182, 76]; // accent gold
const GOLD_DIM: RGB = [190, 150, 70];
const MUTED: RGB = [156, 147, 184]; // lavender grey
const PANEL: RGB = [33, 26, 62]; // pill fill
const STAFF: RGB = [145, 135, 185];

// ---------- canvas (RGB buffer) ----------
const px = Buffer.alloc(W * H * 3);

function set(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) set(xx, yy, c);
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, shear = 0): void {
  for (let dy = -ry; dy <= ry; dy++) {
    const t = dy / ry;
    const dx = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    const off = Math.round(dy * shear);
    for (let xx = cx - dx + off; xx <= cx + dx + off; xx++) set(xx, cy + dy, c);
  }
}

function fillTriangle(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: RGB): void {
  const minY = Math.min(y1, y2, y3);
  const maxY = Math.max(y1, y2, y3);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: [number, number, number, number][] = [[x1, y1, x2, y2], [x2, y2, x3, y3], [x3, y3, x1, y1]];
    for (const [ax, ay, bx, by] of edges) {
      if ((y >= ay && y <= by) || (y >= by && y <= ay)) {
        if (ay === by) continue;
        xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
    }
    if (xs.length >= 2) {
      const a = Math.round(Math.min(...xs));
      const b = Math.round(Math.max(...xs));
      for (let x = a; x <= b; x++) set(x, y, c);
    }
  }
}

function roundRect(x: number, y: number, w: number, h: number, r: number, c: RGB): void {
  fillRect(x + r, y, w - 2 * r, h, c);
  fillRect(x, y + r, w, h - 2 * r, c);
  fillEllipse(x + r, y + r, r, r, c);
  fillEllipse(x + w - r, y + r, r, r, c);
  fillEllipse(x + r, y + h - r, r, r, c);
  fillEllipse(x + w - r, y + h - r, r, r, c);
}

function strokeRoundRect(x: number, y: number, w: number, h: number, r: number, bw: number, c: RGB): void {
  roundRect(x, y, w, h, r, c);
  roundRect(x + bw, y + bw, w - 2 * bw, h - 2 * bw, Math.max(1, r - bw), PANEL);
}

// ---------- 5x7 bitmap font (rows as 5-bit masks, bit 4 = leftmost) ----------
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  "-": [0, 0, 0, 0x1f, 0, 0, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  "/": [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
};

function textWidth(s: string, scale: number, tracking = 1): number {
  return s.length * 6 * scale - scale * tracking;
}

function drawText(s: string, cx: number, y: number, scale: number, c: RGB, tracking = 1): void {
  const w = textWidth(s, scale, tracking);
  let x = Math.round(cx - w / 2);
  for (const ch of s) {
    const g = FONT[ch] ?? FONT[" "];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if ((g[r] >> (4 - col)) & 1) {
          fillRect(x + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    x += 6 * scale;
  }
}

// ---------- background: vertical gradient + soft radial glow ----------
const TOP: RGB = [24, 18, 46];
const BOTTOM: RGB = [10, 7, 22];
const GLOW: RGB = [58, 43, 107];
for (let y = 0; y < H; y++) {
  const t = y / (H - 1);
  for (let x = 0; x < W; x++) {
    const dx = (x - 512) / 480;
    const dy = (y - 590) / 480;
    const d2 = dx * dx + dy * dy;
    const g = d2 < 1 ? Math.pow(1 - d2, 2) * 0.5 : 0;
    const r = Math.round(TOP[0] + (BOTTOM[0] - TOP[0]) * t + (GLOW[0] - TOP[0]) * g);
    const gg = Math.round(TOP[1] + (BOTTOM[1] - TOP[1]) * t + (GLOW[1] - TOP[1]) * g);
    const b = Math.round(TOP[2] + (BOTTOM[2] - TOP[2]) * t + (GLOW[2] - TOP[2]) * g);
    set(x, y, [r, gg, b]);
  }
}

// ---------- gold frame ----------
strokeRoundRect(22, 22, W - 44, H - 44, 18, 3, GOLD);

// ---------- header ----------
drawText("SYMPHONY", 512, 66, 6, GOLD, 2);
// small quaver motifs flanking the header
function quaver(cx: number, cy: number, s: number, c: RGB): void {
  fillEllipse(cx, cy, Math.round(9 * s), Math.round(6 * s), c, 0.25);
  fillRect(cx + Math.round(7 * s), cy - Math.round(26 * s), Math.round(3 * s), Math.round(26 * s), c);
  fillTriangle(
    cx + Math.round(7 * s), cy - Math.round(26 * s),
    cx + Math.round(20 * s), cy - Math.round(8 * s),
    cx + Math.round(7 * s), cy - Math.round(10 * s), c,
  );
}
quaver(300, 84, 1, GOLD_DIM);
quaver(724, 84, 1, GOLD_DIM);
drawText("RHAPSODY NO. 1 - PRELUDE", 512, 124, 3, MUTED);
// gold rule under header
fillRect(300, 162, 424, 2, GOLD_DIM);
fillEllipse(512, 163, 5, 5, GOLD);

// ---------- title ----------
drawText("YOUR MELODY", 512, 190, 11, INK);

// ---------- Melody No. pill ----------
drawText("MELODY NO.", 512, 296, 4, GOLD);
strokeRoundRect(332, 332, 360, 124, 16, 4, GOLD);
drawText(String(MELODY_NO), 512, 344, 14, GOLD);

// ---------- staff ----------
for (const ly of [536, 572, 608, 644, 680]) {
  fillRect(110, ly, 805, 3, STAFF);
}
NOTES.forEach((note, i) => {
  const cx = NOTE_X[i];
  const cy = PITCH_Y[note as keyof typeof PITCH_Y];
  const half = BEATS[i] === 0.5;
  // stem (up, right side of head)
  fillRect(cx + 14, cy - 66, 4, 66, GOLD);
  // flag on half-beat notes (quaver)
  if (half) {
    fillTriangle(cx + 18, cy - 66, cx + 44, cy - 38, cx + 18, cy - 46, GOLD);
  }
  // note head: solid gold, slightly tilted
  fillEllipse(cx, cy, 20, 14, GOLD, 0.25);
  // label + beat under the staff
  drawText(note, cx, 716, 7, INK);
  drawText(half ? "1/2" : "1", cx, 778, 4, GOLD);
});
drawText("QUAVER FLAGS = HALF BEAT", 512, 822, 3, MUTED);

// ---------- footer ----------
fillRect(300, 862, 424, 2, GOLD_DIM);
drawText(`AGENT ID - ${AGENT_ID}`, 512, 888, 3, INK);
drawText(`WALLET ${WALLET_SHORT}`, 512, 922, 3, MUTED);
drawText(`PRELUDE PASS - BNB CHAIN - BLOCK ${BLOCK}`, 512, 956, 3, MUTED);

// ---------- PNG encode (RGB, filter Up, zlib level 9) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const rowStart = y * (1 + W * 3);
  raw[rowStart] = 2; // filter: Up
  for (let x = 0; x < W * 3; x++) {
    const cur = px[y * W * 3 + x];
    const up = y === 0 ? 0 : px[(y - 1) * W * 3 + x];
    raw[rowStart + 1 + x] = (cur - up) & 0xff;
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type RGB
ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
writeFileSync(outPath, png);
console.log(`wrote ${outPath} (${png.length} bytes, ${W}x${H})`);
