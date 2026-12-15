import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadLocalRankPoints } from "../match/ranks";
import { Scoreboard } from "../match/score";
import { ResultView } from "./result";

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
