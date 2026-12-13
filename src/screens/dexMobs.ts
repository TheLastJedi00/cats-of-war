import { mobHitOnCat, patadaOnMob, patadasToDefeat } from "../combat/mobDamage";
import { CHARACTERS } from "../data/characters";
import { catDerived, dexMobs, dexNumber } from "../data/dex";
import { MOB_ANIM_IDS, MOB_ANIMS, mobAttack, mobReduction, MOB_RULES, type Mob, type MobAnim } from "../data/mobs";
import type { Screen } from "../router";
import { DexList } from "../ui/DexList";
import { h } from "../ui/dom";
import { MobSprite } from "../ui/MobSprite";
import { DexTop } from "./dex";

const THREAT_COLOR = "var(--color-danger)";
const num = (n: number) => n.toLocaleString("pt-BR");

/** Catálogo de mobs hostis: lista e ficha. */
export const dexMobsScreen: Screen = (root, route) => {
  const top = DexTop("Mobs hostis", "/dex");
  const mobs = dexMobs();
  if (!mobs.length) {
    root.append(
      h(
        "main",
        { class: "dex" },
        top.el,
        h(
          "section",
          { class: "dex-empty panel" },
          h("span", { class: "dex-empty__art", "aria-hidden": "true" }),
          h("p", { class: "dex-empty__text" }, "Nenhum mob hostil catalogado ainda. Eles aparecem aqui quando entram no jogo."),
        ),
      ),
    );
    return top.destroy;
  }

  let current = mobs.find((m) => m.id === route.params.get("id")) ?? mobs[0];
  let anim: MobAnim = "idle";

  const listSprites = mobs.map((m) => MobSprite(m.id, "idle", 2));
  const list = DexList(
    "Mobs hostis da Dex",
    mobs.map((m, i) => ({ id: m.id, number: dexNumber(m.number, "mob"), name: m.name, sub: `Ameaça ${m.threat.toLowerCase()}`, color: THREAT_COLOR, sprite: listSprites[i].el })),
    current.id,
    (id) => show(id),
  );

  const stageSprite = MobSprite(current.id, anim, 7);
  const stageNo = h("span", { class: "dex-stage__no" });
  const stage = h("div", { class: "dex-stage dex-stage--mob" }, stageNo, h("span", { class: "dex-stage__shadow" }), stageSprite.el);
  const animButtons = MOB_ANIM_IDS.map((a) => {
    const b = h("button", { class: "chip", type: "button", "aria-pressed": "false" }, MOB_ANIMS[a].label);
    b.addEventListener("click", () => play(a));
    return b;
  });
  const flip = h("button", { class: "chip", type: "button", title: "Virar para o outro lado" }, "Virar");
  flip.addEventListener("click", () => stageSprite.play(anim, stageSprite.side === "right" ? "left" : "right"));
  const numbers = h("dl", { class: "dex-derived" });
  const sheet = h("article", { class: "dex-sheet", "aria-live": "polite" });

  function play(a: MobAnim): void {
    anim = a;
    stageSprite.play(a);
    animButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(MOB_ANIM_IDS[i] === a)));
  }

  function show(id: string): void {
    current = mobs.find((m) => m.id === id) ?? current;
    list.select(id);
    history.replaceState(null, "", `#/dex/mobs?id=${id}`);
    render();
  }

  function render(): void {
    const m = current;
    stageNo.textContent = dexNumber(m.number, "mob");
    const s = m.stats;
    numbers.replaceChildren(
      ...(
        [
          ["HP", String(s.hp)],
          ["Carapaça", `${s.carapaca} (${Math.round(mobReduction(m) * 100)}% de redução)`],
          ["Velocidade", `${s.speed} px/s`],
          ["Perseguindo", `${s.chaseSpeed} px/s`],
          ["Desiste a", `${m.leash.range} px por ${num(m.leash.ms / 1000)} s`],
          ["Reaparece", `${num(m.respawnMs / 1000)} s`],
        ] as const
      ).map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v))),
    );

    sheet.replaceChildren(
      h("header", { class: "dex-sheet__head" }, h("h2", { class: "dex-sheet__name" }, m.name), h("span", { class: "badge badge--threat" }, `Ameaça ${m.threat}`)),
      h("p", { class: "dex-sheet__breed" }, m.species),
      h(
        "dl",
        { class: "dex-facts" },
        h("div", {}, h("dt", {}, "Habitat"), h("dd", {}, m.habitat)),
        h("div", {}, h("dt", {}, "Tamanho"), h("dd", {}, m.size)),
        h("div", {}, h("dt", {}, "Peso"), h("dd", {}, m.weight)),
      ),
      h("p", { class: "dex-tags" }, ...m.personality.map((t) => h("span", { class: "dex-tag" }, t))),
      block("Bio", h("p", { class: "dex-sheet__bio" }, m.bio)),
      block("Ataques", h("div", { class: "dex-moves" }, ...m.attacks.map((a) => attackCard(m, a.id)))),
      block("Contra cada gato", matchTable(m), h("p", { class: "dex-sheet__total" }, MOB_RULES.damage)),
      block("Comportamento", h("ul", { class: "dex-list-text" }, ...m.behavior.map((b) => h("li", {}, b)))),
      block("Dicas", h("ul", { class: "dex-list-text" }, ...m.tips.map((b) => h("li", {}, b)))),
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
      h("div", { class: "dex-detail__visual" }, stage, h("div", { class: "dex-anims", role: "group", "aria-label": "Animação" }, ...animButtons, flip), numbers),
      sheet,
    ),
  );
  main.style.setProperty("--class-c", "#d98a4e");

  root.append(main);
  play(anim);
  render();
  queueMicrotask(() => list.select(current.id, true));
  return () => {
    top.destroy();
    stageSprite.destroy();
    listSprites.forEach((a) => a.destroy());
  };
};

