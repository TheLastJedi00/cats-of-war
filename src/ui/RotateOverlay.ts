import { h } from "./dom";
import { shouldAskRotate } from "./rotate";

/** Celular em pixel art (usado no aviso e no #/ui). */
export function RotatePhone(): HTMLElement {
  return h("div", { class: "rotate__phone", "aria-hidden": "true" }, h("i", { class: "rotate__screen" }), h("i", { class: "rotate__arrow" }));
}

export function readOrientation() {
  const w = window as Window & { orientation?: number };
  return {
    coarse: matchMedia("(pointer: coarse)").matches,
    orientationType: screen.orientation?.type,
    angle: typeof w.orientation === "number" ? w.orientation : undefined,
    width: innerWidth,
    height: innerHeight,
  };
}

/** Tenta travar deitado (só funciona instalado ou em tela cheia; nos outros casos o navegador recusa). */
function tryLock(): void {
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  o?.lock?.("landscape").catch(() => {});
}

/**
 * Aviso por cima de todas as telas pedindo para deitar o aparelho (spec 012). Sem botão de
 * fechar: some sozinho ao girar. Enquanto aberto, o resto da página fica inerte.
 */
export function mountRotateOverlay(app: HTMLElement = document.querySelector("#app")!): () => void {
  const el = h(
    "div",
    { class: "rotate", role: "alertdialog", "aria-modal": "true", "aria-labelledby": "rotate-title", "aria-describedby": "rotate-text", tabindex: "-1" },
    RotatePhone(),
    h("p", { class: "rotate__title", id: "rotate-title" }, "Gire o aparelho"),
    h("p", { class: "rotate__text", id: "rotate-text" }, "O Cats of War é jogado com o celular deitado."),
  );
  el.hidden = true;
  document.body.append(el);

  const update = () => {
    const ask = shouldAskRotate(readOrientation());
    if (ask === !el.hidden) return;
    el.hidden = !ask;
    app.inert = ask;
    if (ask) el.focus();
  };
  const onFullscreen = () => {
    if (document.fullscreenElement) tryLock();
  };
  const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)");
  if (standalone.matches) tryLock();

  screen.orientation?.addEventListener("change", update);
  addEventListener("orientationchange", update);
  addEventListener("resize", update);
  document.addEventListener("fullscreenchange", onFullscreen);
  update();
  return () => {
    screen.orientation?.removeEventListener("change", update);
    removeEventListener("orientationchange", update);
    removeEventListener("resize", update);
    document.removeEventListener("fullscreenchange", onFullscreen);
    app.inert = false;
    el.remove();
  };
}
