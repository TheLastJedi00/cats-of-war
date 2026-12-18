import { describe, expect, it } from "vitest";
import {
  emptyCatStats,
  highlightPointsBase,
  houseScoreBreakdown,
  MESS_BONUS_MAX,
  messBonus,
  multiRankPoints,
  nightPoints,
  Scoreboard,
  soloMessRankBonus,
  soloRankPoints,
  mobPoints,
  starsFor,
  starThresholds,
  totalPoints,
} from "./score";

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

describe("placar por gato e bônus da Casa (spec 024)", () => {
  it("conta derrotadas, dano, desmaios, chineladas e estatísticas novas", () => {
    const s = new Scoreboard();
    s.damage("chico", 25);
    s.damage("chico", 31.4, true);
    s.kill("chico");
    s.kill("nezuko", true);
    s.kill(null); // faísca: não é de ninguém, mas conta
    s.faint("neskau");
    s.dodge("neskau");
    s.taunt("chico");
    s.takeDamage("chico", 42);
    s.addMess("nezuko", 20);
    s.addFastClear(15);

    expect(s.killed).toBe(3);
    // 30 (kills) + 25 (chinelada) + 30 (15s fast clear) + 5 (dodge) = 90
    expect(s.points).toBe(90);
    expect(s.byCat.chico).toMatchObject({ killed: 1, damage: 56, faints: 0, chineladas: 0, crits: 1, taunts: 1, damageTaken: 42 });
    expect(s.byCat.nezuko).toMatchObject({ killed: 1, damage: 0, faints: 0, chineladas: 1, messPct: 20 });
    expect(s.byCat.neskau).toMatchObject({ killed: 0, damage: 0, faints: 1, chineladas: 0, dodges: 1 });
  });

  it("calcula detalhamento completo da Casa com Noite Intacta", () => {
    const s = new Scoreboard();
    for (let i = 0; i < 38; i++) s.kill("chico");
    s.kill("chico");
    s.kill("nezuko", true);
    s.dodge("neskau");
    s.addFastClear(10);

    const b = houseScoreBreakdown(s.toJSON(), 50);
    expect(b.kills).toBe(400);
    expect(b.chineladas).toBe(25);
    expect(b.fastClear).toBe(20);
    expect(b.dodges).toBe(5);
    expect(b.intactNight).toBe(150);
    expect(b.mess).toBe(150);
    expect(b.total).toBe(750);

    s.faint("chico");
    expect(houseScoreBreakdown(s.toJSON(), 50).intactNight).toBe(0);
  });

  it("não dá Noite intacta com 0 estrelas (jogador ocioso)", () => {
    const s = new Scoreboard();
    expect(houseScoreBreakdown(s.toJSON(), 0).intactNight).toBe(0);
    for (let i = 0; i < 39; i++) s.kill("chico");
    expect(houseScoreBreakdown(s.toJSON(), 0).intactNight).toBe(0);
    s.kill("chico");
    expect(houseScoreBreakdown(s.toJSON(), 0).intactNight).toBe(150);
  });

  it("calcula pontos de destaque base (Guizo + Caprichos)", () => {
    const st = { ...emptyCatStats(), bellSec: 12.6, bellBonus: 40, whimPoints: 60 };
    expect(highlightPointsBase(st)).toBe(12 * 3 + 40 + 60);
  });

  it("fix 024.2: soma o tempo do Guizo quadro a quadro sem zerar", () => {
    const s = new Scoreboard();
    for (let i = 0; i < 600; i++) s.addBellTime("chico", 1 / 60);
    expect(s.byCat.chico.bellSec).toBeCloseTo(10, 1);
    expect(highlightPointsBase(s.byCat.chico)).toBe(30);
    for (let i = 0; i < 1440; i++) s.addBellTime("nezuko", 1 / 144);
    expect(s.byCat.nezuko.bellSec).toBeCloseTo(10, 1);
  });

  it("fix 024.2: envia o tempo do Guizo com no máximo 2 casas", () => {
    const s = new Scoreboard();
    for (let i = 0; i < 7; i++) s.addBellTime("chico", 1 / 60);
    const sent = s.toJSON().byCat.chico.bellSec;
    expect(sent).toBe(Math.round(sent * 100) / 100);
    expect(sent).toBeCloseTo(7 / 60, 2);
  });

  it("vai e volta pela rede sem perder nada", () => {
    const s = new Scoreboard();
    s.kill("chico");
    s.damage("nezuko", 12, true);
    s.addBellTime("chico", 10);
    s.awardWhim("nezuko", 60);
    const back = Scoreboard.from(JSON.parse(JSON.stringify(s.toJSON())));
    expect(back.toJSON()).toEqual(s.toJSON());
    expect(Scoreboard.from(null).killed).toBe(0);
  });
});

