import { auth } from "../auth";
import { selectedCharacter } from "../game/selection";
import { navigate, type Screen } from "../router";
import { h } from "../ui/dom";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { Logo } from "./layout";

interface Item {
  label: string;
  hint: string;
  action: () => void | Promise<void>;
}

export const menuScreen: Screen = (root) => {
  const service = auth!;
  const name = service.user()?.displayName ?? "gato";
  const cat = selectedCharacter();

  const items: Item[] = [
    { label: "Solo", hint: "Ande pelo lobby sozinho e teste os controles.", action: () => navigate("/play", { mode: "solo" }) },
    { label: "Treino", hint: "Teste os golpes e o salto nos arranhadores.", action: () => navigate("/play", { mode: "training" }) },
    { label: "Multiplayer", hint: "Busque uma partida com outros gatos.", action: () => navigate("/play", { mode: "multi" }) },
    { label: "Dex", hint: "Fichas dos gatos e dos mobs hostis.", action: () => navigate("/dex") },
    {
      label: "Sair",
      hint: "Encerra a sessão neste navegador.",
      action: async () => {
        await service.signOut();
        navigate("/login");
      },
    },
  ];

  const hint = h("p", { class: "menu__hint", "aria-live": "polite" });
  const buttons = items.map((it, i) => {
    const b = h("button", { class: "menu__item", type: "button" }, it.label);
    b.addEventListener("click", () => void it.action());
    b.addEventListener("focus", () => focus(i));
    b.addEventListener("mouseenter", () => b.focus());
    return b;
  });

  function focus(i: number): void {
    buttons.forEach((b, j) => {
      b.tabIndex = j === i ? 0 : -1;
      b.classList.toggle("is-active", j === i);
    });
    hint.textContent = items[i].hint;
  }

  const list = h("nav", { class: "menu__list", "aria-label": "Menu principal" }, ...buttons);
  list.addEventListener("keydown", (e) => {
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d || i < 0) return;
    e.preventDefault();
    buttons[(i + d + buttons.length) % buttons.length].focus();
  });

  const sprite = SpriteAnimator(cat.id, "sit", 5);

  root.append(
    h(
      "main",
      { class: "menu" },
      h(
        "div",
        { class: "menu__col" },
        Logo(),
        h("p", { class: "menu__hello" }, `Olá, ${name}.`),
        list,
        hint,
      ),
      h("div", { class: "menu__cat", "aria-hidden": "true" }, sprite.el),
    ),
  );
  focus(0);
  queueMicrotask(() => buttons[0].focus());
  return () => sprite.destroy();
};
