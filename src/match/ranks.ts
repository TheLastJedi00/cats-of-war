/**
 * Patentes do Cats of War (spec 024): 7 faixas temáticas independentes para
 * as filas Solo e Multiplayer. Pontos sempre sobem (nunca perde patente).
 */

export type RankQueue = "solo" | "multi";

export type RankId =
  | "filhote_de_caixa"
  | "gato_de_apartamento"
  | "sentinela_da_janela"
  | "malhado_de_quintal"
  | "terror_das_3h"
  | "soberano_do_telhado"
  | "farao_felino";

export interface RankDef {
  id: RankId;
  tier: number;
  name: string;
  minPoints: number;
  color: string;
}

export const RANKS: readonly RankDef[] = [
  { id: "filhote_de_caixa", tier: 1, name: "Filhote de Caixa", minPoints: 0, color: "#c89f72" },
  { id: "gato_de_apartamento", tier: 2, name: "Gato de Apartamento", minPoints: 300, color: "#9b8fd6" },
  { id: "sentinela_da_janela", tier: 3, name: "Sentinela da Janela", minPoints: 800, color: "#5fa8e8" },
  { id: "malhado_de_quintal", tier: 4, name: "Malhado de Quintal", minPoints: 1600, color: "#5fd38d" },
  { id: "terror_das_3h", tier: 5, name: "Terror das 3 da Manhã", minPoints: 2800, color: "#ff5d73" },
  { id: "soberano_do_telhado", tier: 6, name: "Soberano do Telhado", minPoints: 4500, color: "#f5a623" },
  { id: "farao_felino", tier: 7, name: "Faraó Felino", minPoints: 7000, color: "#ffd166" },
] as const;

export interface RankProgress {
  current: RankDef;
  next: RankDef | null;
  points: number;
  inTier: number;
  tierSpan: number;
  /** Porcentagem de progresso dentro da faixa atual (0 a 100). */
  pct: number;
  isMax: boolean;
}

export interface RankGainResult {
  before: number;
  after: number;
  gain: number;
  rankBefore: RankDef;
  rankAfter: RankDef;
  leveledUp: boolean;
  progressBefore: RankProgress;
  progressAfter: RankProgress;
}

const sanitizePoints = (pts: number): number => Math.max(0, Math.floor(Number.isFinite(pts) ? pts : 0));

/** Patente pelo id (spec 030: patente que libera cada mob). */
export function rankById(id: RankId): RankDef {
  return RANKS.find((r) => r.id === id) ?? RANKS[0];
}

export function rankFor(points: number): RankDef {
  const p = sanitizePoints(points);
  let found = RANKS[0];
  for (const r of RANKS) {
    if (p >= r.minPoints) found = r;
  }
  return found;
}

export function nextRankFor(points: number): RankDef | null {
  const current = rankFor(points);
  return RANKS[current.tier] ?? null;
}

export function rankProgress(points: number): RankProgress {
  const p = sanitizePoints(points);
  const current = rankFor(p);
  const next = nextRankFor(p);
  if (!next) {
    return { current, next: null, points: p, inTier: p - current.minPoints, tierSpan: 0, pct: 100, isMax: true };
  }
  const tierSpan = next.minPoints - current.minPoints;
  const inTier = p - current.minPoints;
  const pct = Math.max(0, Math.min(100, Math.round((inTier / tierSpan) * 100)));
  return { current, next, points: p, inTier, tierSpan, pct, isMax: false };
}

export function applyRankGain(beforePoints: number, gain: number): RankGainResult {
  const before = sanitizePoints(beforePoints);
  const safeGain = sanitizePoints(gain);
  const after = before + safeGain;
  const progressBefore = rankProgress(before);
  const progressAfter = rankProgress(after);
  return {
    before,
    after,
    gain: safeGain,
    rankBefore: progressBefore.current,
    rankAfter: progressAfter.current,
    leveledUp: progressAfter.current.tier > progressBefore.current.tier,
    progressBefore,
    progressAfter,
  };
}

const STORAGE_PREFIX = "cow_rank_points_";

export function loadLocalRankPoints(queue: RankQueue): number {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${queue}`);
    return sanitizePoints(Number(raw ?? 0));
  } catch {
    return 0;
  }
}

export function saveLocalRankPoints(queue: RankQueue, points: number): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${queue}`, String(sanitizePoints(points)));
  } catch {
    // storage indisponível
  }
}
