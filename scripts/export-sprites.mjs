// Exporta as spritesheets 32x32 dos personagens (gerador do preview da spec 001),
// dos mobs (scripts/sprites/mobs.js, spec 007) e, em 16x16, o filhote e os itens no chão
// da Coraline (scripts/sprites/extras.js, spec 027).
// Uso: node scripts/export-sprites.mjs  →  public/assets/sprites/<id>_<anim>.png (frames lado a lado)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const template = readFileSync(join(root, ".specs/001 - Modelos/preview.template.html"), "utf8");
const data = JSON.parse(readFileSync(join(root, "src/data/characters.json"), "utf8"));

// Só a parte de geração dos sprites (antes da UI do preview).
const start = template.indexOf("const DATA = __DATA__;");
const end = template.indexOf("/* ---------- UI ---------- */");
if (start < 0 || end < 0) throw new Error("Marcadores do gerador não encontrados no preview.template.html");
const code = template.slice(start, end).replace("__DATA__", JSON.stringify(data));
const extrasCode = readFileSync(join(root, "scripts/sprites/extras.js"), "utf8");
const { FRAMES, CHARS, KIT, KPAL, ITEMS, CACAS } = new Function(`${code}; ${extrasCode}; return { FRAMES, CHARS, KIT, KPAL, ITEMS, CACAS };`)();
const mobCode = readFileSync(join(root, "scripts/sprites/mobs.js"), "utf8");
const { MOB_FRAMES, MOB_PAL } = new Function(`${mobCode}; return { MOB_FRAMES, MOB_PAL };`)();

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
function chunk(type, body) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length);
  const tb = Buffer.concat([Buffer.from(type, "ascii"), body]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(tb));
  return Buffer.concat([len, tb, crc]);
}
function png(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

const out = join(root, "public/assets/sprites");
mkdirSync(out, { recursive: true });
let count = 0;
/** Quadros lado a lado; o tamanho vem da grade (32 nos gatos e mobs, 16 no filhote e nos itens). */
function exportSheet(name, frames, pal) {
  const N = frames[0].length;
  const w = N * frames.length;
  const buf = Buffer.alloc(w * N * 4);
  frames.forEach((grid, f) => {
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const c = grid[y][x];
        if (!c) continue;
        const [r, g, b] = hex((pal ? pal[c] : c) || "#ff00ff");
        const i = (y * w + f * N + x) * 4;
        buf[i] = r;
        buf[i + 1] = g;
        buf[i + 2] = b;
        buf[i + 3] = 255;
      }
  });
  writeFileSync(join(out, `${name}.png`), png(w, N, buf));
  count++;
}
for (const [id, anims] of Object.entries(FRAMES)) for (const [anim, frames] of Object.entries(anims)) exportSheet(`${id}_${anim}`, frames, CHARS[id].pal);
for (const [id, anims] of Object.entries(MOB_FRAMES)) for (const [anim, frames] of Object.entries(anims)) exportSheet(`${id}_${anim}`, frames, MOB_PAL[id]);
// Filhote: 4 quadros andando + 2 de patada, olhando para a direita. Itens: grades já com a cor final.
exportSheet("kitten_frajola", [...KIT.walk_right, ...KIT.attack_right], KPAL);
exportSheet("item_caca", CACAS.map((id) => ITEMS[id]), null);
exportSheet("item_petisco", [ITEMS.petisco], null);
console.log(`${count} spritesheets em public/assets/sprites`);
