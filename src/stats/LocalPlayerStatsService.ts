import { loadLocalRankPoints, saveLocalRankPoints } from "../match/ranks";
import {
  applyMatchDelta,
  emptyStats,
  sanitizeStats,
  type MatchStatsDelta,
  type PlayerStats,
  type PlayerStatsService,
} from "./PlayerStatsService";

const KEY = "cow_stats_local";

/** Pontos de patente que a spec 024 guardava só no navegador. */
export const localRankSeed = (): PlayerStats => ({
  ...emptyStats(),
  soloPoints: loadLocalRankPoints("solo"),
  multiPoints: loadLocalRankPoints("multi"),
});

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage indisponível: segue só em memória
  }
}

/**
 * Estatísticas só no navegador (spec 025), para quando o Firebase não está configurado.
 * Parte dos pontos locais da spec 024 e mantém `cow_rank_points_*` em sincronia.
 */
export class LocalPlayerStatsService implements PlayerStatsService {
  private listeners = new Set<(s: PlayerStats) => void>();
  private memory: PlayerStats | null = null;

  current(): PlayerStats {
    const saved = read(KEY);
    const seed = localRankSeed();
    const base = saved ? sanitizeStats(saved) : (this.memory ?? seed);
    // Se alguém ainda gravou nas chaves antigas, os pontos nunca ficam abaixo delas.
    return {
      ...base,
      soloPoints: Math.max(base.soloPoints, seed.soloPoints),
      multiPoints: Math.max(base.multiPoints, seed.multiPoints),
    };
  }

  watch(_uid: string, cb: (s: PlayerStats | null) => void): () => void {
    this.listeners.add(cb);
    cb(this.current());
    return () => {
      this.listeners.delete(cb);
    };
  }

  async recordMatch(delta: MatchStatsDelta): Promise<PlayerStats> {
    const next = applyMatchDelta(this.current(), delta);
    this.memory = next;
    write(KEY, next);
    saveLocalRankPoints("solo", next.soloPoints);
    saveLocalRankPoints("multi", next.multiPoints);
    for (const cb of this.listeners) cb(next);
    return next;
  }
}
