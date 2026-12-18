import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadLocalRankPoints } from "../match/ranks";
import { Scoreboard } from "../match/score";
import { emptyStats, type MatchStatsDelta, type PlayerStatsService } from "../stats/PlayerStatsService";
import { killsCalc, ResultView } from "./result";

describe("ResultView (spec 024)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("exibe Resultado da Casa, Prêmios Surpresa, Pódio e atualiza Patente Multi", () => {
    const s = new Scoreboard();
    for (let i = 0; i < 95; i++) s.kill("chico");
    s.kill("nezuko", true);
    s.dodge("neskau");
    s.addBellTime("chico", 30);
    s.awardWhim("chico", 60);

    const view = ResultView(
      {
        score: s.toJSON(),
        players: { chico: "Gato_Um", nezuko: "Gato_Dois", neskau: "Gato_Tres" },
        messPct: 60,
        solo: false,
        myCat: "chico",
        seed: 42,
      },
      vi.fn(),
    );

    expect(view.el.textContent).toContain("Casa limpa");
    expect(view.el.textContent).toContain("Prêmios Surpresa");
    expect(view.el.textContent).toContain("Gato Alfa");
    expect(view.el.textContent).toContain("MULTIPLAYER");
    expect(loadLocalRankPoints("multi")).toBe(215);
    expect(loadLocalRankPoints("solo")).toBe(0);
    view.destroy();
  });

  it("fix 024.2: detalhamento do pódio tem rótulos por valor e Guizo no formato Ns (+pts)", () => {
    const s = new Scoreboard();
    for (let i = 0; i < 40; i++) s.kill("chico");
    s.addBellTime("chico", 32);
    const view = ResultView(
      {
        score: s.toJSON(),
        players: { chico: "Gato_Um", nezuko: "Gato_Dois", neskau: "Gato_Tres" },
        messPct: 0,
        solo: false,
        myCat: "chico",
        seed: 1,
      },
      vi.fn(),
    );
    const rows = [...view.el.querySelectorAll<HTMLTableRowElement>(".result__cats tbody tr")];
    expect(rows.length).toBe(3);
    for (const row of rows) {
      const cells = [...row.querySelectorAll("td")].slice(1);
      expect(cells.map((td) => td.dataset.label)).toEqual(["Guizo", "Caprichos", "Prêmios", "Destaque", "Patente"]);
    }
    expect(view.el.querySelector(".result__bell")?.textContent).toBe("32s (+96)");
    view.destroy();
  });

  it("no modo Solo inclui Bagunça e Desafios da Noite na Patente Solo", () => {
    const s = new Scoreboard();
    for (let i = 0; i < 96; i++) s.kill("nezuko");
    s.kill("nezuko", true);
    s.kill("nezuko", true);
    s.kill("nezuko", true);

    const view = ResultView(
      {
        score: s.toJSON(),
        players: { nezuko: "Gato_Dois" },
        messPct: 80,
        solo: true,
        myCat: "nezuko",
        whimsCompleted: [
          { id: "w0", kind: "hora_do_chinelo", name: "Hora do Chinelo", target: 2, achieved: 3, completed: true, winners: ["nezuko"], pointsAwarded: 25 },
          { id: "w1", kind: "gato_arisco", name: "Gato Arisco", target: 2, achieved: 2, completed: true, winners: ["nezuko"], pointsAwarded: 25 },
        ],
      },
      vi.fn(),
    );

    expect(view.el.textContent).toContain("SOLO");
    expect(view.el.textContent).toContain("Destruída");
    expect(view.el.textContent).toContain("+275");
    expect(loadLocalRankPoints("solo")).toBe(275);
    expect(loadLocalRankPoints("multi")).toBe(0);
    view.destroy();
  });
});

