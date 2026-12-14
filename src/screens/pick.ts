import { auth } from "../auth";
import { CHARACTERS, getCharacter } from "../data/characters";
import { selectCharacter, selectedCharacter } from "../game/selection";
import { CATS, isCat, match, matchMessage, MatchError, openRoom, type CatId, type JoinedRoom, type RoomChannel, type RoomMember, type RoomSummary } from "../net";
import { autoPick, initialHighlight, pickSecondsLeft, stepHighlight } from "../net/pick";
import { buildHash, navigate, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { CharacterCard, type CharacterCardEl } from "../ui/CharacterCard";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { Panel } from "../ui/Panel";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { playUiSound } from "../ui/uiSound";
import { CatDetail } from "./catDetail";
import { InviteFriendsButton } from "../ui/InviteFriends";

/** Espera entre travar o gato e ir para a praça (o gato levanta). */
const LOCK_DELAY_MS = 800;

/**
 * Seleção de gatos ao vivo (spec 022), no estilo Pokémon Unite / Wild Rift. O jogador já está
 * na sala (com vaga, sem gato); todos escolhem juntos e quem confirma primeiro trava o gato.
 */
export const pickScreen: Screen = async (root, route) => {
  const roomId = route.params.get("room");
  const myUid = auth?.user()?.id ?? "";
  const loading = h("div", { class: "lobby__loading" }, Loader("Entrando na sala"), h("p", {}, "Entrando na sala"));
  const main = h("main", { class: "play pick" }, loading);
  root.append(main);

  const toMulti = () => navigate("/play", { mode: "multi" });
  const fail = (message: string) =>
    main.replaceChildren(
      h(
        "div",
        { class: "lobby__loading" },
        Panel(
          { class: "lobby__error", title: "Não deu para entrar na sala" },
          Alert("error", message),
          Button({ label: "Escolher outra partida", sfx: "back", block: true, onClick: toMulti }),
        ),
      ),
    );

  if (!match || !roomId || !myUid) {
    fail(matchMessage(roomId ? "unknown" : "room_not_found"));
    return;
  }
  const service = match;

  // Na chegada ou depois de recarregar (que conta como queda), garante a vaga na sala.
  let joined: JoinedRoom;
  try {
    joined = await service.rejoin(roomId, null);
  } catch (e) {
    fail(e instanceof MatchError ? matchMessage(e.code, e.freeCats) : matchMessage("unknown"));
    return;
  }
  /** true quando sair da tela não deve tirar o jogador da sala (indo para a praça). */
  let keepRoom = false;
  if (!main.isConnected) {
    void service.leave(joined).catch(() => {});
    return;
  }
  const goToLobby = (cat: CatId) => {
    keepRoom = true;
    navigate("/lobby", { mode: "multi", room: joined.roomId, cat });
  };
  // Já tinha gato (recarregou logo depois de travar): segue para a praça.
  if (joined.character) {
    goToLobby(joined.character);
    return;
  }

  const channel: RoomChannel | null = openRoom(roomId);
  const cleanups: (() => void)[] = [];
  let room: RoomSummary | null = null;
  let members: RoomMember[] = [];
  /** Gatos travados por outros. */
  let taken: CatId[] = [];
  let highlight: CatId = initialHighlight(isCat(selectedCharacter().id) ? (selectedCharacter().id as CatId) : null, []);
  let locked = false;
  let busy = false;
  const startedAt = Date.now();

  // ---------- Cards ----------
  const cards = new Map<CatId, CharacterCardEl>();
  const tags = new Map<CatId, HTMLElement>();
  const animators = new Map<CatId, ReturnType<typeof SpriteAnimator>>();
  const group = h("div", { class: "play__cards pick__cards", role: "radiogroup", "aria-label": "Gatos" });
  for (const c of CHARACTERS) {
    if (!isCat(c.id)) continue;
    const id = c.id;
    const anim = SpriteAnimator(id, id === highlight ? "stand" : "sit", 3);
    animators.set(id, anim);
    cleanups.push(anim.destroy);
    const card = CharacterCard({ character: c, sprite: anim.el, selected: id === highlight, onSelect: () => choose(id) });
    const tag = h("span", { class: "picker__taken", hidden: "" });
    card.append(tag);
    cards.set(id, card);
    tags.set(id, tag);
    group.append(card);
  }
  group.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void confirm(highlight);
      return;
    }
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    choose(stepHighlight(highlight, d, taken));
    cards.get(highlight)!.focus();
  });

  const detail = CatDetail();
  const msg = h("div", { class: "play__msg", "aria-live": "polite" });
  const clock = h("span", { class: "pick__clock", "aria-label": "Tempo para escolher" }, "30");
  const confirmBtn = Button({ label: "Confirmar", sfx: "off", onClick: () => void confirm(highlight) });
  const confirmLabel = confirmBtn.querySelector(".btn__label")!;
  const playersList = h("ul", { class: "pick__players", "aria-label": "Jogadores na sala" });
  const invite = InviteFriendsButton(() => ({ roomId: joined.roomId, code: joined.code, full: (room?.seats.length ?? 0) >= 3 }));
  cleanups.push(invite.destroy);

  function choose(id: CatId): void {
    if (locked || taken.includes(id)) return;
    if (id !== highlight) {
      animators.get(highlight)?.play("sit");
      cards.get(highlight)?.setSelected(false);
      highlight = id;
      animators.get(id)?.play("stand");
      cards.get(id)?.setSelected(true);
    }
    detail.render(getCharacter(id));
    confirmLabel.textContent = `Confirmar ${getCharacter(id).name}`;
  }

  const nameOf = (uid: string | undefined) => members.find((m) => m.uid === uid)?.username ?? "Outro jogador";

  /** Outro travou o gato destacado: avisa e passa o destaque para o próximo livre. */
  function lost(cat: CatId): void {
    msg.replaceChildren(Alert("error", `${nameOf(room?.slots[cat])} pegou o ${getCharacter(cat).name} primeiro.`));
    playUiSound("ui_danger");
    const next = autoPick(cat, taken);
    if (next) choose(next);
  }

  async function confirm(id: CatId): Promise<void> {
    if (locked || busy) return;
    const cat = autoPick(id, taken);
    if (!cat) return;
    busy = true;
    confirmBtn.setLoading(true, "Travando");
    msg.replaceChildren();
    try {
      joined = await service.pickCharacter(joined, cat);
    } catch (e) {
      busy = false;
      confirmBtn.setLoading(false);
      if (e instanceof MatchError && e.code === "character_taken") {
        taken = CATS.filter((c) => !e.freeCats.includes(c));
        renderTaken();
        lost(cat);
      } else {
        msg.replaceChildren(Alert("error", e instanceof MatchError ? matchMessage(e.code) : matchMessage("unknown")));
      }
      return;
    }
    locked = true;
    selectCharacter(cat);
    playUiSound("ui_lock");
    choose(cat);
    main.classList.add("is-locked");
    cards.forEach((card, c) => (card.disabled = c !== cat));
    confirmLabel.textContent = `${getCharacter(cat).name} travado!`;
    confirmBtn.disabled = true;
    history.replaceState(null, "", buildHash("/pick", { room: joined.roomId }));
    const t = window.setTimeout(() => goToLobby(cat), LOCK_DELAY_MS);
    cleanups.push(() => clearTimeout(t));
  }

  function renderTaken(): void {
    for (const [id, card] of cards) {
      const by = room?.slots[id];
      const isTaken = !!by && by !== myUid;
      card.classList.toggle("is-taken", isTaken);
      if (!locked) card.disabled = isTaken;
      const tag = tags.get(id)!;
      tag.hidden = !isTaken;
      tag.textContent = isTaken ? nameOf(by) : "";
    }
  }

  function renderPlayers(): void {
    playersList.replaceChildren(
      ...members.map((m) => {
        const c = m.character ? getCharacter(m.character) : null;
        return h(
          "li",
          { class: `pick__player${m.uid === myUid ? " is-me" : ""}${c ? ` is-locked pick__player--${c.class}` : ""}` },
          h("span", { class: "pick__who" }, m.uid === myUid ? `${m.username} (você)` : m.username),
          c ? h("span", { class: "pick__cat" }, c.name, " ", Badge(c.class)) : h("span", { class: "pick__cat is-picking" }, "Escolhendo…"),
        );
      }),
    );
  }

  function update(): void {
    const before = taken;
    taken = CATS.filter((c) => room?.slots[c] && room.slots[c] !== myUid);
    invite.refresh();
    renderTaken();
    renderPlayers();
    if (!locked && taken.includes(highlight) && !before.includes(highlight)) lost(highlight);
  }

  channel?.onRoom((r) => {
    room = r;
    if (!r && !locked) return fail(matchMessage("room_not_found"));
    update();
  });
  channel?.onMembers((ms) => {
    members = ms;
    update();
  });

  // Relógio: ao zerar, trava o destacado (ou o próximo livre).
  const ticker = window.setInterval(() => {
    if (locked) return;
    const left = pickSecondsLeft(startedAt, Date.now());
    clock.textContent = String(left);
    clock.classList.toggle("is-urgent", left <= 5);
    if (left === 0) void confirm(highlight);
  }, 250);

  /** Sair da sala: a limpeza da tela libera a vaga. */
  async function leaveRoom(): Promise<void> {
    toMulti();
  }
  // Esc: o mesmo que Sair da sala (se nenhum modal estiver aberto, que tem o próprio Esc).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || document.querySelector(".overlay")) return;
    e.preventDefault();
    playUiSound("ui_back");
    void leaveRoom();
  };
  document.addEventListener("keydown", onKey);

  choose(highlight);
  main.replaceChildren(
    h(
      "header",
      { class: "play__top pick__top" },
      Button({ label: "Sair da sala", sfx: "back", variant: "ghost", onClick: () => void leaveRoom() }),
      h("h1", { class: "play__title" }, "Escolha seu gato"),
      h("p", { class: "pick__room" }, "Sala ", h("b", {}, joined.code)),
      invite.el,
    ),
    h(
      "div",
      { class: "play__body" },
      h("div", { class: "pick__left" }, group, playersList),
      h("div", { class: "play__side" }, detail.el, h("div", { class: "play__action pick__action" }, h("div", { class: "pick__confirm" }, confirmBtn, clock), msg)),
    ),
  );
  queueMicrotask(() => cards.get(highlight)?.focus());

  return () => {
    clearInterval(ticker);
    document.removeEventListener("keydown", onKey);
    cleanups.forEach((fn) => fn());
    channel?.close();
    if (!keepRoom) void service.leave(joined).catch(() => {});
  };
};
