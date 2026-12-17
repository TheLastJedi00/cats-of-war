import { describe, expect, it } from "vitest";
import { DAY_SHADOW } from "../hd/shadowDir";
import { boxesOf } from "./model";
import { shadowRects, type PlacedStack } from "./stackShadows";

const block = (id: string, x: number, y: number, z: number): PlacedStack => ({ id, x, y, boxes: boxesOf("rack", 100, 40, z)! });

describe("sombras das fatias (spec 029)", () => {
  it("uma pegada por px de altura, deslocada k · dirLuz de dia", () => {
    const rects = shadowRects([block("sapateira", 200, 300, 10)], false);
    expect(rects).toHaveLength(10);
    expect(rects[0]).toEqual({ x: 200, y: 300, w: 100, h: 40 });
    expect(rects[9].x).toBeCloseTo(200 + 9 * DAY_SHADOW.sx);
    expect(rects[9].y).toBeCloseTo(300 + 9 * DAY_SHADOW.sy);
  });

  it("à noite o rack e a TV não fazem sombra", () => {
    expect(shadowRects([block("rack", 900, 400, 30), block("tv", 900, 380, 20)], true)).toHaveLength(0);
  });

  it("à noite, longe da TV (mais de 700 px), sem sombra", () => {
    expect(shadowRects([block("sapateira", 0, 0, 10)], true)).toHaveLength(0);
  });
});
