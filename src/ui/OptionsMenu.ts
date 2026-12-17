import type { InstallPrompt } from "../app/install";
import { isMusicMuted, onMusicMuteChange } from "../audio/musicMute";
import { isMuted, onMuteChange } from "../audio/sfx";
import { AccountMenu, type AccountAuth, type AccountMenuHandle } from "./AccountMenu";
import { gfxLabel, graphics } from "../game/hd/quality";
import { Button } from "./Button";
import { cycleGraphics } from "./GraphicsToggle";
import { h } from "./dom";
import { LogoutButton } from "./LogoutButton";
import { Overlay } from "./Overlay";
import { musicLabel, sfxLabel, toggleMusic, toggleSfx } from "./SoundToggle";
import { playUiSound } from "./uiSound";

export interface OptionsMenuOptions {
  install: Pick<InstallPrompt, "state" | "onChange" | "prompt"> | null;
  onSignOut: () => void | Promise<void>;
  /** Conta logada (spec 026): sem ela, o item Conta não aparece. */
  account?: AccountAuth | null;
  onClose?: () => void;
}

export interface OptionsMenuHandle {
  el: HTMLElement;
  close(): void;
}

/** Item no estilo do modal Jogar (spec 015): título em cima, dica embaixo. */
function item(title: string, hint: string, onClick: () => void): { el: HTMLButtonElement; title: HTMLElement } {
  const b = h("b", {}, title);
  const el = h("button", { type: "button", class: "play-pick__item" }, b, h("span", {}, hint));
  el.addEventListener("click", onClick);
  return { el, title: b };
}

/** Item que liga e desliga: rótulo e `aria-pressed` seguem o estado, mude onde mudar (☰ incluído). */
function toggleItem(o: {
  label: (muted: boolean) => string;
  hint: string;
  isMuted: () => boolean;
  onChange: (cb: (muted: boolean) => void) => () => void;
  toggle: () => void;
}): { el: HTMLButtonElement; destroy: () => void } {
  const it = item("", o.hint, o.toggle);
  // Toca ligar/desligar ele mesmo (spec 019): o ouvinte global fica de fora.
  it.el.dataset.sfx = "off";
  const sync = (muted: boolean) => {
    it.title.textContent = o.label(muted);
    it.el.setAttribute("aria-pressed", String(!muted));
  };
  sync(o.isMuted());
  return { el: it.el, destroy: o.onChange(sync) };
}

/**
 * Modal Opções do menu principal (spec 021): Instalar app (Experimental) quando dá para
 * instalar, Música, Efeitos sonoros, Gráficos (spec 028), Conta (spec 026) e, separado, Sair da conta. Voltar, Esc e tocar fora fecham;
 * o foco volta para quem abriu.
 */
export function OptionsMenu(o: OptionsMenuOptions): OptionsMenuHandle {
  const install = item("Instalar app (Experimental)", "Atalho na tela inicial, abre em tela cheia.", () => void installApp());
  const music = toggleItem({ label: musicLabel, hint: "Música do menu e das partidas.", isMuted: isMusicMuted, onChange: onMusicMuteChange, toggle: toggleMusic });
  const sfx = toggleItem({ label: sfxLabel, hint: "Golpes, mobs e sons dos botões.", isMuted, onChange: onMuteChange, toggle: toggleSfx });
  // Gráficos (spec 028): troca Alto → Médio → Baixo; o rótulo segue a queda automática também.
  const gfx = item("", "Luz, sombras e efeitos do cenário.", () => cycleGraphics());
  gfx.el.dataset.sfx = "off";
  const syncGfx = () => (gfx.title.textContent = gfxLabel(graphics().level));
  syncGfx();
  const offGfx = graphics().onChange(syncGfx);
  let accountMenu: AccountMenuHandle | null = null;
  const account = item("Conta", "Senha, e-mail e Google.", () => {
    if (!o.account) return;
    accountMenu = AccountMenu({ auth: o.account, onClose: () => (accountMenu = null) });
  });
  account.el.hidden = !o.account;
  const logout = LogoutButton({ onConfirm: o.onSignOut });
  logout.classList.add("btn--block", "options__logout");
  const back = Button({ label: "Voltar", sfx: "back", variant: "ghost", block: true, onClick: () => close() });

  const showInstall = () => (install.el.hidden = (o.install?.state ?? "hidden") === "hidden");
  showInstall();
  const offInstall = o.install?.onChange(showInstall);

  const items = h("div", { class: "play-pick" }, install.el, music.el, sfx.el, gfx.el, account.el);
  const overlay = Overlay("Opções", [h("h2", { class: "search__title" }, "Opções"), items, logout, back], () => close());
  overlay.panel.classList.add("play-pick__panel", "options");

  // ↑/↓ passam pelos botões visíveis do painel, dando a volta.
  const onArrows = (e: KeyboardEvent) => {
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    const shown = [...overlay.panel.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.hidden);
    const i = shown.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    shown[(i + d + shown.length) % shown.length].focus();
  };
  overlay.panel.addEventListener("keydown", onArrows);

  const onBackdrop = (e: MouseEvent) => {
    if (e.target !== overlay.el) return;
    playUiSound("ui_back");
    close();
  };
  overlay.el.addEventListener("click", onBackdrop);

  let closed = false;
  function close(): void {
    if (closed) return;
    closed = true;
    offInstall?.();
    music.destroy();
    sfx.destroy();
    offGfx();
    accountMenu?.close();
    overlay.close();
    o.onClose?.();
  }

  /** Pedido nativo (Chrome, Edge, Android) ou o passo a passo do Safari (spec 012). */
  async function installApp(): Promise<void> {
    if (!o.install) return;
    if (o.install.state === "prompt") {
      await o.install.prompt();
      return;
    }
    const guide = Overlay(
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
        Button({ label: "Entendi", sfx: "back", block: true, onClick: () => guide.close() }),
      ],
      () => guide.close(),
    );
  }

  return { el: overlay.el, close };
}
