import { h } from "./dom";
import type { UiSfx } from "./uiSound";

/** `danger` (spec 018): ação destrutiva, como Sair da conta. */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps {
  label: string;
  variant?: ButtonVariant;
  type?: "button" | "submit";
  onClick?: (e: MouseEvent) => void;
  disabled?: boolean;
  block?: boolean;
  /** Som ao apertar (spec 019): confirmar por padrão; `off` para quem toca o próprio som. */
  sfx?: UiSfx;
}

export interface ButtonEl extends HTMLButtonElement {
  setLoading(loading: boolean, label?: string): void;
}

export function Button(p: ButtonProps): ButtonEl {
  const text = h("span", { class: "btn__label" }, p.label);
  const el = h(
    "button",
    {
      class: `btn btn--${p.variant ?? "primary"}${p.block ? " btn--block" : ""}`,
      type: p.type ?? "button",
      disabled: p.disabled,
      "data-sfx": p.sfx,
    },
    text,
  ) as ButtonEl;
  if (p.onClick) el.addEventListener("click", p.onClick);
  el.setLoading = (loading, label) => {
    el.disabled = loading;
    el.classList.toggle("is-loading", loading);
    el.setAttribute("aria-busy", String(loading));
    text.textContent = loading ? (label ?? p.label) : p.label;
  };
  return el;
}
