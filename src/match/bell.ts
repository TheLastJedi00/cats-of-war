import type { Level } from "../data/house";
import type { CatId } from "../net/MatchService";
import { NIGHT_S, PREP_S } from "./night";

/** Momento em que o Guizo surge sobre a mesa: 00:15 da noite (PREP_S + 15 s). */
export const BELL_SPAWN_S = PREP_S + 15;
/** Fim da noite: 04:00 (PREP_S + NIGHT_S). */
export const BELL_FINISH_S = PREP_S + NIGHT_S;
/** Centro da mesa em px (tiles 23, 14 × 32 px). */
export const BELL_SPAWN_POS = { x: 23 * 32, y: 14 * 32, level: 2 as Level };
/** Pontos de Destaque por segundo segurando o Guizo. */
export const BELL_PTS_PER_S = 3;
/** Bônus por terminar a noite (04:00) com o Guizo. */
export const BELL_FINISH_BONUS = 40;
/** Velocidade máxima de quem segura o Guizo, px/s. */
export const BELL_MAX_SPEED = 145;
/** Aumento no raio de detecção das baratas sobre o portador, px. */
export const BELL_DETECTION_BONUS = 40;
/** Proteção contra roubo após pegar ou roubar o Guizo, s. */
export const BELL_IMMUNITY_S = 4;
/** Raio para pegar o Guizo no chão/mesa, px. */
export const BELL_PICKUP_R = 28;
/** Alcance máximo para o tapa de gato roubar o Guizo, px. */
export const BELL_TAG_R = 48;

export type BellEventKind = "spawn" | "pickup" | "steal" | "drop_faint" | "drop_slipper" | "finish";

export interface BellEvent {
  kind: BellEventKind;
  at: number;
  by?: string;
  byCat?: CatId;
  from?: string;
  fromCat?: CatId;
}

export interface BellState {
  active: boolean;
  holder: string | null;
  holderCat: CatId | null;
  x: number;
  y: number;
  level: Level;
  immuneUntil: number;
  heldSec: Record<string, number>;
  finished: boolean;
  lastEvent?: BellEvent | null;
}

export interface BellCatView {
  uid: string;
  cat: CatId;
  x: number;
  y: number;
  level: Level;
  fainted: boolean;
}

export class GoldenBell {
  active = false;
  holder: string | null = null;
  holderCat: CatId | null = null;
  x = BELL_SPAWN_POS.x;
  y = BELL_SPAWN_POS.y;
  level: Level = BELL_SPAWN_POS.level;
  immuneUntil = 0;
  heldSec: Record<string, number> = {};
  finished = false;
  lastEvent: BellEvent | null = null;

  static from(state: Partial<BellState> | null | undefined): GoldenBell {
    const b = new GoldenBell();
    if (!state) return b;
    b.active = Boolean(state.active);
    b.holder = state.holder ?? null;
    b.holderCat = state.holderCat ?? null;
    b.x = Number(state.x) || BELL_SPAWN_POS.x;
    b.y = Number(state.y) || BELL_SPAWN_POS.y;
    b.level = (state.level ?? BELL_SPAWN_POS.level) as Level;
    b.immuneUntil = Number(state.immuneUntil) || 0;
    b.heldSec = { ...(state.heldSec ?? {}) };
    b.finished = Boolean(state.finished);
    b.lastEvent = state.lastEvent ?? null;
    return b;
  }

