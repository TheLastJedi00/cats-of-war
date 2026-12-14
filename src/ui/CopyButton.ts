import { Button, type ButtonEl } from "./Button";

/** Quanto tempo o "Copiado" fica no botão. */
export const COPIED_MS = 1600;

export interface CopyButtonProps {
  /** O que copiar (lido na hora do clique). */
  text: () => string;
  /** Texto quando a área de transferência falha (padrão: "Selecione o texto"). */
  fallback?: string;
  ariaLabel?: string;
}

/** Botão Copiar (código da sala, spec 003; nickname, spec 022): "Copiado" por 1,6 s. */
export function CopyButton(p: CopyButtonProps): ButtonEl {
  const idle = "Copiar";
  const b = Button({ label: idle, variant: "ghost" });
  const text = b.querySelector(".btn__label")!;
  if (p.ariaLabel) b.setAttribute("aria-label", p.ariaLabel);
  let timer = 0;
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(p.text());
      text.textContent = "Copiado";
    } catch {
      text.textContent = p.fallback ?? "Selecione o texto";
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => (text.textContent = idle), COPIED_MS);
  });
  return b;
}
