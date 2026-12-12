import type { AnimId } from "../data/characters";

export const SIT_AFTER_MS = 3000;

export interface Keys {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

/** Velocidade de movimento (spec 001): 80 + Agilidade × 1,2 px/s. */
export function speedFor(agilidade: number): number {
  return 80 + agilidade * 1.2;
}

/** Velocidade em 8 direções, normalizada na diagonal. */
export function velocityFor(k: Keys, speed: number): { vx: number; vy: number } {
  const x = (k.right ? 1 : 0) - (k.left ? 1 : 0);
  const y = (k.down ? 1 : 0) - (k.up ? 1 : 0);
  if (!x && !y) return { vx: 0, vy: 0 };
  const len = Math.hypot(x, y);
  return { vx: (x / len) * speed + 0, vy: (y / len) * speed + 0 };
}

/** Animação pela direção do movimento; parado fica em pé e senta depois de 3 s. */
export function animFor(vx: number, vy: number, idleMs: number): AnimId {
  if (vx > 0) return "run_right";
  if (vx < 0) return "run_left";
  if (vy < 0) return "run_up";
  if (vy > 0) return "run_down";
  return idleMs >= SIT_AFTER_MS ? "sit" : "stand";
}
