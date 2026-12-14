import { ATTRIBUTES, CHARACTERS, CLASSES, getCharacter, type Character } from "../data/characters";
import { selectCharacter, selectedCharacter } from "../game/selection";
import { isCat, match, matchMessage, MatchError, type CatId, type JoinedRoom } from "../net";
import { navigate, type Screen } from "../router";
import { Alert } from "../ui/Alert";
import { Badge } from "../ui/Badge";
import { formatClock } from "../ui/clock";
import { Button } from "../ui/Button";
import { CharacterCard, type CharacterCardEl } from "../ui/CharacterCard";
import { h } from "../ui/dom";
import { Loader } from "../ui/Loader";
import { Overlay } from "../ui/Overlay";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { StatBar } from "../ui/StatBar";
import { TextField } from "../ui/TextField";

type Mode = "solo" | "multi" | "training";

export const playScreen: Screen = (root, route) => {
  const param = route.params.get("mode");
  const mode: Mode = param === "multi" || param === "training" ? param : "solo";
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
  const goToRoom = (room: JoinedRoom) => navigate("/lobby", { mode: "multi", room: room.roomId, cat: room.character ?? "" });
  const cat = (): CatId => (isCat(current.id) ? current.id : "chico");
  const errorText = (e: unknown) => (e instanceof MatchError ? matchMessage(e.code, e.freeCats) : matchMessage("unknown"));

  const actions =
    mode === "solo"
      ? // Spec 016: a praça solo tem o Pronto; a contagem leva à noite solo.
        [Button({ label: "Iniciar", onClick: () => navigate("/lobby", { mode: "solo" }) })]
      : mode === "training"
        ? [Button({ label: "Treinar", onClick: () => navigate("/training") })]
        : [
          Button({ label: "Buscar partida", onClick: () => openSearch() }),
          createButton(),
          Button({ label: "Entrar com código", variant: "ghost", onClick: () => openJoinByCode() }),
        ];

  function createButton(): HTMLButtonElement {
    const btn = Button({ label: "Criar sala", variant: "secondary" });
    btn.addEventListener("click", async () => {
      if (!match) return;
      actionMsg.replaceChildren();
      btn.setLoading(true, "Criando sala");
      try {
        goToRoom(await match.pickCharacter(await match.createRoom(), cat()));
      } catch (e) {
        actionMsg.replaceChildren(Alert("error", errorText(e)));
      } finally {
        btn.setLoading(false);
      }
    });
    return btn;
  }

  const actionMsg = h("div", { class: "play__msg", "aria-live": "polite" });

  function openSearch(): void {
    if (!match) return;
    const service = match;
    const clock = h("p", { class: "search__clock", "aria-hidden": "true" }, "00:00");
    const title = h("h2", { class: "search__title" }, "Buscando partida");
    const status = h("p", { class: "search__status", role: "status" }, `Procurando uma sala com vaga para ${current.name}.`);
    const loader = Loader("Buscando partida");
    const cancel = Button({ label: "Cancelar", sfx: "back", variant: "secondary", onClick: () => close() });

    const overlay = Overlay("Buscando partida", [title, loader, clock, status, cancel], () => close());
    const startedAt = Date.now();
    const tick = window.setInterval(() => (clock.textContent = formatClock(Date.now() - startedAt)), 1000);
    let cancelled = false;
    let foundTimer = 0;

    service.quickMatch().then((r) => service.pickCharacter(r, cat()).catch(() => r)).then(
      (room) => {
        clearInterval(tick);
        // Cancelou enquanto a busca terminava: sai da sala que acabou de pegar.
        if (cancelled) return void service.leave(room).catch(() => {});
        title.textContent = "Partida encontrada!";
        status.textContent = `Sala ${room.code}. Entrando no lobby.`;
        loader.classList.add("is-done");
        cancel.hidden = true;
        foundTimer = window.setTimeout(() => {
          overlay.close();
          goToRoom(room);
        }, 800);
      },
      (e) => {
        clearInterval(tick);
        if (cancelled) return;
        title.textContent = "Não deu para buscar";
        loader.remove();
        clock.remove();
        status.replaceWith(Alert("error", errorText(e)));
        cancel.querySelector(".btn__label")!.textContent = "Fechar";
      },
    );

    function close(): void {
      cancelled = true;
      clearInterval(tick);
      clearTimeout(foundTimer);
      overlay.close();
    }
    cleanups.push(() => {
      cancelled = true;
      clearInterval(tick);
      clearTimeout(foundTimer);
      overlay.el.remove();
    });
  }

  function openJoinByCode(): void {
    if (!match) return;
    const service = match;
    const field = TextField({ label: "Código da sala", name: "room-code", autocomplete: "off", maxlength: 4, placeholder: "KTZQ" });
    field.el.classList.add("field--code");
    const msg = h("div", { class: "form__msg", "aria-live": "polite" });
    const submit = Button({ label: `Entrar com ${current.name}`, type: "submit", block: true });
    const cancel = Button({ label: "Cancelar", sfx: "back", variant: "ghost", onClick: () => close() });
    const form = h("form", { class: "form join-code" }, field.el, msg, submit, cancel);

    async function join(character: CatId): Promise<void> {
      field.setError(null);
      msg.replaceChildren();
      submit.setLoading(true, "Entrando");
      try {
        const room = await service.pickCharacter(await service.joinByCode(field.value()), character);
        close();
        goToRoom(room);
      } catch (e) {
        if (e instanceof MatchError && e.code === "character_taken" && e.freeCats.length) {
          // O gato escolhido não cabe: só os livres ficam como opção até o código mudar.
          submit.hidden = true;
          msg.replaceChildren(Alert("error", errorText(e)), freeCatButtons(e.freeCats));
        } else if (e instanceof MatchError && (e.code === "invalid_code" || e.code === "room_not_found")) {
          field.setError(errorText(e));
          field.input.focus();
        } else {
          msg.replaceChildren(Alert("error", errorText(e)));
        }
      } finally {
        submit.setLoading(false);
      }
    }

    /** Gatos livres na sala: troca o escolhido e entra direto. */
    function freeCatButtons(cats: CatId[]): HTMLElement {
      return h(
        "div",
        { class: "join-code__cats" },
        ...cats.map((id) =>
          Button({
            label: `Entrar com ${getCharacter(id).name}`,
            variant: "secondary",
            block: true,
            onClick: () => {
              choose(id);
              submit.querySelector(".btn__label")!.textContent = `Entrar com ${current.name}`;
              submit.hidden = false;
              void join(id);
            },
          }),
        ),
      );
    }

    field.input.addEventListener("input", () => {
      field.input.value = field.input.value.toUpperCase().replace(/[^A-Z]/g, "");
      submit.hidden = false;
      msg.replaceChildren();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      void join(cat());
    });

    const overlay = Overlay("Entrar com código", [h("h2", { class: "search__title" }, "Entrar com código"), form], () => close());
    queueMicrotask(() => field.input.focus());

    function close(): void {
      overlay.close();
    }
    cleanups.push(() => overlay.el.remove());
  }

  renderDetail(current);

  root.append(
    h(
      "main",
      { class: "play" },
      h(
        "header",
        { class: "play__top" },
        Button({ label: "Voltar", sfx: "back", variant: "ghost", onClick: () => navigate("/menu") }),
        h("h1", { class: "play__title" }, "Escolha seu gato"),
        h("span", { class: "play__mode" }, { solo: "Solo", multi: "Multiplayer", training: "Treino" }[mode]),
      ),
      h("div", { class: "play__body" }, group, h("div", { class: "play__side" }, detail, h("div", { class: "play__action" }, ...actions, actionMsg))),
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
