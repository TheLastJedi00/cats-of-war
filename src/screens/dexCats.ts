import { ATTRIBUTE_RULES, ATTRIBUTES, CHARACTERS, CLASSES, getCharacter, type AnimId, type Character } from "../data/characters";
import { catDerived, dexCats, dexNumber } from "../data/dex";
import { jumpStats, MOVES_DATA, movesFor, type FighterId } from "../data/moves";
import { navigate, type Screen } from "../router";
import { Badge } from "../ui/Badge";
import { DexList } from "../ui/DexList";
import { h } from "../ui/dom";
import { MoveCard } from "../ui/MoveCard";
import { Radar } from "../ui/Radar";
import { SpriteAnimator } from "../ui/SpriteAnimator";
import { StatBar } from "../ui/StatBar";
import { DexTop } from "./dex";

const ANIM_BUTTONS: { anim: AnimId; label: string; title: string }[] = [
  { anim: "sit", label: "Sentado", title: "Sentado" },
  { anim: "stand", label: "Em pé", title: "Em pé" },
  { anim: "run_left", label: "←", title: "Correndo para a esquerda" },
  { anim: "run_up", label: "↑", title: "Correndo para cima" },
  { anim: "run_down", label: "↓", title: "Correndo para baixo" },
  { anim: "run_right", label: "→", title: "Correndo para a direita" },
  { anim: "jump_right", label: "Salto", title: "Salto" },
];

const classColor = (c: Character) => `var(--class-${c.class})`;

