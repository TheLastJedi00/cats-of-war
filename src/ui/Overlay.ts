import { h } from "./dom";
import { playUiSound } from "./uiSound";

export interface OverlayHandle {
  el: HTMLElement;
  panel: HTMLElement;
  close(): void;
}

/** Fundo escurecido + painel central. Esc chama onDismiss e toca voltar (spec 019). */
export function Overlay(label: string, content: Node[], onDismiss?: () => void): OverlayHandle {
  const panel = h("div", { class: "overlay__panel", role: "dialog", "aria-modal": "true", "aria-label": label }, ...content);
  const el = h("div", { class: "overlay" }, panel);
  const previous = document.activeElement as HTMLElement | null;

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && onDismiss) {
      e.preventDefault();
      playUiSound("ui_back");
      onDismiss();
    }
    if (e.key === "Tab") {
      const f = panel.querySelectorAll<HTMLElement>("button:not(:disabled), input, [tabindex='0']");
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener("keydown", onKey);
  document.body.append(el);
  queueMicrotask(() => panel.querySelector<HTMLElement>("button")?.focus());

  return {
    el,
    panel,
    close() {
      document.removeEventListener("keydown", onKey);
      el.remove();
      previous?.focus?.();
    },
  };
}
