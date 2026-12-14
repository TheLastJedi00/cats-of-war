import { browserEnv } from "../app/install";

/** Onde o botão Tela cheia faz sentido (spec 014). */
export interface FullscreenEnv {
  /** O navegador tem a API de tela cheia (o Safari do iPhone não tem). */
  api: boolean;
  /** Tela de toque, o mesmo critério do joystick. */
  coarse: boolean;
  /** Já roda como app instalado. */
  standalone: boolean;
  /** Dentro do APK. */
  capacitor: boolean;
}

export function canOfferFullscreen(e: FullscreenEnv): boolean {
  return e.api && e.coarse && !e.standalone && !e.capacitor;
}

/** Convite para tela cheia ao abrir o jogo (spec 015). */
export interface InviteInput {
  /** O botão Tela cheia aparece neste aparelho (`canOfferFullscreen`). */
  offered: boolean;
  fullscreen: boolean;
  /** Aparelho em pé: o aviso de girar vem antes. */
  portrait: boolean;
  /** O jogador já aceitou ou recusou nesta abertura. */
  answered: boolean;
}

export function shouldInviteFullscreen(i: InviteInput): boolean {
  return i.offered && !i.fullscreen && !i.portrait && !i.answered;
}

/** Botão Tela cheia em destaque, em todas as telas (spec 016). */
export interface FabInput {
  /** O botão Tela cheia aparece neste aparelho (`canOfferFullscreen`). */
  offered: boolean;
  fullscreen: boolean;
  /** O aviso de girar está na tela (ele vem antes de tudo). */
  rotateOpen: boolean;
  /** O convite da spec 015 está aberto (já faz o mesmo papel). */
  inviteOpen: boolean;
}

export function shouldShowFullscreenFab(i: FabInput): boolean {
  return i.offered && !i.fullscreen && !i.rotateOpen && !i.inviteOpen;
}

export function fullscreenLabel(on: boolean): string {
  return on ? "Sair da tela cheia" : "Tela cheia";
}

function currentEnv(): FullscreenEnv {
  const { standalone, capacitor } = browserEnv();
  return {
    api: typeof document !== "undefined" && document.fullscreenEnabled === true && typeof document.documentElement.requestFullscreen === "function",
    coarse: window.matchMedia?.("(pointer: coarse)").matches ?? false,
    standalone,
    capacitor,
  };
}

/** O botão Tela cheia aparece neste aparelho. */
export function fullscreenOffered(): boolean {
  return canOfferFullscreen(currentEnv());
}

export function isFullscreen(): boolean {
  return document.fullscreenElement != null;
}

/** Botão Tela cheia (spec 019): toca ligar ou desligar e troca a tela cheia. */
export function toggleFullscreenWithSound(play: (on: boolean) => unknown): Promise<void> {
  play(!isFullscreen());
  return toggleFullscreen();
}

/** Liga e desliga a tela cheia da página toda; tenta manter o aparelho deitado. */
export async function toggleFullscreen(): Promise<void> {
  if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => undefined);
    return;
  }
  await document.documentElement.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  await o.lock?.("landscape").catch(() => undefined);
}