  /** Avança o estado do Guizo em `dt` segundos no instante `t`. Retorna eventos ocorridos e segundos creditados. */
  step(t: number, dt: number, cats: BellCatView[]): { events: BellEvent[]; creditedCat: CatId | null; creditedSec: number; finishBonusCat: CatId | null } {
    const events: BellEvent[] = [];
    let creditedCat: CatId | null = null;
    let creditedSec = 0;
    let finishBonusCat: CatId | null = null;

    if (!this.active && !this.finished && t >= BELL_SPAWN_S) {
      this.active = true;
      this.x = BELL_SPAWN_POS.x;
      this.y = BELL_SPAWN_POS.y;
      this.level = BELL_SPAWN_POS.level;
      const ev: BellEvent = { kind: "spawn", at: t };
      this.lastEvent = ev;
      events.push(ev);
    }

    if (!this.active || this.finished) {
      return { events, creditedCat, creditedSec, finishBonusCat };
    }

    if (this.holder) {
      const owner = cats.find((c) => c.uid === this.holder);
      if (!owner || owner.fainted) {
        const prev = this.holder;
        const prevCat = this.holderCat ?? undefined;
        this.holder = null;
        this.holderCat = null;
        this.immuneUntil = 0;
        if (owner) {
          this.x = owner.x;
          this.y = owner.y;
          this.level = owner.level;
        }
        const ev: BellEvent = { kind: "drop_faint", at: t, from: prev, fromCat: prevCat };
        this.lastEvent = ev;
        events.push(ev);
      } else {
        this.x = owner.x;
        this.y = owner.y;
        this.level = owner.level;
        if (dt > 0 && t <= BELL_FINISH_S) {
          // Fix 024.2: soma bruta por quadro; o arredondamento fica no toJSON.
          this.heldSec[owner.uid] = (this.heldSec[owner.uid] ?? 0) + dt;
          creditedCat = owner.cat;
          creditedSec = dt;
        }
      }
    }

    if (!this.holder && t < BELL_FINISH_S) {
      for (const c of cats) {
        if (c.fainted || c.level !== this.level) continue;
        if (Math.hypot(c.x - this.x, c.y - this.y) <= BELL_PICKUP_R) {
          this.holder = c.uid;
          this.holderCat = c.cat;
          this.x = c.x;
          this.y = c.y;
          this.immuneUntil = t + BELL_IMMUNITY_S;
          const ev: BellEvent = { kind: "pickup", at: t, by: c.uid, byCat: c.cat };
          this.lastEvent = ev;
          events.push(ev);
          break;
        }
      }
    }

    if (!this.finished && t >= BELL_FINISH_S) {
      this.finished = true;
      if (this.holder && this.holderCat) {
        finishBonusCat = this.holderCat;
        const ev: BellEvent = { kind: "finish", at: t, by: this.holder, byCat: this.holderCat };
        this.lastEvent = ev;
        events.push(ev);
      }
    }

    return { events, creditedCat, creditedSec, finishBonusCat };
  }

  /** Tapa de gato: tenta roubar o Guizo do portador atual. */
  trySteal(t: number, attacker: BellCatView, cats: BellCatView[]): BellEvent | null {
    if (!this.active || this.finished || !this.holder || attacker.fainted) return null;
    if (this.holder === attacker.uid) return null;
    if (t < this.immuneUntil) return null;

    const owner = cats.find((c) => c.uid === this.holder);
    if (!owner || owner.fainted) return null;
    if (owner.level !== attacker.level) return null;
    if (Math.hypot(owner.x - attacker.x, owner.y - attacker.y) > BELL_TAG_R) return null;

    const prev = this.holder;
    const prevCat = this.holderCat ?? undefined;
    this.holder = attacker.uid;
    this.holderCat = attacker.cat;
    this.x = attacker.x;
    this.y = attacker.y;
    this.level = attacker.level;
    this.immuneUntil = t + BELL_IMMUNITY_S;

    const ev: BellEvent = { kind: "steal", at: t, by: attacker.uid, byCat: attacker.cat, from: prev, fromCat: prevCat };
    this.lastEvent = ev;
    return ev;
  }

  /** Chinelada no portador derruba o Guizo no chão. */
  dropBySlipper(t: number, targetUid: string): BellEvent | null {
    if (!this.active || this.finished || this.holder !== targetUid) return null;
    const prev = this.holder;
    const prevCat = this.holderCat ?? undefined;
    this.holder = null;
    this.holderCat = null;
    this.immuneUntil = 0;
    const ev: BellEvent = { kind: "drop_slipper", at: t, from: prev, fromCat: prevCat };
    this.lastEvent = ev;
    return ev;
  }

  toJSON(): BellState {
    return {
      active: this.active,
      holder: this.holder,
      holderCat: this.holderCat,
      x: Math.round(this.x * 10) / 10,
      y: Math.round(this.y * 10) / 10,
      level: this.level,
      immuneUntil: Math.round(this.immuneUntil * 10) / 10,
      heldSec: Object.fromEntries(Object.entries(this.heldSec).map(([uid, sec]) => [uid, Math.round(sec * 100) / 100])),
      finished: this.finished,
      lastEvent: this.lastEvent ? { ...this.lastEvent } : null,
    };
  }
}
