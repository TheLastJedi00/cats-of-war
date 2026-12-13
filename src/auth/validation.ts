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
