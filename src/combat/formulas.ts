import type { StatId } from "../data/characters";

/** Crítico comum: ×1,5. */
export const CRIT_MUL = 1.5;
/** Pelúcia Silenciosa (Nezuko): crítico saindo da Camuflagem vale ×2. */
export const CRIT_MUL_CAMO = 2;
export const EMBALO_MAX = 5;

export interface FighterStats {
  hp: number;
  /** Redução de dano pela Pelagem (0 a 1). */
  reduction: number;
  /** px/s */
  speed: number;
  critChance: number;
  /** Garra / 60 */
  damageMul: number;
  /** Segundos entre patadas. */
  attackInterval: number;
  /** Segundos de recarga do salto. */
  jumpCooldown: number;
}

/** Intervalo entre patadas: 1,0 − Agilidade × 0,004 s. */
export const attackInterval = (agilidade: number) => 1 - agilidade * 0.004;
/** Recarga do salto: 5 − Agilidade × 0,03 s. */
export const jumpCooldown = (agilidade: number) => 5 - agilidade * 0.03;

/** Números de combate a partir dos atributos (fórmulas da spec 001 e desta spec). */
export function fighterStats(s: Record<StatId, number>): FighterStats {
  return {
    hp: 300 + s.vigor * 6,
    reduction: s.pelagem / (s.pelagem + 100),
    speed: 80 + s.agilidade * 1.2,
    critChance: s.instinto * 0.003,
    damageMul: s.garra / 60,
    attackInterval: attackInterval(s.agilidade),
    jumpCooldown: jumpCooldown(s.agilidade),
  };
}

const clampEmbalo = (n: number) => Math.max(0, Math.min(EMBALO_MAX, n));
export const embaloDamageMul = (n: number) => 1 + clampEmbalo(n) * 0.03;
export const embaloSpeedMul = (n: number) => 1 + clampEmbalo(n) * 0.04;

export function critMultiplier(crit: boolean, fromCamo: boolean, silentPlush: boolean): number {
  if (!crit) return 1;
  return fromCamo && silentPlush ? CRIT_MUL_CAMO : CRIT_MUL;
}

export interface DamageInput {
  base: number;
  damageMul: number;
  /** Redução do alvo (0 a 1). */
  reduction: number;
  critMul?: number;
  embalo?: number;
  /** Dano fixo (sangramento): ignora Garra, Embalo e crítico. */
  flat?: boolean;
}

/** Dano = DanoBase × (Garra / 60) × Embalo × Crítico × (1 − Redução), mínimo 1. */
export function damageDealt(o: DamageInput): number {
  const raw = o.flat ? o.base : o.base * o.damageMul * embaloDamageMul(o.embalo ?? 0) * (o.critMul ?? 1);
  return Math.max(1, Math.round(raw * (1 - o.reduction)));
}

/** Valor entre [mínimo, máximo] pela carga (0 a 1). Número único volta igual. */
export function lerpRange(v: number | [number, number], t: number): number {
  if (typeof v === "number") return v;
  const k = Math.max(0, Math.min(1, t));
  return v[0] + (v[1] - v[0]) * k;
}
