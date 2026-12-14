import { Button } from "./Button";
import { h } from "./dom";
import { fullscreenOffered, isFullscreen, shouldShowFullscreenFab, toggleFullscreenWithSound } from "./fullscreen";
import { shouldAskRotate } from "./rotate";
import { readOrientation } from "./RotateOverlay";
import { playToggleSound } from "./uiSound";

/**
 * Botão Tela cheia em destaque (spec 016): flutua no alto, ao centro, em todas as telas,
 * sempre que a tela cheia estiver desligada (por exemplo, depois do gesto de voltar do Android).
 * Fica abaixo dos modais e some enquanto o aviso de girar ou o convite da spec 015 estão abertos.
 */
export function mountFullscreenFab(): () => void {
  const el = Button({ label: "Tela cheia", sfx: "off", onClick: () => void toggleFullscreenWithSound(playToggleSound) });
  el.classList.add("fs-fab");
  // No celular estreito só o ícone aparece; o nome fica para o leitor de tela.
  el.setAttribute("aria-label", "Tela cheia");
  el.prepend(h("span", { class: "fs-fab__icon", "aria-hidden": "true" }));
  el.hidden = true;
  document.body.append(el);

  const update = () => {
    el.hidden = !shouldShowFullscreenFab({
      offered: fullscreenOffered(),
      fullscreen: isFullscreen(),
      rotateOpen: shouldAskRotate(readOrientation()),
      inviteOpen: document.querySelector(".fs-invite__panel") !== null,
    });
  };

  // O convite e os modais entram e saem direto no <body>: basta olhar os filhos dele.
  const children = new MutationObserver(update);
  children.observe(document.body, { childList: true });
  document.addEventListener("fullscreenchange", update);
  screen.orientation?.addEventListener("change", update);
  addEventListener("orientationchange", update);
  addEventListener("resize", update);
  update();
  return () => {
    children.disconnect();
    document.removeEventListener("fullscreenchange", update);
    screen.orientation?.removeEventListener("change", update);
    removeEventListener("orientationchange", update);
    removeEventListener("resize", update);
    el.remove();
  };
}
