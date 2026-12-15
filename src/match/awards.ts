import type { CatId } from "../net/MatchService";
import { seededRng } from "./night";
import { highlightPointsBase, type CatStats, type ScoreJSON } from "./score";

/** Pontos de Destaque dados por cada Prêmio Surpresa (spec 024). */
export const SURPRISE_AWARD_POINTS = 50;

export type AwardId = "muralha" | "acrobata" | "chinelo" | "intocavel" | "critico" | "caos";

export interface AwardDef {
  id: AwardId;
  name: string;
  criteria: string;
  icon: string;
}

export const AWARD_DEFS: Record<AwardId, AwardDef> = {
  muralha: { id: "muralha", name: "Muralha da Casa", criteria: "Mais dano absorvido (menos de 2 desmaios)", icon: "shield" },
  acrobata: { id: "acrobata", name: "Acrobata da Sala", criteria: "Mais esquivas perfeitas no salto", icon: "jump" },
  chinelo: { id: "chinelo", name: "Mestre do Chinelo", criteria: "Mais baratas esmagadas com chinelo", icon: "slipper" },
  intocavel: { id: "intocavel", name: "Intocável", criteria: "Menos dano recebido sem desmaiar", icon: "feather" },
  critico: { id: "critico", name: "Golpe de Mestre", criteria: "Mais acertos críticos na noite", icon: "spark" },
  caos: { id: "caos", name: "Agente do Caos", criteria: "Maior % de bagunça causada na sala", icon: "chaos" },
};

const AWARD_ORDER: AwardId[] = ["muralha", "acrobata", "chinelo", "intocavel", "critico", "caos"];

export interface SurpriseAward {
  id: AwardId;
  name: string;
  criteria: string;
  icon: string;
  winners: CatId[];
  valueLabel: string;
  points: number;
}

export interface PodiumEntry {
  cat: CatId;
  place: 1 | 2 | 3;
  isAlpha: boolean;
  bellSec: number;
  bellPoints: number;
  whimsWon: number;
  whimPoints: number;
  awardsWon: AwardId[];
  awardPoints: number;
  highlightTotal: number;
}

export interface PodiumResult {
  awards: SurpriseAward[];
  entries: PodiumEntry[];
}

function evaluateAward(id: AwardId, cats: CatId[], byCat: Record<CatId, CatStats>): SurpriseAward | null {
  const def = AWARD_DEFS[id];
  if (id === "intocavel") {
    const eligible = cats.filter((c) => {
      const s = byCat[c];
      const active = s.killed > 0 || s.damage > 0 || s.bellSec > 0 || s.dodges > 0 || s.taunts > 0;
      return active && s.faints === 0;
    });
    if (!eligible.length) return null;
    const minDmg = Math.min(...eligible.map((c) => byCat[c].damageTaken));
    const winners = eligible.filter((c) => byCat[c].damageTaken === minDmg);
    return {
      ...def,
      winners,
      valueLabel: `${minDmg} dano · 0 desmaios`,
      points: SURPRISE_AWARD_POINTS,
    };
  }

  let metric: (s: CatStats) => number;
  let format: (v: number) => string;

  switch (id) {
    case "muralha":
      metric = (s) => (s.faints < 2 ? s.damageTaken + s.taunts * 15 : 0);
      format = (v) => `${v} resistência`;
      break;
    case "acrobata":
      metric = (s) => s.dodges;
      format = (v) => `${v} esquiva${v === 1 ? "" : "s"}`;
      break;
    case "chinelo":
      metric = (s) => s.chineladas;
      format = (v) => `${v} chinelada${v === 1 ? "" : "s"}`;
      break;
    case "critico":
      metric = (s) => s.crits;
      format = (v) => `${v} crítico${v === 1 ? "" : "s"}`;
      break;
    case "caos":
      metric = (s) => s.messPct;
      format = (v) => `${v}% bagunça`;
      break;
  }

  let best = 0;
  for (const c of cats) {
    const val = metric(byCat[c]);
    if (val > best) best = val;
  }
  if (best <= 0) return null;

  const winners = cats.filter((c) => metric(byCat[c]) === best);
  return {
    ...def,
    winners,
    valueLabel: format(best),
    points: SURPRISE_AWARD_POINTS,
  };
}

/** Sorteia até `count` Prêmios Surpresa distintos de forma determinística pelo `seed`. */
export function pickSurpriseAwards(cats: CatId[], byCat: Record<CatId, CatStats>, seed: number, count = 2): SurpriseAward[] {
  const pool: SurpriseAward[] = [];
  for (const id of AWARD_ORDER) {
    const res = evaluateAward(id, cats, byCat);
    if (res) pool.push(res);
  }
  if (pool.length <= count) return pool;

  const rng = seededRng((seed ^ 0x51f15e) >>> 0);
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

/** Calcula os 2 Prêmios Surpresa e o pódio final da noite (multiplayer). */
export function buildPodium(cats: CatId[], score: ScoreJSON, seed: number): PodiumResult {
  const awards = pickSurpriseAwards(cats, score.byCat, seed, 2);

  const raw = cats.map((cat) => {
    const st = score.byCat[cat];
    const awardsWon = awards.filter((a) => a.winners.includes(cat)).map((a) => a.id);
    const awardPoints = awardsWon.length * SURPRISE_AWARD_POINTS;
    const bellPoints = Math.floor(st.bellSec) * 3 + st.bellBonus;
    const highlightTotal = highlightPointsBase(st) + awardPoints;
    return {
      cat,
      bellSec: st.bellSec,
      bellPoints,
      whimsWon: st.whimsWon,
      whimPoints: st.whimPoints,
      awardsWon,
      awardPoints,
      highlightTotal,
      killed: st.killed,
      damage: st.damage,
    };
  });

  raw.sort(
    (a, b) =>
      b.highlightTotal - a.highlightTotal ||
      b.bellSec - a.bellSec ||
      b.killed - a.killed ||
      b.damage - a.damage ||
      a.cat.localeCompare(b.cat)
  );

  const entries: PodiumEntry[] = raw.map((r, i) => {
    const place = Math.min(3, i + 1) as 1 | 2 | 3;
    return {
      cat: r.cat,
      place,
      isAlpha: place === 1,
      bellSec: r.bellSec,
      bellPoints: r.bellPoints,
      whimsWon: r.whimsWon,
      whimPoints: r.whimPoints,
      awardsWon: r.awardsWon,
      awardPoints: r.awardPoints,
      highlightTotal: r.highlightTotal,
    };
  });

  return { awards, entries };
}
