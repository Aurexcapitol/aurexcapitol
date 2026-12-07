// Generates every icon from the keystone mark (src/components/brand/keystone.json):
// PWA / home-screen PNGs, the favicon and standalone SVGs in public/brand.
// No fonts, so the output is identical on every machine.
// Run: node scripts/generate-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";
import keystone from "../src/components/brand/keystone.json" with { type: "json" };

const INK = "#090D16";
const PAPER = "#F5F7FA";
const PATHS = [...keystone.legs, keystone.keystone];

/** The mark alone, in one colour. */
function markSvg(fill) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${keystone.viewBox}">
${PATHS.map((d) => `  <path fill="${fill}" d="${d}"/>`).join("\n")}
</svg>
`;
}

/**
 * The mark on an ink tile. `scale` shrinks the mark toward the centre: 0.8
 * gives breathing room, 0.62 keeps maskable icons inside the 80% safe zone.
 */
function tileSvg(size, { scale = 0.8, rounded = false } = {}) {
  const offset = (100 - 100 * scale) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${rounded ? 22 : 0}" fill="${INK}"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})" fill="${PAPER}">
${PATHS.map((d) => `    <path d="${d}"/>`).join("\n")}
  </g>
</svg>
`;
}

const png = (svg) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();

/** A .ico holding PNG images (supported by every current browser). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, e);
    header.writeUInt8(size >= 256 ? 0 : size, e + 1);
    header.writeUInt16LE(1, e + 4); // colour planes
    header.writeUInt16LE(32, e + 6); // bits per pixel
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((im) => im.data)]);
}

await mkdir("public/icons", { recursive: true });
await mkdir("public/brand", { recursive: true });

const files = [
  ["public/icons/icon-192.png", 192, {}],
  ["public/icons/icon-512.png", 512, {}],
  ["public/icons/maskable-192.png", 192, { scale: 0.62 }],
  ["public/icons/maskable-512.png", 512, { scale: 0.62 }],
  ["src/app/apple-icon.png", 180, { scale: 0.7 }],
  ["src/app/icon.png", 64, { rounded: true, scale: 0.74 }],
];
for (const [file, size, opts] of files) {
  await writeFile(file, await png(tileSvg(size, opts)));
  console.log(file);
}

const favicon = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, data: await png(tileSvg(size, { scale: 0.86 })) })),
);
await writeFile("src/app/favicon.ico", ico(favicon));
console.log("src/app/favicon.ico");

for (const [file, svg] of [
  ["public/brand/aurex-mark.svg", markSvg(INK)],
  ["public/brand/aurex-mark-light.svg", markSvg(PAPER)],
  ["public/brand/aurex-icon.svg", tileSvg(512)],
]) {
  await writeFile(file, svg);
  console.log(file);
}
