import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { doc, getDoc, runTransaction, serverTimestamp, type Firestore } from "firebase/firestore";
import type { AuthProviders, AuthResult, AuthService, AuthStatus, AuthUser, SignOutReason } from "./AuthService";
import { authError } from "./errors";
import { isSessionError, REFRESH_INTERVAL_MS } from "./session";
import { validateUsername } from "./validation";

export interface FirebaseAuthOptions {
  /** Para onde o link do e-mail de verificação volta depois de confirmar. */
  continueUrl: () => string;
  /** Relógio (testes). */
  now?: () => number;
  /**
   * Onde guardar a marca "tinha sessão", no mesmo escopo da sessão do Firebase
   * (localStorage; sessionStorage no dev com sessão por aba). Sem ela, não há aviso de expirada.
   */
  marker?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
}

/** Marca de que havia sessão: se ela sumir sem o jogador Sair, a sessão expirou. */
const SESSION_MARK = "cow:session";

/**
 * Adaptador Firebase Auth. O Firebase abre sessão mesmo sem o e-mail confirmado:
 * o app trata essa sessão como "unverified" até `emailVerified` virar true.
 */
export class FirebaseAuthService implements AuthService {
  readonly provider = "firebase";
  private listeners = new Set<() => void>();
  private lastRefresh = -Infinity;
  private signOutReason: SignOutReason | null = null;

  constructor(
    private readonly auth: Auth,
    private readonly firestore: Firestore,
    private readonly options: FirebaseAuthOptions,
  ) {}

  async init(): Promise<void> {
    // Ouve antes de esperar: se a abertura seguir sem esperar (limite de 8 s),
    // a sessão que chegar depois ainda reaplica as guardas.
    onAuthStateChanged(this.auth, (user) => this.onState(user));
    await this.auth.authStateReady();
  }

  user(): AuthUser | null {
    const u = this.auth.currentUser;
    if (!u) return null;
    const email = u.email ?? "";
    const fallback = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 16) || "Gato";
    return { id: u.uid, email, username: u.displayName || fallback };
  }

  status(): AuthStatus {
    const u = this.auth.currentUser;
    if (!u) return "anon";
    return u.emailVerified ? "verified" : "unverified";
  }

  pendingEmail(): string | null {
    const u = this.auth.currentUser;
    return u && !u.emailVerified ? u.email : null;
  }

  /**
   * Reserva `usernames/{username}` e cria `users/{uid}` atomicamente.
   * Idempotente: se o mesmo `uid` já reservou este `username`, conclui sem erro.
   */
  async reserveUsername(uid: string, username: string): Promise<void> {
    await runTransaction(this.firestore, async (tx) => {
      const usernameRef = doc(this.firestore, "usernames", username);
      const userRef = doc(this.firestore, "users", uid);
      const [usernameSnap, userSnap] = await Promise.all([tx.get(usernameRef), tx.get(userRef)]);

      if (usernameSnap.exists()) {
        if (usernameSnap.data().uid !== uid) {
          throw { code: "username_taken" };
        }
        if (!userSnap.exists()) {
          tx.set(userRef, { username, createdAt: serverTimestamp(), lastCharacter: null });
        }
        return;
      }

      const now = serverTimestamp();
      tx.set(usernameRef, { uid, createdAt: now });
      if (!userSnap.exists()) {
        tx.set(userRef, { username, createdAt: now, lastCharacter: null });
      }
    });
  }

  async signUp(username: string, email: string, password: string): Promise<AuthResult> {
    if (validateUsername(username)) return authError({ code: "username_invalid" });
    try {
      const existing = await getDoc(doc(this.firestore, "usernames", username));
      if (existing.exists()) return authError({ code: "username_taken" });

      const { user } = await createUserWithEmailAndPassword(this.auth, email, password);
      try {
        await this.reserveUsername(user.uid, username);
      } catch (e) {
        this.unmark();
        await deleteUser(user).catch(() => {});
        throw e;
      }
      await updateProfile(user, { displayName: username });
      await this.sendVerification(user);
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    try {
      const { user } = await signInWithEmailAndPassword(this.auth, email, password);
      this.signOutReason = null;
      return user.emailVerified ? { ok: true } : authError({ code: "email_not_confirmed" });
    } catch (e) {
      return authError(e);
    }
  }

  async signOut(): Promise<void> {
    this.signOutReason = null;
    this.unmark();
    await signOut(this.auth);
    this.emit();
  }

  // Spec 026: implementados nas fases do Google e da Conta.
  async signInWithGoogle(): Promise<AuthResult> {
    return authError({});
  }

  async completeProfile(_username: string): Promise<AuthResult> {
    return authError({});
  }

  providers(): AuthProviders {
    return { password: false, google: false };
  }

  async changePassword(_current: string, _next: string): Promise<AuthResult> {
    return authError({});
  }

  async createPassword(_next: string): Promise<AuthResult> {
    return authError({});
  }

  async changeEmail(_newEmail: string, _currentPassword?: string): Promise<AuthResult> {
    return authError({});
  }

  async linkGoogle(): Promise<AuthResult> {
    return authError({});
  }

  async resendConfirmation(_email?: string): Promise<AuthResult> {
    // O Firebase reenvia para o usuário da sessão atual; o e-mail fica só pelo contrato.
    const user = this.auth.currentUser;
    if (!user) return authError({ code: "auth/user-not-found" });
    try {
      await this.sendVerification(user);
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async reload(): Promise<AuthStatus> {
    const user = this.auth.currentUser;
    if (user) {
      try {
        await reload(user);
        // emailVerified só chega no token depois de renová-lo.
        if (user.emailVerified) await user.getIdToken(true);
      } catch {
        /* sem rede: mantém o estado atual */
      }
    }
    this.emit();
    return this.status();
  }

  async refresh(): Promise<AuthStatus> {
    const user = this.auth.currentUser;
    const now = (this.options.now ?? Date.now)();
    if (!user || now - this.lastRefresh < REFRESH_INTERVAL_MS) return this.status();
    this.lastRefresh = now;
    try {
      // Forçado: só a troca do refresh token pelo servidor nota revogação e conta desativada.
      await user.getIdToken(true);
    } catch (e) {
      if (isSessionError(e)) {
        this.signOutReason = "expired";
        this.unmark();
        await signOut(this.auth).catch(() => {});
        this.emit();
      } else {
        // Rede ou outro erro: mantém a sessão; a próxima volta ao app tenta de novo.
        this.lastRefresh = -Infinity;
      }
    }
    return this.status();
  }

  lastSignOutReason(): SignOutReason | null {
    return this.signOutReason;
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private sendVerification(user: User): Promise<void> {
    return sendEmailVerification(user, { url: this.options.continueUrl() });
  }

  /**
   * A sessão sumiu sem Sair (o Firebase descartou um token revogado/conta desativada,
   * na abertura ou durante o jogo): marca expirada. Sair em outra aba apaga a marca antes.
   */
  private onState(user: User | null): void {
    const marker = this.options.marker;
    if (user) marker?.setItem(SESSION_MARK, "1");
    else if (marker?.getItem(SESSION_MARK)) {
      this.unmark();
      this.signOutReason = "expired";
    }
    this.emit();
  }

  private unmark(): void {
    this.options.marker?.removeItem(SESSION_MARK);
  }

  private emit(): void {
    for (const cb of this.listeners) cb();
  }
}
