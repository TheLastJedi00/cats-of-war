import type { AuthErrorCode } from "./AuthService";

const MESSAGES: Record<AuthErrorCode, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_invalid: "E-mail inválido. Confira se digitou certo.",
  email_not_confirmed: "Confirme seu e-mail para entrar. Enviamos o link quando você criou a conta.",
  user_already_exists: "Já existe uma conta com esse e-mail. Entre com ela ou use outro e-mail.",
  username_taken: "Esse username já está em uso.",
  username_invalid: "Use de 3 a 16 caracteres: letras, números e _, sem espaços.",
  weak_password: "Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.",
  rate_limited: "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.",
  network: "Sem conexão com o servidor. Verifique sua internet e tente de novo.",
  not_configured: "Login indisponível: o Firebase não está configurado neste ambiente.",
  popup_closed: "Login com Google cancelado.",
  popup_blocked: "O navegador bloqueou a janela do Google. Libere pop-ups para este site e tente de novo.",
  account_exists_different_credential: "Já existe uma conta com esse e-mail usando outro método. Entre com e-mail e senha.",
  credential_already_in_use: "Essa conta Google já está ligada a outro jogador.",
  requires_recent_login: "Por segurança, confirme sua identidade de novo.",
  wrong_password: "Senha atual incorreta.",
  unknown: "Algo deu errado ao falar com o servidor. Tente de novo.",
};

/** Códigos do Firebase Auth (e os usados pelo próprio adaptador: email_not_confirmed, username_*, wrong_password). */
const BY_PROVIDER_CODE: Record<string, AuthErrorCode> = {
  "auth/invalid-credential": "invalid_credentials",
  "auth/invalid-login-credentials": "invalid_credentials",
  "auth/wrong-password": "invalid_credentials",
  "auth/user-not-found": "invalid_credentials",
  "auth/email-already-in-use": "user_already_exists",
  "auth/invalid-email": "email_invalid",
  "auth/weak-password": "weak_password",
  "auth/too-many-requests": "rate_limited",
  "auth/network-request-failed": "network",
  "auth/popup-closed-by-user": "popup_closed",
  "auth/cancelled-popup-request": "popup_closed",
  "auth/popup-blocked": "popup_blocked",
  "auth/account-exists-with-different-credential": "account_exists_different_credential",
  "auth/credential-already-in-use": "credential_already_in_use",
  "auth/requires-recent-login": "requires_recent_login",
  email_not_confirmed: "email_not_confirmed",
  username_taken: "username_taken",
  username_invalid: "username_invalid",
  // Senha errada na reautenticação (o adaptador troca o código; no login é invalid_credentials).
  wrong_password: "wrong_password",
};

export function authMessage(code: AuthErrorCode): string {
  return MESSAGES[code];
}

/** Converte um erro do provedor no formato do app, com mensagem em PT-BR. */
export function authError(e: unknown): { ok: false; code: AuthErrorCode; message: string } {
  const err = (e ?? {}) as { code?: string; message?: string };
  let code: AuthErrorCode = "unknown";
  if (err.code && BY_PROVIDER_CODE[err.code]) code = BY_PROVIDER_CODE[err.code];
  else if (/failed to fetch|network/i.test(err.message ?? "")) code = "network";
  return { ok: false, code, message: MESSAGES[code] };
}
