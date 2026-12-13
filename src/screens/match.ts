import { auth } from "../auth";
import { getCharacter } from "../data/characters";
import { CATS, isCat, match, openRoom, type RoomPlayer, type RoomSummary } from "../net";
import { navigate, type Screen } from "../router";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { h } from "../ui/dom";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { Logo } from "./layout";

/** Fim da spec 003: os 3 gatos estão na partida. O combate vem numa spec futura. */
export const matchScreen: Screen = (root, route) => {
  const roomId = route.params.get("room");
  const cat = route.params.get("cat");
  const myUid = auth?.user()?.id;
  const channel = roomId ? openRoom(roomId) : null;
  const animators: ReturnType<typeof SpriteAnimator>[] = [];

  const lineup = h("ul", { class: "match__lineup", "aria-label": "Gatos na partida" });
  let room: RoomSummary | null = null;
  let players: RoomPlayer[] = [];
  const render = () => {
    animators.splice(0).forEach((a) => a.destroy());
    lineup.replaceChildren(
      ...CATS.map((id) => {
        const c = getCharacter(id);
        const uid = room?.slots[id];
        const p = players.find((x) => x.uid === uid);
        const anim = SpriteAnimator(id, "stand", 3);
        animators.push(anim);
        return h(
          "li",
          { class: `match__cat match__cat--${c.class}` },
          anim.el,
          h("span", { class: "match__name" }, c.name),
          Badge(c.class),
          h("span", { class: "match__player" }, p ? (p.uid === myUid ? `${p.name} (você)` : p.name) : "Saiu"),
        );
      }),
    );
  };
  channel?.onRoom((r) => {
    room = r;
    render();
  });
  channel?.onPlayers((ps) => {
    players = ps;
    render();
  });
  render();

  const leave = async () => {
    if (match && roomId && cat && isCat(cat)) {
      const code = room?.code ?? "";
      await match.leave({ roomId, code, character: cat }).catch(() => {});
    }
    navigate("/menu");
  };

  root.append(
    h(
      "main",
      { class: "match" },
      Logo(),
      h(
        "section",
        { class: "match__card panel" },
        h("h1", { class: "match__title" }, "Partida pronta"),
        h("p", { class: "match__lead" }, "Os três gatos estão na arena. O combate chega na próxima versão."),
        lineup,
        Button({ label: "Voltar ao menu", block: true, onClick: () => void leave() }),
      ),
    ),
  );

  return () => {
    channel?.close();
    animators.forEach((a) => a.destroy());
  };
};
