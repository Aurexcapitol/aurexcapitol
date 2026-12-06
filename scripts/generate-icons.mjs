// Generates the PWA / home-screen icons from one geometric mark (no fonts, so
// the output is identical on every machine). Run: node scripts/generate-icons.mjs
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const INK = "#090D16";
const PAPER = "#F5F7FA";
const EMERALD = "#10B981";

// The mark: a heavy "A" built from two strokes and a crossbar, plus an emerald
// baseline square. Drawn on a 100x100 grid; `scale` shrinks it toward the
// centre so maskable icons keep it inside the 80% safe zone.
function svg(size, { scale = 1, rounded = false } = {}) {
  const t = (v) => 50 + (v - 50) * scale;
  const pts = (arr) => arr.map(([x, y]) => `${t(x)},${t(y)}`).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${rounded ? 22 : 0}" fill="${INK}"/>
  <polygon fill="${PAPER}" points="${pts([
    [22, 80],
    [43, 20],
    [57, 20],
    [78, 80],
    [64, 80],
    [50, 38],
    [36, 80],
  ])}"/>
  <rect fill="${PAPER}" x="${t(38)}" y="${t(58)}" width="${24 * scale}" height="${10 * scale}"/>
  <rect fill="${EMERALD}" x="${t(81)}" y="${t(73)}" width="${7 * scale}" height="${7 * scale}"/>
</svg>`;
}

const out = [
  ["public/icons/icon-192.png", 192, {}],
  ["public/icons/icon-512.png", 512, {}],
  ["public/icons/maskable-192.png", 192, { scale: 0.72 }],
  ["public/icons/maskable-512.png", 512, { scale: 0.72 }],
  ["src/app/apple-icon.png", 180, { scale: 0.86 }],
  ["src/app/icon.png", 64, { rounded: true }],
];

await mkdir("public/icons", { recursive: true });
for (const [file, size, opts] of out) {
  await sharp(Buffer.from(svg(size, opts)))
    .png({ compressionLevel: 9 })
    .toFile(file);
  console.log(file);
}
