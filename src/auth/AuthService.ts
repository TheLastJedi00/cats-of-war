/** Contrato de autenticação. As telas só conhecem esta interface; trocar de provedor
 *  é escrever outro adaptador (hoje: FirebaseAuthService). */

export interface AuthUser {
  id: string;
  email: string;
  username: string;
}

export type AuthStatus = "anon" | "unverified" | "verified";

export type AuthErrorCode =
  | "invalid_credentials"
  | "email_invalid"
  | "email_not_confirmed"
  | "user_already_exists"
  | "username_taken"
  | "username_invalid"
  | "weak_password"
  | "rate_limited"
  | "network"
  | "not_configured"
  | "unknown";

export type AuthResult = { ok: true } | { ok: false; code: AuthErrorCode; message: string };

export interface AuthService {
  /** Nome do provedor, para diagnóstico ("firebase"). */
  readonly provider: string;
  /** Restaura a sessão e conclui o retorno do link de confirmação, se houver. */
  init(): Promise<void>;
  user(): AuthUser | null;
  status(): AuthStatus;
  /** E-mail aguardando confirmação (após cadastro ou login sem confirmar). */
  pendingEmail(): string | null;
  signUp(username: string, email: string, password: string): Promise<AuthResult>;
  signIn(email: string, password: string): Promise<AuthResult>;
  signOut(): Promise<void>;
  resendConfirmation(email: string): Promise<AuthResult>;
  /** Busca de novo o estado da conta (ex.: depois de confirmar o e-mail em outra aba). */
  reload(): Promise<AuthStatus>;
  onChange(cb: () => void): () => void;
}
