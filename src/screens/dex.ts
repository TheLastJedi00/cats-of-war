import { CHARACTERS } from "../data/characters";
import { dexCats, dexMobs, mobCatalogText, wrapIndex } from "../data/dex";
import { isMobUnlocked } from "../data/mobs";
import { playerStats } from "../stats";
import { navigate, type Screen } from "../router";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { SpriteAnimator } from "../ui/SpriteAnimator";

/** Cabeçalho das telas da Dex: Voltar, título e Esc para voltar. */
export function DexTop(title: string, back: string, extra?: Node): { el: HTMLElement; destroy: () => void } {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !e.defaultPrevented) {
      e.preventDefault();
      navigate(back);
    }
  };
  document.addEventListener("keydown", onKey);
  const el = h(
    "header",
    { class: "dex__top" },
    Button({ label: "Voltar", sfx: "back", variant: "ghost", onClick: () => navigate(back) }),
    h("h1", { class: "dex__title" }, title),
    extra ?? h("span"),
  );
  return { el, destroy: () => document.removeEventListener("keydown", onKey) };
}

const plural = (n: number) => `${n} ${n === 1 ? "catalogado" : "catalogados"}`;

export const dexScreen: Screen = (root) => {
  const top = DexTop("Dex", "/menu");
  const cats = CHARACTERS.map((c) => SpriteAnimator(c.id, "sit", 2));
  const mobs = dexMobs();

  const cards = [
    h(
      "button",
      { class: "dex-home__card dex-home__card--cats", type: "button" },
      h("span", { class: "dex-home__art", "aria-hidden": "true" }, ...cats.map((a) => a.el)),
      h("span", { class: "dex-home__name" }, "Gatos"),
      h("span", { class: "dex-home__count" }, plural(dexCats().length)),
      h("span", { class: "dex-home__desc" }, "Bio, atributos, golpes e confrontos de cada gato."),
    ),
    h(
      "button",
      { class: "dex-home__card dex-home__card--mobs", type: "button" },
      h("span", { class: "dex-home__art dex-home__art--mobs", "aria-hidden": "true" }, h("span", { class: "dex-home__silhouette" })),
      h("span", { class: "dex-home__name" }, "Mobs hostis"),
      h("span", { class: "dex-home__count" }, mobCatalogText(mobs, mobs.filter((m) => isMobUnlocked(m, playerStats.current())).length)),
      h("span", { class: "dex-home__desc" }, "Os bichos que atacam os gatos pela cidade."),
    ),
  ];
  const targets = ["/dex/gatos", "/dex/mobs"];
  cards.forEach((c, i) => c.addEventListener("click", () => navigate(targets[i])));

  const grid = h("nav", { class: "dex-home", "aria-label": "Seções da Dex" }, ...cards);
  grid.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = cards.indexOf(document.activeElement as HTMLButtonElement);
    cards[wrapIndex(Math.max(0, i), d, cards.length)].focus();
  });

  root.append(h("main", { class: "dex" }, top.el, grid));
  queueMicrotask(() => cards[0].focus());
  return () => {
    top.destroy();
    cats.forEach((a) => a.destroy());
  };
};
