/** Contrato de autenticação. As telas só conhecem esta interface; trocar de provedor
 *  é escrever outro adaptador (hoje: FirebaseAuthService). */

export interface AuthUser {
  id: string;
  email: string;
  /** Vazio enquanto a conta não escolheu o username (status `needs_username`). */
  username: string;
  /** Nome da conta no provedor (ex.: Google), para sugerir o username. */
  displayName?: string;
}

/** `needs_username`: conta verificada (ex.: Google no 1º acesso) ainda sem `users/{uid}` (spec 026). */
export type AuthStatus = "anon" | "unverified" | "needs_username" | "verified";

/** Formas de entrar ligadas à conta (spec 026). */
export interface AuthProviders {
  password: boolean;
  google: boolean;
}

/** Por que a sessão acabou sem o jogador clicar em Sair. */
export type SignOutReason = "expired";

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
  | "popup_closed"
  | "popup_blocked"
  | "account_exists_different_credential"
  | "credential_already_in_use"
  | "requires_recent_login"
  | "wrong_password"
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
  /** Entra (ou cria a conta) com o Google. Sem `users/{uid}`, o status vira `needs_username`. */
  signInWithGoogle(): Promise<AuthResult>;
  /** Escolhe o username no 1º acesso: reserva `usernames/{username}` + `users/{uid}`. */
  completeProfile(username: string): Promise<AuthResult>;
  /** Formas de entrar ligadas à conta atual. */
  providers(): AuthProviders;
  /** Reautentica com a senha atual e troca a senha. */
  changePassword(current: string, next: string): Promise<AuthResult>;
  /** Conta só com Google: reautentica pelo Google e adiciona e-mail/senha. */
  createPassword(next: string): Promise<AuthResult>;
  /**
   * Reautentica (senha atual, ou Google sem senha) e envia o link de troca para `newEmail`;
   * o e-mail só muda quando o jogador confirmar.
   */
  changeEmail(newEmail: string, currentPassword?: string): Promise<AuthResult>;
  /** Liga o Google à conta atual (mesmo `uid`, amigos e ranking). */
  linkGoogle(): Promise<AuthResult>;
  resendConfirmation(email: string): Promise<AuthResult>;
  /** Busca de novo o estado da conta (ex.: depois de confirmar o e-mail em outra aba). */
  reload(): Promise<AuthStatus>;
  /**
   * Confere se a sessão ainda vale, renovando o token (no máximo 1× a cada 5 min).
   * Sessão revogada/desativada: sai e marca `expired`. Sem rede: continua logado.
   */
  refresh(): Promise<AuthStatus>;
  /** Motivo da última saída que o jogador não pediu (limpo ao entrar ou ao Sair). */
  lastSignOutReason(): SignOutReason | null;
  onChange(cb: () => void): () => void;
}
