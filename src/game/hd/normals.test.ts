import { describe, expect, it } from "vitest";
import { normalMap, ROOM_NORMALS, SPRITE_NORMALS } from "./normals";

/** Imagem w×h RGBA com a cor/alfa que `px(x, y)` devolver. */
function img(w: number, h: number, px: (x: number, y: number) => [number, number, number, number]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(px(x, y), (y * w + x) * 4);
  return d;
}
const at = (d: Uint8ClampedArray, w: number, x: number, y: number) => [...d.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];

describe("normalMap (spec 028)", () => {
  it("superfície plana e opaca aponta para a câmera: (128, 128, 255)", () => {
    const d = normalMap(img(5, 5, () => [120, 120, 120, 255]), 5, 5, ROOM_NORMALS);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) expect(at(d, 5, x, y)).toEqual([128, 128, 255, 255]);
  });

  it("rampa clareando para a direita inclina a normal para a esquerda (R < 128), sem mexer em G", () => {
    const d = normalMap(img(5, 3, (x) => [x * 50, x * 50, x * 50, 255]), 5, 3, ROOM_NORMALS);
    const [r, g, b] = at(d, 5, 2, 1);
    expect(r).toBeLessThan(128);
    expect(g).toBe(128);
    expect(b).toBeGreaterThan(128);
  });

  it("rampa clareando para baixo inclina a normal para cima na tela (G > 128, verde = cima)", () => {
    const d = normalMap(img(3, 5, (_, y) => [y * 50, y * 50, y * 50, 255]), 3, 5, ROOM_NORMALS);
    const [r, g] = at(d, 3, 1, 2);
    expect(r).toBe(128);
    expect(g).toBeGreaterThan(128);
  });

  it("pixel transparente fica neutro", () => {
    const d = normalMap(img(4, 4, () => [0, 0, 0, 0]), 4, 4, SPRITE_NORMALS);
    expect(at(d, 4, 1, 2)).toEqual([128, 128, 255, 255]);
  });

  it("sprite ganha volume: a borda esquerda de um bloco aponta para a esquerda e a direita para a direita", () => {
    const solid = (x: number) => x >= 4 && x < 12;
    const d = normalMap(img(16, 3, (x) => (solid(x) ? [200, 200, 200, 255] : [0, 0, 0, 0])), 16, 3, SPRITE_NORMALS);
    expect(at(d, 16, 4, 1)[0]).toBeLessThan(128);
    expect(at(d, 16, 11, 1)[0]).toBeGreaterThan(128);
  });

  it("mais força, mais inclinação", () => {
    const ramp = img(5, 3, (x) => [x * 40, x * 40, x * 40, 255]);
    const soft = at(normalMap(ramp, 5, 3, { ...ROOM_NORMALS, strength: 1 }), 5, 2, 1)[0];
    const hard = at(normalMap(ramp, 5, 3, { ...ROOM_NORMALS, strength: 4 }), 5, 2, 1)[0];
    expect(hard).toBeLessThan(soft);
  });
});
