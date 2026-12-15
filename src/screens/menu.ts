import { install } from "../app/install";
import { auth } from "../auth";
import { selectedCharacter } from "../game/selection";
import { navigate, type Screen } from "../router";
import { clearPresence, friends } from "../social";
import { playerStats } from "../stats";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { fullscreenLabel, fullscreenOffered, isFullscreen, toggleFullscreenWithSound } from "../ui/fullscreen";
import { OptionsMenu } from "../ui/OptionsMenu";
import { Overlay } from "../ui/Overlay";
import { openPlayerProfile } from "../ui/PlayerProfileModal";
import { ProfileButton } from "../ui/ProfileButton";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { playToggleSound } from "../ui/uiSound";
import { Logo } from "./layout";
import { watchPendingCount } from "./friends";

interface Item {
  label: string;
  hint: string;
  action: () => void | Promise<void>;
}

export const menuScreen: Screen = (root) => {
  const service = auth!;
  const name = service.user()?.username ?? "gato";
  const uid = service.user()?.id ?? "local";
  const cat = selectedCharacter();

  const items: Item[] = [
    // Spec 015: um item só, que abre Solo, Multiplayer e Treino num modal.
    { label: "Jogar", hint: "Solo, Multiplayer ou Treino.", action: () => openPlay() },
    { label: "Dex", hint: "Fichas dos gatos e dos mobs hostis.", action: () => navigate("/dex") },
    // Spec 022: amigos pelo nickname e convites para a sala.
    { label: "Amigos", hint: "Adicione amigos e convide para a sua sala.", action: () => navigate("/friends") },
    // Spec 014: só no navegador de toque que deixa (Chrome no Android), fora do app instalado.
    { label: fullscreenLabel(false), hint: "Esconde a barra do navegador e dá mais espaço ao jogo.", action: () => toggleFullscreenWithSound(playToggleSound) },
    // Spec 021: Instalar app, Música, Efeitos sonoros e Sair da conta ficam num modal.
    { label: "Opções", hint: "Instalar app, música, efeitos e conta.", action: () => openOptions() },
  ];

  const FULL = items.findIndex((it) => it.label === fullscreenLabel(false));

  /** Modal Jogar (spec 015): os modos que antes eram itens do menu. */
  function openPlay(): void {
    const modes = [
      { label: "Solo", hint: "Ande pelo lobby sozinho ou encare uma noite solo.", mode: "solo" },
      { label: "Multiplayer", hint: "Busque uma partida ou entre com o código de uma sala.", mode: "multi" },
      { label: "Treino", hint: "Teste os golpes e o salto nos arranhadores.", mode: "training" },
    ] as const;
    const close = () => {
      overlay.close();
      buttons[0]?.focus();
    };
    const go = (mode: string) => {
      overlay.close();
      navigate("/play", { mode });
    };
    const overlay = Overlay(
      "Jogar",
      [
        h("h2", { class: "search__title" }, "Jogar"),
        h(
          "div",
          { class: "play-pick" },
          ...modes.map((m) => {
            const b = h("button", { type: "button", class: "play-pick__item" }, h("b", {}, m.label), h("span", {}, m.hint));
            b.addEventListener("click", () => go(m.mode));
            return b;
          }),
        ),
        Button({ label: "Cancelar", sfx: "back", variant: "ghost", block: true, onClick: close }),
      ],
      close,
    );
    overlay.panel.classList.add("play-pick__panel");
    cleanups.push(() => overlay.el.remove());
  }
  const cleanups: (() => void)[] = [];

  /** Modal Opções (spec 021); ao fechar, o foco volta para o item Opções (o Overlay devolve). */
  function openOptions(): void {
    const options = OptionsMenu({
      install,
      account: service,
      onSignOut: async () => {
        await clearPresence();
        await service.signOut();
        navigate("/login");
      },
    });
    cleanups.push(() => options.close());
  }

  const hint = h("p", { class: "menu__hint", "aria-live": "polite" });
  const buttons = items.map((it, i) => {
    const b = h("button", { class: "menu__item", type: "button" }, h("span", { class: "menu__label" }, it.label));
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
  // ↑/↓ passam pela lista, dando a volta.
  const onArrows = (e: KeyboardEvent) => {
    const shown = buttons.filter((b) => !b.hidden);
    const i = shown.indexOf(document.activeElement as HTMLButtonElement);
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d || i < 0) return;
    e.preventDefault();
    shown[(i + d + shown.length) % shown.length].focus();
  };
  list.addEventListener("keydown", onArrows);
  buttons[FULL].hidden = !fullscreenOffered();
  // Tela cheia toca ligar/desligar ela mesma (spec 019).
  buttons[FULL].dataset.sfx = "off";
  const syncFull = () => (buttons[FULL].querySelector(".menu__label")!.textContent = fullscreenLabel(isFullscreen()));
  syncFull();
  document.addEventListener("fullscreenchange", syncFull);

  // Contador do Amigos: pedidos recebidos + convites válidos (spec 022).
  const FRIENDS = items.findIndex((it) => it.label === "Amigos");
  const counter = h("span", { class: "menu__count", hidden: "" });
  buttons[FRIENDS].append(counter);
  const offCount = friends ? watchPendingCount(friends, (n) => {
    counter.hidden = n === 0;
    counter.textContent = String(n);
    buttons[FRIENDS].setAttribute("aria-label", n ? `Amigos, ${n} pendente${n > 1 ? "s" : ""}` : "Amigos");
  }) : () => {};

  // Spec 025: o "Olá, nome." virou o botão de perfil (patente em destaque + barra). Fica fora
  // da lista, então as setas ↑/↓ continuam só nos itens do menu.
  const profile = ProfileButton(name, playerStats.current(), () => {
    const modal = openPlayerProfile({ uid, username: name }, playerStats);
    cleanups.push(() => modal.close());
  });
  const offStats = playerStats.watch(uid, (s) => s && profile.update(s));

  const sprite = SpriteAnimator(cat.id, "sit", 5);

  root.append(
    h(
      "main",
      { class: "menu" },
      h(
        "div",
        { class: "menu__col" },
        Logo(),
        profile,
        list,
        hint,
      ),
      h("div", { class: "menu__cat", "aria-hidden": "true" }, sprite.el),
    ),
  );
  focus(0);
  queueMicrotask(() => buttons[0].focus());
  return () => {
    offCount();
    offStats();
    cleanups.forEach((c) => c());
    document.removeEventListener("fullscreenchange", syncFull);
    sprite.destroy();
  };
};
