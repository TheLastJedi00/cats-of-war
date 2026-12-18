import { describe, expect, it } from "vitest";
import { HOUSE, TILE } from "../../data/house";
import { boxesOf, dominant, shade, SISAL, sliceSpec, TV_Z, WOOD } from "./model";

const rectPx = (id: string) => {
  const f = HOUSE.furniture.find((x) => x.id === id)!;
  return { w: Math.round(f.rect[2] * TILE), h: Math.round(f.rect[3] * TILE), kind: f.kind ?? f.id };
};

describe("modelo dos móveis (spec 029)", () => {
  it("toda caixa fica dentro do rect e tem altura", () => {
    for (const f of HOUSE.furniture) {
      const { w, h, kind } = rectPx(f.id);
      const boxes = boxesOf(kind, w, h, 40, "n");
      if (!boxes) continue;
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(w);
        expect(b.y + b.h).toBeLessThanOrEqual(h);
        expect(b.z1).toBeGreaterThan(b.z0);
        expect(b.front.h).toBe(b.z1 - b.z0);
      }
    }
  });

  it("planta continua sprite 2D", () => {
    expect(boxesOf("jarro", 64, 64, 80)).toBeNull();
  });

  it("bloco simples vai do chão até a altura do sprite", () => {
    const [b] = boxesOf("rack", 300, 60, 34)!;
    expect(b).toMatchObject({ x: 0, y: 0, w: 300, h: 60, z0: 0, z1: 34 });
    expect(b.top).toEqual({ x: 0, y: 0, w: 300, h: 60 });
    expect(b.front).toEqual({ x: 0, y: 60, w: 300, h: 34 });
  });

  it("mesa: 4 pernas e o tampo de 23 a 30", () => {
    const boxes = boxesOf("mesa", 200, 120, 30)!;
    expect(boxes.filter((b) => b.z0 === 0 && b.z1 === 23)).toHaveLength(4);
    expect(boxes.at(-1)).toMatchObject({ z0: 23, z1: 30, w: 200, h: 120 });
  });

  it("cadeira: encosto no lado certo, postes de madeira", () => {
    const north = boxesOf("cadeira", 64, 64, 40, "n")!;
    const south = boxesOf("cadeira", 64, 64, 40, "s")!;
    const postN = north[0];
    const postS = south[0];
    expect(postN.y).toBeLessThan(postS.y);
    expect(postN).toMatchObject({ z0: 16, z1: 40, top: { solid: WOOD.dark } });
    expect(north.find((b) => b.z0 === 0)).toMatchObject({ z1: 16 });
  });

  it("sofá: encosto mais alto que o assento, braços nas pontas", () => {
    const [back, seat, armL, armR] = boxesOf("sofa", 600, 192, 30)!;
    expect(back.z1).toBe(30);
    expect(seat.z1).toBe(16);
    expect(armL.x).toBe(0);
    expect(armR.x + armR.w).toBe(600);
  });

  it("toca: bloco e poste de sisal em pé sobre o tampo (fix 029)", () => {
    const { w, h } = rectPx("toca");
    const [block, post] = boxesOf("toca", w, h, 30)!;
    expect(block).toMatchObject({ x: 0, y: 0, w, h, z0: 0, z1: 30 });
    expect(post).toMatchObject({ x: w - 18, y: h - 6, w: 12, h: 6, z0: 30, z1: 70, top: { solid: SISAL } });
    expect(post.front).toEqual({ x: w - 18, y: h - 40, w: 12, h: 40 });
    // O tampo do bloco cobre o poste deitado que o sprite 2D pinta.
    expect(block.top).toMatchObject({ patch: [{ x: w - 18, y: h - 40, w: 12, h: 40 }] });
  });

  it("TV vai de 16 a 70", () => {
    const [b] = boxesOf("tv", 480, 38, 0)!;
    expect(b).toMatchObject({ z0: TV_Z.z0, z1: TV_Z.z1, w: 480, h: 38 });
  });
});

describe("cores das fatias", () => {
  const px = (rows: [number, number, number, number][][]) => {
    const w = rows[0].length;
    const out = new Uint8ClampedArray(w * rows.length * 4);
    rows.forEach((r, y) => r.forEach((c, x) => out.set(c, (y * w + x) * 4)));
    return { data: out, w };
  };
  const R: [number, number, number, number] = [200, 0, 0, 255];
  const G: [number, number, number, number] = [0, 200, 0, 255];
  const O: [number, number, number, number] = [0, 0, 0, 0];

  it("fatia de baixo usa a última linha; cor dominante sem as quinas", () => {
    const { data, w } = px([
      [G, R, R, G, G],
      [R, G, G, R, R],
    ]);
    const s = sliceSpec(data, w, 2);
    expect(s[0]).toEqual({ row: 1, side: [0, 200, 0] });
    expect(s[1]).toEqual({ row: 0, side: [200, 0, 0] });
  });

  it("linha transparente herda a cor de baixo", () => {
    const { data, w } = px([
      [O, O, O, O],
      [R, G, G, R],
    ]);
    expect(sliceSpec(data, w, 2)[1].side).toEqual([0, 200, 0]);
  });

  it("cor dominante de uma área (remendo do tampo)", () => {
    const { data } = px([
      [G, R, R],
      [R, O, R],
    ]);
    expect(dominant(data)).toEqual([200, 0, 0]);
    expect(dominant(new Uint8ClampedArray(8))).toBeNull();
  });

  it("sombreado das laterais", () => {
    expect(shade([100, 200, 50], 0.82)).toEqual([82, 164, 41]);
  });
});
