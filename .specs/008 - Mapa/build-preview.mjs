// Gera preview.html da spec 008.
// Junta o gerador de sprites dos gatos (spec 001), o dos mobs (scripts/sprites/mobs.js), o desenho da sala (scripts/sprites/house.js)
// e os dados: characters.json, moves.json, mobs.json e house.json.
// Uso: node build-preview.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, "..", "..");
const t001 = readFileSync(join(root, ".specs/001 - Modelos/preview.template.html"), "utf8");
const start = t001.indexOf("/* ---------- Sprites");
const end = t001.indexOf("/* ---------- UI ---------- */");
if (start < 0 || end < 0) throw new Error("Marcadores do gerador não encontrados no preview da spec 001");

const safe = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const html = readFileSync(join(dir, "preview.template.html"), "utf8")
  .replace("__CHARS__", () => safe(read(join(root, "src/data/characters.json"))))
  .replace("__MOVES__", () => safe(read(join(root, "src/data/moves.json"))))
  .replace("__MOBS__", () => safe(read(join(root, "src/data/mobs.json"))))
  .replace("__HOUSE__", () => safe(read(join(root, "src/data/house.json"))))
  .replace("/*__SPRITES__*/", () => t001.slice(start, end))
  .replace("/*__MOB_SPRITES__*/", () => readFileSync(join(root, "scripts/sprites/mobs.js"), "utf8"))
  .replace("/*__HOUSE_DRAW__*/", () => readFileSync(join(root, "scripts/sprites/house.js"), "utf8"));
writeFileSync(join(dir, "preview.html"), html);
console.log("preview.html gerado");
