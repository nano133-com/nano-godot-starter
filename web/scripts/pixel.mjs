// The median colour of a box in a picture: the number that the light of a game is measured by (the top AGENTS.md,
// "The light in a game of your own").
//
//   npm run pixel -- <picture.png> <x> <y>          # a box of 10 x 10 pixels, its top left corner at x, y
//   npm run pixel -- <picture.png> <x> <y> <size>   # a box of size x size
//
// It prints one line, with each channel's median on its own, in hex:
//
//   PIXEL x=1000 y=500 size=10 median=539d53
//
// x and y are the picture's own pixels, from its top left corner: in a browser's picture taken at devicePixelRatio 1,
// the page's pixels. A median of a box, not one pixel: one pixel can be the edge of a shadow or of a leaf.
//
// It reads the PNG files that a browser's screenshot is (Chrome, Playwright): 8 bits a channel, RGB or RGBA, not
// interlaced. Any other picture gets one line that says why, and exit code 1. It uses Node's own zlib: nothing to
// install, and it works on a computer with no image tool.

import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

const refuse = (why) => {
  console.error(`PIXEL refused: ${why}`);
  process.exit(1);
};

const [file, xText, yText, sizeText = "10"] = process.argv.slice(2);
if (!file || xText === undefined || yText === undefined) refuse("usage: npm run pixel -- <picture.png> <x> <y> [size, 10 when not given]");
const whole = (text) => (/^\d{1,6}$/.test(text) ? Number(text) : NaN);
const [x0, y0, size] = [whole(xText), whole(yText), whole(sizeText)];
if (Number.isNaN(x0) || Number.isNaN(y0)) refuse(`x and y are whole numbers of pixels, 0 or more: "${xText}" and "${yText}"`);
if (Number.isNaN(size) || size < 1) refuse(`the size is a whole number of pixels, 1 or more: "${sizeText}"`);

let data;
try {
  data = readFileSync(file);
} catch (e) {
  refuse(`cannot read ${file} (${e.code ?? e.message})`);
}
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
if (data.length < 8 || SIGNATURE.some((byte, i) => data[i] !== byte)) refuse(`${file} is not a PNG file`);

const KINDS = { 0: "grey", 2: "RGB", 3: "a palette", 4: "grey with alpha", 6: "RGBA" };
let width = 0;
let height = 0;
let channels = 0;
const packed = [];
for (let at = 8; at + 8 <= data.length; ) {
  const length = data.readUInt32BE(at);
  const kind = data.toString("latin1", at + 4, at + 8);
  const body = data.subarray(at + 8, at + 8 + length);
  if (kind === "IHDR") {
    width = body.readUInt32BE(0);
    height = body.readUInt32BE(4);
    const [depth, type, interlace] = [body[8], body[9], body[12]];
    if (depth !== 8 || (type !== 2 && type !== 6) || interlace !== 0)
      refuse(
        `${file} is a PNG of ${depth} bits a channel, ${KINDS[type] ?? `colour type ${type}`}, ${interlace ? "interlaced" : "not interlaced"}. ` +
          "This reads 8 bits a channel, RGB or RGBA, not interlaced: a browser's screenshot.",
      );
    channels = type === 2 ? 3 : 4;
  } else if (kind === "IDAT") packed.push(body);
  else if (kind === "IEND") break;
  at += 12 + length;
}
if (!channels || !packed.length) refuse(`${file} has no picture in it (no IHDR or no IDAT part)`);
if (x0 + size > width || y0 + size > height) refuse(`the box from ${x0},${y0}, ${size} wide, goes past the picture's edge (${width} x ${height})`);

let raw;
try {
  raw = inflateSync(Buffer.concat(packed));
} catch (e) {
  refuse(`${file}: its picture data does not unpack (${e.code ?? e.message})`);
}
const stride = width * channels;
if (raw.length < (y0 + size) * (stride + 1)) refuse(`${file} is shorter than its own size says`);

// Each row starts with its filter byte, and a filter reads the row above: so undo them from the top to the box's last row.
const box = [[], [], []];
let above = new Uint8Array(stride);
for (let y = 0; y < y0 + size; y++) {
  const start = y * (stride + 1);
  const filter = raw[start];
  const row = Uint8Array.from(raw.subarray(start + 1, start + 1 + stride));
  for (let i = 0; i < stride; i++) {
    const left = i >= channels ? row[i - channels] : 0;
    const up = above[i];
    const upLeft = i >= channels ? above[i - channels] : 0;
    if (filter === 1) row[i] = (row[i] + left) & 255;
    else if (filter === 2) row[i] = (row[i] + up) & 255;
    else if (filter === 3) row[i] = (row[i] + ((left + up) >> 1)) & 255;
    else if (filter === 4) {
      const p = left + up - upLeft;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)];
      row[i] = (row[i] + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)) & 255;
    } else if (filter !== 0) refuse(`${file}: row ${y} has the filter ${filter}, which PNG does not have`);
  }
  if (y >= y0) for (let x = x0; x < x0 + size; x++) for (let c = 0; c < 3; c++) box[c].push(row[x * channels + c]);
  above = row;
}

// The median of each channel on its own; for an even count, the upper of the two middle values.
const median = box.map((values) => values.sort((a, b) => a - b)[values.length >> 1]);
console.log(`PIXEL x=${x0} y=${y0} size=${size} median=${median.map((v) => v.toString(16).padStart(2, "0")).join("")}`);
