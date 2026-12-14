import { describe, expect, it } from "vitest";
import { movesFor } from "../data/moves";
import { Cooldowns, Energy, ENERGY_MAX, FAST_RATE, holdProgress } from "./recharge";

const chico = () => new Cooldowns(movesFor("chico"));
const nezuko = () => new Cooldowns(movesFor("nezuko"));
const neskau = () => new Cooldowns(movesFor("neskau"));

describe("recarga simples", () => {
  it("usa e espera os segundos do golpe", () => {
    const cd = chico();
    expect(cd.ready("miado-trovao", 0)).toBe(true);
    cd.spend("miado-trovao", 0);
    expect(cd.ready("miado-trovao", 9.9)).toBe(false);
    expect(cd.ready("miado-trovao", 10)).toBe(true);
  });

  it("mostra quanto falta", () => {
    const cd = chico();
    cd.spend("miado-trovao", 2);
    expect(cd.view("miado-trovao", 6)).toMatchObject({ ready: false, left: 6, total: 10 });
  });

  it("encurta a recarga para no máximo 2 s (Unhada que derruba um mob)", () => {
    const cd = nezuko();
    cd.spend("unhada-na-sombra", 0);
    cd.cap("unhada-na-sombra", 0, 2);
    expect(cd.ready("unhada-na-sombra", 1.9)).toBe(false);
    expect(cd.ready("unhada-na-sombra", 2)).toBe(true);
  });

  it("não alonga uma recarga que já acaba antes", () => {
    const cd = nezuko();
    cd.spend("unhada-na-sombra", 0);
    cd.cap("unhada-na-sombra", 3.5, 2);
    expect(cd.ready("unhada-na-sombra", 4)).toBe(true);
  });

  it("zera a recarga (Unhada que derruba um gato)", () => {
    const cd = nezuko();
    cd.spend("unhada-na-sombra", 0);
    cd.reset("unhada-na-sombra");
    expect(cd.ready("unhada-na-sombra", 0.1)).toBe(true);
  });
});

describe("Patada (sem recarga)", () => {
  it("o próximo ataque espera o intervalo da Agilidade", () => {
    const cd = chico();
    cd.setAttack(1, 0.86);
    expect(cd.ready("patada", 1.5)).toBe(false);
    expect(cd.ready("patada", 1.86)).toBe(true);
  });
});

describe("segurar para carregar", () => {
  it("a carga vai de 0 a 1 em holdMs e para no máximo", () => {
    expect(holdProgress(0, 0.4, 800)).toBeCloseTo(0.5);
    expect(holdProgress(0, 2, 800)).toBe(1);
  });

  it("a recarga começa quando dispara", () => {
    const cd = chico();
    cd.spend("barrigada", 3);
    expect(cd.ready("barrigada", 6.9)).toBe(false);
    expect(cd.ready("barrigada", 7)).toBe(true);
  });
});

describe("cargas", () => {
  it("guarda 2 usos; cada carga volta em 4 s, uma de cada vez", () => {
    const cd = neskau();
    cd.spend("arranque", 0);
    cd.spend("arranque", 0.5);
    expect(cd.view("arranque", 0.5)).toMatchObject({ charges: 0, maxCharges: 2, ready: false });
    cd.tick(4);
    expect(cd.view("arranque", 4).charges).toBe(1);
    cd.tick(7.9);
    expect(cd.view("arranque", 7.9).charges).toBe(1);
    cd.tick(8);
    expect(cd.view("arranque", 8).charges).toBe(2);
  });

  it("com cargas sobrando, o golpe continua pronto", () => {
    const cd = neskau();
    cd.spend("arranque", 0);
    expect(cd.ready("arranque", 0)).toBe(true);
  });

  it("adiantar a recarga (Miau-Miau-Miau) traz a carga antes", () => {
    const cd = neskau();
    cd.spend("arranque", 0);
    cd.reduce("arranque", 0.4);
    cd.tick(3.6);
    expect(cd.view("arranque", 3.6).charges).toBe(2);
  });
});

describe("recarga após o efeito", () => {
  it("Sumiço: a recarga de 8 s só conta depois que o efeito acaba", () => {
    const cd = nezuko();
    cd.startAfter("sumico", 3);
    expect(cd.ready("sumico", 10.9)).toBe(false);
    expect(cd.ready("sumico", 11)).toBe(true);
  });
});

describe("recargas aceleradas (Três da Manhã)", () => {
  it("50% mais rápidas: os segundos são divididos por 1,5", () => {
    const cd = neskau();
    cd.spend("miau-miau-miau", 0, FAST_RATE);
    expect(cd.ready("miau-miau-miau", 4)).toBe(true);
  });

  it("vale também para as cargas", () => {
    const cd = neskau();
    cd.spend("arranque", 0, FAST_RATE);
    cd.tick(2.7, FAST_RATE);
    expect(cd.view("arranque", 2.7).charges).toBe(2);
  });
});

describe("Energia", () => {
  it("enche até 100 e o especial fica pronto", () => {
    const e = new Energy();
    e.add(60);
    expect(e.full).toBe(false);
    e.add(60);
    expect(e.value).toBe(ENERGY_MAX);
    expect(e.full).toBe(true);
  });

  it("gastar zera a barra; sem estar cheia, não gasta", () => {
    const e = new Energy();
    e.add(50);
    expect(e.spend()).toBe(false);
    expect(e.value).toBe(50);
    e.add(50);
    expect(e.spend()).toBe(true);
    expect(e.value).toBe(0);
  });

  it("o especial no Cooldowns segue a Energia", () => {
    const cd = chico();
    expect(cd.ready("muralha-de-pelos", 0)).toBe(false);
    cd.energy.add(100);
    expect(cd.ready("muralha-de-pelos", 0)).toBe(true);
    cd.spend("muralha-de-pelos", 0);
    expect(cd.energy.value).toBe(0);
  });
});
