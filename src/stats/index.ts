import { firebase } from "../firebase";
import { FirestorePlayerStatsService } from "./FirestorePlayerStatsService";
import { LocalPlayerStatsService } from "./LocalPlayerStatsService";
import type { PlayerStatsService } from "./PlayerStatsService";

/**
 * Estatísticas do jogador (spec 025): Firestore quando o Firebase está configurado
 * (sem ninguém logado, ele mesmo cai no localStorage); senão, só o localStorage.
 * Nunca é null, ao contrário de `auth` e `friends`.
 */
export const playerStats: PlayerStatsService = firebase
  ? new FirestorePlayerStatsService(firebase.firestore, firebase.auth)
  : new LocalPlayerStatsService();

export * from "./PlayerStatsService";
