import type { AnimId } from "../data/characters";
import type { PosUpdate } from "./RoomChannel";

/** A posição exibida fica esse tanto atrás da última recebida, para ter dois pontos entre os quais andar. */
export const INTERP_DELAY_MS = 120;
/** Sem atualização nova, segue pela velocidade por no máximo esse tempo. */
export const EXTRAPOLATE_MAX_MS = 250;
/** Acima dessa distância entre dois pontos, pula direto (teleporte, volta à sala). */
const TELEPORT_PX = 160;
const MAX_SAMPLES = 20;

interface Sample extends PosUpdate {
  t: number;
}

export interface TrackSample {
  x: number;
  y: number;
  /** Altura do salto. */
  z: number;
  anim: AnimId;
}

/** Histórico de posições de um jogador remoto, com interpolação e extrapolação curta. */
export class RemoteTrack {
  private samples: Sample[] = [];
  private lastSeq = -Infinity;

  get size(): number {
    return this.samples.length;
  }

  /** Guarda uma posição recebida em `now` (ms locais). Devolve false se veio fora de ordem. */
  push(pos: PosUpdate, now: number): boolean {
    if (pos.seq <= this.lastSeq) return false;
    this.lastSeq = pos.seq;
    this.samples.push({ ...pos, t: now });
    if (this.samples.length > MAX_SAMPLES) this.samples.shift();
    return true;
  }

  sample(now: number): TrackSample | null {
    const s = this.samples;
    if (s.length === 0) return null;
    const render = now - INTERP_DELAY_MS;
    const last = s[s.length - 1];

    if (render >= last.t) {
      const moving = last.vx !== 0 || last.vy !== 0;
      const dt = moving ? Math.min(render - last.t, EXTRAPOLATE_MAX_MS) / 1000 : 0;
      return { x: last.x + last.vx * dt, y: last.y + last.vy * dt, z: last.z ?? 0, anim: last.anim };
    }
    if (render <= s[0].t) return { x: s[0].x, y: s[0].y, z: s[0].z ?? 0, anim: s[0].anim };

    let i = s.length - 1;
    while (i > 0 && s[i - 1].t > render) i--;
    const a = s[i - 1];
    const b = s[i];
    if (Math.hypot(b.x - a.x, b.y - a.y) > TELEPORT_PX) return { x: b.x, y: b.y, z: b.z ?? 0, anim: b.anim };
    const k = (render - a.t) / (b.t - a.t);
    const za = a.z ?? 0;
    const zb = b.z ?? 0;
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: za + (zb - za) * k, anim: k < 1 ? a.anim : b.anim };
  }
}
