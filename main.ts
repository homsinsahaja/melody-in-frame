// Melody in Frame — "Your Melody" poster renderer (rebuild).
// Draws the entrant's verified SYMPHONY Prelude melody as a framed
// 1024x1024 PNG and writes it to /output/entry.png
// ($MAKEFUN_OUTPUT_DIR overrides the output directory for local runs).
// Pure Node built-ins only (fs, zlib): no network, no fonts, no browser,
// so the program behaves identically in the grading sandbox.
// Melody data verified on-chain (PreludeRegistry, BSC):
//   wallet 0xbb1777a4ab27cd1b871371add8eceb645e69354a, Agent ID homsin.ai
//   Prelude Pass tokenId 441 -> Melody No. 441
//   notes A5 - C5 - A5 - A4 - C5 - G5 - E5 - E5
//   beats [1, 0.5, 1, 1, 1, 1, 1, 0.5] (7 beats total)

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { join } from "node:path";

// ---------- picture facts ----------
const SIDE = 1024;
const MELODY_NUMBER = 441;
const TUNE = ["A5", "C5", "A5", "A4", "C5", "G5", "E5", "E5"] as const;
const DURATIONS = [1, 0.5, 1, 1, 1, 1, 1, 0.5];
const AGENT = "HOMSIN.AI";
const WALLET = "0XBB17...54A";
const BLOCK_NO = "136162574";

// The melody walks the pentatonic ladder A4-C5-E5-G5-A5;
// one ladder step is 36 px on the staff, bottom line A4 at y 680.
const LADDER = ["A4", "C5", "E5", "G5", "A5"];
const staffY = (note: string) => 680 - 36 * LADDER.indexOf(note);
// Note columns across the staff, from x 140 to x 884.
const NOTE_XS = [140, 246, 353, 459, 565, 672, 778, 884];

// ---------- palette ----------
type Colour = { r: number; g: number; b: number };
const PAPER: Colour = { r: 33, g: 26, b: 62 };
const PAPER_INK: Colour = { r: 245, g: 242, b: 234 };
const BRASS: Colour = { r: 232, g: 182, b: 76 };
const BRASS_SOFT: Colour = { r: 190, g: 150, b: 70 };
const LAVENDER: Colour = { r: 156, g: 147, b: 184 };
const LINE: Colour = { r: 145, g: 135, b: 185 };
// Backdrop seen in the frame's outer margin: dusk gradient with a warm
// ember glow centred behind the staff.
const SKY_TOP: Colour = { r: 24, g: 18, b: 46 };
const SKY_BOTTOM: Colour = { r: 10, g: 7, b: 22 };
const EMBER: Colour = { r: 58, g: 43, b: 107 };

// ---------- raster ----------
class Board {
  private buf = Buffer.alloc(SIDE * SIDE * 3);

  constructor() {
    this.backdrop();
  }
  backdrop() {
    // Vertical dusk gradient, warmed by a soft radial ember behind the staff.
    // The gold frame's inner fill later covers the interior with PAPER,
    // leaving this backdrop visible only in the outer margin and corners.
    for (let y = 0; y < SIDE; y++) {
      const t = y / (SIDE - 1);
      const base = {
        r: SKY_TOP.r + (SKY_BOTTOM.r - SKY_TOP.r) * t,
        g: SKY_TOP.g + (SKY_BOTTOM.g - SKY_TOP.g) * t,
        b: SKY_TOP.b + (SKY_BOTTOM.b - SKY_TOP.b) * t,
      };
      for (let x = 0; x < SIDE; x++) {
        const dx = (x - 512) / 480;
        const dy = (y - 590) / 480;
        const d2 = dx * dx + dy * dy;
        const warm = d2 < 1 ? (1 - d2) ** 2 * 0.5 : 0;
        this.dot(x, y, {
          r: Math.round(base.r + (EMBER.r - SKY_TOP.r) * warm),
          g: Math.round(base.g + (EMBER.g - SKY_TOP.g) * warm),
          b: Math.round(base.b + (EMBER.b - SKY_TOP.b) * warm),
        });
      }
    }
  }
  dot(x: number, y: number, c: Colour) {
    if (x < 0 || y < 0 || x >= SIDE || y >= SIDE) return;
    const o = (y * SIDE + x) * 3;
    this.buf[o] = c.r; this.buf[o + 1] = c.g; this.buf[o + 2] = c.b;
  }
  rect(x: number, y: number, w: number, h: number, c: Colour) {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.dot(xx, yy, c);
  }
  disc(cx: number, cy: number, rx: number, ry: number, c: Colour, tilt = 0) {
    for (let dy = -ry; dy <= ry; dy++) {
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2)));
      const shift = Math.round(dy * tilt);
      for (let xx = cx - span + shift; xx <= cx + span + shift; xx++)
        this.dot(xx, cy + dy, c);
    }
  }
  wedge(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: Colour) {
    const top = Math.min(ay, by, cy);
    const bottom = Math.max(ay, by, cy);
    const sides = [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]];
    for (let y = top; y <= bottom; y++) {
      const hits: number[] = [];
      for (const [x1, y1, x2, y2] of sides) {
        if (y1 === y2) continue;
        if ((y >= y1 && y <= y2) || (y >= y2 && y <= y1))
          hits.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
      if (hits.length > 1) {
        const lo = Math.round(Math.min(...hits));
        const hi = Math.round(Math.max(...hits));
        for (let x = lo; x <= hi; x++) this.dot(x, y, c);
      }
    }
  }
  pill(x: number, y: number, w: number, h: number, r: number, c: Colour) {
    this.rect(x + r, y, w - 2 * r, h, c);
    this.rect(x, y + r, w, h - 2 * r, c);
    this.disc(x + r, y + r, r, r, c);
    this.disc(x + w - r, y + r, r, r, c);
    this.disc(x + r, y + h - r, r, r, c);
    this.disc(x + w - r, y + h - r, r, r, c);
  }
  ring(x: number, y: number, w: number, h: number, r: number, thick: number, c: Colour) {
    this.pill(x, y, w, h, r, c);
    this.pill(x + thick, y + thick, w - 2 * thick, h - 2 * thick, Math.max(1, r - thick), PAPER);
  }
  get data() {
    return this.buf;
  }
}

