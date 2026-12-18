import { describe, expect, it } from "vitest";
import { ROOM_W } from "../../data/house";
import { backWallPieces, STRIP, verticalQuad, WALL_H } from "./walls";

describe("paredes do falso 3D (fix 029)", () => {
  it("plano vertical: cantos na ordem da textura", () => {
    expect(verticalQuad(0, 10, 5, 10, 0, 20)).toEqual([0, 10, 20, 0, 10, 0, 5, 10, 0, 5, 10, 20]);
  });

  it("parede do fundo: faixas em pé no pé da parede, cobrindo a sala toda sem buraco", () => {
    const p = backWallPieces();
    expect(p[0].u0).toBe(0);
    expect(p.at(-1)!.u1).toBe(ROOM_W);
    for (let i = 1; i < p.length; i++) expect(p[i].u0).toBe(p[i - 1].u1);
    for (const s of p) {
      expect(s.u1 - s.u0).toBeLessThanOrEqual(STRIP);
      // Pé em y = 96, z de 0 a 96.
      expect([s.pts[1], s.pts[4], s.pts[7], s.pts[10]]).toEqual([WALL_H, WALL_H, WALL_H, WALL_H]);
      expect([s.pts[2], s.pts[5]]).toEqual([WALL_H, 0]);
    }
  });
});
