import { describe, expect, it } from "vitest";
import { cloudAlive, cloudTouches, DUST_FALL_S, DUST_IMMUNE_S, DUST_LIFE_S, DUST_RADIUS, DUST_STUN_S, DustGuard, type DustCloud } from "./dust";

const cloud = (o: Partial<DustCloud> = {}): DustCloud => ({ x: 100, y: 100, level: 0, at: 0, owner: "m", ...o });

describe("Pó das Asas (spec 030)", () => {
  it("números da ficha: raio 28, 2,5 s, tontura 1 s e 2 s de imunidade", () => {
    expect([DUST_RADIUS, DUST_LIFE_S, DUST_STUN_S, DUST_IMMUNE_S]).toEqual([28, 2.5, 1, 2]);
  });

  it("a nuvem pega só depois de assentar, no mesmo nível, dentro do raio e enquanto dura", () => {
    const c = cloud();
    expect(cloudTouches(c, { x: 110, y: 100, level: 0 }, DUST_FALL_S / 2)).toBe(false);
    expect(cloudTouches(c, { x: 110, y: 100, level: 0 }, 1)).toBe(true);
    expect(cloudTouches(c, { x: 110, y: 100, level: 1 }, 1)).toBe(false);
    expect(cloudTouches(c, { x: 100 + DUST_RADIUS + 1, y: 100, level: 0 }, 1)).toBe(false);
    expect(cloudTouches(c, { x: 110, y: 100, level: 0 }, DUST_LIFE_S)).toBe(false);
    expect(cloudAlive(c, 2.4)).toBe(true);
    expect(cloudAlive(c, 2.5)).toBe(false);
  });

  it("tontura de 1 s e depois 2 s de imunidade: sem tontura em cadeia", () => {
    const g = new DustGuard();
    expect(g.tryStun(10)).toBe(true);
    expect(g.stunned(10.9)).toBe(true);
    expect(g.tryStun(10.5)).toBe(false);
    expect(g.stunned(11)).toBe(false);
    expect(g.immune(12.9)).toBe(true);
    expect(g.tryStun(12.9)).toBe(false);
    expect(g.tryStun(13)).toBe(true);
  });

  it("no ar (salto) e com a Muralha de Pelos o pó não pega", () => {
    const g = new DustGuard();
    expect(g.tryStun(1, { airborne: true })).toBe(false);
    expect(g.tryStun(1, { muralha: true })).toBe(false);
    expect(g.stunned(1)).toBe(false);
    expect(g.tryStun(1)).toBe(true);
  });
});
