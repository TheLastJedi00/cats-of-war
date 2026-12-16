import { describe, expect, it } from "vitest";
import { MOVES_DATA } from "./moves";
import {
  FLOOR_BOUNDS,
  furniture,
  HOUSE,
  ITEMS,
  LEVEL_Z,
  messLabel,
  MESS_TOTAL,
  isPhysical,
  pxRect,
  ROACH_ENTRIES,
  ROOM_H,
  ROOM_W,
  TILE,
} from "./house";

const inside = (x: number, y: number) => x >= FLOOR_BOUNDS.x0 && x <= FLOOR_BOUNDS.x1 && y >= FLOOR_BOUNDS.y0 && y <= FLOOR_BOUNDS.y1;

describe("a sala (house.json)", () => {
  it("tem 64×30 tiles de 32 px", () => {
    expect(TILE).toBe(32);
    expect([ROOM_W, ROOM_H]).toEqual([2048, 960]);
  });

  it("três alturas: chão, móvel baixo e móvel alto", () => {
    expect(LEVEL_Z).toEqual([0, 16, 30]);
  });

  it("acha os móveis pelo id e converte retângulos para px", () => {
    expect(furniture("mesa").rect).toEqual([14, 10, 18, 8]);
    expect(pxRect([14, 10, 18, 8])).toEqual({ x: 448, y: 320, w: 576, h: 256 });
    expect(() => furniture("piano")).toThrow();
  });

  it("4 cadeiras, jarro e TV tombam; mesa, sofá e toca não", () => {
    const tippable = HOUSE.furniture.filter((f) => f.tip).map((f) => f.id);
    expect(tippable).toEqual(["cadeira1", "cadeira2", "cadeira3", "cadeira4", "rack", "planta"]);
  });

  it("baratas entram pela porta, janela e cozinha, dentro da sala", () => {
    expect(ROACH_ENTRIES.map((e) => e.id)).toEqual(["porta", "janela", "cozinha"]);
    for (const e of ROACH_ENTRIES) {
      expect(e.at.x).toBeGreaterThan(0);
      expect(e.at.x).toBeLessThan(ROOM_W);
      expect(inside(e.home.x, e.home.y), e.id).toBe(true);
    }
  });

  it("gatos nascem no chão, dentro da sala", () => {
    expect(HOUSE.catSpawn).toHaveLength(5);
    for (const [x, y] of HOUSE.catSpawn) expect(inside(x * TILE, y * TILE)).toBe(true);
  });

  it("itens pequenos começam em cima do móvel que dizem, na altura dele", () => {
    expect(ITEMS.map((i) => i.kind)).toEqual(["copo", "copo", "copo", "controle", "controle", "chinelo", "chinelo"]);
    for (const it of ITEMS) {
      const x = it.at[0] * TILE;
      const y = it.at[1] * TILE;
      if (!it.on) {
        expect(it.level).toBe(0);
        expect(inside(x, y)).toBe(true);
        continue;
      }
      const top = furniture(it.on).top.find((t) => t.level === it.level);
      expect(top, it.id).toBeDefined();
      const r = pxRect(top!.rect);
      expect(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h, it.id).toBe(true);
    }
  });

  it("pesos da bagunça somam 100 com tudo derrubado uma vez", () => {
    expect(MESS_TOTAL).toBe(100);
  });

  it("faixas do medidor", () => {
    expect(messLabel(0)).toBe("Arrumada");
    expect(messLabel(19)).toBe("Arrumada");
    expect(messLabel(20)).toBe("Bagunçada");
    expect(messLabel(45)).toBe("Zoneada");
    expect(messLabel(100)).toBe("Destruída");
  });

  it("os 8 golpes físicos estão marcados no moves.json", () => {
    const marked = MOVES_DATA.moves.filter((m) => m.physical).map((m) => m.id);
    expect(marked.sort()).toEqual([...HOUSE.physicalMoves.ids].sort());
    expect(isPhysical("barrigada")).toBe(true);
    expect(isPhysical("miado-trovao")).toBe(false);
    expect(isPhysical("patada")).toBe(false);
    expect(isPhysical("bote-na-presa")).toBe(true);
    expect(isPhysical("presente-da-rua")).toBe(false);
  });

  it("os arranhadores do treino (um por gato) ficam no chão, dentro da sala", () => {
    expect(HOUSE.trainingPosts).toHaveLength(5);
    for (const [x, y] of HOUSE.trainingPosts) expect(inside(x * TILE, y * TILE)).toBe(true);
  });

  it("o Cabral, grande como o Chico, não cabe embaixo do sofá (spec 027)", () => {
    expect(furniture("sofa").under?.[0].blocks).toEqual(["chico", "cabral"]);
  });
});
