/** Dicas de controle de cada tela de jogo (spec 014): teclado no computador, toque no celular. */
export type HintScreen = "lobby" | "training" | "match";

const KEYBOARD: Record<HintScreen, string> = {
  lobby: "WASD ou setas andam, Espaço salta. Esc volta ao menu.",
  training: "WASD anda · J K L I golpes · Espaço salta · Esc sai",
  match: "WASD anda · J K L I golpes · Espaço salta",
};

const TOUCH: Record<HintScreen, string> = {
  lobby: "Arraste no lado esquerdo para andar",
  training: "Arraste no lado esquerdo para andar · golpes e salto à direita",
  match: "Arraste no lado esquerdo para andar · golpes e salto à direita",
};

export function hintFor(screen: HintScreen, touch: boolean): string {
  return (touch ? TOUCH : KEYBOARD)[screen];
}

/** Tela de toque (o mesmo critério do CSS que mostra o joystick). */
export function isTouchScreen(): boolean {
  return typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
}
