import { describe, expect, it } from "vitest";
import { getCharacter } from "../data/characters";
import { moveIn } from "../data/moves";
import { CatFighter } from "./CatFighter";

const make = (id: "chico" | "nezuko" | "neskau") => new CatFighter(getCharacter(id));
const noCrit = () => 0.99;
const always = () => 0;
const target = { reduction: 0 };

describe("Couro de Rua (Chico)", () => {
  it("com menos de 50% de HP recebe 15% menos dano", () => {
    const c = make("chico");
    const full = c.takeHit(100, 0).damage;
    c.hp = c.stats.hp * 0.4;
    const low = c.takeHit(100, 0).damage;
    expect(low).toBe(Math.round(100 * 0.85 * (1 - c.stats.reduction)));
    expect(low).toBeLessThan(full);
  });
});

describe("escudo", () => {
  it("Miado Trovão dá escudo de 15% do HP máximo, que absorve o dano antes do HP", () => {
    const c = make("chico");
    c.confirm(moveIn("chico", "golpe2"), 0);
    expect(c.shield).toBe(Math.round(c.stats.hp * 0.15));
    const hp = c.hp;
    const r = c.takeHit(100, 1);
    expect(r).toMatchObject({ damage: 0, absorbed: Math.round(100 * (1 - c.stats.reduction)) });
    expect(c.hp).toBe(hp);
    expect(c.shield).toBe(Math.round(c.stats.hp * 0.15) - r.absorbed);
  });
});

describe("Pelúcia Silenciosa (Nezuko)", () => {
  it("entra em Camuflagem depois de 2 s sem combate", () => {
    const n = make("nezuko");
    n.tick(1.9, 1.9, 0);
    expect(n.camo).toBe(false);
    n.tick(2, 0.1, 0);
    expect(n.camo).toBe(true);
  });

  it("atacar revela; o crítico saindo da Camuflagem vale ×2", () => {
    const n = make("nezuko");
    n.tick(2, 2, 0);
    const r = n.hit(target, 100, 2, {}, always);
    expect(r.crit).toBe(true);
    expect(r.damage).toBe(Math.round(100 * n.stats.damageMul * 2));
    expect(n.camo).toBe(false);
  });

  it("Unhada saindo da Camuflagem é sempre crítico", () => {
    const n = make("nezuko");
    n.tick(2, 2, 0);
    expect(n.hit(target, 70, 2, { critFromCamo: true }, noCrit).crit).toBe(true);
    expect(n.hit(target, 70, 2.1, { critFromCamo: true }, noCrit).crit).toBe(false);
  });

  it("receber dano revela", () => {
    const n = make("nezuko");
    n.tick(2, 2, 0);
    n.takeHit(10, 2.5);
    expect(n.camo).toBe(false);
  });

  it("Sumiço: invisível 3 s, +20% de velocidade, e a recarga conta depois", () => {
    const n = make("nezuko");
    const base = n.speed(0);
    n.confirm(moveIn("nezuko", "golpe1"), 0);
    expect(n.invisible(1)).toBe(true);
    expect(n.speed(1)).toBeCloseTo(base * 1.2);
    expect(n.cd.ready("sumico", 10.9)).toBe(false);
    expect(n.cd.ready("sumico", 11)).toBe(true);
  });
});

describe("Zoomies (Neskau)", () => {
  it("cada segundo andando dá 1 de Embalo, até 5", () => {
    const k = make("neskau");
    for (let t = 1; t <= 7; t++) k.tick(t, 1, 10);
    expect(k.embalo).toBe(5);
  });

  it("parada não ganha Embalo", () => {
    const k = make("neskau");
    k.tick(1, 1, 0);
    expect(k.embalo).toBe(0);
  });

  it("perde 2 acúmulos ao receber dano", () => {
    const k = make("neskau");
    k.embalo = 4;
    k.takeHit(10, 0);
    expect(k.embalo).toBe(2);
  });

  it("Embalo aumenta o dano", () => {
    const k = make("neskau");
    const a = k.hit(target, 100, 0, {}, noCrit).damage;
    k.embalo = 5;
    expect(k.hit(target, 100, 0, {}, noCrit).damage).toBe(Math.round(a * 1.15));
  });
});

describe("fontes de Energia", () => {
  it("todos ganham +1 por segundo", () => {
    const c = make("chico");
    c.tick(5, 5, 0);
    expect(c.energy).toBeCloseTo(5);
  });

  it("Tank: +1 a cada 10 de dano recebido (antes da redução)", () => {
    const c = make("chico");
    c.takeHit(60, 0);
    expect(c.energy).toBeCloseTo(6);
  });

  it("Stealth: +6 por crítico e +2/s camuflada", () => {
    const n = make("nezuko");
    n.hit(target, 10, 0, {}, always);
    expect(n.energy).toBeCloseTo(6);
    n.tick(2, 2, 0); // entra em Camuflagem no fim
    n.tick(3, 1, 0);
    expect(n.energy).toBeCloseTo(6 + 3 + 2);
  });

  it("Speedster: +1 a cada 40 px percorridos", () => {
    const k = make("neskau");
    k.tick(0.5, 0.5, 100);
    expect(k.energy).toBeCloseTo(0.5 + 2);
  });

  it("especial só fica pronto com a barra cheia", () => {
    const c = make("chico");
    expect(c.use("especial", 0).kind).toBe("not_ready");
    c.cd.energy.add(100);
    expect(c.use("especial", 0).kind).toBe("fire");
  });
});

