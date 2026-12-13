import { getCharacter } from "../data/characters";
import { CATS, type CatId, type JoinedRoom, type RoomPlayer, type RoomSummary } from "../net";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";

/** Painel da sala: código para chamar amigos e as 3 vagas (uma por gato). */
export function RoomPanel(joined: JoinedRoom, myUid: string) {
  const copyLabel = "Copiar";
  const copy = Button({ label: copyLabel, variant: "ghost" });
  copy.classList.add("room__copy");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(joined.code);
      copy.querySelector(".btn__label")!.textContent = "Copiado";
    } catch {
      copy.querySelector(".btn__label")!.textContent = "Selecione o código";
    }
    window.setTimeout(() => (copy.querySelector(".btn__label")!.textContent = copyLabel), 1600);
  });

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

  function update(room: RoomSummary | null, players: RoomPlayer[]): void {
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
        h("span", { class: "room__who" }, p ? (p.uid === myUid ? `${p.name} (você)` : p.name) : "Vaga livre"),
        h("span", { class: "room__state" }, p ? (p.ready ? "Pronto" : "Esperando") : ""),
      );
    }
  }

  return { el, update };
}
