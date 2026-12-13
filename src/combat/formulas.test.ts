import { describe, expect, it } from "vitest";
import { getCharacter } from "../data/characters";
import {
  attackInterval,
  CRIT_MUL,
  critMultiplier,
  damageDealt,
  embaloDamageMul,
  embaloSpeedMul,
  EMBALO_MAX,
  fighterStats,
  jumpCooldown,
  lerpRange,
} from "./formulas";

describe("fighterStats (spec 001)", () => {
  it("Chico: HP, redução, velocidade, crítico e multiplicador de dano", () => {
    const s = fighterStats(getCharacter("chico").stats);
    expect(s.hp).toBe(870); // 300 + 95 × 6
    expect(s.reduction).toBeCloseTo(90 / 190);
    expect(s.speed).toBeCloseTo(122);
    expect(s.critChance).toBeCloseTo(0.15);
    expect(s.damageMul).toBe(1);
  });

  it("Nezuko bate mais forte pela Garra", () => {
    expect(fighterStats(getCharacter("nezuko").stats).damageMul).toBeCloseTo(1.25);
  });
});

describe("intervalo da Patada e recarga do salto (Agilidade)", () => {
  it("intervalo = 1,0 − Agilidade × 0,004 s", () => {
    expect(attackInterval(35)).toBeCloseTo(0.86);
    expect(attackInterval(60)).toBeCloseTo(0.76);
    expect(attackInterval(95)).toBeCloseTo(0.62);
  });

  it("recarga do salto = 5 − Agilidade × 0,03 s", () => {
    expect(jumpCooldown(35)).toBeCloseTo(3.95);
    expect(jumpCooldown(60)).toBeCloseTo(3.2);
    expect(jumpCooldown(95)).toBeCloseTo(2.15);
  });
});

describe("damageDealt", () => {
  it("DanoBase × (Garra / 60) × (1 − Redução), arredondado", () => {
    expect(damageDealt({ base: 30, damageMul: 1, reduction: 0.5 })).toBe(15);
    expect(damageDealt({ base: 70, damageMul: 1.25, reduction: 90 / 190 })).toBe(46);
  });

  it("crítico multiplica pelo fator recebido", () => {
    expect(damageDealt({ base: 40, damageMul: 1, reduction: 0, critMul: CRIT_MUL })).toBe(60);
  });

  it("Embalo soma +3% por acúmulo", () => {
    expect(damageDealt({ base: 100, damageMul: 1, reduction: 0, embalo: 5 })).toBe(115);
  });

  it("dano fixo ignora Garra, Embalo e crítico, mas não a redução", () => {
    expect(damageDealt({ base: 15, damageMul: 2, reduction: 0.2, embalo: 5, critMul: 2, flat: true })).toBe(12);
  });

  it("nunca causa menos de 1", () => {
    expect(damageDealt({ base: 1, damageMul: 0.1, reduction: 0.9 })).toBe(1);
  });
});

describe("critMultiplier", () => {
  it("sem crítico = 1; crítico = 1,5", () => {
    expect(critMultiplier(false, false, false)).toBe(1);
    expect(critMultiplier(true, false, false)).toBe(1.5);
  });

  it("Pelúcia Silenciosa: crítico saindo da Camuflagem vale ×2", () => {
    expect(critMultiplier(true, true, true)).toBe(2);
    expect(critMultiplier(true, true, false)).toBe(1.5);
  });
});

describe("Embalo", () => {
  it("+3% de dano e +4% de velocidade por acúmulo, até 5", () => {
    expect(embaloDamageMul(2)).toBeCloseTo(1.06);
    expect(embaloSpeedMul(5)).toBeCloseTo(1.2);
    expect(embaloSpeedMul(9)).toBeCloseTo(1 + EMBALO_MAX * 0.04);
  });
});

describe("lerpRange", () => {
  it("vai do mínimo ao máximo conforme a carga", () => {
    expect(lerpRange([64, 128], 0)).toBe(64);
    expect(lerpRange([64, 128], 0.5)).toBe(96);
    expect(lerpRange([64, 128], 2)).toBe(128);
    expect(lerpRange(40, 0.3)).toBe(40);
  });
});
