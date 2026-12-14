import { install } from "../app/install";
import { isMuted, onMuteChange } from "../audio/sfx";
import { auth } from "../auth";
import { selectedCharacter } from "../game/selection";
import { navigate, type Screen } from "../router";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { fullscreenLabel, fullscreenOffered, isFullscreen, toggleFullscreenWithSound } from "../ui/fullscreen";
import { LogoutButton } from "../ui/LogoutButton";
import { soundLabel, toggleSound } from "../ui/SoundToggle";
import { Overlay } from "../ui/Overlay";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { playToggleSound } from "../ui/uiSound";
import { Logo } from "./layout";

interface Item {
  label: string;
  hint: string;
  action: () => void | Promise<void>;
}

export const menuScreen: Screen = (root) => {
  const service = auth!;
  const name = service.user()?.username ?? "gato";
  const cat = selectedCharacter();

  const items: Item[] = [
    // Spec 015: um item só, que abre Solo, Multiplayer e Treino num modal.
    { label: "Jogar", hint: "Solo, Multiplayer ou Treino.", action: () => openPlay() },
    { label: "Dex", hint: "Fichas dos gatos e dos mobs hostis.", action: () => navigate("/dex") },
    // Spec 012: só aparece quando dá para instalar (pedido nativo ou passo a passo do iOS).
    { label: "Instalar app", hint: "Atalho na tela inicial, abre em tela cheia.", action: () => installApp() },
    // Spec 014: só no navegador de toque que deixa (Chrome no Android), fora do app instalado.
    { label: fullscreenLabel(false), hint: "Esconde a barra do navegador e dá mais espaço ao jogo.", action: () => toggleFullscreenWithSound(playToggleSound) },
    // Spec 020: a música toca desde o login, então dá para silenciar antes da praça.
    { label: soundLabel(isMuted()), hint: "Liga ou desliga efeitos e música.", action: () => toggleSound() },
  ];

  const INSTALL = items.findIndex((it) => it.label === "Instalar app");
  const FULL = items.findIndex((it) => it.label === fullscreenLabel(false));
  const SOUND = items.length - 1;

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
  async function installApp(): Promise<void> {
    if (!install) return;
    if (install.state === "prompt") {
      await install.prompt();
      return;
    }
    const close = () => {
      overlay.close();
      buttons[INSTALL]?.focus();
    };
    const overlay = Overlay(
      "Instalar no iPhone ou iPad",
      [
        h("h2", { class: "search__title" }, "Instalar no iPhone ou iPad"),
        h(
          "ol",
          { class: "install-guide" },
          h("li", {}, "No Safari, toque em ", h("b", {}, "Compartilhar"), " ", h("span", { class: "install-guide__share", "aria-hidden": "true" }), "."),
          h("li", {}, "Escolha ", h("b", {}, "Adicionar à Tela de Início"), " e toque em ", h("b", {}, "Adicionar"), "."),
        ),
        h("p", { class: "install-guide__note" }, "O Cats of War abre em tela cheia, como um app."),
        Button({ label: "Entendi", sfx: "back", block: true, onClick: close }),
      ],
      close,
    );
  }

  const hint = h("p", { class: "menu__hint", "aria-live": "polite" });
  const buttons = items.map((it, i) => {
    const b = h("button", { class: "menu__item", type: "button" }, it.label);
    b.addEventListener("click", () => void it.action());
    b.addEventListener("focus", () => focus(i));
    b.addEventListener("mouseenter", () => b.focus());
    return b;
  });

  // Spec 018: fora da lista, vermelho e com ícone, para não se confundir com sair da partida.
  const logout = LogoutButton({
    onConfirm: async () => {
      await service.signOut();
      navigate("/login");
    },
  });
  logout.addEventListener("focus", () => focus(-1));

  /** i = -1: o foco está no Sair da conta (nenhum item da lista fica ativo). */
  function focus(i: number): void {
    buttons.forEach((b, j) => {
      b.tabIndex = j === i ? 0 : -1;
      b.classList.toggle("is-active", j === i);
    });
    if (i < 0 && !buttons.some((b) => b.tabIndex === 0)) buttons[0].tabIndex = 0;
    hint.textContent = i < 0 ? "Encerra a sessão neste aparelho." : items[i].hint;
  }

  const list = h("nav", { class: "menu__list", "aria-label": "Menu principal" }, ...buttons);
  // ↑/↓ passam pela lista e chegam ao Sair da conta, embaixo dela.
  const onArrows = (e: KeyboardEvent) => {
    const shown = [...buttons.filter((b) => !b.hidden), logout];
    const i = shown.indexOf(document.activeElement as HTMLButtonElement);
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d || i < 0) return;
    e.preventDefault();
    shown[(i + d + shown.length) % shown.length].focus();
  };
  list.addEventListener("keydown", onArrows);
  logout.addEventListener("keydown", onArrows);
  buttons[FULL].hidden = !fullscreenOffered();
  // Tela cheia toca ligar/desligar ela mesma (spec 019).
  buttons[FULL].dataset.sfx = "off";
  const syncFull = () => (buttons[FULL].textContent = fullscreenLabel(isFullscreen()));
  syncFull();
  document.addEventListener("fullscreenchange", syncFull);
  // Som toca ligar/desligar ele mesmo (spec 019) e o rótulo segue o mudo, mude onde mudar.
  buttons[SOUND].dataset.sfx = "off";
  const syncSound = (muted: boolean) => {
    buttons[SOUND].textContent = soundLabel(muted);
    buttons[SOUND].setAttribute("aria-pressed", String(!muted));
  };
  syncSound(isMuted());
  const offSound = onMuteChange(syncSound);
  const showInstall = () => (buttons[INSTALL].hidden = (install?.state ?? "hidden") === "hidden");
  showInstall();
  const offInstall = install?.onChange(showInstall);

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
        h("div", { class: "menu__logout" }, logout),
      ),
      h("div", { class: "menu__cat", "aria-hidden": "true" }, sprite.el),
    ),
  );
  focus(0);
  queueMicrotask(() => buttons[0].focus());
  return () => {
    offInstall?.();
    offSound();
    cleanups.forEach((c) => c());
    document.removeEventListener("fullscreenchange", syncFull);
    sprite.destroy();
  };
};
