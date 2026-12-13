import type { AnimId } from "../data/characters";
import type { PosUpdate } from "./RoomChannel";

/** Andando: 8 envios por segundo. */
export const MOVING_EVERY_MS = 125;
/** Parado: um envio a cada 2 s, para quem entrou depois ver onde o gato está. */
export const IDLE_EVERY_MS = 2000;

export interface LocalState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Altura do salto (0 no chão). */
  z: number;
  anim: AnimId;
  /** Altura na sala (spec 008). */
  level?: 0 | 1 | 2;
  /** Escondido num móvel (spec 008). */
  hidden?: boolean;
  /** HP na partida (spec 009). */
  hp?: number;
}

/**
 * Decide quando publicar a posição do jogador local. Com 3 jogadores andando dá
 * ~24 escritas/s na sala, o que cabe com folga no plano gratuito.
 */
export class PositionSender {
  private lastSent: { t: number; moving: boolean; anim: AnimId; level?: number; hidden?: boolean; hp?: number } | null = null;

  constructor(private seq = 0) {}

  /** Chamado a cada quadro. Devolve a posição a enviar agora, ou null. */
  next(state: LocalState, now: number): PosUpdate | null {
    const moving = state.vx !== 0 || state.vy !== 0 || state.z > 0;
    const last = this.lastSent;
    const due =
      !last ||
      (moving && now - last.t >= MOVING_EVERY_MS) ||
      (!moving && last.moving) || // acabou de parar
      (!moving && state.anim !== last.anim) || // sentou / levantou
      state.level !== last.level || // subiu ou desceu de um móvel
      state.hidden !== last.hidden || // entrou ou saiu do esconderijo
      state.hp !== last.hp || // apanhou, desmaiou ou voltou
      now - last.t >= IDLE_EVERY_MS;
    if (!due) return null;
    this.lastSent = { t: now, moving, anim: state.anim, level: state.level, hidden: state.hidden, hp: state.hp };
    return { ...state, seq: ++this.seq };
  }
}
