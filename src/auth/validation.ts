export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const USERNAME_RE = /^[a-zA-Z0-9_]{3,16}$/;

export function validateEmail(v: string): string | null {
  if (!v) return "Digite seu e-mail.";
  return EMAIL_RE.test(v) ? null : "Digite um e-mail completo, como nome@exemplo.com.";
}

export function validatePassword(v: string, isNew: boolean): string | null {
  if (!v) return "Digite sua senha.";
  if (isNew && v.length < 8) return "A senha precisa de pelo menos 8 caracteres.";
  return null;
}

export function validateUsername(v: string): string | null {
  if (v.length < 3 || v.length > 16) return "O username precisa ter de 3 a 16 caracteres.";
  if (!USERNAME_RE.test(v)) return "Use só letras, números e _, sem espaços.";
  return null;
}

/** Nome livre → username válido, ou "" se sobrar menos de 3 caracteres. */
function sanitizeUsername(raw: string): string {
  const v = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s\-.+@]+/g, "_")
    .replace(/[^a-zA-Z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 16)
    .replace(/_$/, "");
  return v.length >= 3 ? v : "";
}

/**
 * Sugestão de username para o 1º acesso com Google (spec 026): do nome da conta,
 * senão do começo do e-mail; "" quando nenhum rende 3 caracteres.
 */
export function suggestUsername(displayName: string | null | undefined, email: string | null | undefined): string {
  return sanitizeUsername(displayName ?? "") || sanitizeUsername((email ?? "").split("@")[0]);
}
