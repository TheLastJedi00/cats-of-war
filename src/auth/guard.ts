import type { AuthStatus } from "./AuthService";

const PUBLIC_DEV = new Set(["/ui", "/sons", "/og"]);
const CALLBACK = "/auth/callback";

/** Para onde redirecionar antes de abrir `path`, ou null para seguir. */
export function authGuard(path: string, status: AuthStatus): string | null {
  if (PUBLIC_DEV.has(path) || path === CALLBACK) return null;

  switch (status) {
    case "verified":
      return path === "/login" || path === "/verify" ? "/menu" : null;
    case "unverified":
      return path === "/verify" || path === "/login" ? null : "/verify";
    case "anon":
      return path === "/login" ? null : "/login";
  }
}
