import { Button } from "./Button";
import { h } from "./dom";
import { fullscreenLabel, fullscreenOffered, isFullscreen, toggleFullscreenWithSound } from "./fullscreen";
import { Overlay, type OverlayHandle } from "./Overlay";
import { SoundToggle } from "./SoundToggle";
import { playToggleSound } from "./uiSound";

export interface GameMenuOptions {
  /** Texto da saída da tela: "Sair da partida", "Sair do treino"… */
  exitLabel: string;
  onExit: () => void;
  /** Só na partida: abre o painel de hordas. */
  hordes?: () => void;
  /** Aviso no topo do menu (multiplayer: o jogo não pausa). */
  note?: string;
  /** Avisam a tela para pausar e retomar (solo e treino). */
  onOpen?: () => void;
  onClose?: () => void;
}

export interface GameMenuHandle {
  /** O ☰ que vai no HUD. */
  button: HTMLButtonElement;
  open(): void;
  close(): void;
  isOpen(): boolean;
  destroy(): void;
}

/**
 * Menu ☰ das telas de jogo (spec 018): um ícone pequeno no HUD no lugar dos botões de texto.
 * Abre Continuar, Hordas (partida), Som, Tela cheia e, por último, a saída da tela.
 * Esc abre e fecha; tocar fora do painel fecha.
 */
export function GameMenu(o: GameMenuOptions): GameMenuHandle {
  const button = Button({ label: "Menu", variant: "secondary", onClick: () => (overlay ? close() : open()) });
  button.classList.add("hud-menu");
  button.setAttribute("aria-label", "Menu");
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("aria-expanded", "false");
  button.prepend(h("span", { class: "icon icon--menu", "aria-hidden": "true" }));

  let overlay: OverlayHandle | null = null;
  let teardown: (() => void) | null = null;

  function open(): void {
    if (overlay) return;
    const sound = SoundToggle();
    sound.el.classList.add("btn--block");

    const full = Button({ label: fullscreenLabel(isFullscreen()), variant: "secondary", block: true, sfx: "off", onClick: () => void toggleFullscreenWithSound(playToggleSound) });
    const fullLabel = full.querySelector(".btn__label")!;
    const syncFull = () => (fullLabel.textContent = fullscreenLabel(isFullscreen()));
    document.addEventListener("fullscreenchange", syncFull);

    const items: HTMLElement[] = [Button({ label: "Continuar", block: true, onClick: () => close() })];
    if (o.hordes) {
      const go = o.hordes;
      items.push(Button({ label: "Hordas", variant: "secondary", block: true, onClick: () => (close(), go()) }));
    }
    items.push(sound.el);
    // Só onde a tela cheia é oferecida (celular no navegador); fora dele o item nem entra.
    if (fullscreenOffered()) items.push(full);

    const exit = Button({ label: o.exitLabel, variant: "secondary", block: true, onClick: () => (close(), o.onExit()) });
    exit.classList.add("game-menu__exit");

    overlay = Overlay("Menu", [
      h("h2", { class: "search__title" }, "Menu"),
      ...(o.note ? [h("p", { class: "game-menu__note" }, o.note)] : []),
      h("div", { class: "game-menu__items" }, ...items),
      exit,
    ]);
    overlay.panel.classList.add("game-menu");
    const backdrop = overlay.el;
    const onBackdrop = (e: MouseEvent) => {
      if (e.target === backdrop) close();
    };
    backdrop.addEventListener("click", onBackdrop);
    teardown = () => {
      sound.destroy();
      document.removeEventListener("fullscreenchange", syncFull);
      backdrop.removeEventListener("click", onBackdrop);
    };
    button.setAttribute("aria-expanded", "true");
    o.onOpen?.();
  }

  function close(): void {
    if (!overlay) return;
    teardown?.();
    teardown = null;
    overlay.close();
    overlay = null;
    button.setAttribute("aria-expanded", "false");
    o.onClose?.();
  }

  // Esc abre e fecha; não abre por cima de outro modal (escolha de gato, resultado…).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (overlay) {
      e.preventDefault();
      close();
    } else if (!button.hidden && button.isConnected && !document.querySelector(".overlay")) {
      e.preventDefault();
      open();
    }
  };
  document.addEventListener("keydown", onKey);

  return {
    button,
    open,
    close,
    isOpen: () => overlay !== null,
    destroy() {
      document.removeEventListener("keydown", onKey);
      close();
    },
  };
}
