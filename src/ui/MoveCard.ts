import { damageLabel, rechargeLabel, shapeLabel, slotKey, slotLabel } from "../data/dex";
import type { FighterId, Move } from "../data/moves";
import { BASIC } from "../data/moves";
import { h } from "./dom";

/** Golpe na ficha da Dex: slot e tecla, nome, formato, carregamento, dano e descrição. */
export function MoveCard(m: Move, cat: FighterId): HTMLElement {
  const dmg = damageLabel(m);
  const boosted = m.slot === "padrao" ? BASIC.boosted[cat] : null;
  return h(
    "article",
    { class: `move-card move-card--${m.slot}` },
    h(
      "header",
      { class: "move-card__head" },
      h("span", { class: "move-card__slot" }, slotLabel(m.slot)),
      h("kbd", { class: "move-card__key", title: "Tecla no teclado" }, slotKey(m.slot)),
    ),
    h("h4", { class: "move-card__name" }, m.name),
    h(
      "p",
      { class: "move-card__pills" },
      h("span", { class: "pill" }, shapeLabel(m)),
      h("span", { class: "pill pill--recharge" }, rechargeLabel(m)),
      dmg ? h("span", { class: "pill" }, `Dano ${dmg}`) : null,
    ),
    h("p", { class: "move-card__desc" }, m.description),
    boosted ? h("p", { class: "move-card__extra" }, boosted) : null,
  );
}