describe("conversão para Pontos de Patente (spec 024)", () => {
  it("Multiplayer: soma Base da Casa + Pódio + Sem desmaio (máximo 215)", () => {
    expect(multiRankPoints({ stars: 3, place: 1, faints: 0 })).toEqual({
      houseBase: 150,
      podium: 50,
      cleanRun: 15,
      total: 215,
    });
    expect(multiRankPoints({ stars: 3, place: 2, faints: 0 }).total).toBe(190);
    expect(multiRankPoints({ stars: 3, place: 3, faints: 0 }).total).toBe(175);
    expect(multiRankPoints({ stars: 0, place: 3, faints: 2 }).total).toBe(35);
  });

  it("Multiplayer: sem bônus Sem desmaio com 0 estrelas", () => {
    expect(multiRankPoints({ stars: 0, place: 1, faints: 0 })).toEqual({ houseBase: 25, podium: 50, cleanRun: 0, total: 75 });
    expect(multiRankPoints({ stars: 1, place: 3, faints: 0 }).cleanRun).toBe(15);
  });

  it("Solo: converte faixas da Bagunça (0/10/20/30)", () => {
    expect(soloMessRankBonus(0)).toEqual({ points: 0, label: "Arrumada" });
    expect(soloMessRankBonus(19)).toEqual({ points: 0, label: "Arrumada" });
    expect(soloMessRankBonus(20)).toEqual({ points: 10, label: "Bagunçada" });
    expect(soloMessRankBonus(45)).toEqual({ points: 20, label: "Zoneada" });
    expect(soloMessRankBonus(75)).toEqual({ points: 30, label: "Destruída" });
  });

  it("Solo: soma Base + Desafios + Sem desmaio + Chineladas + Bagunça (máximo 275)", () => {
    expect(
      soloRankPoints({ stars: 3, whimsCompleted: 2, faints: 0, chineladas: 4, messPct: 80 })
    ).toEqual({
      houseBase: 145,
      whims: 50,
      cleanRun: 20,
      chineladas: 30,
      mess: 30,
      messTier: "Destruída",
      total: 275,
    });
    expect(
      soloRankPoints({ stars: 0, whimsCompleted: 0, faints: 1, chineladas: 0, messPct: 0 }).total
    ).toBe(20);
  });

  it("Solo: jogador ocioso (0 estrelas) não ganha Sem desmaios", () => {
    expect(soloRankPoints({ stars: 0, whimsCompleted: 0, faints: 0, chineladas: 0, messPct: 0 }).total).toBe(20);
    expect(soloRankPoints({ stars: 1, whimsCompleted: 0, faints: 0, chineladas: 0, messPct: 0 }).cleanRun).toBe(20);
  });
});

describe("vários mobs (spec 030)", () => {
  it("barata vale 10 e mariposa 15", () => {
    expect(mobPoints("barata")).toBe(10);
    expect(mobPoints("mariposa")).toBe(15);
  });

  it("estrelas proporcionais ao total da noite: 40/70/95 de 105 e 48/84/114 de 126", () => {
    expect(starThresholds()).toEqual([40, 70, 95]);
    expect(starThresholds(126)).toEqual([48, 84, 114]);
    expect(starsFor(95, 105).stars).toBe(3);
    expect(starsFor(95, 126).stars).toBe(2);
    expect(starsFor(114, 126).stars).toBe(3);
    expect(starsFor(47, 126).stars).toBe(0);
    expect(starsFor(48, 126).stars).toBe(1);
  });

  it("placar soma killPoints e byMob; o HUD usa os pontos reais", () => {
    const s = new Scoreboard();
    s.kill("chico");
    s.kill("chico", false, "mariposa");
    s.kill(null, false, "mariposa");
    expect(s.killed).toBe(3);
    expect(s.killPoints).toBe(40);
    expect(s.byMob).toEqual({ barata: 1, mariposa: 2 });
    expect(s.points).toBe(40);
    expect(s.byCat.chico.killed).toBe(2);
    const back = Scoreboard.from(s.toJSON());
    expect(back.killPoints).toBe(40);
    expect(back.byMob).toEqual({ barata: 1, mariposa: 2 });
  });

  it("placar antigo (sem killPoints) conta killed × 10", () => {
    const s = Scoreboard.from({ killed: 12, byCat: {} as never });
    expect(s.killPoints).toBe(120);
    expect(s.byMob).toEqual({ barata: 12 });
  });

  it("Pontuação da Casa usa killPoints e as estrelas do total da noite", () => {
    const s = new Scoreboard();
    for (let i = 0; i < 88; i++) s.kill("chico");
    for (let i = 0; i < 6; i++) s.kill("chico", false, "mariposa");
    const json = s.toJSON();
    expect(houseScoreBreakdown(json, 0).kills).toBe(88 * 10 + 6 * 15);
    // 94 de 105 dá 2★; de 126 dá 2★ também; intacta (sem desmaio) precisa de 1★ — 47 de 126 não tem
    const few = new Scoreboard();
    for (let i = 0; i < 47; i++) few.kill("chico");
    expect(houseScoreBreakdown(few.toJSON(), 0).intactNight).toBeGreaterThan(0);
    expect(houseScoreBreakdown(few.toJSON(), 0, 126).intactNight).toBe(0);
  });
});
