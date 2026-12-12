// Gera preview.html embutindo characters.json no template.
// Uso: node build-preview.mjs  (rodar dentro desta pasta)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(dir, "characters.json"), "utf8"));
const template = readFileSync(join(dir, "preview.template.html"), "utf8");
const json = JSON.stringify(data).replace(/</g, "\\u003c");
writeFileSync(join(dir, "preview.html"), template.replace("__DATA__", () => json));
console.log("preview.html gerado");
