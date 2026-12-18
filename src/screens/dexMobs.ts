import { mobHitOnCat, patadaOnMob, patadasToDefeat } from "../combat/mobDamage";
import { CHARACTERS } from "../data/characters";
import { catDerived, dexMobs, dexNumber, mobCatalogText } from "../data/dex";
import { isMobUnlocked, MOB_ANIM_IDS, mobAnimLabel, mobAttack, mobReduction, MOB_RULES, type Mob, type MobAnim, type MobAttack } from "../data/mobs";
import { auth } from "../auth";
import { rankById } from "../match/ranks";
import type { Screen } from "../router";
import { playerStats } from "../stats";
import { openPlayerProfile } from "../ui/PlayerProfileModal";
import { RankIcon } from "../ui/RankBadge";
import { DexList } from "../ui/DexList";
import { h } from "../ui/dom";
import { MobSprite } from "../ui/MobSprite";
import { DexTop } from "./dex";

const THREAT_COLOR = "var(--color-danger)";
const num = (n: number) => n.toLocaleString("pt-BR");
const ENTRY_NAMES: Record<string, string> = { porta: "Porta", janela: "Janela", cozinha: "Cozinha" };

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
  /** Perfil aberto pelo "Ver trilha de patentes": fecha junto com a tela. */
  let profile: { close(): void } | null = null;
  // Spec 030: mob ainda bloqueado (patente em nenhuma das filas) fica oculto.
  const stats = playerStats.current();
  const open = (m: Mob) => isMobUnlocked(m, stats);
  top.el.append(h("span", { class: "dex-home__count dex__count" }, mobCatalogText(mobs, mobs.filter(open).length)));

  const listSprites = mobs.map((m) => MobSprite(m.id, "idle", 2));
  const list = DexList(
    "Mobs hostis da Dex",
    mobs.map((m, i) => ({
      id: m.id,
      number: dexNumber(m.number, "mob"),
      name: open(m) ? m.name : "???",
      sub: open(m) ? `Ameaça ${m.threat.toLowerCase()}` : "Bloqueado",
      color: THREAT_COLOR,
      sprite: listSprites[i].el,
      locked: !open(m),
    })),
    current.id,
    (id) => show(id),
  );

  const stageSprite = MobSprite(current.id, anim, 7);
  const stageNo = h("span", { class: "dex-stage__no" });
  const stage = h("div", { class: "dex-stage dex-stage--mob" }, stageNo, h("span", { class: "dex-stage__shadow" }), stageSprite.el);
  const animButtons = MOB_ANIM_IDS.map((a) => {
    const b = h("button", { class: "chip", type: "button", "aria-pressed": "false" }, mobAnimLabel(current, a));
    b.addEventListener("click", () => play(a));
    return b;
  });
  const anims = h("div", { class: "dex-anims", role: "group", "aria-label": "Animação" }, ...animButtons);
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
    stageSprite.setMob(m.id);
    const unlocked = open(m);
    stage.classList.toggle("is-locked", !unlocked);
    anims.hidden = !unlocked;
    numbers.hidden = !unlocked;
    if (!unlocked) {
      anim = "idle";
      stageSprite.play("idle");
      sheet.replaceChildren(...lockedSheet(m, (p) => (profile = p)));
      return;
    }
    stageSprite.play(anim);
    animButtons.forEach((b, i) => (b.textContent = mobAnimLabel(m, MOB_ANIM_IDS[i])));
    const s = m.stats;
    numbers.replaceChildren(
      ...(
        [
          ["HP", String(s.hp)],
          ["Carapaça", `${s.carapaca} (${Math.round(mobReduction(m) * 100)}% de redução)`],
          [m.flying ? "Voo" : "Velocidade", `${s.speed} px/s`],
          ["Perseguindo", `${s.chaseSpeed} px/s`],
          ["Desiste a", `${m.leash.range} px por ${num(m.leash.ms / 1000)} s`],
          ["Reaparece", `${num(m.respawnMs / 1000)} s`],
          ["Pontos", `${m.points} por abate`],
          ...(m.flying ? [["Altura", "Móvel alto (nível 2)"] as const] : []),
          ["Luz da TV", m.lightReaction === "attract" ? "Atraída" : "Foge"],
          ["Entradas", m.allowedEntries.map((e) => ENTRY_NAMES[e] ?? e).join(", ")],
          ["Libera em", rankById(m.unlockRank).name],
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
      block(
        "Contra cada gato",
        matchTable(m),
        h("p", { class: "dex-sheet__total" }, MOB_RULES.damage),
        ...(m.attacks.some((a) => a.shape === "dust") ? [h("p", { class: "dex-sheet__total" }, "* Com a Muralha de Pelos ativa, o Chico ignora o Pó das Asas.")] : []),
      ),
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
      h("div", { class: "dex-detail__visual" }, stage, anims, numbers),
      sheet,
    ),
  );
  main.style.setProperty("--class-c", "#d98a4e");

  anims.append(flip);
  root.append(main);
  play(anim);
  render();
  queueMicrotask(() => list.select(current.id, true));
  return () => {
    profile?.close();
    top.destroy();
    stageSprite.destroy();
    listSprites.forEach((a) => a.destroy());
  };
};

