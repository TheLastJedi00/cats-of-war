import { describe, expect, it } from "vitest";
import { MESS_BONUS_MAX, messBonus, nightPoints, Scoreboard, starsFor, totalPoints } from "./score";

describe("pontuação", () => {
  it("+10 por barata derrotada", () => {
    expect(nightPoints(0)).toBe(0);
    expect(nightPoints(32)).toBe(320);
    expect(nightPoints(105)).toBe(1050);
  });

  it("bônus da bagunça: medidor (%) × 3, até 300", () => {
    expect(messBonus(0)).toBe(0);
    expect(messBonus(60)).toBe(180);
    expect(messBonus(100)).toBe(300);
    expect(messBonus(140)).toBe(MESS_BONUS_MAX);
    expect(MESS_BONUS_MAX).toBe(300);
  });

  it("total = noite + bagunça (exemplo do context: 90 derrotadas e 60% → 1080)", () => {
    expect(totalPoints(90, 60)).toBe(1080);
    expect(totalPoints(105, 100)).toBe(1350);
  });

  it("estrelas pelas derrotadas: 95, 70 e 40", () => {
    expect(starsFor(105)).toEqual({ stars: 3, label: "Casa limpa" });
    expect(starsFor(95)).toEqual({ stars: 3, label: "Casa limpa" });
    expect(starsFor(94)).toEqual({ stars: 2, label: "Quase" });
    expect(starsFor(70)).toEqual({ stars: 2, label: "Quase" });
    expect(starsFor(69)).toEqual({ stars: 1, label: "Infestada" });
    expect(starsFor(40)).toEqual({ stars: 1, label: "Infestada" });
    expect(starsFor(39)).toEqual({ stars: 0, label: "Perderam a casa" });
  });
});

describe("placar por gato", () => {
  it("conta derrotadas, dano, desmaios e chineladas de cada gato", () => {
    const s = new Scoreboard();
    s.damage("chico", 25);
    s.damage("chico", 31.4);
    s.kill("chico");
    s.kill("nezuko", true);
    s.kill(null); // faísca: não é de ninguém, mas conta
    s.faint("neskau");
    expect(s.killed).toBe(3);
    expect(s.points).toBe(30);
    expect(s.byCat.chico).toEqual({ killed: 1, damage: 56, faints: 0, chineladas: 0 });
    expect(s.byCat.nezuko).toEqual({ killed: 1, damage: 0, faints: 0, chineladas: 1 });
    expect(s.byCat.neskau).toEqual({ killed: 0, damage: 0, faints: 1, chineladas: 0 });
  });

  it("vai e volta pela rede sem perder nada", () => {
    const s = new Scoreboard();
    s.kill("chico");
    s.damage("nezuko", 12);
    const back = Scoreboard.from(JSON.parse(JSON.stringify(s.toJSON())));
    expect(back.toJSON()).toEqual(s.toJSON());
    expect(Scoreboard.from(null).killed).toBe(0);
  });
});
