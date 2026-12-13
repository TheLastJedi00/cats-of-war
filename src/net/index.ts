import { firebase } from "../firebase";
import type { MatchService } from "./MatchService";
import { RtdbMatchService } from "./RtdbMatchService";

/** Matchmaking do app (Realtime Database), ou null se o Firebase não estiver configurado. */
export const match: MatchService | null = firebase ? new RtdbMatchService(firebase.database, firebase.auth) : null;

export * from "./MatchService";
export { matchMessage } from "./matchErrors";

import type { RoomChannel } from "./RoomChannel";
import { RtdbRoomChannel } from "./RtdbRoomChannel";

/** Abre o canal da sala para o jogador logado, ou null sem Firebase/sessão. */
export function openRoom(roomId: string): RoomChannel | null {
  const uid = firebase?.auth.currentUser?.uid;
  return firebase && uid ? new RtdbRoomChannel(firebase.database, roomId, uid) : null;
}

export type { PosUpdate, RoomChannel, RoomPlayer } from "./RoomChannel";
