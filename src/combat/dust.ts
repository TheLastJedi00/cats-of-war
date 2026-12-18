import type { Level } from "../data/house";
import { getMob, mobAttack } from "../data/mobs";
import type { Point } from "./shapes";

/** Pó das Asas da mariposa (spec 030). */
const PO = mobAttack(getMob("mariposa"), "po-das-asas");
/** Raio da nuvem, px. */
export const DUST_RADIUS = PO.range;
/** Quanto a nuvem dura, s. */
export const DUST_LIFE_S = PO.lifeS ?? 2.5;
/** Tontura no gato, s. */
export const DUST_STUN_S = PO.stunS ?? 1;
/** Imunidade depois da tontura, s. */
export const DUST_IMMUNE_S = PO.immuneS ?? 2;
/** O pó leva um instante para cair até o apoio antes de pegar alguém, s. */
export const DUST_FALL_S = 0.3;

/** Nuvem de pó no chão ou no tampo de um móvel. */
export interface DustCloud extends Point {
  level: Level;
  /** Quando saiu, s. */
  at: number;
  /** Mob que soltou. */
  owner: string;
}

export const cloudAlive = (c: DustCloud, now: number): boolean => now - c.at < DUST_LIFE_S;

/** A nuvem já assentou e alcança quem está em (x, y) no nível `level`. */
export function cloudTouches(c: DustCloud, p: Point & { level: Level }, now: number): boolean {
  const age = now - c.at;
  return age >= DUST_FALL_S && age < DUST_LIFE_S && c.level === p.level && Math.hypot(c.x - p.x, c.y - p.y) <= DUST_RADIUS;
}

/**
 * Tontura do pó no gato: 1 s sem andar, pular nem golpear e, depois, 2 s de imunidade
 * (sem tontura em cadeia). No ar (salto) ou com a Muralha de Pelos, o pó não pega.
 */
export class DustGuard {
  private stunUntil = 0;
  private immuneUntil = 0;

  stunned(now: number): boolean {
    return now < this.stunUntil;
  }

  immune(now: number): boolean {
    return now < this.immuneUntil;
  }

  /** Tenta atordoar; devolve true se pegou. */
  tryStun(now: number, opts: { airborne?: boolean; muralha?: boolean; secs?: number } = {}): boolean {
    if (opts.airborne || opts.muralha || this.stunned(now) || this.immune(now)) return false;
    const secs = opts.secs ?? DUST_STUN_S;
    this.stunUntil = now + secs;
    this.immuneUntil = now + secs + DUST_IMMUNE_S;
    return true;
  }

  reset(): void {
    this.stunUntil = 0;
    this.immuneUntil = 0;
  }
}
