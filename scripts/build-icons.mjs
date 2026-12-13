// Ícones do jogo (spec 012) a partir do 1º quadro de chico_sit.png: o gato recortado, com
// 1 px de contorno, ampliado só por inteiros (sem suavizar) sobre o azul-noite do jogo.
//   node scripts/build-icons.mjs   (npm run icons)
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "..");
const SPRITE = resolve(ROOT, "public/assets/sprites/chico_sit.png");
const OUT = resolve(ROOT, "public/icons");
const FRAME = 32;
const BG = { r: 0x14, g: 0x12, b: 0x21, alpha: 1 };
const OUTLINE = [0x0b, 0x0a, 0x14];

/** O gato recortado no que tem pixel, com 1 px de contorno: { data RGBA, width, height }. */
async function tile() {
  const { data } = await sharp(SPRITE).extract({ left: 0, top: 0, width: FRAME, height: FRAME }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => (x < 0 || y < 0 || x >= FRAME || y >= FRAME ? 0 : data[(y * FRAME + x) * 4 + 3]);
  let x0 = FRAME, y0 = FRAME, x1 = -1, y1 = -1;
  for (let y = 0; y < FRAME; y++)
    for (let x = 0; x < FRAME; x++)
      if (at(x, y)) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const w = x1 - x0 + 3;
  const h = y1 - y0 + 3;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = x + x0 - 1;
      const sy = y + y0 - 1;
      const o = (y * w + x) * 4;
      if (at(sx, sy)) {
        data.copy(out, o, (sy * FRAME + sx) * 4, (sy * FRAME + sx) * 4 + 4);
        continue;
      }
      let near = false;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++) near = at(sx + dx, sy + dy) > 0;
      if (near) out.set([...OUTLINE, 255], o);
    }
  return { data: out, width: w, height: h };
}

/** Ícone S×S com o gato ampliado por k inteiro (o maior que cabe em `fit` px de lado ou de diagonal). */
async function icon(t, size, { fill = 0.85, diagonal = false, opaque = false } = {}) {
  const k = Math.max(1, Math.floor(diagonal ? (fill * size) / Math.hypot(t.width, t.height) : (fill * size) / Math.max(t.width, t.height)));
  const cat = await sharp(t.data, { raw: { width: t.width, height: t.height, channels: 4 } })
    .resize(t.width * k, t.height * k, { kernel: "nearest" })
    .png()
    .toBuffer();
  let img = sharp({ create: { width: size, height: size, channels: 4, background: BG } }).composite([
    { input: cat, left: Math.floor((size - t.width * k) / 2), top: Math.floor((size - t.height * k) / 2) },
  ]);
  if (opaque) img = sharp(await img.png().toBuffer()).flatten({ background: BG }).removeAlpha();
  return img.png({ compressionLevel: 9 }).toBuffer();
}

/** .ico com PNGs dentro (aceito por todos os navegadores atuais). */
function ico(pngs) {
  const head = Buffer.alloc(6 + pngs.length * 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const e = 6 + i * 16;
    head[e] = size >= 256 ? 0 : size;
    head[e + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += buf.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.buf)]);
}

const t = await tile();
mkdirSync(OUT, { recursive: true });
const fav32 = await icon(t, 32, { fill: 1 });
const fav16 = await sharp(fav32).resize(16, 16, { kernel: "nearest" }).png().toBuffer();
const fav48 = await icon(t, 48, { fill: 1 });
const files = {
  "favicon-16.png": fav16,
  "favicon-32.png": fav32,
  "apple-touch-icon.png": await icon(t, 180, { fill: 0.8, opaque: true }),
  "icon-192.png": await icon(t, 192),
  "icon-512.png": await icon(t, 512),
  // Área segura do Android: o gato inteiro dentro do círculo de 80% do ícone.
  "icon-maskable-192.png": await icon(t, 192, { fill: 0.8, diagonal: true }),
  "icon-maskable-512.png": await icon(t, 512, { fill: 0.8, diagonal: true }),
};
for (const [name, buf] of Object.entries(files)) writeFileSync(resolve(OUT, name), buf);
writeFileSync(resolve(ROOT, "public/favicon.ico"), ico([{ size: 16, buf: fav16 }, { size: 32, buf: fav32 }, { size: 48, buf: fav48 }]));
console.log(`Ícones gerados em public/icons/ e public/favicon.ico (gato ${t.width}×${t.height} px).`);
