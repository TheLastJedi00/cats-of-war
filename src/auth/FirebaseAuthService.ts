import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type Auth,
  type User,
  type UserCredential,
} from "firebase/auth";
import { doc, getDoc, runTransaction, serverTimestamp, type Firestore } from "firebase/firestore";
import type { AuthProviders, AuthResult, AuthService, AuthStatus, AuthUser, SignOutReason } from "./AuthService";
import { authError } from "./errors";
import { isSessionError, REFRESH_INTERVAL_MS } from "./session";
import { validateEmail, validatePassword, validateUsername } from "./validation";

/**
 * Janelas do Google (spec 026). Popup por padrão; os testes de emulador trocam por
 * credencial direta, já que popup não roda no Node.
 */
export interface GoogleAuthFlows {
  signIn(auth: Auth): Promise<UserCredential>;
  reauthenticate(user: User): Promise<unknown>;
  link(user: User): Promise<unknown>;
}

function googleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  // Sempre deixa escolher a conta (ex.: depois de "Sair e usar outra conta").
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

// O resolver vai na chamada (não no initializeAuth) para o Firebase só carregar a parte
// de popup no clique; os testes em jsdom importam este módulo sem ela.
const POPUP_GOOGLE: GoogleAuthFlows = {
  signIn: (auth) => signInWithPopup(auth, googleProvider(), browserPopupRedirectResolver),
  reauthenticate: (user) => reauthenticateWithPopup(user, googleProvider(), browserPopupRedirectResolver),
  link: (user) => linkWithPopup(user, googleProvider(), browserPopupRedirectResolver),
};

/** `users/{uid}` da conta: o username, ou null quando o documento não existe. */
type Profile = { username: string } | null;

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
  /** Janelas do Google (testes); padrão: popup. */
  google?: GoogleAuthFlows;
}

/** Marca de que havia sessão: se ela sumir sem o jogador Sair, a sessão expirou. */
const SESSION_MARK = "cow:session";

/**
 * Adaptador Firebase Auth. O Firebase abre sessão mesmo sem o e-mail confirmado:
 * o app trata essa sessão como "unverified" até `emailVerified` virar true.
 * Conta verificada sem `users/{uid}` (1º acesso com Google) é "needs_username" (spec 026).
 */
