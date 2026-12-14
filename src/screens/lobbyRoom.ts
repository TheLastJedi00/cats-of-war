import { getCharacter } from "../data/characters";
import { CATS, type CatId, type JoinedRoom, type RoomMember, type RoomPlayer, type RoomSummary } from "../net";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { CharacterCard } from "../ui/CharacterCard";
import { CopyButton } from "../ui/CopyButton";
import { InviteFriendsButton } from "../ui/InviteFriends";
import { h } from "../ui/dom";
import { SpriteAnimator } from "../ui/SpriteAnimator";

/** Painel da sala: código para chamar amigos e as 3 vagas (uma por gato). */
export function RoomPanel(joined: Pick<JoinedRoom, "code" | "roomId">, myUid: string) {
  const copy = CopyButton({ text: () => joined.code, fallback: "Selecione o código", ariaLabel: "Copiar código da sala" });
  copy.classList.add("room__copy");

  const rows = new Map<CatId, HTMLElement>();
  const list = h("ul", { class: "room__slots", "aria-label": "Vagas da sala" });
  for (const cat of CATS) {
    const row = h("li", { class: `room__slot room__slot--${getCharacter(cat).class}` });
    rows.set(cat, row);
    list.append(row);
  }

  const el = h(
    "section",
    { class: "room panel", "aria-live": "polite" },
    h(
      "header",
      { class: "room__head" },
      h("p", { class: "room__label" }, "Sala"),
      h("p", { class: "room__code", "aria-label": `Código da sala: ${joined.code.split("").join(" ")}` }, joined.code),
      copy,
    ),
    list,
  );
  /** Spec 022: quem está na sala ainda escolhendo o gato, embaixo das 3 vagas. */
  const picking = h("ul", { class: "room__picking", "aria-label": "Escolhendo o gato" });
  let seats = 0;
  const invite = InviteFriendsButton(() => ({ roomId: joined.roomId, code: joined.code, full: seats >= 3 }));
  invite.el.classList.add("room__invite");
  el.append(picking, invite.el);

  function update(room: RoomSummary | null, players: RoomPlayer[], members: RoomMember[] = []): void {
    seats = room?.seats.length ?? 0;
    invite.refresh();
    picking.replaceChildren(
      ...members
        .filter((m) => m.character === null)
        .map((m) => h("li", { class: "room__picker" }, h("span", {}, m.username), h("span", { class: "room__state" }, "Escolhendo…"))),
    );
    for (const cat of CATS) {
      const row = rows.get(cat)!;
      const c = getCharacter(cat);
      const uid = room?.slots[cat];
      const p = uid ? players.find((x) => x.uid === uid) : undefined;
      row.classList.toggle("is-free", !p);
      row.classList.toggle("is-me", p?.uid === myUid);
      row.classList.toggle("is-ready", !!p?.ready);
      row.replaceChildren(
        h("span", { class: "room__cat" }, c.name, " ", Badge(c.class)),
        h("span", { class: "room__who" }, p ? (p.uid === myUid ? `${p.username} (você)` : p.username) : "Vaga livre"),
        h("span", { class: "room__state" }, p ? (p.ready ? "Pronto" : "Esperando") : ""),
      );
    }
  }

  return { el, update, destroy: invite.destroy };
}

export interface CatPickerOptions {
  current: CatId;
  /** Gatos ocupados por outros jogadores. */
  taken: CatId[];
  onPick: (id: CatId) => Promise<string | null>;
}

/** Overlay para trocar de gato: os 3 cards, com os ocupados desabilitados. Devolve o elemento do conteúdo. */
export function CatPicker(o: CatPickerOptions, close: () => void): { content: Node[]; destroy: () => void } {
  const animators: ReturnType<typeof SpriteAnimator>[] = [];
  const msg = h("div", { class: "form__msg", "aria-live": "polite" });
  const cards = h("div", { class: "picker__cards", role: "radiogroup", "aria-label": "Gatos" });

  for (const id of CATS) {
    const c = getCharacter(id);
    const taken = o.taken.includes(id);
    const anim = SpriteAnimator(id, id === o.current ? "stand" : "sit", 2);
    animators.push(anim);
    const card = CharacterCard({ character: c, sprite: anim.el, selected: id === o.current });
    card.disabled = taken;
    if (taken) card.append(h("span", { class: "picker__taken" }, "Ocupado"));
    card.addEventListener("click", async () => {
      if (id === o.current) return close();
      msg.replaceChildren();
      cards.querySelectorAll("button").forEach((b) => b.setAttribute("aria-busy", "true"));
      const error = await o.onPick(id);
      cards.querySelectorAll("button").forEach((b) => b.removeAttribute("aria-busy"));
      if (error) msg.replaceChildren(Alert("error", error));
      else close();
    });
    cards.append(card);
  }

  return {
    content: [
      h("h2", { class: "search__title" }, "Trocar gato"),
      h("p", { class: "search__status" }, "Trocar de gato tira o seu Pronto."),
      cards,
      msg,
      Button({ label: "Cancelar", sfx: "back", variant: "ghost", onClick: close }),
    ],
    destroy: () => animators.forEach((a) => a.destroy()),
  };
}
