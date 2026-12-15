import { AWARD_DEFS, type AwardId } from "../match/awards";
import { rankProgress, type RankProgress, type RankQueue } from "../match/ranks";

/**
 * Estatísticas de carreira do jogador (spec 025): pontos das duas filas de patente,
 * abates, desmaios e medalhas de destaque. Ficam em `users/{uid}/stats/summary`.
 */

export type MedalId = "alpha" | AwardId;

export const MEDAL_IDS: readonly MedalId[] = ["alpha", "muralha", "acrobata", "chinelo", "intocavel", "critico", "caos"];

export type PlayerMedals = Record<MedalId, number>;

export interface PlayerStats {
  soloPoints: number;
  multiPoints: number;
  kills: number;
  faints: number;
  medals: PlayerMedals;
  /** Hora da última gravação no servidor (ms), quando conhecida. */
  updatedAt?: number;
}

/** O que uma partida soma ao resumo do jogador local. */
export interface MatchStatsDelta {
  queue: RankQueue;
  points: number;
  kills: number;
  faints: number;
  medals: Partial<PlayerMedals>;
}

export interface MedalDef {
  id: MedalId;
  name: string;
  /** Nome do `PixelGlyph` em `ui/RankBadge.ts`. */
  glyph: "crown" | "shield" | "jump" | "slipper" | "feather" | "spark" | "chaos";
  criteria: string;
}

const awardMedal = (id: AwardId): MedalDef => ({
  id,
  name: AWARD_DEFS[id].name,
  glyph: AWARD_DEFS[id].icon as MedalDef["glyph"],
  criteria: AWARD_DEFS[id].criteria,
});

/** As 7 medalhas de destaque, na ordem de exibição: Gato Alfa e os 6 Prêmios Surpresa. */
export const MEDAL_DEFS: readonly MedalDef[] = [
  { id: "alpha", name: "Gato Alfa", glyph: "crown", criteria: "1º lugar no pódio Multiplayer" },
  awardMedal("muralha"),
  awardMedal("acrobata"),
  awardMedal("chinelo"),
  awardMedal("intocavel"),
  awardMedal("critico"),
  awardMedal("caos"),
];

const count = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
};

export const emptyMedals = (): PlayerMedals => ({ alpha: 0, muralha: 0, acrobata: 0, chinelo: 0, intocavel: 0, critico: 0, caos: 0 });

export const emptyStats = (): PlayerStats => ({ soloPoints: 0, multiPoints: 0, kills: 0, faints: 0, medals: emptyMedals() });

/** Lê um resumo vindo de fora (Firestore, localStorage) sem confiar no formato. */
export function sanitizeStats(raw: unknown): PlayerStats {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const m = (d.medals && typeof d.medals === "object" ? d.medals : {}) as Record<string, unknown>;
  const medals = emptyMedals();
  for (const id of MEDAL_IDS) medals[id] = count(m[id]);
  const out: PlayerStats = {
    soloPoints: count(d.soloPoints),
    multiPoints: count(d.multiPoints),
    kills: count(d.kills),
    faints: count(d.faints),
    medals,
  };
  if (typeof d.updatedAt === "number" && Number.isFinite(d.updatedAt)) out.updatedAt = d.updatedAt;
  return out;
}

export const pointsOf = (s: PlayerStats, queue: RankQueue): number => (queue === "solo" ? s.soloPoints : s.multiPoints);

export interface FeaturedRank {
  queue: RankQueue;
  points: number;
  progress: RankProgress;
}

/** Patente em destaque: a fila com mais pontos; empate (inclusive 0 × 0) fica com a Multi. */
export function featuredRank(s: PlayerStats): FeaturedRank {
  const queue: RankQueue = s.soloPoints > s.multiPoints ? "solo" : "multi";
  const points = pointsOf(s, queue);
  return { queue, points, progress: rankProgress(points) };
}

/** Texto compacto da barra: "420 / 800 pts" ou "7.420 pts · MÁX". */
export function progressText(p: RankProgress): string {
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  return p.next ? `${fmt(p.points)} / ${fmt(p.next.minPoints)} pts` : `${fmt(p.points)} pts · MÁX`;
}

/**
 * Delta da partida para o jogador local. Medalhas só contam no Multiplayer:
 * +1 Gato Alfa no 1º lugar e +1 em cada Prêmio Surpresa ganho.
 */
export function matchDelta(input: {
  solo: boolean;
  rankGain: number;
  killed?: number;
  faints?: number;
  isAlpha?: boolean;
  awardsWon?: readonly AwardId[];
}): MatchStatsDelta {
  const medals: Partial<PlayerMedals> = {};
  if (!input.solo) {
    if (input.isAlpha) medals.alpha = 1;
    for (const id of input.awardsWon ?? []) medals[id] = (medals[id] ?? 0) + 1;
  }
  return {
    queue: input.solo ? "solo" : "multi",
    points: count(input.rankGain),
    kills: count(input.killed),
    faints: count(input.faints),
    medals,
  };
}

/** Soma o delta ao resumo. Nunca diminui nada (as regras do Firestore também exigem isso). */
export function applyMatchDelta(s: PlayerStats, d: MatchStatsDelta): PlayerStats {
  const medals = { ...s.medals };
  for (const id of MEDAL_IDS) medals[id] += count(d.medals[id]);
  return {
    soloPoints: s.soloPoints + (d.queue === "solo" ? count(d.points) : 0),
    multiPoints: s.multiPoints + (d.queue === "multi" ? count(d.points) : 0),
    kills: s.kills + count(d.kills),
    faints: s.faints + count(d.faints),
    medals,
  };
}

/**
 * Fonte das estatísticas do jogador. Implementações: Firestore (com cache local) e
 * localStorage (sem Firebase).
 */
export interface PlayerStatsService {
  /** Último resumo conhecido do jogador logado (síncrono, para pintar a tela sem esperar a rede). */
  current(): PlayerStats;
  /**
   * Acompanha o resumo de `uid` (o próprio ou de um amigo confirmado). `null` = ainda carregando.
   * Sem documento, entrega `emptyStats()`. Devolve a função que para de ouvir.
   */
  watch(uid: string, cb: (s: PlayerStats | null) => void): () => void;
  /** Soma uma partida ao resumo do jogador logado. Nunca rejeita: sem rede, guarda para enviar depois. */
  recordMatch(delta: MatchStatsDelta): Promise<PlayerStats>;
}
