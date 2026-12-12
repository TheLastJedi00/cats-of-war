import type { AuthErrorCode } from "./AuthService";

const MESSAGES: Record<AuthErrorCode, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme seu e-mail para entrar. Enviamos o link quando você criou a conta.",
  user_already_exists: "Já existe uma conta com esse e-mail. Entre com ela ou use outro e-mail.",
  weak_password: "Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.",
  email_invalid: "O servidor recusou esse e-mail. Use um endereço real, de um provedor de e-mail.",
  email_not_authorized:
    "Esse e-mail não pode receber a confirmação ainda: o servidor de e-mail padrão do Supabase só envia para membros do projeto. Configure um SMTP próprio para liberar outros endereços.",
  rate_limited: "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
  email_rate_limited:
    "O limite de envio de e-mails do servidor foi atingido (o servidor padrão do Supabase envia poucos por hora). Tente de novo mais tarde.",
  network: "Sem conexão com o servidor. Verifique sua internet e tente de novo.",
  not_configured: "Login indisponível: o Supabase não está configurado neste ambiente.",
  unknown: "Algo deu errado ao falar com o servidor. Tente de novo.",
};

const BY_PROVIDER_CODE: Record<string, AuthErrorCode> = {
  invalid_credentials: "invalid_credentials",
  email_not_confirmed: "email_not_confirmed",
  user_already_exists: "user_already_exists",
  email_exists: "user_already_exists",
  weak_password: "weak_password",
  email_address_invalid: "email_invalid",
  email_address_not_authorized: "email_not_authorized",
  over_email_send_rate_limit: "email_rate_limited",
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
  else if (err.status === 429) code = /email/i.test(err.message ?? "") ? "email_rate_limited" : "rate_limited";
  if (import.meta.env?.DEV && code !== "invalid_credentials") console.warn("[auth]", err.code ?? err.status, err.message);
  return { ok: false, code, message: MESSAGES[code] };
}
