import { ATTRIBUTES, type Character } from "../data/characters";
import { Badge } from "./Badge";
import { h } from "./dom";

export interface CharacterCardProps {
  character: Character;
  sprite: HTMLElement;
  selected?: boolean;
  onSelect?: (id: string) => void;
}

export interface CharacterCardEl extends HTMLButtonElement {
  setSelected(on: boolean): void;
}

/** Os 3 atributos mais altos do personagem. */
export function topStats(c: Character, n = 3) {
  return ATTRIBUTES.map((a) => ({ name: a.name, value: c.stats[a.id] }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

export function CharacterCard(p: CharacterCardProps): CharacterCardEl {
  const c = p.character;
  const el = h(
    "button",
    { class: `char-card char-card--${c.class}`, type: "button", role: "radio", "aria-checked": "false", "data-id": c.id },
    h("span", { class: "char-card__stage" }, p.sprite),
    h("span", { class: "char-card__name" }, c.name),
    Badge(c.class),
    h(
      "span",
      { class: "char-card__tops" },
      ...topStats(c).map((s) => h("span", {}, `${s.name} ${s.value}`)),
    ),
  ) as CharacterCardEl;
  el.setSelected = (on) => {
    el.classList.toggle("is-selected", on);
    el.setAttribute("aria-checked", String(on));
    el.tabIndex = on ? 0 : -1;
  };
  el.setSelected(!!p.selected);
  if (p.onSelect) el.addEventListener("click", () => p.onSelect!(c.id));
  return el;
}
