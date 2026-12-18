import { describe, expect, it } from "vitest";
import { furniture, TILE } from "../../data/house";
import { blobPlacement, DAY_SHADOW, shadowBounds, shadowDir } from "./shadowDir";

const RACK = furniture("rack");
const tvX = (RACK.rect[0] + RACK.rect[2] / 2) * TILE;
const tvY = RACK.rect[1] * TILE;

describe("sombras projetadas (spec 028)", () => {
  it("de dia a luz vem da janela (direita): sombra para a esquerda, igual em toda a sala", () => {
    expect(shadowDir(false, 100, 100)).toEqual(DAY_SHADOW);
    expect(shadowDir(false, 1800, 700)).toEqual(DAY_SHADOW);
    expect(DAY_SHADOW.sx).toBeLessThan(0);
  });

  it("à noite a sombra foge da TV", () => {
    const above = shadowDir(true, tvX, tvY - 200)!;
    expect(above.sy).toBeLessThan(0);
    const left = shadowDir(true, tvX - 300, tvY)!;
    expect(left.sx).toBeLessThan(0);
  });

  it("à noite, longe demais da TV, não tem sombra", () => {
    expect(shadowDir(true, tvX - 1500, tvY)).toBeNull();
  });

  it("caixa da sombra: cabe o sprite cisalhado + a margem do borrão", () => {
    // Sprite 20×40, sombra para a esquerda e para cima.
    const b = shadowBounds(20, 40, { sx: -0.5, sy: -0.25 }, 3);
    expect(b.dx).toBe(-20 - 3);
    expect(b.dy).toBe(-10 - 3);
    expect(b.w).toBe(20 + 20 + 6);
    expect(b.h).toBe(10 + 6);
  });
});

describe("mancha dos personagens no chão (spec 030)", () => {
  it("sem chão informado fica no pé do sprite, cheia", () => {
    expect(blobPlacement(200, undefined)).toEqual({ y: 200, scale: 1, alpha: 1 });
  });

  it("no pulo ou no voo fica no chão embaixo e encolhe/esmaece com a altura", () => {
    const low = blobPlacement(150, { y: 200, lift: 10 });
    const high = blobPlacement(110, { y: 200, lift: 60 });
    expect(low.y).toBe(200);
    expect(high.y).toBe(200);
    expect(high.scale).toBeLessThan(low.scale);
    expect(high.alpha).toBeLessThan(low.alpha);
    expect(blobPlacement(0, { y: 200, lift: 500 })).toEqual(high);
  });
});
