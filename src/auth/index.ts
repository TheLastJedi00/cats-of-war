import { firebase } from "../firebase";
import type { AuthService } from "./AuthService";
import { FirebaseAuthService } from "./FirebaseAuthService";

/** Login do app (Firebase Auth), ou null se o Firebase não estiver configurado. */
export const auth: AuthService | null = firebase
  ? new FirebaseAuthService(firebase.auth, firebase.firestore, {
      continueUrl: () => `${location.origin}/#/auth/callback`,
      marker: firebase.perTab ? sessionStorage : localStorage,
    })
  : null;

export type { AuthService, AuthUser, AuthStatus } from "./AuthService";
