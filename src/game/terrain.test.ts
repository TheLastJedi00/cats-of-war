import { describe, expect, it } from "vitest";
import { furniture, pxRect, TILE } from "../data/house";
import { hideState, inTvCone, Terrain, TV_TARGET, type Body } from "./terrain";

const T = TILE;
const at = (tx: number, ty: number, level = 0): Body => ({ x: tx * T, y: ty * T, level: level as Body["level"] });
const fresh = () => new Terrain();
const wrecked = (...ids: string[]) => new Terrain((id) => ids.includes(id));

describe("Terrain: altura no ponto", () => {
  it("chão fora dos móveis", () => {
    expect(fresh().supportAt(10 * T, 20 * T, 2)).toEqual({ level: 0, id: null });
  });

  it("cadeira é móvel baixo, mesa é móvel alto", () => {
    const t = fresh();
    expect(t.supportAt(18 * T, 8 * T, 2)).toEqual({ level: 1, id: "cadeira1" });
    expect(t.supportAt(20 * T, 14 * T, 2)).toEqual({ level: 2, id: "mesa" });
  });

  it("só conta até a altura pedida (o salto sobe uma altura)", () => {
    expect(fresh().supportAt(20 * T, 14 * T, 1).level).toBe(0);
  });

  it("sofá: assento baixo e encosto alto", () => {
    const t = fresh();
    expect(t.supportAt(45 * T, 6 * T, 2)).toEqual({ level: 1, id: "sofa" });
    expect(t.supportAt(45 * T, 3.7 * T, 2)).toEqual({ level: 2, id: "sofa" });
  });
});

describe("Terrain: andar, saltar e cair", () => {
  it("no chão, as pernas da mesa e o encosto do sofá bloqueiam", () => {
    const t = fresh();
    expect(t.blocked(14.5 * T, 10.5 * T, "nezuko")).toBe(true);
    expect(t.blocked(45 * T, 3.6 * T, "nezuko")).toBe(true);
    expect(t.blocked(20 * T, 14 * T, "nezuko")).toBe(false); // embaixo da mesa
  });

  it("o Chico não cabe embaixo do sofá", () => {
    const t = fresh();
    expect(t.blocked(45 * T, 6 * T, "chico")).toBe(true);
    expect(t.blocked(45 * T, 6 * T, "neskau")).toBe(false);
    expect(t.tight(45 * T, 6 * T, "chico")).toBe(true);
  });

  it("o jarro da planta é sólido", () => {
    expect(fresh().blocked(60 * T, 26.6 * T, "neskau")).toBe(true);
  });

  it("andando em cima, o móvel mais alto é parede", () => {
    const t = fresh();
    const b = at(45, 5, 1); // assento do sofá
    expect(t.walk(b, 45 * T, 4.2 * T, "neskau")).toBe("blocked");
    expect(b.level).toBe(1);
  });

  it("andar para fora da borda cai uma ou mais alturas", () => {
    const t = fresh();
    const b = at(31.8, 14, 2); // borda direita da mesa
    expect(t.walk(b, 32.3 * T, 14 * T, "neskau")).toBe("fell");
    expect(b.level).toBe(0);
  });

  it("descendo da mesa em cima de uma cadeira, pára na cadeira", () => {
    const t = fresh();
    const b = at(18, 10.1, 2);
    expect(t.walk(b, 18 * T, 9.8 * T, "nezuko")).toBe("fell");
    expect(b.level).toBe(1);
  });

  it("o salto pousa uma altura acima de onde saiu", () => {
    const t = fresh();
    expect(t.landLevel(18 * T, 8 * T, 0)).toBe(1);
    expect(t.landLevel(20 * T, 14 * T, 0)).toBe(0);
    expect(t.landLevel(20 * T, 14 * T, 1)).toBe(2);
  });

  it("no ar, bate na lateral de um móvel alto demais para o salto", () => {
    const t = fresh();
    const b = at(20, 18.2, 0);
    expect(t.fly(b, 20 * T, 17.9 * T, 0, "neskau")).toBe(false); // do chão não alcança a mesa
    expect(t.fly(b, 20 * T, 17.9 * T, 1, "neskau")).toBe(true);
  });

  it("no ar, passa por cima dos sólidos do chão", () => {
    const t = fresh();
    // O jarro da planta: no chão bloqueia; no ar, passa por cima.
    expect(t.fly(at(60, 28.2, 0), 60 * T, 26.7 * T, 0, "neskau", true)).toBe(true);
    expect(t.fly(at(60, 28.2, 0), 60 * T, 26.7 * T, 0, "neskau", false)).toBe(false); // ainda agachado
  });

  it("pousar dentro de um sólido empurra para trás, para fora dele", () => {
    const t = fresh();
    const b = at(14.5, 10.5, 0);
    t.land(b, 0, { x: 0, y: 1 }, "neskau");
    expect(t.blocked(b.x, b.y, "neskau")).toBe(false);
    expect(b.y).toBeLessThan(10.5 * T);
  });

  it("a TV e os fios no fundo do rack bloqueiam até em cima do rack", () => {
    const t = fresh();
    const b = at(45, 25, 1);
    expect(t.walk(b, 45 * T, 26.3 * T, "neskau")).toBe("blocked");
  });
});

