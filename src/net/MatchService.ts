/** Contrato do matchmaking. As telas só conhecem esta interface; o adaptador atual é o RtdbMatchService. */

export const CATS = ["chico", "nezuko", "neskau"] as const;
export type CatId = (typeof CATS)[number];
export type RoomStatus = "open" | "starting" | "started";
export type RoomVisibility = "public" | "private";

export function isCat(id: unknown): id is CatId {
  return typeof id === "string" && (CATS as readonly string[]).includes(id);
}

/** Resumo público de uma sala. */
export interface RoomSummary {
  id: string;
  code: string;
  visibility: RoomVisibility;
  status: RoomStatus;
  createdAt: number;
  startsAt?: number;
  /** Quem ocupa cada gato. */
  slots: Partial<Record<CatId, string>>;
}

/** A sala em que o jogador está. */
export interface JoinedRoom {
  roomId: string;
  code: string;
  character: CatId;
}

export type MatchErrorCode =
  | "room_not_found"
  | "room_full"
  | "character_taken"
  | "room_started"
  | "invalid_code"
  | "no_session"
  | "network"
  | "unknown";

export class MatchError extends Error {
  constructor(
    readonly code: MatchErrorCode,
    /** Gatos livres na sala, quando o escolhido já está ocupado. */
    readonly freeCats: CatId[] = [],
  ) {
    super(code);
    this.name = "MatchError";
  }
}

export interface MatchService {
  /** Entra na sala pública mais antiga com o gato livre, ou cria uma. */
  quickMatch(character: CatId): Promise<JoinedRoom>;
  /** Cria uma sala privada com código. */
  createRoom(character: CatId): Promise<JoinedRoom>;
  joinByCode(code: string, character: CatId): Promise<JoinedRoom>;
  /** Sala atual (para voltar a ela ao recarregar), ou null. */
  currentRoom(): Promise<JoinedRoom | null>;
  /**
   * Volta para a sala `roomId` (ex.: depois de recarregar a página, que conta como queda
   * e libera a vaga). Se ainda estiver nela, só devolve; senão entra de novo com o gato.
   */
  rejoin(roomId: string, character: CatId): Promise<JoinedRoom>;
  changeCharacter(room: JoinedRoom, to: CatId): Promise<JoinedRoom>;
  setReady(roomId: string, ready: boolean): Promise<void>;
  /** Começa a contagem (com pelo menos 2 jogadores e todos prontos). */
  startCountdown(roomId: string): Promise<void>;
  cancelCountdown(roomId: string): Promise<void>;
  /** Marca a partida como começada (depois do startsAt). */
  markStarted(roomId: string): Promise<void>;
  leave(room: JoinedRoom): Promise<void>;
}
