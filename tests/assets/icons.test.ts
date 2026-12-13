import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const PUBLIC = resolve(__dirname, "../../public");
const file = (p: string) => resolve(PUBLIC, p);

/** Largura, altura e tipo de cor (2 = RGB, 6 = RGBA) do cabeçalho do PNG. */
function pngHeader(buf: Buffer) {
  expect(buf.subarray(1, 4).toString()).toBe("PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colorType: buf[25] };
}

const ICONS: [string, number, number][] = [
  ["icons/favicon-16.png", 16, 16],
  ["icons/favicon-32.png", 32, 32],
  ["icons/apple-touch-icon.png", 180, 180],
  ["icons/icon-192.png", 192, 192],
  ["icons/icon-512.png", 512, 512],
  ["icons/icon-maskable-192.png", 192, 192],
  ["icons/icon-maskable-512.png", 512, 512],
];

describe("ícones (spec 012)", () => {
  it.each(ICONS)("%s existe com %ix%i", (p, w, h) => {
    expect(existsSync(file(p)), p).toBe(true);
    const head = pngHeader(readFileSync(file(p)));
    expect([head.width, head.height]).toEqual([w, h]);
  });

  it("favicon.ico traz 16, 32 e 48 px", () => {
    const buf = readFileSync(file("favicon.ico"));
    expect(buf.readUInt16LE(0)).toBe(0);
    expect(buf.readUInt16LE(2)).toBe(1);
    const n = buf.readUInt16LE(4);
    const sizes = Array.from({ length: n }, (_, i) => buf[6 + i * 16] || 256).sort((a, b) => a - b);
    expect(sizes).toEqual([16, 32, 48]);
    for (let i = 0; i < n; i++) {
      const size = buf.readUInt32LE(6 + i * 16 + 8);
      const offset = buf.readUInt32LE(6 + i * 16 + 12);
      expect(offset + size).toBeLessThanOrEqual(buf.length);
      expect(pngHeader(buf.subarray(offset, offset + size)).width).toBe(buf[6 + i * 16]);
    }
  });

  it("apple-touch-icon não tem transparência (o iOS pinta de preto)", () => {
    expect(pngHeader(readFileSync(file("icons/apple-touch-icon.png"))).colorType).toBe(2);
  });

  it("o gato das maskable fica dentro da área segura (círculo de 80%)", async () => {
    for (const p of ["icons/icon-maskable-192.png", "icons/icon-maskable-512.png"]) {
      const { data, info } = await sharp(file(p)).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
      const bg = [data[0], data[1], data[2]];
      const c = info.width / 2;
      const r = info.width * 0.4;
      let cat = 0;
      for (let y = 0; y < info.height; y++)
        for (let x = 0; x < info.width; x++) {
          const i = (y * info.width + x) * 4;
          if (data[i] === bg[0] && data[i + 1] === bg[1] && data[i + 2] === bg[2]) continue;
          cat++;
          expect(Math.hypot(x + 0.5 - c, y + 0.5 - c), `${p} pixel ${x},${y}`).toBeLessThanOrEqual(r);
        }
      expect(cat).toBeGreaterThan(0);
    }
  });

  it("ícones grandes são ampliados sem suavizar (só as cores do sprite, sem tons intermediários)", async () => {
    const colors = async (p: string) => {
      const { data } = await sharp(p).raw().removeAlpha().toBuffer({ resolveWithObject: true });
      const set = new Set<number>();
      for (let i = 0; i < data.length; i += 3) set.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      return set.size;
    };
    expect(await colors(file("icons/icon-512.png"))).toBeLessThanOrEqual(await colors(file("icons/favicon-32.png")));
  });
});
