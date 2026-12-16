import { describe, expect, it } from "vitest";
import { ItemField, ITEM_LIFE_S, ITEM_MAX, itemHeal, type FloorItem } from "./items";

const item = (o: Partial<FloorItem> = {}): FloorItem => ({ id: "a", owner: "u1", kind: "caca", v: 0, x: 100, y: 100, level: 0, t: 0, ...o });

describe("itens no chão da Coraline (spec 027)", () => {
  it("caça cura 12% do HP máximo; petisco cura 25 HP", () => {
    expect(itemHeal("caca", 870)).toBe(104);
    expect(itemHeal("petisco", 870)).toBe(25);
  });

  it("caça fica 8 s no chão e petisco 6 s", () => {
    const f = new ItemField();
    f.add(item({ id: "c", kind: "caca", t: 0 }));
    f.add(item({ id: "p", kind: "petisco", t: 0 }));
    expect(f.expire(5.9)).toEqual([]);
    expect(f.expire(ITEM_LIFE_S.petisco + 0.1).map((i) => i.id)).toEqual(["p"]);
    expect(f.expire(ITEM_LIFE_S.caca + 0.1).map((i) => i.id)).toEqual(["c"]);
    expect(f.list()).toEqual([]);
  });

  it("no máximo 3 no chão: um novo faz o mais antigo sumir", () => {
    const f = new ItemField();
    for (let i = 0; i < ITEM_MAX; i++) expect(f.add(item({ id: `i${i}`, t: i }))).toEqual([]);
    expect(f.add(item({ id: "novo", t: 5 })).map((i) => i.id)).toEqual(["i0"]);
    expect(f.list().map((i) => i.id)).toEqual(["i1", "i2", "novo"]);
  });

  it("pega quem passa por cima (16 px), na mesma altura", () => {
    const f = new ItemField();
    f.add(item({ x: 100, y: 100, level: 0 }));
    expect(f.under(130, 100, 0, 1)).toBeNull();
    expect(f.under(112, 105, 1, 1)).toBeNull();
    expect(f.under(112, 105, 0, 1)?.id).toBe("a");
  });

  it("só um gato come cada item", () => {
    const f = new ItemField();
    f.add(item());
    expect(f.take("a", "u2")).toBe(true);
    expect(f.take("a", "u3")).toBe(false);
    expect(f.under(100, 100, 0, 1)).toBeNull();
    expect(f.get("a")?.by).toBe("u2");
  });

  it("marcar quem comeu vindo da rede também tira do chão", () => {
    const f = new ItemField();
    f.add(item());
    f.add(item({ id: "a", by: "u3" }));
    expect(f.under(100, 100, 0, 1)).toBeNull();
  });
});
