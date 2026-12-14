import { onDisconnect, onValue, ref, remove, serverTimestamp, set, type Database } from "firebase/database";
import type { PresenceState } from "../social/FriendsService";

/**
 * Presença (spec 022) em `presence/{uid}`: `online`, `room` (seleção ou praça de uma sala) ou
 * `match` (partida). Offline = sem o nó; o servidor apaga sozinho quando a conexão cai.
 */
export async function setPresence(db: Database, uid: string, state: PresenceState): Promise<void> {
  const node = ref(db, `presence/${uid}`);
  if (state === "offline") {
    await onDisconnect(node).cancel();
    await remove(node);
    return;
  }
  await onDisconnect(node).remove();
  await set(node, { s: state, at: serverTimestamp() });
}

/** Acompanha o estado de um jogador. */
export function watchPresence(db: Database, uid: string, cb: (state: PresenceState) => void): () => void {
  return onValue(
    ref(db, `presence/${uid}`),
    (snap) => {
      const s = (snap.val() as { s?: string } | null)?.s;
      cb(s === "online" || s === "room" || s === "match" ? s : "offline");
    },
    () => cb("offline"),
  );
}

/** Estado de presença de uma rota: sala (seleção ou praça multi), partida ou só online. */
export function presenceFor(path: string, params: URLSearchParams): PresenceState {
  if (path === "/pick") return "room";
  if (path === "/lobby" && (params.get("mode") === "multi" || params.has("room"))) return "room";
  if (path === "/match" && params.has("room")) return "match";
  return "online";
}

/**
 * Mantém a presença do jogador logado: muda com a rota e é gravada de novo a cada reconexão
 * (o `onDisconnect` vale para uma conexão só). Devolve a função que desliga.
 */
export function trackPresence(db: Database, uid: string, current: () => PresenceState): () => Promise<void> {
  let last: PresenceState | null = null;
  let connected = false;
  const write = (force = false) => {
    const state = current();
    if (!connected || (!force && state === last)) return;
    last = state;
    void setPresence(db, uid, state).catch(() => {});
  };
  const offConn = onValue(ref(db, ".info/connected"), (snap) => {
    connected = snap.val() === true;
    if (connected) write(true);
  });
  const onRoute = () => write();
  window.addEventListener("hashchange", onRoute);
  return async () => {
    offConn();
    window.removeEventListener("hashchange", onRoute);
    if (connected) await setPresence(db, uid, "offline").catch(() => {});
  };
}
