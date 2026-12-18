import type { CatId } from "../net/MatchService";
import { HOUR_S, PREP_S, seededRng, WARN_S } from "./night";

/** Aviso antes de cada Capricho começar, s: o mesmo da horda (fix 024.3), um anúncio só. */
export const WHIM_WARN_S = WARN_S;
/** Duração de cada Capricho, s. */
export const WHIM_DURATION_S = 20;
/**
 * Hordas (índice em `hordes()`) que trazem um Capricho junto (fix 024.3): a 2ª e a 4ª (01:00 e 03:00).
 * Antes eram horários soltos (00:45 e 02:15), quase sempre com a horda já derrotada.
 */
export const WHIM_HORDES = [1, 3] as const;
/** Início dos 2 Caprichos da noite: o mesmo segundo da horda (`hordes()[i].at`). */
export const WHIM_TIMES_S = WHIM_HORDES.map((i) => PREP_S + i * HOUR_S);

export const WHIM_MULTI_WIN_PTS = 60;
export const WHIM_MULTI_TIE_PTS = 40;
export const WHIM_SOLO_WIN_PTS = 25;

export type WhimKind = "guizo_quente" | "hora_do_chinelo" | "gato_arisco" | "anjo_da_guarda";

export interface WhimDef {
  kind: WhimKind;
  nameMulti: string;
  nameSolo: string;
  ruleMulti: string;
  ruleSolo: string;
  soloTarget: number;
}

export const WHIM_DEFS: Record<WhimKind, WhimDef> = {
  guizo_quente: {
    kind: "guizo_quente",
    nameMulti: "Guizo Quente",
    nameSolo: "Guizo Quente",
    ruleMulti: "Termine os 20 s segurando o Guizo Dourado!",
    ruleSolo: "Termine os 20 s segurando o Guizo!",
    soloTarget: 1,
  },
  hora_do_chinelo: {
    kind: "hora_do_chinelo",
    nameMulti: "Hora do Chinelo",
    nameSolo: "Hora do Chinelo",
    ruleMulti: "Esmague mais baratas com chinelos da sapateira!",
    ruleSolo: "Esmague 2 baratas com chinelada!",
    soloTarget: 2,
  },
  gato_arisco: {
    kind: "gato_arisco",
    nameMulti: "Gato Arisco",
    nameSolo: "Gato Arisco",
    ruleMulti: "Faça mais esquivas perfeitas fora de esconderijos!",
    ruleSolo: "Faça 2 esquivas perfeitas no salto!",
    soloTarget: 2,
  },
  anjo_da_guarda: {
    kind: "anjo_da_guarda",
    nameMulti: "Anjo da Guarda",
    nameSolo: "Controle de Horda",
    ruleMulti: "Atordoe, provoque, cegue ou proteja aliados!",
    ruleSolo: "Atordoe, provoque ou cegue 4 baratas!",
    soloTarget: 4,
  },
};

export type WhimPhase = "warn" | "active" | "done";

export interface WhimState {
  id: string;
  index: number;
  kind: WhimKind;
  name: string;
  rule: string;
  phase: WhimPhase;
  startsAt: number;
  endsAt: number;
  /** Meta numérica no modo Solo (0 no Multi). */
  target: number;
  /** Pontos parciais do Capricho por gato. */
  scores: Partial<Record<CatId, number>>;
  /** Gato(s) vencedores quando `phase === "done"`. */
  winners: CatId[];
  pointsAwarded: number;
}

export interface WhimSummary {
  id: string;
  kind: WhimKind;
  name: string;
  target: number;
  achieved: number;
  completed: boolean;
  winners: CatId[];
  pointsAwarded: number;
}

export function planWhims(seed: number, solo: boolean): WhimKind[] {
  const pool: WhimKind[] = solo
    ? ["hora_do_chinelo", "gato_arisco", "anjo_da_guarda"]
    : ["guizo_quente", "hora_do_chinelo", "gato_arisco", "anjo_da_guarda"];

  const rng = seededRng((seed ^ 0x43a1f) >>> 0);
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, WHIM_TIMES_S.length);
}

export class WhimTracker {
  readonly solo: boolean;
  readonly planned: WhimKind[];
  current: WhimState | null = null;
  readonly completed: WhimSummary[] = [];
  private readonly damageTakenInActive: Partial<Record<CatId, number>> = {};
  private nextIndex = 0;

  constructor(seed: number, solo: boolean) {
    this.solo = solo;
    this.planned = planWhims(seed, solo);
  }

