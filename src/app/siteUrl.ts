/** Endereço público do jogo (spec 012). Troque com VITE_SITE_URL ao ganhar um domínio próprio. */
export const DEFAULT_SITE_URL = "https://cats-of-war.web.app";

/** Troca `__SITE_URL__` no HTML pelo endereço do site (as redes exigem URLs absolutas no preview). */
export function applySiteUrl(html: string, url: string): string {
  return html.replaceAll("__SITE_URL__", url.replace(/\/+$/, ""));
}
