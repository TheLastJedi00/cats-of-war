// Imagem do preview do link (spec 012): fotografa a página de dev #/og no Chrome headless
// e salva public/og-image.png (1200×630, menos de 300 KB para o WhatsApp não descartar).
//   npm run dev   (em outro terminal)
//   npm run og [-- http://localhost:4200]
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import sharp from "sharp";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = resolve(ROOT, "public/og-image.png");
const base = (process.argv[2] ?? "http://localhost:4200").replace(/\/+$/, "");

const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error("Chrome não encontrado: defina CHROME_PATH.");

const dir = mkdtempSync(join(tmpdir(), "cow-og-"));
const shot = join(dir, "og.png");
try {
  execFileSync(CHROME, [
    "--headless=new",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--window-size=1200,630",
    "--virtual-time-budget=4000",
    `--user-data-dir=${join(dir, "profile")}`,
    `--screenshot=${shot}`,
    `${base}/#/og`,
  ], { stdio: "ignore" });
  const meta = await sharp(shot).metadata();
  if (meta.width !== 1200 || meta.height !== 630) throw new Error(`Foto com ${meta.width}×${meta.height}, esperado 1200×630.`);
  await sharp(shot).png({ palette: true, colours: 128, compressionLevel: 9 }).toFile(OUT);
  const kb = Math.round(statSync(OUT).size / 1024);
  if (kb >= 300) throw new Error(`og-image.png com ${kb} KB (limite 300 KB).`);
  console.log(`public/og-image.png gerada (${kb} KB) a partir de ${base}/#/og.`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
