import { describe, expect, it } from "vitest";
import { furniture, HOUSE, ROOM_H, ROOM_W, TILE } from "../../data/house";
import { backWallPieces, DOOR_LEAF, doorLeaf, SIDE_WALL_H, sideWallPieces, STRIP, verticalQuad, WALL_H } from "./walls";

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

  it("porta fechada fica no plano da parede", () => {
    const d = doorLeaf(0);
    expect(d.front).toEqual(verticalQuad(DOOR_LEAF.hx, WALL_H, DOOR_LEAF.hx + DOOR_LEAF.w, WALL_H, 0, DOOR_LEAF.h));
    expect(d.depth).toBeCloseTo(WALL_H + 0.2);
  });

  it("porta aberta fica perpendicular, para dentro da sala, sem entrar na sapateira", () => {
    const d = doorLeaf(1);
    const [x0, y0, , , , , x1, y1] = d.front;
    expect(x1).toBeCloseTo(x0);
    expect(y1).toBeCloseTo(y0 + DOOR_LEAF.w);
    const sap = furniture("sapateira").rect;
    const sapRight = (sap[0] + sap[2]) * TILE;
    for (let i = 0; i < 12; i += 3) expect(d.edge[i]).toBeGreaterThanOrEqual(sapRight);
  });

  it("a profundidade cresce enquanto a porta abre; o verso é a frente espelhada", () => {
    expect(doorLeaf(0.5).depth).toBeGreaterThan(doorLeaf(0.1).depth);
    expect(doorLeaf(1).depth).toBeGreaterThan(doorLeaf(0.5).depth);
    const d = doorLeaf(0.3);
    expect(d.back.slice(0, 3)).toEqual(d.front.slice(9, 12));
  });

  it("laterais: pedaços de 1 tile do pé da parede do fundo até a parede de baixo, sem buraco", () => {
    for (const side of ["left", "right"] as const) {
      const p = sideWallPieces(side);
      expect(p[0].u0).toBe(0);
      expect(p.at(-1)!.u1).toBe(ROOM_H - TILE - WALL_H);
      for (let i = 1; i < p.length; i++) expect(p[i].u0).toBe(p[i - 1].u1);
      const x = side === "left" ? TILE : ROOM_W - TILE;
      for (const s of p) {
        expect([s.pts[0], s.pts[3], s.pts[6], s.pts[9]]).toEqual([x, x, x, x]);
        expect([s.pts[2], s.pts[5]]).toEqual([SIDE_WALL_H, 0]);
        expect(s.depth).toBe(s.u1 + WALL_H);
        // Topo sobre a espessura, na altura da parede.
        expect([s.cap[2], s.cap[5], s.cap[8], s.cap[11]]).toEqual([SIDE_WALL_H, SIDE_WALL_H, SIDE_WALL_H, SIDE_WALL_H]);
      }
    }
  });

  it("janela e vão da cozinha caem dentro das faces, nas posições do house.json", () => {
    const L = ROOM_H - TILE - WALL_H;
    for (const id of ["janela", "cozinha"]) {
      const o = HOUSE.openings.find((x) => x.id === id)!;
      expect(o.from * TILE - WALL_H).toBeGreaterThan(0);
      expect(o.to * TILE - WALL_H).toBeLessThan(L);
    }
  });

  it("altura menor (48) segue a mesma divisão", () => {
    expect(sideWallPieces("left", 48)[0].pts[2]).toBe(48);
  });
});
