import type { AuthErrorCode } from "./AuthService";

const MESSAGES: Record<AuthErrorCode, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_invalid: "E-mail inválido. Confira se digitou certo.",
  email_not_confirmed: "Confirme seu e-mail para entrar. Enviamos o link quando você criou a conta.",
  user_already_exists: "Já existe uma conta com esse e-mail. Entre com ela ou use outro e-mail.",
  weak_password: "Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.",
  rate_limited: "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.",
  network: "Sem conexão com o servidor. Verifique sua internet e tente de novo.",
  not_configured: "Login indisponível: o Supabase não está configurado neste ambiente.",
  unknown: "Algo deu errado ao falar com o servidor. Tente de novo.",
};

const BY_PROVIDER_CODE: Record<string, AuthErrorCode> = {
  // Firebase Auth
  "auth/invalid-credential": "invalid_credentials",
  "auth/invalid-login-credentials": "invalid_credentials",
  "auth/wrong-password": "invalid_credentials",
  "auth/user-not-found": "invalid_credentials",
  "auth/email-already-in-use": "user_already_exists",
  "auth/invalid-email": "email_invalid",
  "auth/weak-password": "weak_password",
  "auth/too-many-requests": "rate_limited",
  "auth/network-request-failed": "network",
  // Supabase (sai na task 2.7)
  invalid_credentials: "invalid_credentials",
  email_not_confirmed: "email_not_confirmed",
  user_already_exists: "user_already_exists",
  email_exists: "user_already_exists",
  weak_password: "weak_password",
  over_email_send_rate_limit: "rate_limited",
  over_request_rate_limit: "rate_limited",
  over_sms_send_rate_limit: "rate_limited",
};

export function authMessage(code: AuthErrorCode): string {
  return MESSAGES[code];
}

/** Converte um erro do provedor no formato do app, com mensagem em PT-BR. */
export function authError(e: unknown): { ok: false; code: AuthErrorCode; message: string } {
  const err = (e ?? {}) as { code?: string; name?: string; message?: string; status?: number };
  let code: AuthErrorCode = "unknown";
  if (err.code && BY_PROVIDER_CODE[err.code]) code = BY_PROVIDER_CODE[err.code];
  else if (err.name === "AuthRetryableFetchError" || /failed to fetch|network/i.test(err.message ?? "")) code = "network";
  else if (err.status === 429) code = "rate_limited";
  return { ok: false, code, message: MESSAGES[code] };
}
