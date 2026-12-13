import type { AnimId } from "../data/characters";
import type { CatId, RoomSummary } from "./MatchService";

export interface RoomPlayer {
  uid: string;
  username: string;
  character: CatId;
  ready: boolean;
  joinedAt: number;
}

/** Posição publicada por um jogador. `seq` cresce a cada envio. */
export interface PosUpdate {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Altura do salto (0 no chão). Opcional: versões antigas não mandam. */
  z?: number;
  /** Altura na sala: 0 chão, 1 móvel baixo, 2 móvel alto (spec 008). */
  level?: 0 | 1 | 2;
  /** Escondido num móvel: os outros não veem o gato. */
  hidden?: boolean;
  /** HP na partida (spec 009); 0 = desmaiado. */
  hp?: number;
  anim: AnimId;
  seq: number;
}

/** Canal de uma sala: estado, integrantes e posições em tempo real. */
export interface RoomChannel {
  readonly roomId: string;
  /** Resumo da sala (null se ela deixou de existir). */
  onRoom(cb: (room: RoomSummary | null) => void): () => void;
  /** Integrantes. Lista vazia se o jogador perdeu acesso (saiu ou caiu). */
  onPlayers(cb: (players: RoomPlayer[]) => void): () => void;
  /** Posições dos outros jogadores (a própria não volta). `null` = o jogador saiu. */
  onPosition(cb: (uid: string, pos: PosUpdate | null) => void): () => void;
  sendPosition(pos: PosUpdate): Promise<void>;
  close(): void;
}
