import { ATTRIBUTES, CLASSES, type Character } from "../data/characters";
import { Badge } from "../ui/Badge";
import { h } from "../ui/dom";
import { StatBar } from "../ui/StatBar";

/** Ficha do gato destacado (raça, bio curta, mecânica e atributos), usada no /play e no /pick. */
export function CatDetail() {
  const el = h("section", { class: "play__detail panel", "aria-live": "polite" });

  function render(c: Character): void {
    const cls = CLASSES[c.class];
    const color = `var(--class-${c.class})`;
    el.style.setProperty("--class-c", color);
    el.replaceChildren(
      h("header", { class: "play__head" }, h("h2", { class: "play__name" }, c.name), Badge(c.class)),
      h("p", { class: "play__breed" }, c.breed),
      h("p", { class: "play__bio" }, shortBio(c.bio)),
      h("p", { class: "play__mechanic" }, h("strong", {}, cls.mechanic), ` ${cls.mechanicDescription}`),
      h("div", { class: "play__stats" }, ...ATTRIBUTES.map((a) => StatBar(a.name, c.stats[a.id], color))),
    );
  }

  return { el, render };
}

/** Primeiras duas frases da bio, para caber no painel. */
export function shortBio(bio: string): string {
  const parts = bio.match(/[^.!?]+[.!?]+/g) ?? [bio];
  return parts.slice(0, 2).join("").trim();
}
