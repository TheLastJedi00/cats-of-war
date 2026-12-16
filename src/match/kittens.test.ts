import { describe, expect, it } from "vitest";
import { getCharacter } from "../data/characters";
import { fighterStats } from "../combat/formulas";
import { KITTEN_EVERY_S, KITTEN_R, KITTEN_S, kittenDamage, kittenPartners, Litter, type KittenCat } from "./kittens";

const cat = (uid: string, x = 100, y = 100, o: Partial<KittenCat> = {}): KittenCat => ({ uid, x, y, level: 0, fainted: false, ...o });

describe("Ninhada em Ação: quantos filhotes e com quem (spec 027)", () => {
  it("1 filhote por aliado de pé", () => {
    expect(kittenPartners("cora", [cat("cora"), cat("b"), cat("a")])).toEqual(["a", "b"]);
    expect(kittenPartners("cora", [cat("cora"), cat("a"), cat("b", 0, 0, { fainted: true })])).toEqual(["a"]);
  });

  it("no solo (sem aliados), 2 ficam com a própria Coraline", () => {
    expect(kittenPartners("cora", [cat("cora")])).toEqual(["cora", "cora"]);
  });

  it("no máximo 3 na partida", () => {
    expect(kittenPartners("cora", ["cora", "a", "b", "c", "d"].map((u) => cat(u)))).toHaveLength(3);
  });
});

describe("Ninhada em Ação: seguir e bater (spec 027)", () => {
  it("segue o parceiro na mesma altura", () => {
    const l = new Litter("cora", 0, [cat("cora"), cat("a", 300, 200, { level: 1 })]);
    l.step(0.1, [cat("cora"), cat("a", 320, 210, { level: 1 })], []);
    const k = l.kittens[0];
    expect(k.level).toBe(1);
    expect(Math.hypot(k.x - 320, k.y - 210)).toBeLessThan(24);
  });

  it("bate na barata a até 44 px a cada 0,6 s, só na mesma altura", () => {
    const l = new Litter("cora", 0, [cat("cora")]);
    const cats = [cat("cora", 100, 100)];
    const k = l.kittens[0];
    l.step(0.01, cats, []);
    const near = { id: "r1", x: k.x + KITTEN_R - 4, y: k.y, level: 0 as const };
    const high = { id: "r2", x: k.x, y: k.y, level: 1 as const };
    expect(l.step(0.3, cats, [near, high])).toEqual([]);
    const s = l.step(KITTEN_EVERY_S, cats, [near, high]);
    expect(s.filter((x) => x.kitten === 0)).toEqual([{ kitten: 0, target: "r1" }]);
    expect(l.step(KITTEN_EVERY_S + 0.3, cats, [near]).filter((x) => x.kitten === 0)).toEqual([]);
    expect(l.step(2 * KITTEN_EVERY_S, cats, [near]).filter((x) => x.kitten === 0)).toHaveLength(1);
  });

  it("some depois de 10 s", () => {
    const l = new Litter("cora", 5, [cat("cora")]);
    expect(l.done(5 + KITTEN_S - 0.1)).toBe(false);
    expect(l.done(5 + KITTEN_S)).toBe(true);
    expect(l.step(5 + KITTEN_S + 1, [cat("cora")], [{ id: "r", x: 100, y: 100, level: 0 }])).toEqual([]);
  });

  it("parceiro desmaiou ou saiu: passa para outro gato de pé, igual em todos os navegadores", () => {
    const start = [cat("cora"), cat("a"), cat("b")];
    const l1 = new Litter("cora", 3, start);
    const l2 = new Litter("cora", 3, start);
    const after = [cat("cora"), cat("b"), cat("a", 0, 0, { fainted: true })];
    l1.step(4, after, []);
    l2.step(4, [...after].reverse(), []);
    expect(l1.kittens[0].partner).not.toBe("a");
    expect(l1.kittens.map((k) => k.partner)).toEqual(l2.kittens.map((k) => k.partner));
  });

  it("um gato pode ficar com até 3 filhotes", () => {
    const l = new Litter("cora", 0, ["cora", "a", "b", "c"].map((u) => cat(u)));
    l.step(1, [cat("cora", 0, 0, { fainted: true }), cat("a")], []);
    expect(l.kittens.map((k) => k.partner)).toEqual(["a", "a", "a"]);
  });
});

describe("dano do filhote (spec 027)", () => {
  it("usa a Garra e o crítico da Coraline", () => {
    const s = fighterStats(getCharacter("coraline").stats);
    expect(kittenDamage(0, () => 0.99)).toEqual({ damage: Math.round(28 * s.damageMul), crit: false });
    expect(kittenDamage(0, () => 0).crit).toBe(true);
  });
});
