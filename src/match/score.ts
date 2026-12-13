import { CATS, type CatId } from "../net/MatchService";

/** Pontos por barata derrotada. */
export const POINTS_PER_KILL = 10;
/** Bônus da bagunça: pontos por % do medidor (spec 008). */
export const MESS_BONUS_PER_PCT = 3;
export const MESS_BONUS_MAX = 300;

export const nightPoints = (killed: number): number => killed * POINTS_PER_KILL;
export const messBonus = (pct: number): number => Math.min(MESS_BONUS_MAX, Math.round(Math.max(0, pct) * MESS_BONUS_PER_PCT));
export const totalPoints = (killed: number, messPct: number): number => nightPoints(killed) + messBonus(messPct);

export interface Stars {
  stars: 0 | 1 | 2 | 3;
  label: string;
}

/** Estrelas pelas baratas derrotadas (de 105). */
export function starsFor(killed: number): Stars {
  if (killed >= 95) return { stars: 3, label: "Casa limpa" };
  if (killed >= 70) return { stars: 2, label: "Quase" };
  if (killed >= 40) return { stars: 1, label: "Infestada" };
  return { stars: 0, label: "Perderam a casa" };
}

export interface CatStats {
  killed: number;
  damage: number;
  faints: number;
  chineladas: number;
}

export interface ScoreJSON {
  killed: number;
  byCat: Record<CatId, CatStats>;
}

const empty = (): CatStats => ({ killed: 0, damage: 0, faints: 0, chineladas: 0 });

/** Placar da noite, mantido pelo anfitrião e publicado para todos. */
export class Scoreboard {
  killed = 0;
  byCat: Record<CatId, CatStats> = { chico: empty(), nezuko: empty(), neskau: empty() };

  static from(json: Partial<ScoreJSON> | null | undefined): Scoreboard {
    const s = new Scoreboard();
    if (!json) return s;
    s.killed = Number(json.killed) || 0;
    for (const c of CATS) s.byCat[c] = { ...empty(), ...(json.byCat?.[c] ?? {}) };
    return s;
  }

  get points(): number {
    return nightPoints(this.killed);
  }

  /** Barata derrotada; `cat` null quando ninguém levou o crédito (faísca). */
  kill(cat: CatId | null, chinelo = false): void {
    this.killed++;
    if (!cat) return;
    this.byCat[cat].killed++;
    if (chinelo) this.byCat[cat].chineladas++;
  }

  damage(cat: CatId, amount: number): void {
    this.byCat[cat].damage += Math.round(amount);
  }

  faint(cat: CatId): void {
    this.byCat[cat].faints++;
  }

  toJSON(): ScoreJSON {
    return { killed: this.killed, byCat: { chico: { ...this.byCat.chico }, nezuko: { ...this.byCat.nezuko }, neskau: { ...this.byCat.neskau } } };
  }
}
