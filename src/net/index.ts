import { firebase } from "../firebase";
import type { MatchService } from "./MatchService";
import { RtdbMatchService } from "./RtdbMatchService";

/** Matchmaking do app (Realtime Database), ou null se o Firebase não estiver configurado. */
export const match: MatchService | null = firebase ? new RtdbMatchService(firebase.database, firebase.auth) : null;

export * from "./MatchService";
export { matchMessage } from "./matchErrors";