/** Ficha de um mob bloqueado: patente que libera e como chegar lá (spec 030). */
function lockedSheet(m: Mob, onOpen: (p: { close(): void }) => void): Node[] {
  const r = rankById(m.unlockRank);
  const user = auth?.user();
  const trail = user
    ? h("button", { class: "btn btn--ghost", type: "button", onclick: () => onOpen(openPlayerProfile({ uid: user.id, username: user.username }, playerStats)) }, h("span", { class: "btn__label" }, "Ver trilha de patentes"))
    : null;
  return [
    h("header", { class: "dex-sheet__head" }, h("h2", { class: "dex-sheet__name" }, "???"), h("span", { class: "badge" }, "Oculto")),
    h(
      "div",
      { class: "dex-lock" },
      h(
        "div",
        { class: "dex-lock__rank" },
        RankIcon(r.id, 32),
        h("div", {}, h("b", { style: `color:${r.color}` }, r.name), h("span", {}, `Patente ${r.tier} · ${num(r.minPoints)} pts`)),
      ),
      h(
        "p",
        { class: "dex-lock__text" },
        "Este mob ainda está oculto. Alcance a patente ",
        h("b", {}, r.name),
        ` (${num(r.minPoints)} pts no Solo ou no Multiplayer) para desbloquear na Dex, no Treino e nas noites.`,
      ),
      trail,
    ),
  ];
}

function block(title: string, ...children: Node[]): HTMLElement {
  return h("section", { class: "dex-block" }, h("h3", { class: "dex-block__title" }, title), ...children);
}

function shapeOf(a: MobAttack): string {
  switch (a.shape) {
    case "line":
      return `Linha · ${a.minRange ? `${a.minRange} a ` : ""}${a.range} px`;
    case "dive":
      return `Mergulho · ${a.minRange ? `${a.minRange} a ` : ""}${a.range} px`;
    case "dust":
      return `Nuvem · raio ${a.range} px`;
    default:
      return `Corpo a corpo · ${a.range} px`;
  }
}

function attackCard(m: Mob, id: string): HTMLElement {
  const a = mobAttack(m, id);
  const shape = shapeOf(a);
  return h(
    "article",
    { class: "move-card" },
    h("h4", { class: "move-card__name" }, a.name),
    h(
      "p",
      { class: "move-card__pills" },
      h("span", { class: "pill" }, shape),
      a.windupMs ? h("span", { class: "pill" }, `Aviso ${num(a.windupMs / 1000)} s`) : null,
      h("span", { class: "pill pill--recharge" }, `Recarga ${num(a.cooldown)} s`),
      a.damageBase ? h("span", { class: "pill" }, `Dano ${a.damageBase}`) : h("span", { class: "pill" }, `Tontura ${num(a.stunS ?? 1)} s`),
    ),
    h("p", { class: "move-card__desc" }, a.description),
    a.shape === "line" ? h("p", { class: "move-card__extra" }, "Golpe em linha no chão: o salto esquiva.") : null,
    a.shape === "dive" ? h("p", { class: "move-card__extra" }, "Acerte um golpe no aviso ou no mergulho para anular; o salto esquiva.") : null,
    a.shape === "dust" ? h("p", { class: "move-card__extra" }, `Depois da tontura, ${num(a.immuneS ?? 2)} s de imunidade. No ar, o pó não pega.`) : null,
  );
}

/** Tabela "Contra cada gato" com uma coluna por ataque do mob (spec 030). */
function matchTable(m: Mob): HTMLElement {
  const head = ["Gato", "Patada", "Patadas para derrubar", ...m.attacks.map((a) => a.name), "Percebe a"];
  const cell = (a: MobAttack, c: (typeof CHARACTERS)[number]) =>
    a.damageBase ? String(mobHitOnCat(a.damageBase, c)) : `Tonto ${num(a.stunS ?? 1)} s${c.id === "chico" ? "*" : ""}`;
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
            ...m.attacks.map((a) => h("td", {}, cell(a, c))),
            h("td", {}, `${catDerived(c).detection} px${c.class === "stealth" ? " (0 camuflada)" : ""}`),
          ),
        ),
      ),
    ),
  );
}
