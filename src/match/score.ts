import { getMob, type MobId } from "../data/mobs";
import { CATS, type CatId } from "../net/MatchService";
import { TOTAL_ROACHES } from "./night";

/** Pontos por barata derrotada. */
export const POINTS_PER_KILL = 10;
/** Pontos da casa por abate de cada mob (spec 030): barata 10, mariposa 15. */
export const mobPoints = (mob: MobId): number => getMob(mob).points;
/** Bônus extra por barata esmagada com chinelo (spec 024). */
export const POINTS_PER_CHINELADA = 25;
/** Bônus por segundo restante ao limpar uma horda antes da hora seguinte (spec 024). */
export const POINTS_PER_FAST_CLEAR_S = 2;
/** Bônus por esquiva perfeita no salto (spec 024). */
export const POINTS_PER_DODGE = 5;
/** Bônus se ninguém do grupo desmaiou durante a noite (spec 024). */
export const INTACT_NIGHT_BONUS = 150;
/**
 * Estrelas mínimas para os bônus de "não desmaiar" (fix da spec 024): sem isso, ficar
 * parado/escondido a noite toda rendia Noite intacta e Sem desmaios sem jogar.
 */
export const MIN_STARS_FOR_CLEAN_BONUS = 1;
export const earnsCleanBonus = (stars: number): boolean => stars >= MIN_STARS_FOR_CLEAN_BONUS;
/** Bônus da bagunça: pontos por % do medidor (spec 008). */
export const MESS_BONUS_PER_PCT = 3;
export const MESS_BONUS_MAX = 300;

export const nightPoints = (killed: number): number => killed * POINTS_PER_KILL;
export const messBonus = (pct: number): number => Math.min(MESS_BONUS_MAX, Math.round(Math.max(0, pct) * MESS_BONUS_PER_PCT));
export const totalPoints = (killed: number, messPct: number): number => nightPoints(killed) + messBonus(messPct);

export type StarCount = 0 | 1 | 2 | 3;

export interface Stars {
  stars: StarCount;
  label: string;
}

/**
 * Metas de 1, 2 e 3 estrelas para uma noite de `total` mobs (spec 030): a mesma proporção
 * da spec 009 (40, 70 e 95 de 105). 105 → 40/70/95; 126 → 48/84/114.
 */
export function starThresholds(total = TOTAL_ROACHES): [number, number, number] {
  return [40, 70, 95].map((n) => Math.round(total * (n / TOTAL_ROACHES))) as [number, number, number];
}

/** Estrelas pelos mobs derrotados (de `total`, padrão 105). */
export function starsFor(killed: number, total = TOTAL_ROACHES): Stars {
  const [one, two, three] = starThresholds(total);
  if (killed >= three) return { stars: 3, label: "Casa limpa" };
  if (killed >= two) return { stars: 2, label: "Quase" };
  if (killed >= one) return { stars: 1, label: "Infestada" };
  return { stars: 0, label: "Perderam a casa" };
}

export interface CatStats {
  killed: number;
  damage: number;
  faints: number;
  chineladas: number;
  dodges: number;
  damageTaken: number;
  taunts: number;
  crits: number;
  messPct: number;
  whimsWon: number;
  whimPoints: number;
  bellSec: number;
  bellBonus: number;
}

export interface ScoreJSON {
  killed: number;
  /** Spec 030: soma dos pontos dos abates (sem isso, killed × 10). */
  killPoints?: number;
  /** Spec 030: abates de cada mob na noite. */
  byMob?: Partial<Record<MobId, number>>;
  fastClearSec?: number;
  byCat: Record<CatId, CatStats>;
}

export interface HouseScoreBreakdown {
  kills: number;
  chineladas: number;
  chineladaCount: number;
  fastClear: number;
  fastClearSec: number;
  dodges: number;
  dodgeCount: number;
  intactNight: number;
  totalFaints: number;
  mess: number;
  messPct: number;
  total: number;
}

export interface MultiRankBreakdown {
  houseBase: number;
  podium: number;
  cleanRun: number;
  total: number;
}

export interface SoloRankBreakdown {
  houseBase: number;
  whims: number;
  cleanRun: number;
  chineladas: number;
  mess: number;
  messTier: string;
  total: number;
}

