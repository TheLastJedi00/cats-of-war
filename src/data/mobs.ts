import raw from "./mobs.json";

export type MobAttackShape = "melee" | "line";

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
  description: string;
}

export interface Mob {
  id: string;
  number: number;
  name: string;
  species: string;
  threat: string;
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

export function getMob(id: string): Mob {
  const m = MOBS.find((x) => x.id === id);
  if (!m) throw new Error(`Mob desconhecido: ${id}`);
  return m;
}

export function mobAttack(m: Mob, id: string): MobAttack {
  const a = m.attacks.find((x) => x.id === id);
  if (!a) throw new Error(`Ataque desconhecido: ${m.id}.${id}`);
  return a;
}

/** Redução de dano da Carapaça, mesma fórmula da Pelagem. */
export const mobReduction = (m: Mob) => m.stats.carapaca / (m.stats.carapaca + 100);
