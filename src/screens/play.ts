import { ATTRIBUTES, CHARACTERS, CLASSES, getCharacter, type Character } from "../data/characters";
import { formatClock, startFakeSearch } from "../game/matchmaking";
import { selectCharacter, selectedCharacter } from "../game/selection";
import { navigate, type Screen } from "../router";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { CharacterCard, type CharacterCardEl } from "../ui/CharacterCard";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { Overlay } from "../ui/Overlay";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { StatBar } from "../ui/StatBar";

type Mode = "solo" | "multi";

export const playScreen: Screen = (root, route) => {
  const mode: Mode = route.params.get("mode") === "multi" ? "multi" : "solo";
  let current = selectedCharacter();
  const cleanups: (() => void)[] = [];

  // ---------- Cards ----------
  const cards = new Map<string, CharacterCardEl>();
  const animators = new Map<string, ReturnType<typeof SpriteAnimator>>();
  const group = h("div", { class: "play__cards", role: "radiogroup", "aria-label": "Personagens" });

  for (const c of CHARACTERS) {
    const anim = SpriteAnimator(c.id, c.id === current.id ? "stand" : "sit", 3);
    animators.set(c.id, anim);
    cleanups.push(anim.destroy);
    const card = CharacterCard({ character: c, sprite: anim.el, selected: c.id === current.id, onSelect: (id) => choose(id) });
    cards.set(c.id, card);
    group.append(card);
  }

  group.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = CHARACTERS.findIndex((c) => c.id === current.id);
    const next = CHARACTERS[(i + d + CHARACTERS.length) % CHARACTERS.length];
    choose(next.id);
    cards.get(next.id)!.focus();
  });

  // ---------- Detalhe ----------
  const detail = h("section", { class: "play__detail panel", "aria-live": "polite" });

  function renderDetail(c: Character): void {
    const cls = CLASSES[c.class];
    const color = `var(--class-${c.class})`;
    detail.style.setProperty("--class-c", color);
    detail.replaceChildren(
      h("header", { class: "play__head" }, h("h2", { class: "play__name" }, c.name), Badge(c.class)),
      h("p", { class: "play__breed" }, c.breed),
      h("p", { class: "play__bio" }, shortBio(c.bio)),
      h("p", { class: "play__mechanic" }, h("strong", {}, cls.mechanic), ` ${cls.mechanicDescription}`),
      h("div", { class: "play__stats" }, ...ATTRIBUTES.map((a) => StatBar(a.name, c.stats[a.id], color))),
    );
  }

  function choose(id: string): void {
    if (id === current.id) return;
    animators.get(current.id)?.play("sit");
    cards.get(current.id)?.setSelected(false);
    current = getCharacter(id);
    selectCharacter(id);
    animators.get(id)?.play("stand");
    cards.get(id)?.setSelected(true);
    renderDetail(current);
  }

  // ---------- Ação ----------
  const action =
    mode === "solo"
      ? Button({ label: "Iniciar", onClick: () => navigate("/lobby", { mode: "solo" }) })
      : Button({ label: "Buscar partida", onClick: () => openSearch() });

  function openSearch(): void {
    const clock = h("p", { class: "search__clock", "aria-hidden": "true" }, "00:00");
    const title = h("h2", { class: "search__title" }, "Buscando partida");
    const status = h("p", { class: "search__status", role: "status" }, `Procurando gatos para jogar com ${current.name}.`);
    const loader = Loader("Buscando partida");
    const cancel = Button({ label: "Cancelar", variant: "secondary", onClick: () => close() });

    const overlay = Overlay("Buscando partida", [title, loader, clock, status, cancel], () => close());
    const search = startFakeSearch({
      onTick: (ms) => (clock.textContent = formatClock(ms)),
      onFound: () => {
        title.textContent = "Partida encontrada!";
        status.textContent = "Entrando no lobby.";
        loader.classList.add("is-done");
        cancel.hidden = true;
        foundTimer = window.setTimeout(() => {
          overlay.close();
          navigate("/lobby", { mode: "multi" });
        }, 1000);
      },
    });
    let foundTimer = 0;

    function close(): void {
      search.cancel();
      clearTimeout(foundTimer);
      overlay.close();
    }
    cleanups.push(() => {
      search.cancel();
      clearTimeout(foundTimer);
      overlay.el.remove();
    });
  }

  renderDetail(current);

  root.append(
    h(
      "main",
      { class: "play" },
      h(
        "header",
        { class: "play__top" },
        Button({ label: "Voltar", variant: "ghost", onClick: () => navigate("/menu") }),
        h("h1", { class: "play__title" }, "Escolha seu gato"),
        h("span", { class: "play__mode" }, mode === "solo" ? "Solo" : "Multiplayer"),
      ),
      h("div", { class: "play__body" }, group, h("div", { class: "play__side" }, detail, h("div", { class: "play__action" }, action))),
    ),
  );
  queueMicrotask(() => cards.get(current.id)!.focus());

  return () => cleanups.forEach((fn) => fn());
};

/** Primeiras duas frases da bio, para caber no painel. */
function shortBio(bio: string): string {
  const parts = bio.match(/[^.!?]+[.!?]+/g) ?? [bio];
  return parts.slice(0, 2).join("").trim();
}