const MULTI_BASE_BY_STARS: Record<StarCount, number> = { 0: 25, 1: 60, 2: 100, 3: 150 };
const MULTI_PODIUM_BY_PLACE: Record<1 | 2 | 3, number> = { 1: 50, 2: 25, 3: 10 };
const SOLO_BASE_BY_STARS: Record<StarCount, number> = { 0: 20, 1: 55, 2: 95, 3: 145 };

/** Faixa da bagunça (spec 008) convertida para bônus na Patente Solo (spec 024). */
export function soloMessRankBonus(messPct: number): { points: number; label: string } {
  const pct = Math.max(0, messPct);
  if (pct >= 75) return { points: 30, label: "Destruída" };
  if (pct >= 45) return { points: 20, label: "Zoneada" };
  if (pct >= 20) return { points: 10, label: "Bagunçada" };
  return { points: 0, label: "Arrumada" };
}

/** Pontos de Patente Multiplayer ao final da noite (máximo: 215). */
export function multiRankPoints(input: { stars: StarCount; place: 1 | 2 | 3; faints: number }): MultiRankBreakdown {
  const houseBase = MULTI_BASE_BY_STARS[input.stars];
  const podium = MULTI_PODIUM_BY_PLACE[input.place];
  const cleanRun = input.faints === 0 && earnsCleanBonus(input.stars) ? 15 : 0;
  return { houseBase, podium, cleanRun, total: houseBase + podium + cleanRun };
}

/** Pontos de Patente Solo ao final da noite (máximo: 275). */
export function soloRankPoints(input: {
  stars: StarCount;
  whimsCompleted: number;
  faints: number;
  chineladas: number;
  messPct: number;
}): SoloRankBreakdown {
  const houseBase = SOLO_BASE_BY_STARS[input.stars];
  const whims = Math.min(2, Math.max(0, Math.floor(input.whimsCompleted))) * 25;
  const cleanRun = input.faints === 0 && earnsCleanBonus(input.stars) ? 20 : 0;
  const chineladas = Math.min(30, Math.max(0, Math.floor(input.chineladas)) * 10);
  const messInfo = soloMessRankBonus(input.messPct);
  return {
    houseBase,
    whims,
    cleanRun,
    chineladas,
    mess: messInfo.points,
    messTier: messInfo.label,
    total: houseBase + whims + cleanRun + chineladas + messInfo.points,
  };
}

/** Pontos dos abates de um placar: `killPoints` quando veio, senão `killed × 10`. */
export const killPointsOf = (score: Pick<ScoreJSON, "killed" | "killPoints">): number =>
  typeof score.killPoints === "number" ? score.killPoints : nightPoints(score.killed);

/** Calcula o detalhamento completo da Pontuação da Casa (spec 024; `total` de mobs da noite na spec 030). */
export function houseScoreBreakdown(score: ScoreJSON, messPct: number, total = TOTAL_ROACHES): HouseScoreBreakdown {
  let chineladaCount = 0;
  let dodgeCount = 0;
  let totalFaints = 0;
  for (const c of CATS) {
    const s = score.byCat[c];
    chineladaCount += s.chineladas;
    dodgeCount += s.dodges;
    totalFaints += s.faints;
  }
  const kills = killPointsOf(score);
  const chineladas = chineladaCount * POINTS_PER_CHINELADA;
  const fastClearSec = Math.max(0, Math.floor(score.fastClearSec ?? 0));
  const fastClear = fastClearSec * POINTS_PER_FAST_CLEAR_S;
  const dodges = dodgeCount * POINTS_PER_DODGE;
  const intactNight = totalFaints === 0 && earnsCleanBonus(starsFor(score.killed, total).stars) ? INTACT_NIGHT_BONUS : 0;
  const mess = messBonus(messPct);
  return {
    kills,
    chineladas,
    chineladaCount,
    fastClear,
    fastClearSec,
    dodges,
    dodgeCount,
    intactNight,
    totalFaints,
    mess,
    messPct: Math.max(0, Math.round(messPct)),
    total: kills + chineladas + fastClear + dodges + intactNight + mess,
  };
}

export const emptyCatStats = (): CatStats => ({
  killed: 0,
  damage: 0,
  faints: 0,
  chineladas: 0,
  dodges: 0,
  damageTaken: 0,
  taunts: 0,
  crits: 0,
  messPct: 0,
  whimsWon: 0,
  whimPoints: 0,
  bellSec: 0,
  bellBonus: 0,
});

