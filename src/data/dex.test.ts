import { describe, expect, it } from "vitest";
import { CHARACTERS } from "./characters";
import { catDerived, damageLabel, dexCats, dexMobs, dexNumber, rechargeLabel, shapeLabel, slotKey, slotLabel, wrapIndex } from "./dex";
import { BASIC, moveIn } from "./moves";

describe("dex", () => {
  it("lista os gatos na ordem do número", () => {
    expect(dexCats().map((c) => c.number)).toEqual([...CHARACTERS].map((c) => c.number).sort((a, b) => a - b));
  });

  it("lista os mobs hostis catalogados", () => {
    expect(dexMobs().map((m) => m.id)).toEqual(["barata", "mariposa"]);
  });

  it("formata o número da entrada", () => {
    expect(dexNumber(1, "cat")).toBe("#001");
    expect(dexNumber(12, "cat")).toBe("#012");
    expect(dexNumber(1, "mob")).toBe("#M01");
  });

  it("anda na lista com volta", () => {
    expect(wrapIndex(0, -1, 3)).toBe(2);
    expect(wrapIndex(2, 1, 3)).toBe(0);
    expect(wrapIndex(1, 1, 3)).toBe(2);
    expect(wrapIndex(0, 1, 0)).toBe(0);
  });

  it("descreve o formato de cada golpe", () => {
    expect(shapeLabel(BASIC)).toBe("Corpo a corpo · 28 px");
    expect(shapeLabel(moveIn("chico", "golpe1"))).toBe("Linha · 64 a 128 px");
    expect(shapeLabel(moveIn("chico", "golpe2"))).toBe("Área ao redor · raio 96 px");
    expect(shapeLabel(moveIn("nezuko", "golpe2"))).toBe("Alvo · até 128 px");
    expect(shapeLabel(moveIn("nezuko", "especial"))).toBe("Área a distância · raio 72 px, até 140 px");
    expect(shapeLabel(moveIn("neskau", "golpe2"))).toBe("Cone de 70° · 40 px");
    expect(shapeLabel(moveIn("neskau", "especial"))).toBe("Em si mesmo");
  });

  it("descreve o carregamento", () => {
    expect(rechargeLabel(BASIC)).toBe("Intervalo pela Agilidade");
    expect(rechargeLabel(moveIn("chico", "golpe1"))).toBe("Segurar · recarga 4 s");
    expect(rechargeLabel(moveIn("chico", "golpe2"))).toBe("Recarga 10 s");
    expect(rechargeLabel(moveIn("nezuko", "golpe1"))).toBe("Recarga 8 s depois do efeito");
    expect(rechargeLabel(moveIn("neskau", "golpe1"))).toBe("2 cargas · 4 s cada");
    expect(rechargeLabel(moveIn("neskau", "especial"))).toBe("Energia");
  });

  it("descreve o dano base", () => {
    expect(damageLabel(BASIC)).toBe("30");
    expect(damageLabel(moveIn("chico", "golpe1"))).toBe("60 a 100");
    expect(damageLabel(moveIn("nezuko", "especial"))).toBe("6 × 10");
    expect(damageLabel(moveIn("neskau", "golpe2"))).toBe("14 × 5");
    expect(damageLabel(moveIn("chico", "especial"))).toBeNull();
  });

  it("dá nome e tecla de cada slot", () => {
    expect(slotLabel("padrao")).toBe("Padrão");
    expect(slotLabel("especial")).toBe("Especial");
    expect(slotKey("golpe1")).toBe("K");
  });

  it("calcula os valores derivados como a spec 001", () => {
    const chico = catDerived(CHARACTERS.find((c) => c.id === "chico")!);
    expect(chico).toMatchObject({ hp: 870, reduction: 47, speed: 122, detection: 124, crit: 15 });
    const nezuko = catDerived(CHARACTERS.find((c) => c.id === "nezuko")!);
    expect(nezuko.detection).toBe(46);
  });

  it("calcula os valores derivados do Cabral e da Coraline (spec 027)", () => {
    const cabral = catDerived(CHARACTERS.find((c) => c.id === "cabral")!);
    expect(cabral).toMatchObject({ hp: 690, reduction: 38, speed: 158, detection: 124, crit: 16.5 });
    const coraline = catDerived(CHARACTERS.find((c) => c.id === "coraline")!);
    expect(coraline).toMatchObject({ hp: 720, reduction: 38, speed: 152, detection: 106, crit: 24 });
  });
});
