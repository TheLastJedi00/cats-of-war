import { CATS, type RoomSummary } from "./MatchService";
import type { RoomPlayer } from "./RoomChannel";
import { GO_LABEL } from "../match/countdown";

export type RoomAction = "start" | "cancel" | "markStarted" | "goToMatch";

/**
 * Quem escreve as mudanças de estado da sala: o menor uid entre as vagas.
 * Um só cliente escreve, então ninguém disputa a contagem.
 */
export function leaderUid(room: RoomSummary): string | null {
  const uids = CATS.map((c) => room.slots[c]).filter((u): u is string => !!u);
  return uids.length ? uids.sort()[0] : null;
}

/** Mínimo de jogadores presentes e prontos para iniciar uma partida multiplayer. */
export const MIN_PLAYERS = 2;

const allReady = (room: RoomSummary, players: RoomPlayer[]) => {
  const occupied = CATS.map((c) => room.slots[c]).filter((uid): uid is string => !!uid);
  return occupied.length >= MIN_PLAYERS && occupied.every((uid) => players.some((p) => p.uid === uid && p.ready));
};

/** O que este cliente deve fazer agora, dado o estado da sala (`now` no relógio do servidor). */
export function nextRoomAction(room: RoomSummary, players: RoomPlayer[], myUid: string, now: number): RoomAction | null {
  if (room.status === "started") return "goToMatch";
  if (leaderUid(room) !== myUid) return null;
  const ready = allReady(room, players);
  if (room.status === "open") return ready ? "start" : null;
  if (!ready) return "cancel";
  return room.startsAt !== undefined && now >= room.startsAt ? "markStarted" : null;
}

/** Texto da contagem: "3", "2", "1" e "Já!" no fim. */
export function countdownLabel(startsAt: number, now: number): string {
  const left = startsAt - now;
  return left <= 0 ? GO_LABEL : String(Math.ceil(left / 1000));
}
