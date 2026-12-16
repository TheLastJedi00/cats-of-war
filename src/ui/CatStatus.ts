import { getCharacter } from "../data/characters";
import { ENERGY_SOURCES, type FighterId } from "../data/moves";
import { EMBALO_MAX } from "../combat/formulas";
import { FURY_MAX } from "../combat/CatFighter";
import { h } from "./dom";

/** Medidor horizontal: preenchimento + (opcional) escudo por cima. */
export function Meter(label: string, kind: string) {
  const fill = h("i", { class: "meter__fill" });
  const extra = h("i", { class: "meter__extra" });
  const value = h("span", { class: "meter__value" });
  const el = h("div", { class: `meter meter--${kind}` }, h("span", { class: "meter__label" }, label), h("div", { class: "meter__bar" }, fill, extra), value);
  return {
    el,
    set(p: number, text: string, extraP = 0) {
      fill.style.width = `${Math.max(0, Math.min(1, p)) * 100}%`;
      extra.style.left = `${Math.max(0, Math.min(1, p)) * 100}%`;
      extra.style.width = `${Math.max(0, Math.min(1 - p, extraP)) * 100}%`;
      if (value.textContent !== text) value.textContent = text;
    },
  };
}

/** O que o painel do gato mostra (TrainingScene.status()). */
export interface CatStatusView {
  hp: number;
  maxHp: number;
  shield: number;
  energy: number;
  embalo: number;
  camo: boolean;
  invisible: boolean;
  muralha: boolean;
  hyper: boolean;
  /** Cabral (spec 027): acúmulos de Fúria e Surto Laranja. */
  fury?: number;
  surto?: boolean;
  /** Coraline (spec 027): filhotes em campo e itens no chão. */
  kittens?: number;
  items?: number;
}

/** HP, Energia, de onde vem a Energia e a passiva do gato (Embalo, Camuflagem, Fúria ou filhotes). Treino e partida. */
export function CatStatus(characterId: string) {
  const char = getCharacter(characterId);
  const id = char.id as FighterId;
  const hp = Meter("HP", "hp");
  const energy = Meter("Energia", "energy");
  const pips = h("span", { class: "training__pips" }, ...Array.from({ length: EMBALO_MAX }, () => h("i")));
  const camo = h("span", { class: "training__camo" });
  const fury = h("span", { class: "training__pips training__pips--fury" }, ...Array.from({ length: FURY_MAX }, () => h("i")));
  const kittens = h("span", { class: "training__camo training__camo--support" });
  const passive =
    id === "neskau"
      ? h("div", { class: "training__passive" }, h("span", { class: "meter__label" }, "Embalo"), pips)
      : id === "nezuko"
        ? h("div", { class: "training__passive" }, h("span", { class: "meter__label" }, "Camuflagem"), camo)
        : id === "cabral"
          ? h("div", { class: "training__passive" }, h("span", { class: "meter__label" }, "Fúria"), fury)
          : id === "coraline"
            ? h("div", { class: "training__passive" }, h("span", { class: "meter__label" }, "Filhotes"), kittens)
            : null;
  const source = h("p", { class: "training__source" }, `Energia: ${ENERGY_SOURCES[char.class].label.toLowerCase()}`);
  return {
    els: [hp.el, energy.el, source, ...(passive ? [passive] : [])] as HTMLElement[],
    update(s: CatStatusView, panel?: HTMLElement) {
      hp.set(s.hp / s.maxHp, s.shield ? `${Math.ceil(s.hp)} +${s.shield}` : `${Math.ceil(s.hp)}/${s.maxHp}`, s.shield / s.maxHp);
      energy.set(s.energy / 100, s.energy >= 100 ? "Pronto" : `${Math.floor(s.energy)}`);
      energy.el.classList.toggle("is-full", s.energy >= 100);
      [...pips.children].forEach((p, i) => p.classList.toggle("is-on", i < s.embalo));
      pips.classList.toggle("is-hyper", s.hyper);
      const camoText = s.invisible ? "Invisível" : s.camo ? "Camuflada" : "Visível";
      if (camo.textContent !== camoText) camo.textContent = camoText;
      camo.classList.toggle("is-on", s.invisible || s.camo);
      [...fury.children].forEach((p, i) => p.classList.toggle("is-on", i < (s.fury ?? 0)));
      fury.classList.toggle("is-hyper", !!s.surto);
      const nKit = s.kittens ?? 0;
      const nItem = s.items ?? 0;
      const itemLabel = `${nItem} ${nItem === 1 ? "item" : "itens"}`;
      const kitText =
        nKit && nItem
          ? `${nKit} em campo · ${itemLabel}`
          : nKit
            ? `${nKit} em campo`
            : nItem
              ? `${itemLabel} no chão`
              : "Ronronar ativo";
      if (kittens.textContent !== kitText) kittens.textContent = kitText;
      kittens.classList.toggle("is-on", !!(nKit || nItem));
      panel?.classList.toggle("is-muralha", s.muralha);
    },
  };
}
