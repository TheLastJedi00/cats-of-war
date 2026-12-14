import { PRESENCE_LABEL, friends, sortFriends, type Friend, type PresenceState } from "../social";
import { Alert } from "./Alert";
import { Button } from "./Button";
import { h } from "./dom";
import { Overlay } from "./Overlay";

/** Depois de convidar, o botão fica "Convidado" por 30 s. */
export const INVITED_MS = 30_000;

export interface InviteRoom {
  roomId: string;
  code: string;
  /** Sala com 3 jogadores: não dá para convidar. */
  full: boolean;
}

/** Quem convidei e quando (vale para a sessão, para o "Convidado" sobreviver ao fechar o modal). */
const invitedAt = new Map<string, number>();

/**
 * "Convidar amigos" (spec 022), na seleção e na praça: abre a lista de amigos com o estado de cada
 * um. Só quem está Online pode ser convidado (na sala ou em partida aparece desabilitado).
 */
export function InviteFriendsButton(room: () => InviteRoom) {
  const el = Button({ label: "Convidar amigos", variant: "secondary", onClick: () => open() });
  el.classList.add("invite-friends");
  const cleanups: (() => void)[] = [];

  /** Atualiza o "Sala cheia". */
  function refresh(): void {
    const full = room().full;
    el.disabled = full || !friends;
    el.title = full ? "Sala cheia" : "";
    el.querySelector(".btn__label")!.textContent = full ? "Sala cheia" : "Convidar amigos";
  }

  function open(): void {
    if (!friends) return;
    const service = friends;
    const list = h("ul", { class: "friends__list invite-friends__list" });
    const msg = h("div", { class: "form__msg", "aria-live": "polite" });
    let all: Friend[] = [];
    const states = new Map<string, PresenceState>();
    const watching = new Map<string, () => void>();
    const timers: number[] = [];

    function render(): void {
      const rows = sortFriends(all.map((f) => ({ ...f, state: states.get(f.uid) ?? "offline" })));
      if (!rows.length) {
        list.replaceChildren(h("li", { class: "friends__empty" }, "Nenhum amigo ainda. Adicione pelo nickname na tela Amigos."));
        return;
      }
      list.replaceChildren(
        ...rows.map((f) => {
          const recently = Date.now() - (invitedAt.get(f.uid) ?? 0) < INVITED_MS;
          const b = Button({ label: recently ? "Convidado" : "Convidar", variant: "secondary" });
          b.disabled = f.state !== "online" || recently || room().full;
          b.addEventListener("click", async () => {
            b.setLoading(true, "Convidando");
            msg.replaceChildren();
            try {
              const r = room();
              await service.invite(f.uid, { roomId: r.roomId, code: r.code });
              invitedAt.set(f.uid, Date.now());
              timers.push(window.setTimeout(render, INVITED_MS));
              msg.replaceChildren(Alert("success", `Convite enviado para ${f.username}.`));
            } catch {
              msg.replaceChildren(Alert("error", "Não deu para convidar. Tente de novo."));
            }
            render();
          });
          return h(
            "li",
            { class: "friends__row" },
            h("div", { class: "friends__who" }, h("b", { class: "friends__name" }, f.username), h("span", { class: `friends__state is-${f.state}` }, PRESENCE_LABEL[f.state])),
            h("div", { class: "friends__actions" }, b),
          );
        }),
      );
    }

    const offFriends = service.onFriends((fs) => {
      all = fs;
      for (const f of fs) {
        if (watching.has(f.uid)) continue;
        watching.set(
          f.uid,
          service.onPresence(f.uid, (s) => {
            states.set(f.uid, s);
            render();
          }),
        );
      }
      render();
    });

    const close = () => {
      offFriends();
      watching.forEach((off) => off());
      timers.forEach(clearTimeout);
      overlay.close();
    };
    const overlay = Overlay(
      "Convidar amigos",
      [
        h("h2", { class: "search__title" }, "Convidar amigos"),
        h("p", { class: "search__status" }, `Sala ${room().code}. O convite vale 2 minutos.`),
        list,
        msg,
        Button({ label: "Fechar", sfx: "back", variant: "ghost", block: true, onClick: close }),
      ],
      close,
    );
    overlay.panel.classList.add("invite-friends__panel");
    cleanups.push(close);
  }

  refresh();
  return { el, refresh, destroy: () => cleanups.splice(0).forEach((fn) => fn()) };
}