describe("Terrain: a sala bagunçada", () => {
  it("cadeira tombada perde o tampo e a Sombra e vira obstáculo baixo de 4×2", () => {
    const t = wrecked("cadeira1");
    expect(t.supportAt(18 * T, 8 * T, 2).level).toBe(0);
    expect(t.shade(18 * T, 8 * T)).toBe(false);
    expect(t.blocked(18 * T, 7.5 * T, "neskau")).toBe(true);
    expect(t.blocked(18 * T, 6.5 * T, "neskau")).toBe(false);
  });

  it("quem estava em cima da cadeira cai ao andar", () => {
    const t = wrecked("cadeira1");
    const b = at(18, 8, 1);
    t.settle(b, "neskau");
    expect(b.level).toBe(0);
  });

  it("jarro quebrado deixa de ser sólido e a folhagem não esconde mais", () => {
    const t = wrecked("planta");
    expect(t.blocked(60 * T, 26.6 * T, "neskau")).toBe(false);
    expect(t.inPlant(60 * T, 25 * T)).toBe(false);
    expect(fresh().inPlant(60 * T, 25 * T)).toBe(true);
  });

  it("TV caída é obstáculo no chão na frente do rack", () => {
    const fallen = pxRect(furniture("rack").tip!.fallen!);
    const x = fallen.x + fallen.w / 2;
    const y = fallen.y + fallen.h / 2;
    expect(fresh().blocked(x, y, "neskau")).toBe(false);
    expect(wrecked("rack").blocked(x, y, "neskau")).toBe(true);
  });
});

describe("Esconder, Sombra e luz", () => {
  const base = { level: 0 as const, grounded: true, tvOn: false, revealed: false, invisible: false };

  it("dentro da sapateira, da toca e dos nichos do rack: Escondido", () => {
    const t = fresh();
    expect(hideState(t, { ...base, x: 2 * T, y: 10 * T, who: "neskau" })).toMatchObject({ hidden: true, cover: "Sapateira" });
    expect(hideState(t, { ...base, x: 59 * T, y: 6 * T, who: "chico" })).toMatchObject({ hidden: true, cover: "Toca dos gatos", toca: true });
    expect(hideState(t, { ...base, x: 45 * T, y: 24 * T, who: "nezuko" })).toMatchObject({ hidden: true, cover: "Rack com TV" });
  });

  it("embaixo do sofá e na folhagem: Escondido", () => {
    const t = fresh();
    expect(hideState(t, { ...base, x: 45 * T, y: 6 * T, who: "nezuko" })).toMatchObject({ hidden: true, cover: "Sofá" });
    expect(hideState(t, { ...base, x: 60 * T, y: 24.5 * T, who: "nezuko" })).toMatchObject({ hidden: true, cover: "Planta", plant: true });
  });

  it("em cima de um móvel não esconde", () => {
    expect(hideState(fresh(), { ...base, level: 1, x: 2 * T, y: 10 * T, who: "neskau" }).hidden).toBe(false);
  });

  it("no ar não esconde", () => {
    expect(hideState(fresh(), { ...base, grounded: false, x: 2 * T, y: 10 * T, who: "neskau" }).hidden).toBe(false);
  });

  it("embaixo da mesa e das cadeiras é Sombra", () => {
    const s = hideState(fresh(), { ...base, x: 20 * T, y: 14 * T, who: "neskau" });
    expect(s).toMatchObject({ hidden: false, shade: true });
  });

  it("a luz da TV ligada (do rack até a frente do sofá) anula o Escondido e o Sumiço", () => {
    const t = fresh();
    expect(hideState(t, { ...base, tvOn: true, x: 45 * T, y: 24 * T, who: "nezuko" })).toMatchObject({ hidden: false, lit: true });
    expect(hideState(t, { ...base, tvOn: true, invisible: true, x: 45 * T, y: 12 * T, who: "nezuko" })).toMatchObject({ hidden: false, lit: true });
    expect(hideState(t, { ...base, tvOn: true, x: 45 * T, y: 6 * T, who: "nezuko" }).hidden).toBe(true); // embaixo do sofá fica fora
  });

  it("atacar revela por um tempo: escondido, mas não Escondido", () => {
    expect(hideState(fresh(), { ...base, revealed: true, x: 2 * T, y: 10 * T, who: "neskau" }).hidden).toBe(false);
  });

  it("spec 030: o ponto que atrai a mariposa fica dentro do cone da TV", () => {
    expect(inTvCone(TV_TARGET.x, TV_TARGET.y)).toBe(true);
  });

  it("a luz não chega no móvel alto", () => {
    expect(fresh().lit(45 * T, 12 * T, 2, true)).toBe(false);
    expect(fresh().lit(45 * T, 23 * T, 1, true)).toBe(true);
    expect(fresh().lit(45 * T, 23 * T, 1, false)).toBe(false);
  });
});
