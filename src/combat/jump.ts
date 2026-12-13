import type { JumpStats, Slot } from "../data/moves";
import type { Point } from "./shapes";

/** Agacha antes de sair do chão. */
export const CROUCH_S = 0.07;
/** Pouso, já no chão. */
export const LAND_S = 0.09;
/** Quadros da animação: agacha, impulso, subindo, descendo, pouso. */
export const JUMP_FRAMES = 5;

export type JumpPhase = "crouch" | "air" | "land" | "done";

export interface JumpStep {
  phase: JumpPhase;
  /** Altura do gato acima do chão, em px. */
  z: number;
  frame: number;
  /** Deslocamento neste passo. */
  dx: number;
  dy: number;
  /** Primeiro passo no chão depois do ar (poeira, golpe guardado). */
  justLanded: boolean;
}

/** Arco: 0 no chão, `height` no meio do salto. */
export const jumpZ = (u: number, height: number) => height * 4 * u * (1 - u);

export const jumpFrameAt = (u: number) => (u < 0.25 ? 1 : u < 0.55 ? 2 : 3);

/** Um salto em andamento. Os quadros seguem o tempo do pulo, não um fps fixo. */
export class Jump {
  private t = 0;
  private landed = false;
  queued: Slot | null = null;
  private readonly air: number;
  private readonly dir: Point;

  constructor(
    readonly stats: JumpStats,
    dir: Point,
  ) {
    this.air = stats.airMs / 1000;
    const k = Math.hypot(dir.x, dir.y);
    this.dir = k ? { x: dir.x / k, y: dir.y / k } : { x: 0, y: 0 };
  }

  get done(): boolean {
    return this.t >= CROUCH_S + this.air + LAND_S;
  }

  get airborne(): boolean {
    return this.t >= CROUCH_S && this.t < CROUCH_S + this.air;
  }

  /** No ar não ataca: o golpe apertado sai no pouso (fica o último). */
  queue(slot: Slot): void {
    this.queued = slot;
  }

  step(dt: number): JumpStep {
    const before = this.progress(this.t);
    this.t += dt;
    const u = this.progress(this.t);
    const moved = (u - before) * this.stats.distance;
    const base = { dx: this.dir.x * moved, dy: this.dir.y * moved };

    if (this.t < CROUCH_S) return { phase: "crouch", z: 0, frame: 0, justLanded: false, ...base };
    if (this.t < CROUCH_S + this.air)
      return { phase: "air", z: jumpZ(u, this.stats.height), frame: jumpFrameAt(u), justLanded: false, ...base };

    const justLanded = !this.landed;
    this.landed = true;
    return { phase: this.done ? "done" : "land", z: 0, frame: 4, justLanded, ...base };
  }

  /** Progresso no ar (0 a 1) no tempo t. */
  private progress(t: number): number {
    return Math.max(0, Math.min(1, (t - CROUCH_S) / this.air));
  }
}
