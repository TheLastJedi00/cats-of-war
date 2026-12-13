import type { AnimId } from "../data/characters";
import type { Screen } from "../router";
import { h } from "../ui/dom";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { Logo } from "./layout";

/** Cada gato numa pose de ação, com o quadro fixo para a foto sair sempre igual. */
const CATS: { id: string; anim: AnimId; cls: string }[] = [
  { id: "chico", anim: "run_right", cls: "og__cat--chico" },
  { id: "nezuko", anim: "jump_right", cls: "og__cat--nezuko" },
  { id: "neskau", anim: "run_right", cls: "og__cat--neskau" },
];

/**
 * Imagem do preview do link (spec 012, só em dev): 1200×630 com o céu da cidade, o logo
 * e os três gatos partindo para o ataque. `npm run og` fotografa esta tela no Chrome.
 */
export const ogScreen: Screen = (root) => {
  const animators = CATS.map((c) => SpriteAnimator(c.id, c.anim, 7));
  root.append(
    h(
      "main",
      { class: "og" },
      h(
        "div",
        { class: "og__copy" },
        Logo(),
        h("p", { class: "og__tag" }, "Hack & slash cooperativo"),
        h("p", { class: "og__cta" }, "Jogue no navegador"),
      ),
      h(
        "div",
        { class: "og__cats", "aria-hidden": "true" },
        ...CATS.map((c, i) =>
          h("div", { class: `og__cat ${c.cls}` }, h("i", { class: "og__speed" }), h("i", { class: "og__slash" }), animators[i].el),
        ),
      ),
    ),
  );
  document.documentElement.classList.add("is-og");
  return () => {
    document.documentElement.classList.remove("is-og");
    animators.forEach((a) => a.destroy());
  };
};
