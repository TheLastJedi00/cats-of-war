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
  totalSpawns,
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
    expect(hs[0].waves).toEqual([{ entry: PLAN.h1[0], count: 10, mob: "barata" }]);
    expect(hs[1].waves).toEqual(PLAN.h2.map((entry) => ({ entry, count: 10, mob: "barata" })));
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

describe("mariposas na noite (spec 030)", () => {
  const moths = (p: ReturnType<typeof makePlan>) => schedule(p).filter((x) => x.mob === "mariposa");
  const seedWith = (h1: string) => Array.from({ length: 60 }, (_, i) => i + 1).find((s) => makePlan(s).h1[0] === h1)!;

  it("tier 1: só as 105 baratas, igual à spec 009", () => {
    const p = makePlan(7, 1);
    expect(p.tier).toBe(1);
    expect(totalSpawns(p)).toBe(105);
    expect(moths(p)).toEqual([]);
    expect(totalSpawns(makePlan(7))).toBe(105);
  });

  it("tier 2+: 1 mariposa a cada 5 baratas, somando: 105 + 21 = 126", () => {
    for (const tier of [2, 5, 7]) {
      const p = makePlan(7, tier);
      expect(totalSpawns(p)).toBe(126);
      expect(schedule(p).filter((x) => x.mob === "barata")).toHaveLength(105);
      expect(hordes(p).map((h) => h.total)).toEqual([12, 24, 36, 54]);
    }
  });

  it("mariposas só entram pela Janela e pela Cozinha", () => {
    for (let seed = 1; seed < 30; seed++) for (const m of moths(makePlan(seed, 2))) expect(["janela", "cozinha"]).toContain(m.entry);
  });

  it("1ª horda pela Porta: 1 pela Janela e 1 pela Cozinha; pela Janela: as 2 pela Janela", () => {
    const porta = moths(makePlan(seedWith("porta"), 2)).filter((m) => m.horde === 0);
    expect(porta.map((m) => m.entry).sort()).toEqual(["cozinha", "janela"]);
    const janela = moths(makePlan(seedWith("janela"), 2)).filter((m) => m.horde === 0);
    expect(janela.map((m) => m.entry)).toEqual(["janela", "janela"]);
  });

  it("4ª horda: 9 divididas 5/4 entre Janela e Cozinha, pela seed", () => {
    const counts = (seed: number) => {
      const h4 = moths(makePlan(seed, 2)).filter((m) => m.horde === 3);
      return [h4.filter((m) => m.entry === "janela").length, h4.filter((m) => m.entry === "cozinha").length];
    };
    const seen = new Set<string>();
    for (let seed = 1; seed < 30; seed++) {
      const [j, c] = counts(seed);
      expect(j + c).toBe(9);
      expect(Math.abs(j - c)).toBe(1);
      seen.add(`${j}/${c}`);
      expect(counts(seed)).toEqual([j, c]);
    }
    expect(seen.size).toBe(2);
  });

  it("ids próprios (h<horda>-<entrada>-m<n>) e uma a cada 3 s, no meio da fila", () => {
    const p = makePlan(7, 2);
    const all = schedule(p);
    expect(new Set(all.map((x) => x.id)).size).toBe(126);
    const h3 = moths(p).filter((m) => m.horde === 2 && m.entry === "janela");
    expect(h3.map((m) => m.id)).toEqual(["h2-janela-m0", "h2-janela-m1", "h2-janela-m2"]);
    expect(h3[0].at).toBeCloseTo(at(2) + 1.5);
    expect(h3[1].at - h3[0].at).toBeCloseTo(3);
    let got = 0;
    for (let t = 0; t < at(4); t += 0.25) got += spawnsBetween(p, t, t + 0.25).length;
    expect(got).toBe(126);
  });

  it("tier fora da faixa vira 1..7", () => {
    expect(makePlan(1, 0).tier).toBe(1);
    expect(makePlan(1, 99).tier).toBe(7);
  });
});

describe("texto das hordas (fix 024.3)", () => {
  it("diz só por onde as baratas entram, sem a contagem", () => {
    expect(wavesText([{ entry: "porta", count: 10 }])).toBe("pela Porta");
    expect(wavesText([{ entry: "janela", count: 10 }, { entry: "cozinha", count: 10 }])).toBe("pela Janela e pela Cozinha");
    expect(wavesText(ENTRY_IDS.map((entry) => ({ entry, count: 15 })))).toBe("por todas as entradas");
  });

  it("spec 030: conta entradas distintas (baratas pela Porta e mariposas pela Janela e Cozinha = todas)", () => {
    expect(wavesText([{ entry: "porta", count: 10 }, { entry: "janela", count: 1, mob: "mariposa" }, { entry: "cozinha", count: 1, mob: "mariposa" }])).toBe("por todas as entradas");
    expect(wavesText([{ entry: "janela", count: 10 }, { entry: "janela", count: 2, mob: "mariposa" }])).toBe("pela Janela");
  });

  it("nenhuma horda do plano mostra números", () => {
    for (const h of hordes(makePlan(3))) expect(wavesText(h.waves)).not.toMatch(/\d/);
  });
});

