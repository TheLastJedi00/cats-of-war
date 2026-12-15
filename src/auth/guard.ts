import type { AuthStatus } from "./AuthService";

const PUBLIC_DEV = new Set(["/ui", "/sons", "/og"]);
const CALLBACK = "/auth/callback";

/** Tela inicial de cada estado: quem tem sessão confirmada abre direto no menu. */
export function homeFor(status: AuthStatus): string {
  switch (status) {
    case "verified":
      return "/menu";
    case "unverified":
      return "/verify";
    case "needs_username":
      return "/username";
    case "anon":
      return "/login";
  }
}

/** Para onde redirecionar antes de abrir `path`, ou null para seguir. */
export function authGuard(path: string, status: AuthStatus): string | null {
  if (PUBLIC_DEV.has(path) || path === CALLBACK) return null;

  switch (status) {
    case "verified":
      return path === "/login" || path === "/verify" || path === "/username" ? homeFor(status) : null;
    case "needs_username":
      return path === "/username" ? null : homeFor(status);
    case "unverified":
      return path === "/verify" || path === "/login" ? null : homeFor(status);
    case "anon":
      return path === "/login" ? null : homeFor(status);
  }
}
