// Gera preview.html da spec 027 (sprites do Cabral, da Coraline e dos filhotes).
// Reaproveita o gerador de sprites da spec 001 (mesmo trecho que scripts/export-sprites.mjs usa)
// (com o Cabral e a Coraline), o das baratas (scripts/sprites/mobs.js, spec 007) e o do filhote e dos
// itens (scripts/sprites/extras.js) — os mesmos que scripts/export-sprites.mjs usa.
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
const chars = JSON.parse(readFileSync(join(root, "src/data/characters.json"), "utf8"));
const html = readFileSync(join(dir, "preview.template.html"), "utf8")
  .replace("__CHARS__", () => safe(chars))
  .replace("/*__SPRITES__*/", () => t001.slice(start, end))
  .replace("/*__MOBS__*/", () => readFileSync(join(root, "scripts/sprites/mobs.js"), "utf8"))
  .replace("/*__EXTRAS__*/", () => readFileSync(join(root, "scripts/sprites/extras.js"), "utf8"));
writeFileSync(join(dir, "preview.html"), html);
console.log("preview.html gerado");