function block(title: string, ...children: Node[]): HTMLElement {
  return h("section", { class: "dex-block" }, h("h3", { class: "dex-block__title" }, title), ...children);
}

function attackCard(m: Mob, id: string): HTMLElement {
  const a = mobAttack(m, id);
  const shape = a.shape === "line" ? `Linha · ${a.minRange ? `${a.minRange} a ` : ""}${a.range} px` : `Corpo a corpo · ${a.range} px`;
  return h(
    "article",
    { class: "move-card" },
    h("h4", { class: "move-card__name" }, a.name),
    h(
      "p",
      { class: "move-card__pills" },
      h("span", { class: "pill" }, shape),
      h("span", { class: "pill" }, `Aviso ${num(a.windupMs / 1000)} s`),
      h("span", { class: "pill pill--recharge" }, `Recarga ${num(a.cooldown)} s`),
      h("span", { class: "pill" }, `Dano ${a.damageBase}`),
    ),
    h("p", { class: "move-card__desc" }, a.description),
    a.shape === "line" ? h("p", { class: "move-card__extra" }, "Golpe em linha no chão: o salto esquiva.") : null,
  );
}

function matchTable(m: Mob): HTMLElement {
  const bite = mobAttack(m, "mordida");
  const charge = mobAttack(m, "investida");
  const head = ["Gato", "Patada", "Patadas para derrubar", bite.name, charge.name, "Percebe a"];
  return h(
    "div",
    { class: "dex-table-wrap" },
    h(
      "table",
      { class: "dex-table" },
      h("thead", {}, h("tr", {}, ...head.map((t) => h("th", { scope: "col" }, t)))),
      h(
        "tbody",
        {},
        ...CHARACTERS.map((c) =>
          h(
            "tr",
            {},
            h("th", { scope: "row", style: `color: var(--class-${c.class})` }, c.name),
            h("td", {}, String(patadaOnMob(c, m))),
            h("td", {}, String(patadasToDefeat(c, m))),
            h("td", {}, String(mobHitOnCat(bite.damageBase, c))),
            h("td", {}, String(mobHitOnCat(charge.damageBase, c))),
            h("td", {}, `${catDerived(c).detection} px${c.class === "stealth" ? " (0 camuflada)" : ""}`),
          ),
        ),
      ),
    ),
  );
}
