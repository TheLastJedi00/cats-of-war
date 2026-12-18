// Gera preview.html da spec 030 (Novos Mobs: Mariposa, Dex oculta, Treino, Trilha de Patentes, Resultado e hordas).
// Junta o CSS real do app (src/styles), os ícones de patente reais (src/ui/RankBadge.ts), o gerador de sprites
// das baratas (scripts/sprites/mobs.js), o gerador proposto da Mariposa (moth.sprites.js) e os números calculados
// com o código do jogo (preview-data.ts, rodado com o tsx do server/).
// Uso: node build-preview.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const safe = (s) => s.replace(/</g, "\\u003c");

const css = ["fonts", "tokens", "base", "components", "dex", "screens"]
  .map((f) => `/* --- src/styles/${f}.css --- */\n` + read(`src/styles/${f}.css`))
  .join("\n")
  .replace(/url\("\/assets\//g, 'url("../../public/assets/');

const badge = read("src/ui/RankBadge.ts");
const glyphs = Object.fromEntries([...badge.matchAll(/^\s{2}(\w+): `([^`]*)`/gm)].map((m) => [m[1], m[2].trim()]));
if (!glyphs.gato_de_apartamento || !glyphs.roach) throw new Error("Ícones não encontrados em RankBadge.ts");

const tsx = join(root, "server/node_modules/tsx/dist/cli.mjs");
const data = execFileSync(process.execPath, [tsx, join(dir, "preview-data.ts")], { cwd: root, encoding: "utf8" });
JSON.parse(data);

const html = readFileSync(join(dir, "preview.template.html"), "utf8")
  .replace("/*__APP_CSS__*/", () => css)
  .replace("__DATA__", () => safe(data))
  .replace("__GLYPHS__", () => safe(JSON.stringify(glyphs)))
  .replace("/*__MOBS__*/", () => read("scripts/sprites/mobs.js"))
  .replace("/*__MOTH__*/", () => readFileSync(join(dir, "moth.sprites.js"), "utf8"));
writeFileSync(join(dir, "preview.html"), html);
console.log("preview.html gerado");
