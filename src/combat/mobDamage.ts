import type { Character } from "../data/characters";
import { mobReduction, type Mob } from "../data/mobs";
import { BASIC } from "../data/moves";
import { damageDealt, fighterStats } from "./formulas";

/** Dano de um ataque de mob no gato: DanoBase × (1 − Redução da Pelagem), mínimo 1. */
export function mobHitOnCat(base: number, cat: Character): number {
  return Math.max(1, Math.round(base * (1 - fighterStats(cat.stats).reduction)));
}

/** Patada comum (sem crítico nem Embalo) do gato no mob. */
export function patadaOnMob(cat: Character, mob: Mob): number {
  return damageDealt({ base: BASIC.damageBase as number, damageMul: fighterStats(cat.stats).damageMul, reduction: mobReduction(mob) });
}

export function patadasToDefeat(cat: Character, mob: Mob): number {
  return Math.ceil(mob.stats.hp / patadaOnMob(cat, mob));
}
