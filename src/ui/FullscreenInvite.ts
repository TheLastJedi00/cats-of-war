import { Button } from "./Button";
import { h } from "./dom";
import { fullscreenOffered, isFullscreen, shouldInviteFullscreen, toggleFullscreen } from "./fullscreen";
import { Overlay } from "./Overlay";
import { isPortrait } from "./rotate";
import { readOrientation } from "./RotateOverlay";

/**
 * Convite para tela cheia ao abrir o jogo no celular (spec 015). Espera o aviso de girar
 * sair (aparelho deitado) e pergunta uma vez por abertura. O toque em Aceitar é o gesto
 * que o navegador exige para ligar a tela cheia.
 */
export function mountFullscreenInvite(): () => void {
  let answered = false;
  let overlay: ReturnType<typeof Overlay> | null = null;

  const answer = (accept: boolean) => {
    answered = true;
    overlay?.close();
    overlay = null;
    stop();
    if (accept) void toggleFullscreen();
  };

  const update = () => {
    if (overlay) return;
    const ask = shouldInviteFullscreen({
      offered: fullscreenOffered(),
      fullscreen: isFullscreen(),
      portrait: isPortrait(readOrientation()),
      answered,
    });
    if (!ask) return;
    overlay = Overlay(
      "Jogar em tela cheia",
      [
        h("h2", { class: "search__title" }, "Tela cheia?"),
        h("p", { class: "fs-invite__text" }, "O Cats of War é muito melhor em tela cheia: sem a barra do navegador, sobra mais espaço para o jogo."),
        h(
          "div",
          { class: "fs-invite__actions" },
          Button({ label: "Aceitar", block: true, onClick: () => answer(true) }),
          Button({ label: "Recusar", sfx: "back", variant: "ghost", block: true, onClick: () => answer(false) }),
        ),
      ],
      () => answer(false),
    );
    overlay.panel.classList.add("fs-invite__panel");
  };

  const stop = () => {
    screen.orientation?.removeEventListener("change", update);
    removeEventListener("orientationchange", update);
    removeEventListener("resize", update);
  };
  screen.orientation?.addEventListener("change", update);
  addEventListener("orientationchange", update);
  addEventListener("resize", update);
  update();
  return () => {
    stop();
    overlay?.close();
  };
}