export const dexCatsScreen: Screen = (root, route) => {
  const cats = dexCats();
  let current = getCharacter(route.params.get("id") ?? cats[0].id);
  let anim: AnimId = "stand";

  const top = DexTop("Gatos", "/dex");
  const listSprites = cats.map((c) => SpriteAnimator(c.id, "sit", 2));
  const list = DexList(
    "Gatos da Dex",
    cats.map((c, i) => ({ id: c.id, number: dexNumber(c.number, "cat"), name: c.name, sub: CLASSES[c.class].name, color: classColor(c), sprite: listSprites[i].el })),
    current.id,
    (id) => show(id),
  );

  // ---------- Coluna do sprite ----------
  const stageSprite = SpriteAnimator(current.id, anim, 7);
  const stageNo = h("span", { class: "dex-stage__no" });
  const stage = h("div", { class: "dex-stage" }, stageNo, h("span", { class: "dex-stage__shadow" }), stageSprite.el);
  const animButtons = ANIM_BUTTONS.map((b) => {
    const el = h("button", { class: "chip", type: "button", title: b.title, "aria-pressed": "false" }, b.label);
    el.addEventListener("click", () => play(b.anim));
    return el;
  });
  const radarBox = h("div", { class: "dex-radar" });
  const derivedBox = h("dl", { class: "dex-derived" });
  const sheet = h("article", { class: "dex-sheet", "aria-live": "polite" });

  function play(a: AnimId): void {
    anim = a;
    stageSprite.play(a);
    animButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(ANIM_BUTTONS[i].anim === a)));
  }

  function show(id: string): void {
    current = getCharacter(id);
    list.select(id);
    history.replaceState(null, "", `#/dex/gatos?id=${id}`);
    stageSprite.setCharacter(id, anim);
    render();
  }

  function render(): void {
    const c = current;
    const color = classColor(c);
    const cls = CLASSES[c.class];
    const d = catDerived(c);
    const fid = c.id as FighterId;
    main.style.setProperty("--class-c", color);
    stageNo.textContent = dexNumber(c.number, "cat");

    radarBox.replaceChildren(
      Radar({
        axes: ATTRIBUTES.map((a) => a.name),
        series: CHARACTERS.map((o) => ({ label: o.name, color: `var(--class-${o.class})`, values: ATTRIBUTES.map((a) => o.stats[a.id]), main: o.id === c.id })),
      }),
      h(
        "p",
        { class: "dex-radar__legend" },
        ...CHARACTERS.map((o) => h("span", { class: o.id === c.id ? "is-main" : "", style: `--c: var(--class-${o.class})` }, o.name)),
      ),
    );

    const derived: [string, string][] = [
      ["HP", String(d.hp)],
      ["Redução de dano", `${d.reduction}%`],
      ["Velocidade", `${d.speed} px/s`],
      ["Detectado a", `${d.detection} px`],
      ["Crítico", `${String(d.crit).replace(".", ",")}%`],
      ["Mecânica", cls.mechanic],
    ];
    derivedBox.replaceChildren(...derived.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))));

    const total = ATTRIBUTES.reduce((s, a) => s + c.stats[a.id], 0);
    const passive = c.abilities.find((a) => a.type === "Passiva");
    const jump = jumpStats(fid);

    sheet.replaceChildren(
      h("header", { class: "dex-sheet__head" }, h("h2", { class: "dex-sheet__name" }, c.name), Badge(c.class)),
      h("p", { class: "dex-sheet__breed" }, c.breed),
      h(
        "dl",
        { class: "dex-facts" },
        h("div", {}, h("dt", {}, "Altura"), h("dd", {}, c.height)),
        h("div", {}, h("dt", {}, "Peso"), h("dd", {}, c.weight)),
        h("div", {}, h("dt", {}, "Comida favorita"), h("dd", {}, c.favoriteFood)),
      ),
      h("p", { class: "dex-tags" }, ...c.personality.map((t) => h("span", { class: "dex-tag" }, t))),
      section("Bio", h("p", { class: "dex-sheet__bio" }, c.bio)),
      section(
        "Atributos",
        h(
          "div",
          { class: "dex-stats" },
          ...ATTRIBUTES.map((a) => {
            const bar = StatBar(a.name, c.stats[a.id], color);
            bar.title = `${a.description} ${a.formula}`;
            return bar;
          }),
        ),
        h("p", { class: "dex-sheet__total" }, `Total ${total} de ${ATTRIBUTE_RULES.budget}. ${ATTRIBUTE_RULES.note}`),
      ),
      section(`Mecânica: ${cls.mechanic}`, h("p", {}, cls.mechanicDescription)),
      section(
        "Habilidades",
        passive ? h("div", { class: "dex-passive" }, h("span", { class: "dex-passive__tag" }, "Passiva"), h("h4", {}, passive.name), h("p", {}, passive.description)) : null,
        h("div", { class: "dex-moves" }, ...movesFor(fid).map((m) => MoveCard(m, fid))),
        h(
          "div",
          { class: "dex-jump" },
          h("h4", {}, `${MOVES_DATA.jump.name} · tecla ${MOVES_DATA.rules.keys.salto}`),
          h("p", {}, `Altura ${jump.height} px, ${jump.distance} px no ar, recarga ${String(d.jumpCooldown).replace(".", ",")} s. ${jump.note}`),
        ),
      ),
      section(
        "Confrontos",
        h(
          "div",
          { class: "dex-matchups" },
          matchup("Forte contra", c.strongAgainst, "good"),
          matchup("Fraco contra", c.weakAgainst, "bad"),
        ),
      ),
    );
  }

  const main = h(
    "main",
    { class: "dex dex--detail" },
    top.el,
    h(
      "div",
      { class: "dex-detail" },
      list,
      h("div", { class: "dex-detail__visual" }, stage, h("div", { class: "dex-anims", role: "group", "aria-label": "Animação" }, ...animButtons), radarBox, derivedBox),
      sheet,
    ),
  );

  const onKey = (e: KeyboardEvent) => {
    const n = Number(e.key);
    if (!Number.isInteger(n) || n < 1 || n > cats.length || e.altKey || e.ctrlKey || e.metaKey) return;
    show(cats[n - 1].id);
  };
  document.addEventListener("keydown", onKey);

  root.append(main);
  play(anim);
  render();
  queueMicrotask(() => list.select(current.id, true));

  return () => {
    document.removeEventListener("keydown", onKey);
    top.destroy();
    stageSprite.destroy();
    listSprites.forEach((a) => a.destroy());
  };
};

function section(title: string, ...children: (Node | null)[]): HTMLElement {
  return h("section", { class: "dex-block" }, h("h3", { class: "dex-block__title" }, title), ...children);
}

/** "Neskau: motivo." vira o nome (link para a ficha) e o motivo. */
function matchup(label: string, text: string, tone: "good" | "bad"): HTMLElement {
  const [who, ...rest] = text.split(":");
  const target = CHARACTERS.find((o) => o.name === who.trim());
  const name = target ? h("button", { class: "dex-matchup__cat", type: "button" }, target.name) : h("strong", {}, who);
  if (target) name.addEventListener("click", () => navigate("/dex/gatos", { id: target.id }));
  return h(
    "div",
    { class: `dex-matchup dex-matchup--${tone}` },
    h("span", { class: "dex-matchup__label" }, label),
    name,
    h("p", { class: "dex-matchup__why" }, rest.join(":").trim()),
  );
}
