import type { AnimId } from "../data/characters";
import type { CatId, RoomSummary } from "./MatchService";

/** Quem está na sala; `character` null = ainda escolhendo o gato (spec 022). */
export interface RoomMember {
  uid: string;
  username: string;
  character: CatId | null;
  ready: boolean;
  joinedAt: number;
}

/** Integrante que já travou o gato (o único que aparece na praça e na partida). */
export interface RoomPlayer extends RoomMember {
  character: CatId;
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
  /** Integrantes com gato. Lista vazia se o jogador perdeu acesso (saiu ou caiu). */
  onPlayers(cb: (players: RoomPlayer[]) => void): () => void;
  /** Todos os integrantes, inclusive quem ainda escolhe o gato (spec 022). */
  onMembers(cb: (members: RoomMember[]) => void): () => void;
  /** Posições dos outros jogadores (a própria não volta). `null` = o jogador saiu. */
  onPosition(cb: (uid: string, pos: PosUpdate | null) => void): () => void;
  sendPosition(pos: PosUpdate): Promise<void>;
  close(): void;
}
