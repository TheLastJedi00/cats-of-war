import type { AuthResult, AuthService, AuthStatus, AuthUser } from "./AuthService";
import { authError, authMessage } from "./errors";
import { pending } from "./pending";

/**
 * Autenticação local, só para desenvolvimento quando o Supabase não está configurado.
 * Guarda contas no localStorage, sem segurança nenhuma. Nunca é usada em produção.
 */
interface StoredUser {
  id: string;
  displayName: string;
  password: string;
  confirmed: boolean;
}

const USERS = "cow.offline.users";
const SESSION = "cow.offline.session";

export class OfflineAuthService implements AuthService {
  readonly provider = "offline";
  private current: AuthUser | null = null;
  private listeners = new Set<() => void>();

  async init(): Promise<void> {
    const email = localStorage.getItem(SESSION);
    const u = email ? this.users()[email] : undefined;
    this.current = email && u?.confirmed ? { id: u.id, email, displayName: u.displayName } : null;
  }

  user(): AuthUser | null {
    return this.current;
  }

  status(): AuthStatus {
    if (this.current) return "verified";
    return pending.get() ? "unverified" : "anon";
  }

  pendingEmail(): string | null {
    return pending.get();
  }

  async signUp(displayName: string, email: string, password: string): Promise<AuthResult> {
    const users = this.users();
    if (users[email]) return authError({ code: "user_already_exists" });
    users[email] = { id: crypto.randomUUID(), displayName, password, confirmed: false };
    this.save(users);
    pending.set(email);
    console.info(`[auth offline] Link de confirmação: ${location.origin}/#/auth/callback?offline=${encodeURIComponent(email)}`);
    this.emit();
    return { ok: true };
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    const u = this.users()[email];
    if (!u || u.password !== password) return authError({ code: "invalid_credentials" });
    if (!u.confirmed) {
      pending.set(email);
      this.emit();
      return { ok: false, code: "email_not_confirmed", message: authMessage("email_not_confirmed") };
    }
    localStorage.setItem(SESSION, email);
    pending.clear();
    this.current = { id: u.id, email, displayName: u.displayName };
    this.emit();
    return { ok: true };
  }

  async signOut(): Promise<void> {
    localStorage.removeItem(SESSION);
    pending.clear();
    this.current = null;
    this.emit();
  }

  async resendConfirmation(email: string): Promise<AuthResult> {
    console.info(`[auth offline] Link de confirmação: ${location.origin}/#/auth/callback?offline=${encodeURIComponent(email)}`);
    return { ok: true };
  }

  /** Simula o clique no link do e-mail. */
  confirm(email: string): boolean {
    const users = this.users();
    if (!users[email]) return false;
    users[email].confirmed = true;
    this.save(users);
    return true;
  }

  async reload(): Promise<AuthStatus> {
    return this.status();
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    for (const cb of this.listeners) cb();
  }

  private users(): Record<string, StoredUser> {
    try {
      return JSON.parse(localStorage.getItem(USERS) ?? "{}");
    } catch {
      return {};
    }
  }

  private save(u: Record<string, StoredUser>): void {
    localStorage.setItem(USERS, JSON.stringify(u));
  }
}
