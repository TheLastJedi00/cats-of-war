import type { AuthService } from "./AuthService";
import { OfflineAuthService } from "./OfflineAuthService";
import { SupabaseAuthService } from "./SupabaseAuthService";

/** Escolhe o provedor: Supabase se configurado; senão, modo offline só em dev. */
function createAuthService(): AuthService | null {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) return new SupabaseAuthService(url, key);
  if (import.meta.env.DEV) return new OfflineAuthService();
  return null;
}

export const auth = createAuthService();
export type { AuthService, AuthUser, AuthStatus } from "./AuthService";
