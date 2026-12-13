import { describe, expect, it } from "vitest";
import { getCharacter } from "../data/characters";
import { getMob, mobAttack } from "../data/mobs";
import { CatFighter } from "./CatFighter";
import { mobHitOnCat, patadaOnMob, patadasToDefeat } from "./mobDamage";

const barata = getMob("barata");
const bite = mobAttack(barata, "mordida");
const charge = mobAttack(barata, "investida");

describe("dano entre gatos e mobs", () => {
  it.each([
    ["chico", 25, 3, 5, 9],
    ["nezuko", 31, 2, 7, 12],
    ["neskau", 25, 3, 7, 13],
  ])("%s: patada %i, %i patadas, mordida %i, investida %i (tabela da spec 007)", (id, pat, hits, b, c) => {
    const cat = getCharacter(id);
    expect(patadaOnMob(cat, barata)).toBe(pat);
    expect(patadasToDefeat(cat, barata)).toBe(hits);
    expect(mobHitOnCat(bite.damageBase, cat)).toBe(b);
    expect(mobHitOnCat(charge.damageBase, cat)).toBe(c);
  });

  it("o dano do mob nunca fica abaixo de 1", () => {
    expect(mobHitOnCat(1, getCharacter("chico"))).toBe(1);
  });

  it("bate com o dano que o gato recebe em combate (Pelagem)", () => {
    for (const id of ["chico", "nezuko", "neskau"]) {
      const f = new CatFighter(getCharacter(id));
      expect(f.takeHit(charge.damageBase, 0).damage).toBe(mobHitOnCat(charge.damageBase, getCharacter(id)));
    }
  });
});