/** Pontos de Destaque acumulados durante a partida (antes dos Prêmios Surpresa). */
export function highlightPointsBase(stats: CatStats): number {
  return Math.floor(stats.bellSec) * 3 + stats.bellBonus + stats.whimPoints;
}

/** Cópia para a rede: o tempo do Guizo vai com 2 casas (o anfitrião guarda o valor bruto). */
function catStatsJSON(stats: CatStats): CatStats {
  return { ...stats, bellSec: Math.round(stats.bellSec * 100) / 100 };
}

/** Placar da noite, mantido pelo anfitrião e publicado para todos. */
export class Scoreboard {
  killed = 0;
  killPoints = 0;
  byMob: Partial<Record<MobId, number>> = {};
  fastClearSec = 0;
  byCat = Object.fromEntries(CATS.map((c) => [c, emptyCatStats()])) as Record<CatId, CatStats>;

  static from(json: Partial<ScoreJSON> | null | undefined): Scoreboard {
    const s = new Scoreboard();
    if (!json) return s;
    s.killed = Number(json.killed) || 0;
    s.killPoints = killPointsOf({ killed: s.killed, killPoints: json.killPoints });
    s.byMob = json.byMob ? { ...json.byMob } : s.killed ? { barata: s.killed } : {};
    s.fastClearSec = Number(json.fastClearSec) || 0;
    for (const c of CATS) s.byCat[c] = { ...emptyCatStats(), ...(json.byCat?.[c] ?? {}) };
    return s;
  }

  /** Pontuação ao vivo da casa no HUD (abates + chineladas + limpeza rápida + esquivas). */
  get points(): number {
    let chineladas = 0;
    let dodges = 0;
    for (const c of CATS) {
      chineladas += this.byCat[c].chineladas;
      dodges += this.byCat[c].dodges;
    }
    return (
      this.killPoints +
      chineladas * POINTS_PER_CHINELADA +
      Math.floor(this.fastClearSec) * POINTS_PER_FAST_CLEAR_S +
      dodges * POINTS_PER_DODGE
    );
  }

  /** Mob derrotado; `cat` null quando ninguém levou o crédito (faísca). */
  kill(cat: CatId | null, chinelo = false, mob: MobId = "barata"): void {
    this.killed++;
    this.killPoints += mobPoints(mob);
    this.byMob[mob] = (this.byMob[mob] ?? 0) + 1;
    if (!cat) return;
    this.byCat[cat].killed++;
    if (chinelo) this.byCat[cat].chineladas++;
  }

  damage(cat: CatId, amount: number, crit = false): void {
    this.byCat[cat].damage += Math.round(amount);
    if (crit) this.byCat[cat].crits++;
  }

  faint(cat: CatId): void {
    this.byCat[cat].faints++;
  }

  dodge(cat: CatId): void {
    this.byCat[cat].dodges++;
  }

  takeDamage(cat: CatId, amount: number): void {
    this.byCat[cat].damageTaken += Math.round(Math.max(0, amount));
  }

  taunt(cat: CatId): void {
    this.byCat[cat].taunts++;
  }

  addMess(cat: CatId, deltaPct: number): void {
    if (deltaPct > 0) this.byCat[cat].messPct += Math.round(deltaPct);
  }

  addFastClear(seconds: number): void {
    if (seconds > 0) this.fastClearSec += Math.floor(seconds);
  }

  addBellTime(cat: CatId, seconds: number): void {
    // Fix 024.2: soma bruta. Chamada uma vez por quadro (~0,017 s); arredondar aqui zerava tudo.
    if (seconds > 0) this.byCat[cat].bellSec += seconds;
  }

  awardBellFinish(cat: CatId, bonus = 40): void {
    this.byCat[cat].bellBonus += bonus;
  }

  awardWhim(cat: CatId, points: number): void {
    this.byCat[cat].whimsWon++;
    this.byCat[cat].whimPoints += points;
  }

  toJSON(): ScoreJSON {
    return {
      killed: this.killed,
      killPoints: this.killPoints,
      byMob: { ...this.byMob },
      fastClearSec: this.fastClearSec,
      byCat: Object.fromEntries(CATS.map((c) => [c, catStatsJSON(this.byCat[c])])) as Record<CatId, CatStats>,
    };
  }
}
