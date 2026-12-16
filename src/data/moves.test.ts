import { describe, expect, it } from "vitest";
import { getCharacter } from "./characters";
import { BASIC, ENERGY_SOURCES, jumpStats, moveIn, movesFor, SLOTS, type FighterId } from "./moves";

const CATS: FighterId[] = ["chico", "nezuko", "neskau", "cabral", "coraline"];

describe("moves.json", () => {
  it.each(CATS)("%s tem os 4 slots, com a Patada como padrão", (cat) => {
    const moves = movesFor(cat);
    expect(moves.map((m) => m.slot)).toEqual(SLOTS);
    expect(moves[0].id).toBe("patada");
    expect(moves[0].cat).toBe(cat);
  });

  it.each(CATS)("os golpes 1, 2 e especial de %s são as habilidades ativas da spec 001", (cat) => {
    const abilities = getCharacter(cat)
      .abilities.filter((a) => a.type !== "Passiva")
      .map((a) => a.name);
    const names = movesFor(cat)
      .slice(1)
      .map((m) => m.ability);
    expect(names).toEqual(abilities);
  });

  it("todo especial é carregado por Energia", () => {
    for (const cat of CATS) expect(moveIn(cat, "especial").recharge.type).toBe("energia");
  });

  it("cada gato tem os números do salto", () => {
    for (const cat of CATS) {
      const j = jumpStats(cat);
      expect(j.height).toBeGreaterThan(0);
      expect(j.height).toBeLessThanOrEqual(32);
      expect(j.airMs).toBeGreaterThan(0);
    }
  });
});

describe("especiais de 10 s (spec 015)", () => {
  it("Tempestade de Pelos: 10 acertos de 6, os mesmos 60 de antes espalhados em 10 s", () => {
    const storm = moveIn("nezuko", "especial");
    expect(storm.id).toBe("tempestade-de-pelos");
    expect(storm.ticks).toBe(10);
    expect(storm.damageBase).toBe(6);
    expect((storm.ticks ?? 0) * (storm.damageBase as number)).toBe(60);
  });

  it("os textos dos especiais dizem 10 s", () => {
    for (const cat of CATS) {
      const text = (moveIn(cat, "especial").effects ?? []).join(" ");
      expect(text).toMatch(/10 s/);
      expect(text).not.toMatch(/\b[345] s\b/);
    }
  });
});

describe("Cabral e Coraline (spec 027)", () => {
  it("o Surto Laranja bate a cada ~0,35 s nos 10 s", () => {
    const surto = moveIn("cabral", "especial");
    expect(surto.id).toBe("surto-laranja");
    expect(10 / (surto.ticks ?? 1)).toBeCloseTo(0.36, 1);
    expect(surto.radius).toBe(52);
  });

  it("os golpes têm os formatos já existentes (sem formato novo)", () => {
    expect(movesFor("cabral").map((m) => m.shape)).toEqual(["melee", "line", "circle_target", "self"]);
    expect(movesFor("coraline").map((m) => m.shape)).toEqual(["melee", "line", "cone", "self"]);
  });

  it("os novos gatos têm fonte de Energia, salto e 3ª patada", () => {
    expect(ENERGY_SOURCES.allrounder.label).toBe("Batendo");
    expect(ENERGY_SOURCES.support.label).toBe("Cuidando");
    expect(jumpStats("cabral")).toMatchObject({ height: 14, airMs: 450, distance: 56 });
    expect(jumpStats("coraline")).toMatchObject({ height: 14, airMs: 460, distance: 56 });
    expect(BASIC.boosted.cabral).toMatch(/^Garrada Larga/);
    expect(BASIC.boosted.coraline).toMatch(/^Patada Protetora/);
  });
});

describe("golpe rápido de cada gato", () => {
  it("Barrigada, Unhada e Arranque voltam em 4 s", () => {
    expect(moveIn("chico", "golpe1").recharge.seconds).toBe(4);
    expect(moveIn("nezuko", "golpe2").recharge.seconds).toBe(4);
    expect(moveIn("neskau", "golpe1").recharge.seconds).toBe(4);
  });

  it("a Unhada fora da Camuflagem não mata uma barata com um golpe só", () => {
    // 50 × (Garra 75 / 60) × (1 − 20/120) ≈ 52, contra 60 de HP.
    const unhada = moveIn("nezuko", "golpe2").damageBase as number;
    expect(unhada * (75 / 60) * (1 - 20 / 120)).toBeLessThan(60);
  });
});
