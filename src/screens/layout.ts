import { CHARACTERS, type AnimId } from "../data/characters";
import { h } from "../ui/dom";
import { SpriteAnimator } from "../ui/SpriteAnimator";

/** Logo em Press Start 2P com sombra em degraus. */
export function Logo(size: "lg" | "md" = "lg"): HTMLElement {
  return h("h1", { class: `logo logo--${size}` }, h("span", {}, "Cats"), h("span", {}, "of War"));
}

/**
 * Gatos sentados no parapeito do cenário. Devolve o elemento e a limpeza
 * dos animadores.
 */
export function LedgeCats(ids = CHARACTERS.map((c) => c.id), anim: AnimId = "sit", scale = 3) {
  const animators = ids.map((id) => SpriteAnimator(id, anim, scale));
  const el = h("div", { class: "ledge-cats", "aria-hidden": "true" }, ...animators.map((a) => a.el));
  return { el, animators, destroy: () => animators.forEach((a) => a.destroy()) };
}

/** Layout das telas de entrada: coluna à esquerda, cenário à direita. */
export function AuthLayout(...content: Node[]): HTMLElement {
  return h("main", { class: "auth" }, h("div", { class: "auth__col" }, Logo(), ...content));
}
