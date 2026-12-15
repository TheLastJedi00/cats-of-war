import { auth } from "../auth";
import { navigate, type Screen } from "../router";
import {
  FriendError,
  PRESENCE_LABEL,
  friendMessage,
  friends as service,
  sortFriends,
  type Friend,
  type FriendRequest,
  type FriendsService,
  type PresenceState,
  type RoomInvite,
} from "../social";
import { activeInvites, inviteText } from "../social/invites";
import { featuredRank, playerStats, type PlayerStats } from "../stats";
import { acceptInvite } from "./acceptInvite";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { CopyButton } from "../ui/CopyButton";
import { h } from "../ui/dom";
import { Overlay } from "../ui/Overlay";
import { openPlayerProfile } from "../ui/PlayerProfileModal";
import { RankIcon } from "../ui/RankBadge";
import { TextField } from "../ui/TextField";

/** Quantos pendentes o item Amigos do menu mostra: pedidos recebidos + convites válidos (spec 022). */
export function watchPendingCount(s: FriendsService, cb: (n: number) => void): () => void {
  let requests = 0;
  let invites: RoomInvite[] = [];
  const emit = () => cb(requests + activeInvites(invites, Date.now()).length);
  const offs = [
    s.onIncoming((reqs) => {
      requests = reqs.length;
      emit();
    }),
    s.onInvites((list) => {
      invites = list;
      emit();
    }),
  ];
  // Convites vencem com o tempo, sem nada mudar no banco.
  const timer = window.setInterval(emit, 5000);
  return () => {
    clearInterval(timer);
    offs.forEach((off) => off());
  };
}

/**
 * Tela Amigos (spec 022): o próprio nickname com Copiar, Enviar pedido pelo nickname,
 * pedidos recebidos e enviados e a lista de amigos com presença.
 */
