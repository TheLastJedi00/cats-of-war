import { beforeEach, describe, expect, it } from "vitest";
import {
  applyRankGain,
  loadLocalRankPoints,
  nextRankFor,
  RANKS,
  rankFor,
  rankProgress,
  saveLocalRankPoints,
} from "./ranks";

describe("patentes (spec 024)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("tem 7 patentes começando em Filhote de Caixa e terminando em Faraó Felino", () => {
    expect(RANKS).toHaveLength(7);
    expect(RANKS[0].name).toBe("Filhote de Caixa");
    expect(RANKS[0].minPoints).toBe(0);
    expect(RANKS[RANKS.length - 1].name).toBe("Faraó Felino");
    expect(RANKS[RANKS.length - 1].minPoints).toBe(7000);
  });

  it("classifica corretamente todas as faixas de pontuação", () => {
    expect(rankFor(0).name).toBe("Filhote de Caixa");
    expect(rankFor(299).name).toBe("Filhote de Caixa");
    expect(rankFor(300).name).toBe("Gato de Apartamento");
    expect(rankFor(800).name).toBe("Sentinela da Janela");
    expect(rankFor(1600).name).toBe("Malhado de Quintal");
    expect(rankFor(2800).name).toBe("Terror das 3 da Manhã");
    expect(rankFor(4500).name).toBe("Soberano do Telhado");
    expect(rankFor(7000).name).toBe("Faraó Felino");
    expect(rankFor(99999).name).toBe("Faraó Felino");
    expect(rankFor(-50).name).toBe("Filhote de Caixa");
  });

  it("calcula próxima patente e progresso dentro da faixa", () => {
    expect(nextRankFor(150)?.name).toBe("Gato de Apartamento");
    expect(nextRankFor(7000)).toBeNull();

    const p1 = rankProgress(150);
    expect(p1.pct).toBe(50);
    expect(p1.inTier).toBe(150);
    expect(p1.tierSpan).toBe(300);
    expect(p1.isMax).toBe(false);

    const pMax = rankProgress(7500);
    expect(pMax.isMax).toBe(true);
    expect(pMax.pct).toBe(100);
    expect(pMax.next).toBeNull();
  });

  it("detecta subida de patente ao somar pontos", () => {
    const stay = applyRankGain(100, 150);
    expect(stay.after).toBe(250);
    expect(stay.leveledUp).toBe(false);
    expect(stay.rankAfter.name).toBe("Filhote de Caixa");

    const up = applyRankGain(250, 120);
    expect(up.after).toBe(370);
    expect(up.leveledUp).toBe(true);
    expect(up.rankBefore.name).toBe("Filhote de Caixa");
    expect(up.rankAfter.name).toBe("Gato de Apartamento");
  });

  it("mantém trilhas Solo e Multiplayer separadas no armazenamento local", () => {
    saveLocalRankPoints("solo", 420);
    saveLocalRankPoints("multi", 1700);
    expect(loadLocalRankPoints("solo")).toBe(420);
    expect(loadLocalRankPoints("multi")).toBe(1700);
  });
});
