export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(v: string): string | null {
  if (!v) return "Digite seu e-mail.";
  return EMAIL_RE.test(v) ? null : "Digite um e-mail completo, como nome@exemplo.com.";
}

export function validatePassword(v: string, isNew: boolean): string | null {
  if (!v) return "Digite sua senha.";
  if (isNew && v.length < 8) return "A senha precisa de pelo menos 8 caracteres.";
  return null;
}

export function validateName(v: string): string | null {
  if (v.length < 3 || v.length > 16) return "O nome precisa ter de 3 a 16 caracteres.";
  if (!/^[\p{L}\p{N}_ ]+$/u.test(v)) return "Use só letras, números, espaço e _.";
  return null;
}