export const friendsScreen: Screen = (root) => {
  const me = auth?.user()?.username ?? "";
  const cleanups: (() => void)[] = [];

  // ---------- Seu nickname ----------
  const mine = h(
    "section",
    { class: "friends__me panel" },
    h("p", { class: "friends__label" }, "Seu nickname"),
    h("div", { class: "friends__nick-row" }, h("p", { class: "friends__nick" }, me), CopyButton({ text: () => me, fallback: "Selecione o nickname", ariaLabel: "Copiar seu nickname" })),
    h("p", { class: "friends__help" }, "Mande para quem você quer adicionar."),
  );

  // ---------- Adicionar ----------
  const field = TextField({ label: "Nickname do amigo", name: "friend-nickname", autocomplete: "off", maxlength: 16, placeholder: "gato2" });
  const send = Button({ label: "Enviar pedido", type: "submit", block: true });
  const addMsg = h("div", { class: "form__msg", "aria-live": "polite" });
  const form = h("form", { class: "form friends__add panel" }, h("h2", { class: "friends__title" }, "Adicionar amigo"), field.el, addMsg, send);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!service) return;
    field.setError(null);
    addMsg.replaceChildren();
    send.setLoading(true, "Enviando");
    try {
      const r = await service.sendRequest(field.value());
      addMsg.replaceChildren(Alert("success", r.kind === "accepted" ? "Agora vocês são amigos." : `Pedido enviado para ${r.username}.`));
      field.input.value = "";
    } catch (err) {
      const fe = err instanceof FriendError ? err : new FriendError("unknown");
      const text = friendMessage(fe.code, fe.detail);
      if (["invalid", "not_found", "self", "already_friends", "already_sent"].includes(fe.code)) {
        field.setError(text);
        field.input.focus();
      } else {
        addMsg.replaceChildren(Alert("error", text));
      }
    } finally {
      send.setLoading(false);
    }
  });
  field.input.addEventListener("input", () => {
    field.input.value = field.input.value.replace(/[^a-zA-Z0-9_]/g, "");
    addMsg.replaceChildren();
  });

  // ---------- Listas ----------
  const invitesBox = h("section", { class: "friends__block friends__invites", hidden: "" });
  const incomingBox = h("section", { class: "friends__block", hidden: "" });
  const outgoingBox = h("section", { class: "friends__block", hidden: "" });
  const friendsBox = h("section", { class: "friends__block" });
  const lists = h("div", { class: "friends__lists" }, invitesBox, incomingBox, outgoingBox, friendsBox);

  const block = (box: HTMLElement, title: string, items: HTMLElement[], empty?: string) => {
    box.hidden = items.length === 0 && !empty;
    box.replaceChildren(
      h("h2", { class: "friends__title" }, title, items.length ? h("span", { class: "friends__n" }, ` (${items.length})`) : ""),
      items.length ? h("ul", { class: "friends__list" }, ...items) : h("p", { class: "friends__empty" }, empty ?? ""),
    );
  };

  const row = (main: Node[], ...actions: HTMLElement[]) =>
    h("li", { class: "friends__row" }, h("div", { class: "friends__who" }, ...main), h("div", { class: "friends__actions" }, ...actions));

  const busy = async (b: HTMLButtonElement, fn: () => Promise<void>) => {
    b.disabled = true;
    try {
      await fn();
    } catch {
      b.disabled = false;
    }
  };

  function renderIncoming(reqs: FriendRequest[]): void {
    block(
      incomingBox,
      "Pedidos recebidos",
      reqs.map((r) => {
        const yes = Button({ label: "Aceitar", variant: "secondary" });
        const no = Button({ label: "Recusar", sfx: "back", variant: "ghost" });
        yes.addEventListener("click", () => busy(yes, () => service!.accept(r)));
        no.addEventListener("click", () => busy(no, () => service!.dismissRequest(r)));
        return row([h("b", { class: "friends__name" }, r.fromName)], yes, no);
      }),
    );
  }

  function renderOutgoing(reqs: FriendRequest[]): void {
    block(
      outgoingBox,
      "Pedidos enviados",
      reqs.map((r) => {
        const cancel = Button({ label: "Cancelar", sfx: "back", variant: "ghost" });
        cancel.addEventListener("click", () => busy(cancel, () => service!.dismissRequest(r)));
        return row([h("b", { class: "friends__name" }, r.toName), h("span", { class: "friends__state" }, "Aguardando")], cancel);
      }),
    );
  }

  // Amigos + presença e patente de cada um (um ouvinte de cada por amigo).
  let friendList: Friend[] = [];
  const states = new Map<string, PresenceState>();
  const ranks = new Map<string, PlayerStats>();
  const watching = new Map<string, () => void>();

  /** Card do amigo (spec 025): patente em destaque + presença; abre o perfil completo. */
  function friendCard(f: Friend & { state: PresenceState }): HTMLButtonElement {
    const s = ranks.get(f.uid);
    const rank = s ? featuredRank(s).progress.current : null;
    const card = h(
      "button",
      {
        type: "button",
        class: "friends__card-btn",
        "data-uid": f.uid,
        "aria-label": `Ver perfil de ${f.username}${rank ? `: ${rank.name}` : ""}, ${PRESENCE_LABEL[f.state]}`,
      },
      rank ? RankIcon(rank.id, 28) : h("span", { class: "friends__rank-slot", "aria-hidden": "true" }),
      h("b", { class: "friends__name" }, f.username),
      h("span", { class: "friends__rank", style: rank ? `color:${rank.color}` : undefined }, rank?.name ?? "…"),
      h("span", { class: `friends__state is-${f.state}` }, PRESENCE_LABEL[f.state]),
    );
    card.addEventListener("click", () => {
      const modal = openPlayerProfile({ uid: f.uid, username: f.username, presence: f.state }, playerStats);
      cleanups.push(() => modal.close());
    });
    return card;
  }

  function renderFriends(): void {
    // A lista é refeita a cada presença/patente: o foco volta ao mesmo card.
    const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".friends__card-btn")?.dataset.uid;
    const list = sortFriends(friendList.map((f) => ({ ...f, state: states.get(f.uid) ?? "offline" })));
    block(
      friendsBox,
      "Amigos",
      list.map((f) => {
        const remove = Button({ label: "Remover", sfx: "danger", variant: "ghost" });
        remove.addEventListener("click", () => confirmRemove(f));
        // Remover fica fora do card, para não abrir o perfil.
        return h("li", { class: "friends__row friends__row--card" }, friendCard(f), h("div", { class: "friends__actions" }, remove));
      }),
      "Nenhum amigo ainda. Mande seu nickname para alguém.",
    );
    if (focused) friendsBox.querySelector<HTMLElement>(`.friends__card-btn[data-uid="${CSS.escape(focused)}"]`)?.focus();
  }

  function confirmRemove(f: Friend): void {
    const close = () => overlay.close();
    const ok = Button({
      label: "Remover",
      variant: "danger",
      block: true,
      onClick: () => {
        ok.setLoading(true, "Removendo…");
        void service!.remove(f.uid).catch(() => undefined).finally(close);
      },
    });
    const cancel = Button({ label: "Cancelar", sfx: "back", variant: "ghost", block: true, onClick: close });
    const overlay = Overlay(
      "Remover amigo",
      [h("h2", { class: "search__title" }, `Remover ${f.username}?`), h("p", { class: "logout-confirm__text" }, "Vocês saem da lista um do outro."), ok, cancel],
      close,
    );
    overlay.panel.classList.add("logout-confirm");
    queueMicrotask(() => cancel.focus());
    cleanups.push(() => overlay.el.remove());
  }

  // Convites para salas, até vencerem (2 min).
  let invites: RoomInvite[] = [];
  function renderInvites(): void {
    block(
      invitesBox,
      "Convites",
      activeInvites(invites, Date.now()).map((inv) => {
        const join = Button({ label: "Entrar" });
        const no = Button({ label: "Recusar", sfx: "back", variant: "ghost" });
        join.addEventListener("click", () => busy(join, () => acceptInvite(inv)));
        no.addEventListener("click", () => busy(no, () => service!.dismissInvite(inv)));
        return row([h("span", { class: "friends__name" }, inviteText(inv))], join, no);
      }),
    );
  }
  const inviteTimer = window.setInterval(renderInvites, 5000);
  cleanups.push(() => clearInterval(inviteTimer));

  if (service) {
    cleanups.push(
      service.onInvites((list) => {
        invites = list;
        renderInvites();
      }),
    );
    cleanups.push(service.onIncoming(renderIncoming), service.onOutgoing(renderOutgoing));
    cleanups.push(
      service.onFriends((fs) => {
        friendList = fs;
        for (const [uid, off] of watching) {
          if (fs.some((f) => f.uid === uid)) continue;
          off();
          watching.delete(uid);
          states.delete(uid);
          ranks.delete(uid);
        }
        for (const f of fs) {
          if (watching.has(f.uid)) continue;
          const offPresence = service!.onPresence(f.uid, (s) => {
            states.set(f.uid, s);
            renderFriends();
          });
          const offRank = playerStats.watch(f.uid, (s) => {
            if (!s) return;
            ranks.set(f.uid, s);
            renderFriends();
          });
          watching.set(f.uid, () => {
            offPresence();
            offRank();
          });
        }
        renderFriends();
      }),
    );
    cleanups.push(() => watching.forEach((off) => off()));
  }
  renderFriends();

  // ↑/↓ passam pelos botões das listas.
  lists.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    const all = [...lists.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter((b) => !b.closest("[hidden]"));
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0 || !all.length) return;
    e.preventDefault();
    all[(i + d + all.length) % all.length].focus();
  });

  root.append(
    h(
      "main",
      { class: "friends" },
      h(
        "header",
        { class: "play__top friends__top" },
        Button({ label: "Voltar", sfx: "back", variant: "ghost", onClick: () => navigate("/menu") }),
        h("h1", { class: "play__title" }, "Amigos"),
      ),
      h("div", { class: "friends__body" }, h("div", { class: "friends__side" }, mine, form), lists),
    ),
  );
  queueMicrotask(() => field.input.focus());

  return () => cleanups.forEach((fn) => fn());
};
