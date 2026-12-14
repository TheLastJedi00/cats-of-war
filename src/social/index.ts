import type { AuthService } from "../auth";
import { firebase } from "../firebase";
import { presenceFor, trackPresence } from "../net/presence";
import { parseHash } from "../router";
import { FirestoreFriendsService } from "./FirestoreFriendsService";
import type { FriendsService } from "./FriendsService";

/** Amigos e convites do app (spec 022), ou null se o Firebase não estiver configurado. */
export const friends: FriendsService | null = firebase
  ? new FirestoreFriendsService(firebase.firestore, firebase.database, firebase.auth)
  : null;

let stop: (() => Promise<void>) | null = null;
let uid: string | null = null;

/** Apaga a presença antes de sair da conta (depois, sem sessão, as regras recusam a escrita). */
export async function clearPresence(): Promise<void> {
  const off = stop;
  stop = null;
  uid = null;
  await off?.();
}

/** Presença do jogador logado (confirmado), seguindo a rota. Desliga ao sair da conta. */
export function bindPresence(auth: AuthService): void {
  if (!firebase) return;
  const db = firebase.database;
  const sync = () => {
    const next = auth.status() === "verified" ? (auth.user()?.id ?? null) : null;
    if (next === uid) return;
    void stop?.();
    stop = null;
    uid = next;
    if (uid) {
      stop = trackPresence(db, uid, () => {
        const r = parseHash(location.hash);
        return presenceFor(r.path, r.params);
      });
    }
  };
  auth.onChange(sync);
  sync();
}

export * from "./FriendsService";
export { FRIENDS_LIMIT, PRESENCE_LABEL, REQUESTS_LIMIT, friendMessage, sortFriends } from "./friendRules";
