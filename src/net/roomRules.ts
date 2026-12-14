import { CATS, type RoomSummary } from "./MatchService";
import type { RoomMember, RoomPlayer } from "./RoomChannel";

export type RoomAction = "start" | "cancel" | "markStarted" | "goToMatch";

/**
 * Quem escreve as mudanças de estado da sala: o menor uid entre quem já tem gato
 * (está na praça, que é onde a contagem roda).
 * Um só cliente escreve, então ninguém disputa a contagem.
 */
export function leaderUid(room: RoomSummary): string | null {
  const uids = CATS.map((c) => room.slots[c]).filter((u): u is string => !!u);
  return uids.length ? uids.sort()[0] : null;
}

/** Mínimo de jogadores presentes e prontos para iniciar uma partida multiplayer. */
export const MIN_PLAYERS = 2;

/** Todos na sala (vagas) com gato e prontos, e pelo menos 2. Quem ainda escolhe o gato segura a contagem (spec 022). */
const allReady = (room: RoomSummary, players: RoomPlayer[]) => {
  const inRoom = new Set([...room.seats, ...CATS.map((c) => room.slots[c]).filter((uid): uid is string => !!uid)]);
  const seated = [...inRoom];
  return (
    seated.length >= MIN_PLAYERS &&
    seated.every((uid) => players.some((p) => p.uid === uid && p.ready && CATS.some((c) => room.slots[c] === uid)))
  );
};

/** Texto do Pronto enquanto alguém ainda escolhe o gato (spec 022), ou null. */
export function pickingLabel(members: RoomMember[]): string | null {
  const picking = members.filter((m) => m.character === null);
  if (picking.length === 0) return null;
  return picking.length === 1 ? `Esperando ${picking[0].username} escolher` : `Esperando ${picking.length} jogadores escolherem`;
}

/** O que este cliente deve fazer agora, dado o estado da sala (`now` no relógio do servidor). */
export function nextRoomAction(room: RoomSummary, players: RoomPlayer[], myUid: string, now: number): RoomAction | null {
  if (room.status === "started") return "goToMatch";
  if (leaderUid(room) !== myUid) return null;
  const ready = allReady(room, players);
  if (room.status === "open") return ready ? "start" : null;
  if (!ready) return "cancel";
  return room.startsAt !== undefined && now >= room.startsAt ? "markStarted" : null;
}

export { countdownLabel } from "../match/countdown";
