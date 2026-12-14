import type { Move } from "../data/moves";

export const ENERGY_MAX = 100;
/** Três da Manhã: recargas 50% mais rápidas. */
export const FAST_RATE = 1.5;
const EPS = 1e-9;

/** Barra de Energia do especial (0 a 100). */
export class Energy {
  value = 0;

  get full(): boolean {
    return this.value >= ENERGY_MAX - EPS;
  }

  add(n: number): void {
    this.value = Math.min(ENERGY_MAX, this.value + n);
  }

  /** Gasta a barra cheia. Devolve false se ainda não encheu. */
  spend(): boolean {
    if (!this.full) return false;
    this.value = 0;
    return true;
  }
}

/** Carga da Barrigada: 0 a 1 entre apertar e soltar. */
export function holdProgress(t0: number, now: number, holdMs: number): number {
  return Math.max(0, Math.min(1, (now - t0) / (holdMs / 1000)));
}

export interface CooldownView {
  ready: boolean;
  /** Segundos até ficar pronto (ou até a próxima carga). */
  left: number;
  /** Recarga completa, em segundos, para desenhar o arco. */
  total: number;
  charges?: number;
  maxCharges?: number;
  /** Energia: 0 a 100. */
  energy?: number;
}

interface ChargeState {
  n: number;
  next: number;
  total: number;
}

/**
 * Recargas dos 4 golpes de um gato. Tempo em segundos, sempre recebido de fora
 * (`now`), para a lógica ser pura e testável.
 */
export class Cooldowns {
  readonly energy = new Energy();
  private readonly moves = new Map<string, Move>();
  private readonly until = new Map<string, number>();
  private readonly totals = new Map<string, number>();
  private readonly charges = new Map<string, ChargeState>();
  private nextAttack = 0;

  constructor(moves: Move[]) {
    for (const m of moves) {
      this.moves.set(m.id, m);
      if (m.recharge.type === "cargas") this.charges.set(m.id, { n: m.recharge.charges ?? 1, next: 0, total: 0 });
    }
  }

  ready(id: string, now: number): boolean {
    const m = this.move(id);
    switch (m.recharge.type) {
      case "energia":
        return this.energy.full;
      case "ataque":
        return now >= this.nextAttack - EPS;
      case "cargas":
        return this.charges.get(id)!.n > 0;
      default:
        return now >= (this.until.get(id) ?? 0) - EPS;
    }
  }

  /** Marca o golpe como usado agora. `rate` > 1 acelera a recarga. */
  spend(id: string, now: number, rate = 1): void {
    const m = this.move(id);
    const secs = (m.recharge.seconds ?? 0) / rate;
    switch (m.recharge.type) {
      case "energia":
        this.energy.spend();
        return;
      case "cargas": {
        const c = this.charges.get(id)!;
        if (c.n === (m.recharge.charges ?? 1)) {
          c.next = now + secs;
          c.total = secs;
        }
        c.n = Math.max(0, c.n - 1);
        return;
      }
      case "recarga":
      case "segurar":
        this.until.set(id, now + secs);
        this.totals.set(id, secs);
        return;
      default:
        return;
    }
  }

  /** Recarga que só começa quando o efeito acaba (Sumiço). */
  startAfter(id: string, effectEnd: number, rate = 1): void {
    const secs = (this.move(id).recharge.seconds ?? 0) / rate;
    this.until.set(id, effectEnd + secs);
    this.totals.set(id, secs);
  }

  setAttack(now: number, interval: number): void {
    this.nextAttack = now + interval;
    this.totals.set("patada", interval);
  }

  /** Adianta a recarga em `secs` (cada acerto do Miau-Miau-Miau adianta o Arranque). */
  reduce(id: string, secs: number): void {
    const c = this.charges.get(id);
    if (c) {
      const max = this.move(id).recharge.charges ?? 1;
      if (c.n < max) c.next -= secs;
      return;
    }
    const u = this.until.get(id);
    if (u !== undefined) this.until.set(id, u - secs);
  }

  /** Deixa no máximo `secs` de recarga a partir de agora (Unhada que derruba um mob). */
  cap(id: string, now: number, secs: number): void {
    const u = this.until.get(id);
    if (u !== undefined && u > now + secs) this.until.set(id, now + secs);
  }

  reset(id: string): void {
    this.until.delete(id);
    const c = this.charges.get(id);
    if (c) c.n = this.move(id).recharge.charges ?? 1;
  }

  /** Repõe as cargas que já voltaram. Chamar a cada quadro. */
  tick(now: number, rate = 1): void {
    for (const [id, c] of this.charges) {
      const r = this.move(id).recharge;
      const max = r.charges ?? 1;
      while (c.n < max && now >= c.next - EPS) {
        c.n++;
        if (c.n < max) {
          const secs = (r.seconds ?? 0) / rate;
          c.next += secs;
          c.total = secs;
        }
      }
    }
  }

  view(id: string, now: number): CooldownView {
    const m = this.move(id);
    const ready = this.ready(id, now);
    switch (m.recharge.type) {
      case "energia":
        return { ready, left: 0, total: 0, energy: this.energy.value };
      case "cargas": {
        const c = this.charges.get(id)!;
        const max = m.recharge.charges ?? 1;
        const left = c.n < max ? Math.max(0, c.next - now) : 0;
        return { ready, left, total: c.total || (m.recharge.seconds ?? 0), charges: c.n, maxCharges: max };
      }
      case "ataque":
        return { ready, left: Math.max(0, this.nextAttack - now), total: this.totals.get("patada") ?? 0 };
      default:
        return {
          ready,
          left: Math.max(0, (this.until.get(id) ?? 0) - now),
          total: this.totals.get(id) ?? m.recharge.seconds ?? 0,
        };
    }
  }

  private move(id: string): Move {
    const m = this.moves.get(id);
    if (!m) throw new Error(`Golpe desconhecido: ${id}`);
    return m;
  }
}
