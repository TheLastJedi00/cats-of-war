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

export type { PosUpdate, RoomChannel, RoomMember, RoomPlayer } from "./RoomChannel";

import { serverNow } from "./serverTime";

/** Horário do servidor (ms), para a contagem começar junto em todas as abas. */
export const serverTime = (): number => (firebase ? serverNow(firebase.database) : Date.now());
export { countdownLabel, leaderUid, nextRoomAction, pickingLabel, type RoomAction } from "./roomRules";

import type { MatchChannel } from "./MatchChannel";
import { RtdbMatchChannel } from "./RtdbMatchChannel";

/** Canal da partida (spec 009) para o jogador logado, ou null sem Firebase/sessão. `clock` é o tempo da partida em s. */
export function openMatch(roomId: string, clock: () => number): MatchChannel | null {
  const uid = firebase?.auth.currentUser?.uid;
  return firebase && uid ? new RtdbMatchChannel(firebase.database, roomId, uid, clock) : null;
}
export type { MatchChannel } from "./MatchChannel";
