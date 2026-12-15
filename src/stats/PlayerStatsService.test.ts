import { describe, expect, it } from "vitest";
import {
  MEDAL_DEFS,
  MEDAL_IDS,
  applyMatchDelta,
  emptyStats,
  featuredRank,
  matchDelta,
  progressText,
  sanitizeStats,
} from "./PlayerStatsService";
import { rankProgress } from "../match/ranks";

describe("MEDAL_DEFS", () => {
  it("tem as 7 medalhas na ordem da spec, com Gato Alfa primeiro", () => {
    expect(MEDAL_DEFS.map((m) => m.id)).toEqual(["alpha", "muralha", "acrobata", "chinelo", "intocavel", "critico", "caos"]);
    expect(MEDAL_DEFS.map((m) => m.id)).toEqual([...MEDAL_IDS]);
  });

  it("usa os ícones pixel art dos Prêmios Surpresa e a coroa no Gato Alfa", () => {
    expect(MEDAL_DEFS.map((m) => m.glyph)).toEqual(["crown", "shield", "jump", "slipper", "feather", "spark", "chaos"]);
    expect(MEDAL_DEFS[3].name).toBe("Mestre do Chinelo");
  });
});

describe("emptyStats / sanitizeStats", () => {
  it("perfil zerado tem 0 em tudo", () => {
    const s = emptyStats();
    expect(s).toMatchObject({ soloPoints: 0, multiPoints: 0, kills: 0, faints: 0 });
    expect(Object.values(s.medals)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("corrige valores inválidos e ignora chaves estranhas", () => {
    const s = sanitizeStats({ soloPoints: -5, multiPoints: 12.9, kills: "7", faints: null, medals: { alpha: 2, laser: 9 }, hack: 1 });
    expect(s).toEqual({ soloPoints: 0, multiPoints: 12, kills: 7, faints: 0, medals: { ...emptyStats().medals, alpha: 2 } });
  });

  it("aceita lixo sem quebrar", () => {
    expect(sanitizeStats(undefined)).toEqual(emptyStats());
    expect(sanitizeStats("x")).toEqual(emptyStats());
  });

  it("mantém updatedAt numérico", () => {
    expect(sanitizeStats({ updatedAt: 123 }).updatedAt).toBe(123);
  });
});

describe("featuredRank", () => {
  it("mostra a Multi quando ela tem mais pontos", () => {
    const f = featuredRank({ ...emptyStats(), soloPoints: 420, multiPoints: 1240 });
    expect(f.queue).toBe("multi");
    expect(f.points).toBe(1240);
    expect(f.progress.current.id).toBe("sentinela_da_janela");
  });

  it("mostra a Solo só quando ela tem mais pontos", () => {
    expect(featuredRank({ ...emptyStats(), soloPoints: 2100, multiPoints: 640 }).queue).toBe("solo");
  });

  it("empate (inclusive 0 × 0) fica com a Multi", () => {
    expect(featuredRank(emptyStats()).queue).toBe("multi");
    expect(featuredRank({ ...emptyStats(), soloPoints: 4600, multiPoints: 4600 }).queue).toBe("multi");
  });
});

describe("progressText", () => {
  it("mostra pontos e o mínimo da próxima faixa", () => {
    expect(progressText(rankProgress(420))).toBe("420 / 800 pts");
  });

  it("mostra MÁX na última patente", () => {
    expect(progressText(rankProgress(7420))).toBe("7.420 pts · MÁX");
  });
});

describe("matchDelta", () => {
  it("Multi: soma pontos da fila, abates, desmaios, Gato Alfa e prêmios", () => {
    const d = matchDelta({ solo: false, rankGain: 215, killed: 38, faints: 1, isAlpha: true, awardsWon: ["chinelo", "critico"] });
    expect(d).toEqual({ queue: "multi", points: 215, kills: 38, faints: 1, medals: { alpha: 1, chinelo: 1, critico: 1 } });
  });

  it("Multi sem pódio de 1º não ganha Gato Alfa", () => {
    expect(matchDelta({ solo: false, rankGain: 40, isAlpha: false, awardsWon: [] }).medals).toEqual({});
  });

  it("Solo não ganha medalhas", () => {
    const d = matchDelta({ solo: true, rankGain: 170, killed: 52, faints: 2, isAlpha: true, awardsWon: ["caos"] });
    expect(d).toEqual({ queue: "solo", points: 170, kills: 52, faints: 2, medals: {} });
  });

  it("ignora valores negativos ou ausentes", () => {
    expect(matchDelta({ solo: true, rankGain: -10 })).toEqual({ queue: "solo", points: 0, kills: 0, faints: 0, medals: {} });
  });
});

describe("applyMatchDelta", () => {
  it("soma o delta só na fila jogada", () => {
    const base = { ...emptyStats(), soloPoints: 220, multiPoints: 640 };
    const after = applyMatchDelta(base, matchDelta({ solo: false, rankGain: 215, killed: 38, faints: 1, isAlpha: true, awardsWon: ["chinelo"] }));
    expect(after).toMatchObject({ soloPoints: 220, multiPoints: 855, kills: 38, faints: 1 });
    expect(after.medals).toMatchObject({ alpha: 1, chinelo: 1, caos: 0 });
  });

  it("não altera o resumo original", () => {
    const base = emptyStats();
    applyMatchDelta(base, matchDelta({ solo: false, rankGain: 10, isAlpha: true }));
    expect(base).toEqual(emptyStats());
  });

  it("nunca diminui", () => {
    const base = { ...emptyStats(), kills: 5 };
    const after = applyMatchDelta(base, { queue: "solo", points: -50, kills: -5, faints: -1, medals: { alpha: -3 } });
    expect(after).toEqual(base);
  });
});
