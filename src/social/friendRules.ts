import { validateUsername } from "../auth/validation";
import type { FriendErrorCode, PresenceState } from "./FriendsService";

/** Limites por conta (spec 022), para evitar spam e manter as listas leves. */
export const FRIENDS_LIMIT = 50;
export const REQUESTS_LIMIT = 20;

export interface SendContext {
  nickname: string;
  me: { uid: string; username: string };
  /** uid do dono do nickname, ou null se ninguém tem esse nickname. */
  target: string | null;
  /** uids dos amigos, dos pedidos enviados (to) e dos recebidos (from). */
  friends: string[];
  outgoing: string[];
  incoming: string[];
}

export type SendDecision = { action: "send" | "accept" } | { error: FriendErrorCode; detail?: string };

/** O que fazer com "Enviar pedido" para `nickname`. */
export function decideSend(c: SendContext): SendDecision {
  const invalid = validateUsername(c.nickname);
  if (invalid) return { error: "invalid", detail: invalid.replace("O username", "O nickname") };
  if (!c.target) return { error: "not_found" };
  if (c.target === c.me.uid) return { error: "self" };
  if (c.friends.includes(c.target)) return { error: "already_friends" };
  if (c.outgoing.includes(c.target)) return { error: "already_sent" };
  if (c.friends.length >= FRIENDS_LIMIT) return { error: "friends_limit" };
  if (c.incoming.includes(c.target)) return { action: "accept" };
  if (c.outgoing.length >= REQUESTS_LIMIT) return { error: "requests_limit" };
  return { action: "send" };
}

const MESSAGES: Record<FriendErrorCode, string> = {
  invalid: "Nickname inválido.",
  not_found: "Ninguém com esse nickname.",
  self: "Esse é você.",
  already_friends: "Vocês já são amigos.",
  already_sent: "Pedido já enviado.",
  friends_limit: `Você já tem ${FRIENDS_LIMIT} amigos. Remova alguém para adicionar outro.`,
  requests_limit: `Você já tem ${REQUESTS_LIMIT} pedidos esperando resposta.`,
  network: "Sem conexão com o servidor. Verifique sua internet e tente de novo.",
  unknown: "Algo deu errado ao falar com o servidor. Tente de novo.",
};

export function friendMessage(code: FriendErrorCode, detail?: string): string {
  return detail ?? MESSAGES[code];
}

const ORDER: Record<PresenceState, number> = { online: 0, room: 0, match: 0, offline: 1 };

/** Online (em qualquer estado) primeiro, depois offline; dentro de cada grupo, por nickname. */
export function sortFriends<T extends { username: string; state: PresenceState }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => ORDER[a.state] - ORDER[b.state] || a.username.localeCompare(b.username, "pt-BR", { sensitivity: "base" }),
  );
}

/** Rótulo do estado na lista. */
export const PRESENCE_LABEL: Record<PresenceState, string> = {
  online: "Online",
  room: "Na sala",
  match: "Em partida",
  offline: "Offline",
};
