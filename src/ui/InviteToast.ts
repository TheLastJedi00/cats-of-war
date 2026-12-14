import { activeInvites, expiredInvites, inviteKey, inviteText } from "../social/invites";
import type { FriendsService, RoomInvite } from "../social/FriendsService";
import { Button } from "./Button";
import { h } from "./dom";
import { playUiSound, type UiSoundId } from "./uiSound";

/** O aviso some sozinho depois de 15 s; o convite continua na tela Amigos até vencer. */
export const TOAST_MS = 15_000;

export interface InviteToastOptions {
  service: Pick<FriendsService, "onInvites" | "dismissInvite">;
  onAccept: (inv: RoomInvite) => void;
  /** Rota atual; na partida (/match) o aviso espera. */
  currentPath: () => string;
  routeTarget?: EventTarget;
  play?: (id: UiSoundId) => void;
}

/**
 * Aviso de convite para a sala (spec 022), por cima de qualquer tela menos a partida.
 * Mostra o convite válido mais recente ainda não mostrado. Devolve a função que desmonta.
 */
export function mountInviteToast(o: InviteToastOptions): () => void {
  const play = o.play ?? ((id: UiSoundId) => void playUiSound(id));
  const target = o.routeTarget ?? window;
  const text = h("p", { class: "invite-toast__text" });
  const accept = Button({ label: "Entrar", sfx: "confirm" });
  const decline = Button({ label: "Recusar", sfx: "back", variant: "ghost" });
  const el = h(
    "aside",
    { class: "invite-toast panel", role: "status", "aria-live": "polite", hidden: "" },
    text,
    h("div", { class: "invite-toast__actions" }, accept, decline),
  );
  document.body.append(el);

  let list: RoomInvite[] = [];
  let shown: RoomInvite | null = null;
  const seen = new Set<string>();
  let hideTimer = 0;

  const inMatch = () => o.currentPath() === "/match";

  function hide(): void {
    clearTimeout(hideTimer);
    el.hidden = true;
    shown = null;
  }

  function show(inv: RoomInvite): void {
    seen.add(inviteKey(inv));
    shown = inv;
    text.textContent = inviteText(inv);
    el.hidden = false;
    play("ui_invite");
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(hide, TOAST_MS);
  }

  function sync(): void {
    const now = Date.now();
    for (const old of expiredInvites(list, now)) void o.service.dismissInvite(old);
    if (inMatch()) {
      if (shown) hide();
      return;
    }
    const next = activeInvites(list, now).find((i) => !seen.has(inviteKey(i)));
    if (next) show(next);
  }

  accept.addEventListener("click", () => {
    const inv = shown;
    hide();
    if (inv) o.onAccept(inv);
  });
  decline.addEventListener("click", () => {
    const inv = shown;
    hide();
    if (inv) void o.service.dismissInvite(inv);
  });

  const off = o.service.onInvites((invites) => {
    list = invites;
    // Convite que sumiu (recusado na tela Amigos, aceito em outra aba): tira o aviso.
    if (shown && !invites.some((i) => inviteKey(i) === inviteKey(shown!))) hide();
    sync();
  });
  target.addEventListener("hashchange", sync);

  return () => {
    off();
    target.removeEventListener("hashchange", sync);
    clearTimeout(hideTimer);
    el.remove();
  };
}
