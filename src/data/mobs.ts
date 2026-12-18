import { RANKS, rankFor, type RankId } from "../match/ranks";
import type { EntryId } from "../match/night";
import type { Level } from "./house";
import raw from "./mobs.json";

export type MobId = "barata" | "mariposa";
/** Pó: nuvem no chão que atordoa (spec 030). Mergulho: linha que desce até o nível do gato (spec 030). */
export type MobAttackShape = "melee" | "line" | "dust" | "dive";
/** Reação à luz da TV ligada: foge (barata), é atraída (mariposa) ou ignora. */
export type LightReaction = "flee" | "attract" | "ignore";

export interface MobAttack {
  id: string;
  name: string;
  shape: MobAttackShape;
  /** Alcance em px (na linha, o comprimento da investida). */
  range: number;
  /** Linha: largura do caminho, px. */
  width?: number;
  /** Linha: só começa a investida a partir desta distância, px. */
  minRange?: number;
  damageBase: number;
  /** Aviso antes do golpe, ms. */
  windupMs: number;
  /** Linha: duração da investida, ms. */
  dashMs?: number;
  /** Recarga, s. */
  cooldown: number;
  /** Empurrão em quem é atingido, px. */
  knockback?: number;
  /** Pó: atordoamento no gato, s. */
  stunS?: number;
  /** Pó: imunidade depois do atordoamento, s. */
  immuneS?: number;
  /** Pó: quanto a nuvem dura, s. */
  lifeS?: number;
  /** Pó: nuvens ativas ao mesmo tempo, por mob. */
  maxClouds?: number;
  description: string;
}

export interface Mob {
  id: MobId;
  number: number;
  name: string;
  species: string;
  threat: string;
  /** Patente mínima que libera o mob (spec 030). */
  unlockRank: RankId;
  /** Pontos da casa por abate. */
  points: number;
  /** Entradas por onde este mob pode nascer. */
  allowedEntries: EntryId[];
  /** Voa: ignora móveis, toca e poças e cruza a sala na altura `flyLevel`. */
  flying?: boolean;
  /** Altura de voo (2 = móvel alto). */
  flyLevel?: Level;
  /** Reação à luz da TV ligada. */
  lightReaction: LightReaction;
  /** Rótulos das animações deste mob, quando diferem do padrão (Dex). */
  animLabels?: Partial<Record<MobAnim, string>>;
  habitat: string;
  size: string;
  weight: string;
  bio: string;
  personality: string[];
  stats: { hp: number; carapaca: number; speed: number; chaseSpeed: number };
  attacks: MobAttack[];
  behavior: string[];
  tips: string[];
  respawnMs: number;
  /** Passeio em volta de onde nasceu: raio horizontal e vertical, e a cada quanto escolhe outro ponto. */
  wander: { rx: number; ry: number; repickMs: number };
  /** Desiste do gato que ficar a mais de `range` px por `ms`. */
  leash: { range: number; ms: number };
  /** Parada depois da investida, ms. */
  recoverMs: number;
  palette: string;
}

const data = raw as unknown as { rules: Record<string, string>; mobs: Mob[] };

export const MOB_RULES = data.rules;
export const MOBS = data.mobs;

export function getMob(id: MobId | string): Mob {
  const m = MOBS.find((x) => x.id === id);
  if (!m) throw new Error(`Mob desconhecido: ${id}`);
  return m;
}

export function mobAttack(m: Mob, id: string): MobAttack {
  const a = m.attacks.find((x) => x.id === id);
  if (!a) throw new Error(`Ataque desconhecido: ${m.id}.${id}`);
  return a;
}

const RANK_TIER = new Map(RANKS.map((r) => [r.id, r.tier]));

/** Tier (1 a 7) da patente que libera o mob. */
export const mobUnlockTier = (m: Mob): number => RANK_TIER.get(m.unlockRank) ?? 1;

/** Mobs que já saem numa noite desta patente (tier). */
export const unlockedMobsForTier = (tier: number): Mob[] => MOBS.filter((m) => mobUnlockTier(m) <= tier);

/** Mobs liberados exatamente nesta patente (Trilha de Patentes e aviso no resultado). */
export const mobsUnlockedAtRank = (rankId: RankId): Mob[] => MOBS.filter((m) => m.unlockRank === rankId);

/** Liberado na Dex e no Treino: a patente de qualquer uma das filas basta. */
export function isMobUnlocked(m: Mob, stats: { soloPoints: number; multiPoints: number }): boolean {
  return Math.max(rankFor(stats.soloPoints).tier, rankFor(stats.multiPoints).tier) >= mobUnlockTier(m);
}

/** Mobs que estavam bloqueados em `before` e passaram a estar liberados em `after`. */
export function newlyUnlockedMobs(before: { soloPoints: number; multiPoints: number }, after: { soloPoints: number; multiPoints: number }): Mob[] {
  return MOBS.filter((m) => !isMobUnlocked(m, before) && isMobUnlocked(m, after));
}

/** Rótulo de uma animação na Dex. */
export const mobAnimLabel = (m: Mob, a: MobAnim): string => m.animLabels?.[a] ?? MOB_ANIMS[a].label;

/** Redução de dano da Carapaça, mesma fórmula da Pelagem. */
export const mobReduction = (m: Mob) => m.stats.carapaca / (m.stats.carapaca + 100);

export type MobAnim = "idle" | "run" | "windup" | "charge" | "bite" | "hurt" | "dead";
export type MobSide = "right" | "left";

/** Quadros e FPS das animações dos mobs (iguais ao gerador em scripts/sprites/mobs.js). */
export const MOB_ANIMS: Record<MobAnim, { frames: number; fps: number; label: string }> = {
  idle: { frames: 4, fps: 6, label: "Parada" },
  run: { frames: 4, fps: 14, label: "Correndo" },
  windup: { frames: 4, fps: 12, label: "Empinando" },
  charge: { frames: 2, fps: 16, label: "Investida" },
  bite: { frames: 3, fps: 12, label: "Mordida" },
  hurt: { frames: 2, fps: 12, label: "Dano" },
  dead: { frames: 4, fps: 8, label: "Derrotada" },
};
export const MOB_ANIM_IDS = Object.keys(MOB_ANIMS) as MobAnim[];
export const mobSpriteUrl = (id: string, anim: MobAnim, side: MobSide) => `/assets/sprites/${id}_${anim}_${side}.png`;
