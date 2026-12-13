/** Foco num campo de texto: as teclas são dele, não do jogo. */
export function isTyping(): boolean {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

/** Um botão clicado antes guarda o foco; sem isso, o Espaço do salto também o apertaria. */
export function releaseButtonFocus(): void {
  const el = document.activeElement as HTMLElement | null;
  if (el?.tagName === "BUTTON") el.blur();
}