  /** Avança o relógio dos Caprichos; retorna o resultado se um Capricho acabou de encerrar. */
  step(
    t: number,
    bellHolderCat: CatId | null = null
  ): { finished: WhimSummary | null; changed: boolean } {
    let changed = false;
    let finished: WhimSummary | null = null;

    // Iniciar aviso do próximo Capricho
    if (!this.current && this.nextIndex < this.planned.length) {
      const startsAt = WHIM_TIMES_S[this.nextIndex];
      if (t >= startsAt - WHIM_WARN_S) {
        const kind = this.planned[this.nextIndex];
        const def = WHIM_DEFS[kind];
        this.current = {
          id: `w${this.nextIndex}-${kind}`,
          index: this.nextIndex,
          kind,
          name: this.solo ? def.nameSolo : def.nameMulti,
          rule: this.solo ? def.ruleSolo : def.ruleMulti,
          phase: t >= startsAt ? "active" : "warn",
          startsAt,
          endsAt: startsAt + WHIM_DURATION_S,
          target: this.solo ? def.soloTarget : 0,
          scores: {},
          winners: [],
          pointsAwarded: 0,
        };
        for (const k of Object.keys(this.damageTakenInActive) as CatId[]) delete this.damageTakenInActive[k];
        changed = true;
      }
    }

    if (this.current) {
      if (this.current.phase === "warn" && t >= this.current.startsAt) {
        this.current.phase = "active";
        changed = true;
      }

      if (this.current.phase === "active" && t >= this.current.endsAt) {
        finished = this.finishCurrent(bellHolderCat);
        this.nextIndex++;
        this.current = null;
        changed = true;
      }
    }

    return { finished, changed };
  }

  /** Registra progresso no Capricho ativo. */
  record(kind: WhimKind, cat: CatId, amount = 1): boolean {
    if (!this.current || this.current.phase !== "active" || this.current.kind !== kind) return false;
    if (amount <= 0) return false;
    this.current.scores[cat] = (this.current.scores[cat] ?? 0) + amount;
    return true;
  }

  /** Registra dano sofrido durante *Gato Arisco* (usado como desempate). */
  recordDamageTaken(cat: CatId, amount: number): void {
    if (!this.current || this.current.phase !== "active" || this.current.kind !== "gato_arisco") return;
    this.damageTakenInActive[cat] = (this.damageTakenInActive[cat] ?? 0) + Math.max(0, amount);
  }

  /** Indica se a sapateira está com chinelos temporários liberados (*Hora do Chinelo*). */
  get freeSlippersActive(): boolean {
    return Boolean(this.current && this.current.phase === "active" && this.current.kind === "hora_do_chinelo");
  }

  private finishCurrent(bellHolderCat: CatId | null): WhimSummary {
    const w = this.current!;
    let winners: CatId[] = [];
    let pointsAwarded = 0;
    let achieved = 0;

    if (this.solo) {
      const vals = Object.entries(w.scores) as [CatId, number][];
      if (vals.length > 0) {
        achieved = vals[0][1];
        if (achieved >= w.target) {
          winners = [vals[0][0]];
          pointsAwarded = WHIM_SOLO_WIN_PTS;
        }
      }
    } else if (w.kind === "guizo_quente") {
      if (bellHolderCat) {
        winners = [bellHolderCat];
        pointsAwarded = WHIM_MULTI_WIN_PTS;
        achieved = 1;
      }
    } else {
      const entries = (Object.entries(w.scores) as [CatId, number][]).filter(([, v]) => v > 0);
      if (entries.length > 0) {
        const max = Math.max(...entries.map(([, v]) => v));
        achieved = max;
        let top = entries.filter(([, v]) => v === max).map(([c]) => c);
        if (w.kind === "gato_arisco" && top.length > 1) {
          const minDmg = Math.min(...top.map((c) => this.damageTakenInActive[c] ?? 0));
          top = top.filter((c) => (this.damageTakenInActive[c] ?? 0) === minDmg);
        }
        winners = top;
        pointsAwarded = top.length > 1 ? WHIM_MULTI_TIE_PTS : WHIM_MULTI_WIN_PTS;
      }
    }

    const summary: WhimSummary = {
      id: w.id,
      kind: w.kind,
      name: w.name,
      target: w.target,
      achieved,
      completed: winners.length > 0,
      winners,
      pointsAwarded,
    };
    this.completed.push(summary);
    return summary;
  }

  snapshot(): WhimState | null {
    if (!this.current) return null;
    return {
      ...this.current,
      scores: { ...this.current.scores },
      winners: [...this.current.winners],
    };
  }
}
