import { parseHash } from "../router";
import menuMusicUrl from "./menu.m4a?url";
import { LoopMusic, type LoopMusicOptions } from "./music";

/** Rotas com a música do menu (spec 020): login, menus, seleção e amigos (spec 022) e lobby. Partida e treino ficam de fora. */
const MENU_ROUTES = new Set(["/login", "/verify", "/auth/callback", "/menu", "/play", "/pick", "/friends", "/lobby", "/dex", "/dex/gatos", "/dex/mobs"]);

export function menuMusicWanted(path: string): boolean {
  return MENU_ROUTES.has(path);
}

export interface MenuMusicOptions extends Partial<LoopMusicOptions> {
  /** Onde ouvir a troca de rota (padrão: window). */
  routeTarget?: EventTarget | null;
  /** Rota atual (padrão: a do location.hash). */
  currentPath?: () => string;
}

/**
 * Música do menu (spec 020): uma instância só para o app inteiro, que segue a rota.
 * Entre menus continua sem emenda; na partida e no treino sai com fade out de 1 s; ao voltar,
 * recomeça do início. No login espera o primeiro toque se o navegador recusar o autoplay.
 */
export function bindMenuMusic(opts: MenuMusicOptions = {}): () => void {
  const { routeTarget: rt, currentPath, ...musicOpts } = opts;
  const routeTarget = rt === undefined ? (typeof window !== "undefined" ? window : null) : rt;
  const path = currentPath ?? (() => parseHash(location.hash).path);
  const music = new LoopMusic({
    src: menuMusicUrl,
    // A faixa é ~3 dB mais alta que a de batalha (35%): 25% soa igual.
    volume: 0.25,
    fadeInMs: 600,
    fadeOutMs: 1000,
    restartOnPlay: true,
    ...musicOpts,
  });
  const sync = () => music.setWanted(menuMusicWanted(path()));
  routeTarget?.addEventListener("hashchange", sync);
  sync();
  return () => {
    routeTarget?.removeEventListener("hashchange", sync);
    music.destroy();
  };
}
