/** Intervalo mínimo entre duas conferências da sessão (ao voltar ao app). */
export const REFRESH_INTERVAL_MS = 5 * 60_000;

/** Erros em que a sessão acabou de verdade. Qualquer outro (rede, limite) mantém o login. */
const SESSION_ERRORS = new Set([
  "auth/user-token-expired",
  "auth/user-disabled",
  "auth/user-not-found",
  "auth/invalid-user-token",
]);

export function isSessionError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && SESSION_ERRORS.has(code);
}
