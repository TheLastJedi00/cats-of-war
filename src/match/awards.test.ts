import { describe, expect, it } from "vitest";
import { buildPodium, pickSurpriseAwards, SURPRISE_AWARD_POINTS } from "./awards";
import { Scoreboard } from "./score";

describe("Prêmios Surpresa e pódio (spec 024)", () => {
  it("sorteia no máximo 2 prêmios elegíveis de forma determinística pelo seed", () => {
    const s = new Scoreboard();
    s.kill("chico");
    s.takeDamage("chico", 80);
    s.taunt("chico");
    s.dodge("nezuko");
    s.dodge("nezuko");
    s.kill("neskau", true);
    s.damage("neskau", 90, true);
    s.addMess("neskau", 35);

    const a1 = pickSurpriseAwards(["chico", "nezuko", "neskau"], s.byCat, 42);
    const a2 = pickSurpriseAwards(["chico", "nezuko", "neskau"], s.byCat, 42);

    expect(a1).toHaveLength(2);
    expect(a1[0].id).not.toBe(a1[1].id);
    expect(a1).toEqual(a2);
  });

  it("não sorteia prêmio onde ninguém pontuou (> 0) e dá prêmio a todos em caso de empate", () => {
    const s = new Scoreboard();
    s.dodge("chico");
    s.dodge("nezuko");
    // Apenas Acrobata e Intocável (ambos com 0 dano e ativos via dodges) são elegíveis
    const awards = pickSurpriseAwards(["chico", "nezuko"], s.byCat, 7);
    const acrobata = awards.find((a) => a.id === "acrobata");
    expect(acrobata).toBeDefined();
    expect(acrobata?.winners).toEqual(["chico", "nezuko"]);
    expect(acrobata?.points).toBe(SURPRISE_AWARD_POINTS);
  });

  it("Muralha da Casa desqualifica quem desmaiou 2 ou mais vezes", () => {
    const s = new Scoreboard();
    s.takeDamage("chico", 200);
    s.faint("chico");
    s.faint("chico");
    s.takeDamage("nezuko", 50);

    const awards = pickSurpriseAwards(["chico", "nezuko"], s.byCat, 1, 6);
    const muralha = awards.find((a) => a.id === "muralha");
    expect(muralha?.winners).toEqual(["nezuko"]);
  });

  it("Prêmios Surpresa podem virar o 1º lugar (Gato Alfa) no pódio", () => {
    const s = new Scoreboard();
    // Neskau tem 20s de Guizo (60 pts), mas nenhum prêmio elegível além dos do Chico
    s.addBellTime("neskau", 20);
    s.faint("neskau");
    s.faint("neskau");
    // Chico tem 10s de Guizo (30 pts) + chinelada + esquiva (2 prêmios = +100 pts → 130 pts)
    s.addBellTime("chico", 10);
    s.kill("chico", true);
    s.dodge("chico");

    const podium = buildPodium(["chico", "neskau"], s.toJSON(), 99);
    expect(podium.awards).toHaveLength(2);
    expect(podium.entries[0].cat).toBe("chico");
    expect(podium.entries[0].isAlpha).toBe(true);
    expect(podium.entries[0].place).toBe(1);
    expect(podium.entries[0].highlightTotal).toBe(130);
    expect(podium.entries[1].cat).toBe("neskau");
    expect(podium.entries[1].place).toBe(2);
    expect(podium.entries[1].highlightTotal).toBe(60);
  });
});
