import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import type { AuthResult, AuthService, AuthStatus, AuthUser } from "./AuthService";
import { authError } from "./errors";
import { pending } from "./pending";

/**
 * Adaptador Supabase (provisório: depois migra para Firebase).
 * Fluxo PKCE: o link do e-mail volta para a raiz do site com `?code=`, que o
 * supabase-js troca pela sessão no init(); depois o app segue para #/auth/callback.
 */
export class SupabaseAuthService implements AuthService {
  readonly provider = "supabase";
  private client: SupabaseClient;
  private session: Session | null = null;
  private listeners = new Set<() => void>();
  /** Erro do retorno do link (ex.: link expirado), para a tela de callback mostrar. */
  callbackError: string | null = null;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
    });
  }

  async init(): Promise<void> {
    const params = new URLSearchParams(location.search);
    const fromEmail = params.has("code") || params.has("error_description");
    this.callbackError = params.get("error_description");

    const { data } = await this.client.auth.getSession();
    this.session = data.session;
    this.client.auth.onAuthStateChange((_event, session) => {
      this.session = session;
      if (session) pending.clear();
      this.emit();
    });

    if (fromEmail) {
      // Limpa ?code= da URL e leva para a tela de confirmação.
      history.replaceState(null, "", location.pathname + "#/auth/callback");
    }
  }

  user(): AuthUser | null {
    const u = this.session?.user;
    if (!u) return null;
    const email = u.email ?? "";
    return { id: u.id, email, displayName: (u.user_metadata?.display_name as string) || email.split("@")[0] };
  }

  status(): AuthStatus {
    if (this.session?.user?.email_confirmed_at) return "verified";
    return this.session || pending.get() ? "unverified" : "anon";
  }

  pendingEmail(): string | null {
    return pending.get() ?? this.session?.user?.email ?? null;
  }

  async signUp(displayName: string, email: string, password: string): Promise<AuthResult> {
    try {
      const { data, error } = await this.client.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName }, emailRedirectTo: `${location.origin}/` },
      });
      if (error) return authError(error);
      // Com a proteção contra enumeração, um e-mail já cadastrado volta sem identidades.
      if (data.user && data.user.identities?.length === 0) return authError({ code: "user_already_exists" });
      pending.set(email);
      this.emit();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    try {
      const { error } = await this.client.auth.signInWithPassword({ email, password });
      if (error) {
        const r = authError(error);
        if (r.code === "email_not_confirmed") {
          pending.set(email);
          this.emit();
        }
        return r;
      }
      pending.clear();
      return { ok: true };
    } catch (e) {
      return authError(e);
    }
  }

  async signOut(): Promise<void> {
    pending.clear();
    await this.client.auth.signOut();
    this.session = null;
    this.emit();
  }

  async resendConfirmation(email: string): Promise<AuthResult> {
    try {
      const { error } = await this.client.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${location.origin}/` },
      });
      return error ? authError(error) : { ok: true };
    } catch (e) {
      return authError(e);
    }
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
}
