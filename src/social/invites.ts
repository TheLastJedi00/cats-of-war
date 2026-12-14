import type { RoomInvite } from "./FriendsService";

/** Um convite vale 2 minutos (spec 022). */
export const INVITE_TTL_MS = 120_000;

export const isInviteValid = (inv: RoomInvite, now: number): boolean => now - inv.createdAt < INVITE_TTL_MS;

/** Convites válidos, o mais recente primeiro, um por amigo (o novo substitui o anterior). */
export function activeInvites(list: RoomInvite[], now: number): RoomInvite[] {
  const byFriend = new Map<string, RoomInvite>();
  for (const inv of list) {
    if (!isInviteValid(inv, now)) continue;
    const prev = byFriend.get(inv.from);
    if (!prev || inv.createdAt > prev.createdAt) byFriend.set(inv.from, inv);
  }
  return [...byFriend.values()].sort((a, b) => b.createdAt - a.createdAt);
}

/** Convites vencidos (o cliente apaga ao ver: não há Cloud Functions). */
export const expiredInvites = (list: RoomInvite[], now: number): RoomInvite[] => list.filter((i) => !isInviteValid(i, now));

export const inviteText = (inv: RoomInvite): string => `${inv.fromName} chamou você para a sala ${inv.code}`;

/** Chave de um convite (o mesmo amigo pode mandar outro depois). */
export const inviteKey = (inv: RoomInvite): string => `${inv.from}:${inv.createdAt}`;