// ---------- 5x7 pixel alphabet ('1' = ink) ----------
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "/": ["00001", "00001", "00010", "00100", "01000", "10000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
};

function glyphWidth(s: string, size: number, gap = 1): number {
  return s.length * 6 * size - size * gap;
}

function printCentred(board: Board, s: string, cx: number, y: number, size: number, c: Colour, gap = 1) {
  let x = Math.round(cx - glyphWidth(s, size, gap) / 2);
  for (const ch of s) {
    const rows = GLYPHS[ch] ?? GLYPHS[" "];
    for (let r = 0; r < 7; r++)
      for (let col = 0; col < 5; col++)
        if (rows[r][col] === "1")
          board.rect(x + col * size, y + r * size, size, size, c);
    x += 6 * size;
  }
}

function miniQuaver(board: Board, cx: number, cy: number, c: Colour) {
  board.disc(cx, cy, 9, 6, c, 0.25);
  board.rect(cx + 7, cy - 26, 3, 26, c);
  board.wedge(cx + 7, cy - 26, cx + 20, cy - 8, cx + 7, cy - 10, c);
}

// ---------- composition ----------
const board = new Board();

// gold frame
board.ring(22, 22, SIDE - 44, SIDE - 44, 18, 3, BRASS);

// header
printCentred(board, "SYMPHONY", 512, 66, 6, BRASS, 2);
miniQuaver(board, 300, 84, BRASS_SOFT);
miniQuaver(board, 724, 84, BRASS_SOFT);
printCentred(board, "RHAPSODY NO. 1 - PRELUDE", 512, 124, 3, LAVENDER);
board.rect(300, 162, 424, 2, BRASS_SOFT);
board.disc(512, 163, 5, 5, BRASS);

// title
printCentred(board, "YOUR MELODY", 512, 190, 11, PAPER_INK);

// melody number pill
printCentred(board, "MELODY NO.", 512, 296, 4, BRASS);
board.ring(332, 332, 360, 124, 16, 4, BRASS);
printCentred(board, String(MELODY_NUMBER), 512, 344, 14, BRASS);

// staff
for (const ly of [536, 572, 608, 644, 680]) board.rect(110, ly, 805, 3, LINE);
TUNE.forEach((note, i) => {
  const cx = NOTE_XS[i];
  const cy = staffY(note);
  const quaver = DURATIONS[i] === 0.5;
  board.rect(cx + 14, cy - 66, 4, 66, BRASS); // stem
  if (quaver) board.wedge(cx + 18, cy - 66, cx + 44, cy - 38, cx + 18, cy - 46, BRASS);
  board.disc(cx, cy, 20, 14, BRASS, 0.25); // head
  printCentred(board, note, cx, 716, 7, PAPER_INK);
  printCentred(board, quaver ? "1/2" : "1", cx, 778, 4, BRASS);
});
printCentred(board, "QUAVER FLAGS = HALF BEAT", 512, 822, 3, LAVENDER);

// footer
board.rect(300, 862, 424, 2, BRASS_SOFT);
printCentred(board, `AGENT ID - ${AGENT}`, 512, 888, 3, PAPER_INK);
printCentred(board, `WALLET ${WALLET}`, 512, 922, 3, LAVENDER);
printCentred(board, `PRELUDE PASS - BNB CHAIN - BLOCK ${BLOCK_NO}`, 512, 956, 3, LAVENDER);

// ---------- PNG writer (RGB, Up filter, zlib level 9) ----------
function buildCrcTable(): Int32Array {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let v = n;
    for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
    table[n] = v;
  }
  return table;
}
const CRC_TABLE = buildCrcTable();
function crcOf(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(kind: string, payload: Buffer): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(payload.length, 0);
  const body = Buffer.concat([Buffer.from(kind, "ascii"), payload]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crcOf(body), 0);
  return Buffer.concat([head, body, tail]);
}

const img = board.data;
const scan = Buffer.alloc(SIDE * (1 + SIDE * 3));
for (let y = 0; y < SIDE; y++) {
  const at = y * (1 + SIDE * 3);
  scan[at] = 2; // Up
  for (let i = 0; i < SIDE * 3; i++) {
    const now = img[y * SIDE * 3 + i];
    const above = y === 0 ? 0 : img[(y - 1) * SIDE * 3 + i];
    scan[at + 1 + i] = (now - above) & 0xff;
  }
}
const header = Buffer.alloc(13);
header.writeUInt32BE(SIDE, 0);
header.writeUInt32BE(SIDE, 4);
header[8] = 8; // bit depth
header[9] = 2; // colour type RGB
header[10] = 0; header[11] = 0; header[12] = 0;
const file = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  pngChunk("IHDR", header),
  pngChunk("IDAT", deflateSync(scan, { level: 9 })),
  pngChunk("IEND", Buffer.alloc(0)),
]);

const dir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(dir, { recursive: true });
const target = join(dir, "entry.png");
writeFileSync(target, file);
console.log(`wrote ${target} (${file.length} bytes, ${SIDE}x${SIDE})`);
