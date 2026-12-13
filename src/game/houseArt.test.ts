import { afterEach, describe, expect, it, vi } from "vitest";
import { furniture, HOUSE, LEVEL_Z, TILE } from "../data/house";

/** Canvas de mentira: só guarda o tamanho (o jsdom não desenha). */
function fakeCanvas() {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  return { width: 0, height: 0, getContext: () => ctx };
}

describe("arte da sala (scripts/sprites/house.js)", () => {
  afterEach(() => vi.restoreAllMocks());

  async function load() {
    vi.spyOn(document, "createElement").mockImplementation(() => fakeCanvas() as unknown as HTMLElement);
    vi.resetModules();
    return (await import("./houseArt")).houseArt();
  }

  it("cada móvel vira um canvas do tamanho do retângulo, mais a altura e a sombra", async () => {
    const art = await load();
    for (const id of ["sapateira", "mesa", "toca", "rack"]) {
      const f = furniture(id);
      const s = art.furnitureSprite(f);
      expect(s.c.width, id).toBe(f.rect[2] * TILE + art.SH);
      expect(s.c.height, id).toBe(f.rect[3] * TILE - s.oy + art.SH);
    }
  });

  it("a sapateira e as cadeiras têm a altura do móvel baixo; a mesa, a do alto", async () => {
    const art = await load();
    expect(art.furnitureSprite(furniture("sapateira")).oy).toBe(-LEVEL_Z[1]);
    expect(art.furnitureSprite(furniture("mesa")).oy).toBe(-LEVEL_Z[2]);
  });

  it("o rack entrega a TV à parte, na frente dele", async () => {
    const art = await load();
    const rack = furniture("rack");
    const s = art.furnitureSprite(rack);
    expect(s.tv).toBeDefined();
    expect(s.tv!.sortY).toBeGreaterThanOrEqual((rack.tv![1] + rack.tv![3]) * TILE - 1);
  });

  it("estados quebrados: cadeira tombada, planta caída e TV no chão", async () => {
    const art = await load();
    expect(art.chairTippedSprite(1).c.width).toBeGreaterThan(4 * TILE);
    expect(art.plantFallenSprite(-1).c.width).toBeGreaterThan(0);
    const fallen = furniture("rack").tip!.fallen!;
    expect(art.tvFallenSprite(fallen).c.width).toBe(fallen[2] * TILE + art.SH);
    expect(HOUSE.size.w).toBe(64);
  });
});
