import { describe, expect, it } from "vitest";
import {
  clockLabel,
  currentHorde,
  ENTRY_IDS,
  HOUR_S,
  hordes,
  hordeStatus,
  leftToSpawn,
  makePlan,
  nextHorde,
  NIGHT_S,
  phaseAt,
  PREP_S,
  schedule,
  SPAWN_EVERY_S,
  spawnsBetween,
  TOTAL_ROACHES,
  warningAt,
  wavesText,
} from "./night";

const PLAN = makePlan(7);
/** Segundos desde o começo da partida para a hora `h:m` da noite. */
const at = (h: number, m = 0) => PREP_S + h * HOUR_S + m;

describe("relógio da noite", () => {
  it("10 s de Anoitecendo, 4 minutos de noite e depois amanhece", () => {
    expect(PREP_S).toBe(10);
    expect(NIGHT_S).toBe(240);
    expect(phaseAt(-1)).toBe("prep");
    expect(phaseAt(0)).toBe("prep");
    expect(phaseAt(9.9)).toBe("prep");
    expect(phaseAt(10)).toBe("night");
    expect(phaseAt(at(3, 59))).toBe("night");
    expect(phaseAt(at(4))).toBe("dawn");
    expect(phaseAt(at(5))).toBe("dawn");
  });

  it("1 minuto real é 1 hora: de 23:50 (Anoitecendo) a 04:00", () => {
    expect(clockLabel(0)).toBe("23:50");
    expect(clockLabel(5.5)).toBe("23:55");
    expect(clockLabel(at(0))).toBe("00:00");
    expect(clockLabel(at(1, 30))).toBe("01:30");
    expect(clockLabel(at(3, 59.9))).toBe("03:59");
    expect(clockLabel(at(4))).toBe("04:00");
    expect(clockLabel(at(6))).toBe("04:00");
  });

  it("horda atual e próxima", () => {
    expect(currentHorde(PLAN, 3)).toBeNull();
    expect(nextHorde(PLAN, 3)?.index).toBe(0);
    expect(currentHorde(PLAN, at(0))?.index).toBe(0);
    expect(nextHorde(PLAN, at(0))?.index).toBe(1);
    expect(currentHorde(PLAN, at(2, 30))?.index).toBe(2);
    expect(currentHorde(PLAN, at(3, 59))?.index).toBe(3);
    expect(nextHorde(PLAN, at(3))).toBeNull();
  });

  it("aviso nos 5 s antes de cada horda, com a contagem", () => {
    expect(warningAt(PLAN, at(0) - 6)).toBeNull();
    expect(warningAt(PLAN, at(0) - 5)).toMatchObject({ horde: { index: 0 }, secs: 5 });
    expect(warningAt(PLAN, at(0) - 0.4)).toMatchObject({ horde: { index: 0 }, secs: 1 });
    expect(warningAt(PLAN, at(0))).toBeNull();
    expect(warningAt(PLAN, at(2) - 3.2)).toMatchObject({ horde: { index: 2 }, secs: 4 });
    expect(warningAt(PLAN, at(3, 30))).toBeNull();
  });
});

