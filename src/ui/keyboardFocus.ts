/**
 * Campo em foco acima do teclado virtual (spec 014). Com o celular deitado, o teclado ocupa
 * mais da metade da tela; o `interactive-widget=resizes-content` encolhe a página e isto
 * rola o campo para o meio do que sobrou. Só em tela de toque.
 */

const NOT_TYPING = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);
/** Espera pelo teclado quando o navegador não avisa pelo visualViewport, ms. */
const FALLBACK_MS = 350;

export function isTypingField(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el) return false;
  if (el.tagName === "TEXTAREA") return true;
  return el.tagName === "INPUT" && !NOT_TYPING.has((el as HTMLInputElement).type);
}

/** Liga o comportamento; devolve a função que desliga. */
export function bindKeyboardFocus(win: Window = window): () => void {
  const doc = win.document;
  const touch = () => win.matchMedia?.("(pointer: coarse)").matches ?? false;
  let timer: number | null = null;

  const reveal = () => {
    const el = doc.activeElement;
    if (!touch() || !isTypingField(el)) return;
    el.scrollIntoView({ block: "center", inline: "nearest" });
  };

  const onFocus = (e: Event) => {
    if (!touch() || !isTypingField(e.target as Element)) return;
    if (timer !== null) win.clearTimeout(timer);
    timer = win.setTimeout(() => {
      timer = null;
      reveal();
    }, FALLBACK_MS);
  };

  const onViewportResize = () => {
    if (timer !== null) {
      win.clearTimeout(timer);
      timer = null;
    }
    reveal();
  };

  doc.addEventListener("focusin", onFocus);
  win.visualViewport?.addEventListener("resize", onViewportResize);
  return () => {
    if (timer !== null) win.clearTimeout(timer);
    doc.removeEventListener("focusin", onFocus);
    win.visualViewport?.removeEventListener("resize", onViewportResize);
  };
}