describe("terceira patada", () => {
  it("sai potencializada a cada 3 e respeita o intervalo", () => {
    const c = make("chico");
    const patada = moveIn("chico", "padrao");
    expect(c.confirm(patada, 0).boosted).toBe(false);
    expect(c.use("padrao", 0.4).kind).toBe("not_ready");
    expect(c.use("padrao", 0.5).kind).toBe("fire");
    expect(c.confirm(patada, 1).boosted).toBe(false);
    expect(c.confirm(patada, 2).boosted).toBe(true);
  });

  it("Patada Elétrica da Neskau dá +1 de Embalo", () => {
    const k = make("neskau");
    const patada = moveIn("neskau", "padrao");
    k.confirm(patada, 0);
    k.confirm(patada, 1);
    k.confirm(patada, 2);
    expect(k.embalo).toBe(1);
  });
});

describe("segurar e salto", () => {
  it("Barrigada: apertar começa a carga, soltar dispara com a carga", () => {
    const c = make("chico");
    expect(c.use("golpe1", 0).kind).toBe("hold");
    expect(c.speed(0.1)).toBeCloseTo(c.stats.speed * 0.5);
    const r = c.release("golpe1", 0.4);
    expect(r?.kind).toBe("fire");
    expect(r && r.kind === "fire" ? r.held : 0).toBeCloseTo(0.5);
  });

  it("golpe apertado no ar sai no pouso", () => {
    const c = make("chico");
    expect(c.startJump({ x: 1, y: 0 }, 0)).toBe(true);
    expect(c.use("golpe2", 0).kind).toBe("queued");
    let queued = null;
    for (let i = 0; i < 60 && !queued; i++) queued = c.stepJump(1 / 60).queued;
    expect(queued).toBe("golpe2");
    expect(c.jumping).toBe(false);
  });

  it("salto respeita a recarga de 1 s (spec 015)", () => {
    const c = make("chico");
    c.startJump({ x: 0, y: 0 }, 0);
    for (let i = 0; i < 60; i++) c.stepJump(1 / 60);
    expect(c.startJump({ x: 0, y: 0 }, 0.95)).toBe(false);
    expect(c.startJump({ x: 0, y: 0 }, 1)).toBe(true);
  });
});

describe("Muralha de Pelos e Três da Manhã", () => {
  it("Muralha: 10 s imune a empurrão e devolve 30% do dano (spec 015)", () => {
    const c = make("chico");
    c.cd.energy.add(100);
    c.confirm(moveIn("chico", "especial"), 0);
    expect(c.knockbackImmune(9.9)).toBe(true);
    expect(c.takeHit(60, 1).reflect).toBe(18);
    expect(c.takeHit(60, 9.5).reflect).toBe(18);
    expect(c.knockbackImmune(10.1)).toBe(false);
    expect(c.takeHit(60, 10.1).reflect).toBe(0);
  });

  it("Três da Manhã: hiperativa por 10 s (spec 015)", () => {
    const k = make("neskau");
    k.cd.energy.add(100);
    k.confirm(moveIn("neskau", "especial"), 0);
    expect(k.hyper(9.9)).toBe(true);
    expect(k.hyper(10.1)).toBe(false);
  });

  it("Três da Manhã: Embalo no máximo e recargas 50% mais rápidas", () => {
    const k = make("neskau");
    k.cd.energy.add(100);
    k.confirm(moveIn("neskau", "especial"), 0);
    expect(k.embalo).toBe(5);
    k.confirm(moveIn("neskau", "golpe2"), 1);
    expect(k.cd.ready("miau-miau-miau", 5)).toBe(true);
  });
});

describe("salto nas almofadas do sofá (spec 008)", () => {
  it("vai mais longe, fica mais no ar e sobe mais", () => {
    const normal = new CatFighter(getCharacter("neskau"));
    const sofa = new CatFighter(getCharacter("neskau"));
    normal.startJump({ x: 1, y: 0 }, 0);
    sofa.startJump({ x: 1, y: 0 }, 0, { distance: 1.5, air: 1.25, height: 1.6 });
    const run = (f: CatFighter) => {
      let dx = 0;
      let top = 0;
      let steps = 0;
      while (f.jumping) {
        const { step } = f.stepJump(1 / 120);
        dx += step!.dx;
        top = Math.max(top, step!.z);
        steps++;
      }
      return { dx, top, steps };
    };
    const a = run(normal);
    const b = run(sofa);
    expect(b.dx).toBeCloseTo(a.dx * 1.5, 0);
    expect(b.top).toBeCloseTo(a.top * 1.6, 0);
    expect(b.steps).toBeGreaterThan(a.steps);
  });
});

describe("desmaio (partida, spec 009)", () => {
  it("no treino o HP para em 1", () => {
    const c = make("neskau");
    c.takeHit(99999, 0);
    expect(c.hp).toBe(1);
    expect(c.fainted).toBe(false);
  });

  it("na partida chega a 0 e o gato desmaia", () => {
    const c = make("neskau");
    c.minHp = 0;
    c.takeHit(99999, 0);
    expect(c.hp).toBe(0);
    expect(c.fainted).toBe(true);
  });

  it("volta com o HP cheio, sem escudo, sem Embalo e sem golpe guardado", () => {
    const c = make("chico");
    c.minHp = 0;
    c.shield = 40;
    c.takeHit(99999, 0);
    c.revive();
    expect(c.hp).toBe(c.stats.hp);
    expect(c.shield).toBe(0);
    expect(c.fainted).toBe(false);
    expect(c.holding).toBeNull();
  });
});
