import { wrapIndex } from "../data/dex";
import { h } from "./dom";

export interface DexEntry {
  id: string;
  number: string;
  name: string;
  sub: string;
  /** Cor de destaque (classe do gato, ameaça do mob). */
  color: string;
  sprite: HTMLElement;
  /** Mob ainda bloqueado (spec 030): silhueta e "???". */
  locked?: boolean;
}

export interface DexListEl extends HTMLElement {
  select(id: string, focus?: boolean): void;
}

/**
 * Lista lateral da Dex. Setas mudam a entrada; cada entrada é um tab, então
 * só a escolhida fica na ordem do Tab.
 */
export function DexList(label: string, entries: DexEntry[], selected: string, onSelect: (id: string) => void): DexListEl {
  const buttons = entries.map((e) => {
    const b = h(
      "button",
      { class: `dex-list__item${e.locked ? " is-locked" : ""}`, type: "button", role: "tab", "data-id": e.id },
      e.sprite,
      h("span", { class: "dex-list__text" }, h("span", { class: "dex-list__no" }, e.number), h("span", { class: "dex-list__name" }, e.name), h("span", { class: "dex-list__sub" }, e.sub)),
    );
    b.style.setProperty("--entry-c", e.color);
    b.addEventListener("click", () => onSelect(e.id));
    return b;
  });

  const el = h("nav", { class: "dex-list", role: "tablist", "aria-label": label, "aria-orientation": "vertical" }, ...buttons) as DexListEl;

  el.select = (id, focus = false) => {
    buttons.forEach((b) => {
      const on = b.dataset.id === id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
  };

  el.addEventListener("keydown", (ev) => {
    const d = ev.key === "ArrowDown" || ev.key === "ArrowRight" ? 1 : ev.key === "ArrowUp" || ev.key === "ArrowLeft" ? -1 : 0;
    if (!d || !entries.length) return;
    ev.preventDefault();
    const i = buttons.findIndex((b) => b.getAttribute("aria-selected") === "true");
    const next = entries[wrapIndex(Math.max(0, i), d, entries.length)];
    onSelect(next.id);
    el.select(next.id, true);
  });

  el.select(selected);
  return el;
}
