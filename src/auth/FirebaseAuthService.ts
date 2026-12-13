import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { doc, serverTimestamp, setDoc, type Firestore } from "firebase/firestore";
import type { AuthResult, AuthService, AuthStatus, AuthUser } from "./AuthService";
import { authError } from "./errors";

export interface FirebaseAuthOptions {
  /** Para onde o link do e-mail de verificação volta depois de confirmar. */
  continueUrl: () => string;
}

/**
 * Adaptador Firebase Auth. O Firebase abre sessão mesmo sem o e-mail confirmado:
 * o app trata essa sessão como "unverified" até `emailVerified` virar true.
 */
export class FirebaseAuthService implements AuthService {
  readonly provider = "firebase";
  private listeners = new Set<() => void>();

  constructor(
    private readonly auth: Auth,
    private readonly firestore: Firestore,
    private readonly options: FirebaseAuthOptions,
  ) {}

  async init(): Promise<void> {
    await this.auth.authStateReady();
    onAuthStateChanged(this.auth, () => this.emit());
  }

  user(): AuthUser | null {
    const u = this.auth.currentUser;
    if (!u) return null;
    const email = u.email ?? "";
    return { id: u.uid, email, displayName: u.displayName || email.split("@")[0] };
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

  async signUp(displayName: string, email: string, password: string): Promise<AuthResult> {
    try {
      const { user } = await createUserWithEmailAndPassword(this.auth, email, password);
      await updateProfile(user, { displayName });
      await setDoc(doc(this.firestore, "users", user.uid), {
        displayName,
        createdAt: serverTimestamp(),
        lastCharacter: null,
      });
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
      return user.emailVerified ? { ok: true } : authError({ code: "email_not_confirmed" });
    } catch (e) {
      return authError(e);
    }
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
    this.emit();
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

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private sendVerification(user: User): Promise<void> {
    return sendEmailVerification(user, { url: this.options.continueUrl() });
  }

  private emit(): void {
    for (const cb of this.listeners) cb();
  }
}