describe("plano das hordas", () => {
  it("mesma seed, mesmo plano; a 1ª horda tem 1 entrada e a 2ª tem 2 diferentes", () => {
    for (let seed = 1; seed < 40; seed++) {
      const p = makePlan(seed);
      expect(makePlan(seed)).toEqual(p);
      expect(p.h1).toHaveLength(1);
      expect(p.h2).toHaveLength(2);
      expect(p.h2[0]).not.toBe(p.h2[1]);
      for (const e of [...p.h1, ...p.h2]) expect(ENTRY_IDS).toContain(e);
    }
    // O sorteio varia de verdade.
    const firsts = new Set(Array.from({ length: 40 }, (_, s) => makePlan(s + 1).h1[0]));
    expect(firsts.size).toBe(3);
  });

  it("4 hordas: 10, 20 (10 + 10), 30 (10 por entrada) e 45 (15 por entrada), somando 105", () => {
    const hs = hordes(PLAN);
    expect(hs.map((h) => h.total)).toEqual([10, 20, 30, 45]);
    expect(hs.map((h) => h.hour)).toEqual([0, 1, 2, 3]);
    expect(hs[0].waves).toEqual([{ entry: PLAN.h1[0], count: 10 }]);
    expect(hs[1].waves).toEqual(PLAN.h2.map((entry) => ({ entry, count: 10 })));
    expect(hs[2].waves.map((w) => [w.entry, w.count])).toEqual(ENTRY_IDS.map((e) => [e, 10]));
    expect(hs[3].waves.map((w) => [w.entry, w.count])).toEqual(ENTRY_IDS.map((e) => [e, 15]));
    expect(schedule(PLAN)).toHaveLength(TOTAL_ROACHES);
    expect(TOTAL_ROACHES).toBe(105);
  });

  it("fila: uma barata a cada 0,6 s por entrada; entradas diferentes ao mesmo tempo", () => {
    const s = schedule(PLAN).filter((x) => x.horde === 3);
    for (const e of ENTRY_IDS) {
      const ts = s.filter((x) => x.entry === e).map((x) => x.at);
      expect(ts).toHaveLength(15);
      expect(ts[0]).toBeCloseTo(at(3));
      ts.slice(1).forEach((t, i) => expect(t - ts[i]).toBeCloseTo(SPAWN_EVERY_S));
      // 15 em 9 s (a última sai 8,4 s depois da primeira)
      expect(ts[14] - ts[0]).toBeCloseTo(8.4);
    }
  });

  it("ids únicos e estáveis; spawnsBetween pega cada barata uma vez só", () => {
    const all = schedule(PLAN);
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
    let got = 0;
    for (let t = 0; t < at(4); t += 0.25) got += spawnsBetween(PLAN, t, t + 0.25).length;
    expect(got).toBe(105);
    expect(spawnsBetween(PLAN, at(0) - 0.01, at(0) + 0.01).map((x) => x.id)).toEqual([`h0-${PLAN.h1[0]}-0`]);
  });

  it("quantas ainda vão sair em cada entrada", () => {
    expect(leftToSpawn(PLAN, at(0) - 1)).toEqual({});
    expect(leftToSpawn(PLAN, at(0))).toEqual({ [PLAN.h1[0]]: 9 });
    expect(leftToSpawn(PLAN, at(0, 3))).toEqual({ [PLAN.h1[0]]: 4 });
    expect(leftToSpawn(PLAN, at(0, 10))).toEqual({});
    expect(leftToSpawn(PLAN, at(3, 0.1))).toEqual({ porta: 14, janela: 14, cozinha: 14 });
  });

  it("estado de cada horda: por vir, entrando, encerrada", () => {
    expect(hordeStatus(PLAN, 0)).toEqual(["por vir", "por vir", "por vir", "por vir"]);
    expect(hordeStatus(PLAN, at(0, 2))).toEqual(["entrando", "por vir", "por vir", "por vir"]);
    expect(hordeStatus(PLAN, at(0, 30))).toEqual(["encerrada", "por vir", "por vir", "por vir"]);
    expect(hordeStatus(PLAN, at(3, 30))).toEqual(["encerrada", "encerrada", "encerrada", "encerrada"]);
  });
});

describe("texto das hordas (fix 024.3)", () => {
  it("diz só por onde as baratas entram, sem a contagem", () => {
    expect(wavesText([{ entry: "porta", count: 10 }])).toBe("pela Porta");
    expect(wavesText([{ entry: "janela", count: 10 }, { entry: "cozinha", count: 10 }])).toBe("pela Janela e pela Cozinha");
    expect(wavesText(ENTRY_IDS.map((entry) => ({ entry, count: 15 })))).toBe("por todas as entradas");
  });

  it("nenhuma horda do plano mostra números", () => {
    for (const h of hordes(makePlan(3))) expect(wavesText(h.waves)).not.toMatch(/\d/);
  });
});