export class FirebaseAuthService implements AuthService {
  readonly provider = "firebase";
  private listeners = new Set<() => void>();
  private lastRefresh = -Infinity;
  private signOutReason: SignOutReason | null = null;
  /** Perfil por uid, para `status()`/`user()` seguirem síncronos. Sem entrada = ainda não lido. */
  private profiles = new Map<string, Profile>();
  private loading = new Map<string, Promise<void>>();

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
    await this.loadProfile(this.auth.currentUser);
  }

  private get google(): GoogleAuthFlows {
    return this.options.google ?? POPUP_GOOGLE;
  }

  user(): AuthUser | null {
    const u = this.auth.currentUser;
    if (!u) return null;
    const email = u.email ?? "";
    const displayName = u.displayName ?? undefined;
    const profile = this.profiles.get(u.uid);
    if (profile) return { id: u.uid, email, username: profile.username, displayName };
    if (profile === null && u.emailVerified) return { id: u.uid, email, username: "", displayName };
    const fallback = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 16) || "Gato";
    return { id: u.uid, email, username: u.displayName || fallback, displayName };
  }

  status(): AuthStatus {
    const u = this.auth.currentUser;
    if (!u) return "anon";
    if (!u.emailVerified) return "unverified";
    // Perfil ainda não lido (ou sem rede) conta como verified: não trava quem já jogava.
    return this.profiles.get(u.uid) === null ? "needs_username" : "verified";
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
      this.profiles.set(user.uid, { username });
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
      if (!user.emailVerified) return authError({ code: "email_not_confirmed" });
      await this.loadProfile(user);
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async signOut(): Promise<void> {
    this.signOutReason = null;
    this.unmark();
    await signOut(this.auth);
    this.profiles.clear();
    this.emit();
  }

  async signInWithGoogle(): Promise<AuthResult> {
    try {
      const { user } = await this.google.signIn(this.auth);
      this.signOutReason = null;
      await this.loadProfile(user);
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async completeProfile(username: string): Promise<AuthResult> {
    const user = this.auth.currentUser;
    if (!user) return authError({});
    if (validateUsername(username)) return authError({ code: "username_invalid" });
    try {
      await this.reserveUsername(user.uid, username);
      await updateProfile(user, { displayName: username });
      this.profiles.set(user.uid, { username });
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  providers(): AuthProviders {
    const ids = this.auth.currentUser?.providerData.map((p) => p.providerId) ?? [];
    return { password: ids.includes("password"), google: ids.includes("google.com") };
  }

  async changePassword(current: string, next: string): Promise<AuthResult> {
    const user = this.auth.currentUser;
    if (!user) return authError({});
    if (validatePassword(next, true)) return authError({ code: "auth/weak-password" });
    try {
      await this.reauthenticate(user, current);
      await updatePassword(user, next);
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async createPassword(next: string): Promise<AuthResult> {
    const user = this.auth.currentUser;
    if (!user?.email) return authError({});
    if (validatePassword(next, true)) return authError({ code: "auth/weak-password" });
    try {
      await this.reauthenticate(user);
      // Em conta só com Google, definir a senha adiciona o provedor e-mail/senha ao mesmo uid.
      await updatePassword(user, next);
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async changeEmail(newEmail: string, currentPassword?: string): Promise<AuthResult> {
    const user = this.auth.currentUser;
    if (!user) return authError({});
    if (validateEmail(newEmail)) return authError({ code: "auth/invalid-email" });
    try {
      await this.reauthenticate(user, currentPassword);
      // Só troca quando o jogador abrir o link no e-mail novo; aí o Firebase encerra as sessões.
      const url = this.options.continueUrl();
      await verifyBeforeUpdateEmail(user, newEmail, url ? { url } : null);
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async linkGoogle(): Promise<AuthResult> {
    const user = this.auth.currentUser;
    if (!user) return authError({});
    try {
      await this.google.link(user);
    } catch (e) {
      if ((e as { code?: string }).code !== "auth/provider-already-linked") return authError(e);
    }
    this.emit();
    return { ok: true };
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
      // O perfil pode ter sido criado em outra aba: lê de novo.
      if (user.emailVerified) {
        this.profiles.delete(user.uid);
        await this.loadProfile(user);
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
        this.profiles.clear();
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

  /**
   * O Firebase exige login recente para mexer em senha e e-mail: com `password`, confirma
   * pela senha atual (senha errada vira `wrong_password`); sem ela, pela janela do Google.
   */
  private async reauthenticate(user: User, password?: string): Promise<void> {
    if (password === undefined) {
      await this.google.reauthenticate(user);
      return;
    }
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? "", password));
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "auth/wrong-password" || code === "auth/invalid-credential" || code === "auth/invalid-login-credentials") {
        throw { code: "wrong_password" };
      }
      throw e;
    }
  }

  /** Lê `users/{uid}` uma vez por conta verificada (chamadas simultâneas compartilham a leitura). */
  private loadProfile(user: User | null): Promise<void> {
    if (!user?.emailVerified || this.profiles.has(user.uid)) return Promise.resolve();
    const uid = user.uid;
    let pending = this.loading.get(uid);
    if (!pending) {
      pending = getDoc(doc(this.firestore, "users", uid))
        .then((snap) => {
          this.profiles.set(uid, snap.exists() ? { username: String(snap.get("username")) } : null);
        })
        .catch(() => {
          /* sem rede: fica sem entrada (verified) e tenta de novo na próxima vez */
        })
        .finally(() => this.loading.delete(uid));
      this.loading.set(uid, pending);
    }
    return pending;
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
    else {
      this.profiles.clear();
      if (marker?.getItem(SESSION_MARK)) {
        this.unmark();
        this.signOutReason = "expired";
      }
    }
    // Conta verificada ainda sem perfil lido: só avisa depois de ler, para as guardas
    // não abrirem o menu antes de saber se falta o username.
    if (user?.emailVerified && !this.profiles.has(user.uid)) void this.loadProfile(user).then(() => this.emit());
    else this.emit();
  }

  private unmark(): void {
    this.options.marker?.removeItem(SESSION_MARK);
  }

  private emit(): void {
    for (const cb of this.listeners) cb();
  }
}
