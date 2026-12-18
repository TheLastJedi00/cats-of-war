import { describe, expect, it } from "vitest";
import { getMob, isMobUnlocked, MOBS, mobAnimLabel, mobAttack, mobReduction, mobsUnlockedAtRank, mobUnlockTier, newlyUnlockedMobs, unlockedMobsForTier } from "./mobs";

describe("mobs", () => {
  it("cataloga a barata como #M01 e a mariposa como #M02", () => {
    expect(MOBS.map((m) => m.id)).toEqual(["barata", "mariposa"]);
    expect(getMob("mariposa")).toMatchObject({ number: 2, name: "Mariposa", threat: "Média" });
    expect(getMob("barata")).toMatchObject({ number: 1, name: "Barata", threat: "Fraca" });
  });

  it("a Carapaça reduz dano como a Pelagem", () => {
    expect(mobReduction(getMob("barata"))).toBeCloseTo(20 / 120);
  });

  it("acha os ataques pelo id", () => {
    const b = getMob("barata");
    expect(mobAttack(b, "mordida")).toMatchObject({ shape: "melee", damageBase: 10, range: 16 });
    expect(mobAttack(b, "investida")).toMatchObject({ shape: "line", damageBase: 18, range: 110, minRange: 40, knockback: 16 });
  });

  it("tem parâmetros de comportamento", () => {
    const b = getMob("barata");
    expect(b.leash).toEqual({ range: 220, ms: 3000 });
    expect(b.stats.chaseSpeed).toBeGreaterThan(b.stats.speed);
  });

  it("falha com id desconhecido", () => {
    expect(() => getMob("rato")).toThrow();
    expect(() => mobAttack(getMob("barata"), "voo")).toThrow();
  });
});

describe("mobs: progressão por patente (spec 030)", () => {
  const barata = getMob("barata");
  const mariposa = getMob("mariposa");

  it("barata sai desde a 1ª patente, por qualquer entrada, foge da luz e vale 10", () => {
    expect(barata).toMatchObject({ unlockRank: "filhote_de_caixa", points: 10, allowedEntries: ["porta", "janela", "cozinha"], lightReaction: "flee" });
    expect(barata.flying).toBe(false);
    expect(mobUnlockTier(barata)).toBe(1);
  });

  it("mariposa: Gato de Apartamento, 15 pts, voa no nível 2, só Janela e Cozinha, atraída pela TV", () => {
    expect(mariposa).toMatchObject({ unlockRank: "gato_de_apartamento", points: 15, flying: true, flyLevel: 2, allowedEntries: ["janela", "cozinha"], lightReaction: "attract" });
    expect(mariposa.stats).toEqual({ hp: 120, carapaca: 25, speed: 82, chaseSpeed: 108 });
    expect(mariposa.recoverMs).toBe(900);
    expect(mobUnlockTier(mariposa)).toBe(2);
  });

  it("ataques da mariposa: Pó das Asas sem dano e Investida Rasante anulável", () => {
    expect(mobAttack(mariposa, "po-das-asas")).toMatchObject({ shape: "dust", damageBase: 0, range: 28, cooldown: 2.2, stunS: 1, immuneS: 2, lifeS: 2.5, maxClouds: 3 });
    expect(mobAttack(mariposa, "mergulho")).toMatchObject({ shape: "dive", damageBase: 22, range: 130, minRange: 36, width: 20, windupMs: 550, dashMs: 320, cooldown: 5, knockback: 14 });
  });

  it("mobs por tier e por patente", () => {
    expect(unlockedMobsForTier(1).map((m) => m.id)).toEqual(["barata"]);
    expect(unlockedMobsForTier(2).map((m) => m.id)).toEqual(["barata", "mariposa"]);
    expect(unlockedMobsForTier(7).map((m) => m.id)).toEqual(["barata", "mariposa"]);
    expect(mobsUnlockedAtRank("gato_de_apartamento").map((m) => m.id)).toEqual(["mariposa"]);
    expect(mobsUnlockedAtRank("sentinela_da_janela")).toEqual([]);
  });

  it("liberada com 300 pts em qualquer uma das filas", () => {
    expect(isMobUnlocked(mariposa, { soloPoints: 299, multiPoints: 120 })).toBe(false);
    expect(isMobUnlocked(mariposa, { soloPoints: 300, multiPoints: 0 })).toBe(true);
    expect(isMobUnlocked(mariposa, { soloPoints: 0, multiPoints: 420 })).toBe(true);
    expect(isMobUnlocked(barata, { soloPoints: 0, multiPoints: 0 })).toBe(true);
  });

  it("novo mob só quando estava bloqueado nas duas filas antes", () => {
    expect(newlyUnlockedMobs({ soloPoints: 180, multiPoints: 260 }, { soloPoints: 180, multiPoints: 360 }).map((m) => m.id)).toEqual(["mariposa"]);
    expect(newlyUnlockedMobs({ soloPoints: 310, multiPoints: 260 }, { soloPoints: 310, multiPoints: 360 })).toEqual([]);
  });

  it("rótulos de animação próprios da mariposa, padrão para a barata", () => {
    expect(mobAnimLabel(mariposa, "windup")).toBe("Mira");
    expect(mobAnimLabel(mariposa, "hurt")).toBe("Dano");
    expect(mobAnimLabel(barata, "windup")).toBe("Empinando");
  });
});
