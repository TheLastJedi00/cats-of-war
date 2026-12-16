/** Contrato do matchmaking. As telas só conhecem esta interface; o adaptador atual é o RtdbMatchService. */

/** Gatos jogáveis, na ordem da Dex (spec 027: Cabral e Coraline). */
export const CATS = ["chico", "nezuko", "neskau", "cabral", "coraline"] as const;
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
  /** Quem travou cada gato. */
  slots: Partial<Record<CatId, string>>;
  /** Spec 022: quem está na sala (vagas ocupadas, com ou sem gato). No máximo 3. */
  seats: string[];
}

/** Máximo de jogadores numa sala (uma vaga por gato). */
export const ROOM_SEATS = 3;

/** A sala em que o jogador está. */
export interface JoinedRoom {
  roomId: string;
  code: string;
  /** null enquanto o jogador escolhe o gato (spec 022). */
  character: CatId | null;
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

/**
 * Spec 022: entra-se na sala sem gato (pegando uma vaga) e o gato é travado depois,
 * na seleção, com `pickCharacter`: quem grava primeiro leva.
 */
export interface MatchService {
  /** Entra na sala pública aberta mais antiga com vaga, ou cria uma. */
  quickMatch(): Promise<JoinedRoom>;
  /** Cria uma sala privada com código. */
  createRoom(): Promise<JoinedRoom>;
  joinByCode(code: string): Promise<JoinedRoom>;
  /** Sala atual (para voltar a ela ao recarregar), ou null. */
  currentRoom(): Promise<JoinedRoom | null>;
  /**
   * Volta para a sala `roomId` (ex.: depois de recarregar a página, que conta como queda
   * e libera a vaga). Se ainda estiver nela, só devolve; senão entra de novo e, se o gato
   * de antes estiver livre, trava ele (senão volta sem gato, para a seleção).
   */
  rejoin(roomId: string, character: CatId | null): Promise<JoinedRoom>;
  /** Trava o gato (seleção) ou troca de gato (praça). `character_taken` se alguém pegou antes. */
  pickCharacter(room: JoinedRoom, to: CatId): Promise<JoinedRoom>;
  setReady(roomId: string, ready: boolean): Promise<void>;
  /** Começa a contagem (com pelo menos 2 jogadores e todos prontos). */
  startCountdown(roomId: string): Promise<void>;
  cancelCountdown(roomId: string): Promise<void>;
  /** Marca a partida como começada (depois do startsAt). */
  markStarted(roomId: string): Promise<void>;
  leave(room: JoinedRoom): Promise<void>;
}
