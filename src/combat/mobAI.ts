import type { Level } from "../data/house";
import type { Mob, MobAnim, MobAttack, MobSide } from "../data/mobs";
import type { CatView, Lane, RoachEvent, RoachOptions, RoachState, RoachStatus, RoachWorld } from "./roach";
import type { Point } from "./shapes";

/**
 * O que a simulação, o treino e o desenho usam de qualquer mob (spec 030): a barata
 * (`RoachAI`) e a mariposa (`MothAI`) seguem esta interface, e novos mobs também.
 */
export interface MobAI {
  readonly mob: Mob;
  /** Ataque em linha com aviso (investida, mergulho): o desenho usa a largura da faixa. */
  readonly charge: MobAttack;
  x: number;
  y: number;
  /** Altura em que pode ser acertado agora: 0 chão, 1 móvel baixo, 2 móvel alto. */
  level: Level;
  hp: number;
  state: RoachState;
  aggro: boolean;
  side: MobSide;
  lane: Lane | null;
  readonly alive: boolean;
  readonly anim: MobAnim;
  has(s: RoachStatus, now: number): boolean;
  flag(s: RoachStatus, secs: number, now: number): void;
  /** Aplica dano; devolve true se derrubou. */
  damage(amount: number, now: number): boolean;
  push(dx: number, dy: number, px: number): void;
  step(now: number, dt: number, cat: CatView, world?: RoachWorld): RoachEvent[];
  /** Amanheceu: vai embora por `to`. */
  leave(to: Point): void;
}

/** Último Pó das Asas solto (vai no snapshot: px, py, pl, pt). */
export interface DustDrop {
  x: number;
  y: number;
  level: Level;
  /** Quando saiu, s. */
  t: number;
}

export type MobFactory = (mob: Mob, home: Point, rng: () => number, entry: Point, opts: RoachOptions) => MobAI;
