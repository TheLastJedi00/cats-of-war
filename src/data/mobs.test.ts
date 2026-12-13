import { describe, expect, it } from "vitest";
import { getMob, MOBS, mobAttack, mobReduction } from "./mobs";

describe("mobs", () => {
  it("cataloga a barata como #M01", () => {
    expect(MOBS.map((m) => m.id)).toEqual(["barata"]);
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
