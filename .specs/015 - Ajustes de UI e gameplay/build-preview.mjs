// Gera preview.html da spec 015: os especiais de 10 s com o som do motor do jogo.
// Empacota preview-entry.ts (que importa src/audio) com o rolldown do Vite e embute
// sprites e fontes, para o arquivo abrir sozinho.
// Uso: node build-preview.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, "..", "..");

const out = await build({
  input: join(dir, "preview-entry.ts"),
  write: false,
  output: { format: "iife", minify: true },
  logLevel: "warn",
});
const js = out.output[0].code.replace(/<\/script/gi, "<\\/script");

const SPRITES = ["chico_stand", "nezuko_stand", "neskau_run_right", "neskau_run_left", "barata_idle_left", "barata_bite_left"];
const sprites = Object.fromEntries(
  SPRITES.map((n) => [n, `data:image/png;base64,${readFileSync(join(root, "public/assets/sprites", `${n}.png`)).toString("base64")}`]),
);
const font = (f) => `data:font/woff2;base64,${readFileSync(join(root, "public/assets/fonts", f)).toString("base64")}`;

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Spec 015 — Especiais de 10 s</title>
<style>
@font-face { font-family: "Press Start 2P"; src: url(${font("press-start-2p.woff2")}) format("woff2"); }
@font-face { font-family: "VT323"; src: url(${font("vt323.woff2")}) format("woff2"); }
:root { --bg:#0b0a14; --panel:#1b1830; --panel2:#24203d; --line:#3a3560; --ink:#f4f1ff; --muted:#a39fc0; --gold:#ffd166; --primary:#ef476f; }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:22px/1.2 "VT323", monospace; padding:24px; }
h1 { font:16px/1.4 "Press Start 2P", monospace; color:var(--gold); margin:0 0 8px; }
.lead { color:var(--muted); margin:0 0 20px; max-width:70ch; }
.top { display:flex; gap:12px; align-items:center; margin-bottom:20px; }
#cards { display:grid; gap:24px; grid-template-columns:repeat(auto-fit, minmax(540px, 1fr)); }
.card { background:var(--panel); box-shadow:0 0 0 4px var(--line); padding:16px; display:grid; gap:10px; }
.card header { display:flex; gap:12px; align-items:baseline; flex-wrap:wrap; }
.card h2 { font:13px/1.4 "Press Start 2P", monospace; margin:0; color:var(--ink); }
.cat { color:var(--muted); }
.dur { margin-left:auto; color:var(--muted); }
.dur b { color:var(--gold); font-weight:normal; }
canvas { width:100%; max-width:520px; image-rendering:pixelated; box-shadow:0 0 0 2px var(--line); background:#e9e6f2; }
.timeline { position:relative; height:28px; background:var(--panel2); box-shadow:0 0 0 2px var(--line); max-width:520px; }
.bar { position:absolute; inset:0 auto 0 0; width:0; background:var(--line); }
.bar.is-on { background:#5a3fa0; }
.time, .phase { position:absolute; top:3px; font-size:20px; }
.time { left:8px; } .phase { right:8px; color:var(--gold); }
.row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; }
.sounds span, .sounds em { color:var(--muted); font-style:normal; }
button { font:18px "VT323", monospace; color:var(--ink); background:var(--panel2); border:0; box-shadow:0 0 0 2px var(--line); padding:6px 12px; cursor:pointer; min-height:36px; }
button:hover { background:var(--line); }
button.primary { background:var(--primary); box-shadow:0 0 0 2px #b8324f; }
.note { margin:0; color:var(--muted); max-width:52ch; }
</style>
</head>
<body>
<h1>Spec 015 — Especiais de 10 s</h1>
<p class="lead">Cada especial com a duração nova e como era antes. O som sai do motor do jogo: a abertura é a de hoje; o zumbido e o fim são novos. Clique em um botão para liberar o áudio.</p>
<div class="top"><button id="stopall">■ Parar tudo</button></div>
<div id="cards"></div>
<script>window.SPRITES = ${JSON.stringify(sprites)};</script>
<script>${js}</script>
</body>
</html>
`;
writeFileSync(join(dir, "preview.html"), html);
console.log(`preview.html gerado (${Math.round(html.length / 1024)} KB)`);