describe("ResultView grava as estatísticas (spec 025)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const fake = (current = emptyStats(), fail = false) => {
    const recordMatch = vi.fn(async (_d: MatchStatsDelta) => {
      if (fail) throw new Error("offline");
      return current;
    });
    const svc: PlayerStatsService = { current: () => current, watch: () => () => {}, recordMatch };
    return { svc, recordMatch };
  };

  function multiNight() {
    const s = new Scoreboard();
    for (let i = 0; i < 95; i++) s.kill("chico");
    s.kill("nezuko", true);
    s.faint("nezuko");
    return s.toJSON();
  }

  it("Multi: soma pontos, abates e Gato Alfa, uma vez só", () => {
    const { svc, recordMatch } = fake({ ...emptyStats(), multiPoints: 700 });
    const view = ResultView(
      { score: multiNight(), players: { chico: "Gato_Um", nezuko: "Gato_Dois" }, messPct: 10, solo: false, myCat: "chico", seed: 42 },
      vi.fn(),
      svc,
    );
    expect(recordMatch).toHaveBeenCalledTimes(1);
    const d = recordMatch.mock.calls[0][0];
    expect(d).toMatchObject({ queue: "multi", kills: 95, faints: 0 });
    expect(d.points).toBeGreaterThan(0);
    expect(d.medals.alpha).toBe(1);
    // A barra parte dos pontos do serviço (700), não do localStorage.
    expect(view.el.querySelector(".rank-bar__range")?.textContent).toBe(`${(700 + d.points).toLocaleString("pt-BR")} / 1.600`);
    view.destroy();
  });

  it("quem não ficou em 1º não ganha Gato Alfa", () => {
    const { svc, recordMatch } = fake();
    ResultView(
      { score: multiNight(), players: { chico: "Gato_Um", nezuko: "Gato_Dois" }, messPct: 10, solo: false, myCat: "nezuko", seed: 42 },
      vi.fn(),
      svc,
    ).destroy();
    expect(recordMatch.mock.calls[0][0]).toMatchObject({ kills: 1, faints: 1 });
    expect(recordMatch.mock.calls[0][0].medals.alpha).toBeUndefined();
  });

  it("Solo: soma na fila Solo e não dá medalhas", () => {
    const { svc, recordMatch } = fake();
    const s = new Scoreboard();
    for (let i = 0; i < 40; i++) s.kill("nezuko");
    ResultView({ score: s.toJSON(), players: { nezuko: "Gato_Dois" }, messPct: 0, solo: true, myCat: "nezuko" }, vi.fn(), svc).destroy();
    expect(recordMatch.mock.calls[0][0]).toMatchObject({ queue: "solo", kills: 40, faints: 0, medals: {} });
  });

  it("falha ao gravar não quebra a tela", async () => {
    const { svc, recordMatch } = fake(emptyStats(), true);
    const view = ResultView({ score: multiNight(), players: { chico: "Gato_Um" }, messPct: 0, solo: true, myCat: "chico" }, vi.fn(), svc);
    await Promise.resolve();
    expect(recordMatch).toHaveBeenCalledTimes(1);
    expect(view.el.textContent).toContain("SOLO");
    view.destroy();
  });
});

describe("ResultView com vários mobs (spec 030)", () => {
  const svc = (current = emptyStats()): PlayerStatsService => ({ current: () => current, watch: () => () => {}, recordMatch: async () => current });
  const night = (roaches: number, moths: number, who: "chico" = "chico") => {
    const s = new Scoreboard();
    for (let i = 0; i < roaches; i++) s.kill(who);
    for (let i = 0; i < moths; i++) s.kill(who, false, "mariposa");
    return s.toJSON();
  };
  const row = (el: HTMLElement, label: string) => [...el.querySelectorAll("dt")].find((d) => d.textContent?.startsWith(label));

  it("mostra o total da noite, as estrelas pelo total e a conta dos abates por mob", () => {
    const view = ResultView({ score: night(88, 18), players: { chico: "Gato_Um" }, messPct: 0, solo: true, myCat: "chico", totalMobs: 126 }, vi.fn(), svc());
    const dds = [...view.el.querySelectorAll(".result__score dd")];
    expect(dds[0].textContent).toBe("106 / 126");
    expect(row(view.el, "Abates")?.textContent).toContain("88 × 10 + 18 × 15");
    expect(dds[1].textContent).toBe("+1.150");
    // 106 de 126 é 2★ (precisa de 114 para 3★).
    expect(view.el.querySelector(".result__stars")?.getAttribute("aria-label")).toBe("2 de 3 estrelas");
    view.destroy();
  });

  it("noite só de baratas segue com 105 e killed × 10", () => {
    const view = ResultView({ score: night(95, 0), players: { chico: "Gato_Um" }, messPct: 0, solo: true, myCat: "chico" }, vi.fn(), svc());
    expect(view.el.querySelector(".result__score dd")?.textContent).toBe("95 / 105");
    expect(row(view.el, "Abates")?.textContent).toContain("95 × 10");
    expect(view.el.querySelector(".result__stars")?.getAttribute("aria-label")).toBe("3 de 3 estrelas");
    view.destroy();
  });

  it("banner de mob novo só quando a Mariposa estava bloqueada nas duas filas e liberou agora", () => {
    const first = ResultView({ score: night(95, 0), players: { chico: "Gato_Um" }, messPct: 0, solo: true, myCat: "chico" }, vi.fn(), svc({ ...emptyStats(), soloPoints: 250 }));
    expect(first.el.querySelector(".result__unlock")?.textContent).toContain("Mariposa");
    first.destroy();

    // Já tinha liberado no Multi: subir no Solo não mostra de novo.
    const again = ResultView({ score: night(95, 0), players: { chico: "Gato_Um" }, messPct: 0, solo: true, myCat: "chico" }, vi.fn(), svc({ ...emptyStats(), soloPoints: 250, multiPoints: 300 }));
    expect(again.el.querySelector(".result__unlock")).toBeNull();
    again.destroy();

    // Não chegou a 300: sem banner.
    const short = ResultView({ score: night(1, 0), players: { chico: "Gato_Um" }, messPct: 0, solo: true, myCat: "chico" }, vi.fn(), svc());
    expect(short.el.querySelector(".result__unlock")).toBeNull();
    short.destroy();
  });

  it("killsCalc: um mob, dois mobs e placar antigo", () => {
    expect(killsCalc({ killed: 3, byMob: { barata: 3 } })).toBe("3 × 10");
    expect(killsCalc({ killed: 2, byMob: { mariposa: 2 } })).toBe("2 × 15");
    expect(killsCalc({ killed: 5, byMob: { mariposa: 2, barata: 3 } })).toBe("3 × 10 + 2 × 15");
    expect(killsCalc({ killed: 4 })).toBe("4 × 10");
  });
});
