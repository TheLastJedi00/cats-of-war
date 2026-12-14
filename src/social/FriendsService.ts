/** Contrato dos amigos e convites (spec 022). As telas só conhecem esta interface. */

export type PresenceState = "online" | "room" | "match" | "offline";

export interface Friend {
  uid: string;
  username: string;
}

export interface FriendRequest {
  from: string;
  fromName: string;
  to: string;
  toName: string;
  createdAt: number;
}

/** Convite para a sala de um amigo. Vale 2 minutos (ver invites.ts). */
export interface RoomInvite {
  from: string;
  fromName: string;
  to: string;
  roomId: string;
  code: string;
  createdAt: number;
}

export type FriendErrorCode =
  | "invalid"
  | "not_found"
  | "self"
  | "already_friends"
  | "already_sent"
  | "friends_limit"
  | "requests_limit"
  | "network"
  | "unknown";

export class FriendError extends Error {
  constructor(
    readonly code: FriendErrorCode,
    /** Texto pronto (ex.: a validação do nickname). */
    readonly detail?: string,
  ) {
    super(code);
    this.name = "FriendError";
  }
}

/** "sent": pedido enviado; "accepted": o outro já tinha pedido, então viraram amigos. */
export interface SendResult {
  kind: "sent" | "accepted";
  username: string;
}

export interface FriendsService {
  /** Envia pedido para o nickname (exato, com maiúsculas). Ver friendRules.decideSend. */
  sendRequest(nickname: string): Promise<SendResult>;
  accept(req: FriendRequest): Promise<void>;
  /** Recusar (recebido) ou cancelar (enviado): apaga o pedido. */
  dismissRequest(req: FriendRequest): Promise<void>;
  /** Remove dos dois lados. */
  remove(friendUid: string): Promise<void>;
  onFriends(cb: (friends: Friend[]) => void): () => void;
  onIncoming(cb: (reqs: FriendRequest[]) => void): () => void;
  onOutgoing(cb: (reqs: FriendRequest[]) => void): () => void;
  /** Convites recebidos (inclusive vencidos: quem mostra filtra com invites.ts). */
  onInvites(cb: (invites: RoomInvite[]) => void): () => void;
  invite(friendUid: string, room: { roomId: string; code: string }): Promise<void>;
  dismissInvite(inv: RoomInvite): Promise<void>;
  /** Estado de um amigo (RTDB presence/{uid}). */
  onPresence(uid: string, cb: (state: PresenceState) => void): () => void;
}
