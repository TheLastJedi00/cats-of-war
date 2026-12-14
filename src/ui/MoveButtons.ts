import { moveIn, MOVES_DATA, type FighterId, type Slot } from "../data/moves";
import { h } from "./dom";

export interface MoveView {
  ready: boolean;
  left: number;
  total: number;
  charges?: number;
  maxCharges?: number;
  energy?: number;
  hold?: number;
  queued?: boolean;
}

/** Quem responde aos botões: a cena de treino. */
export interface MoveButtonsSource {
  slotView(slot: Slot): MoveView;
  jumpView(): MoveView;
  press(slot: Slot): void;
  release(slot: Slot): void;
  jump(): void;
  /** Botões seguros pelo mouse ou dedo. */
  readonly pointerHeld: Set<Slot>;
}

type ButtonId = Slot | "salto";
const ORDER: ButtonId[] = ["padrao", "golpe1", "golpe2", "especial", "salto"];

interface Parts {
  el: HTMLButtonElement;
  time: HTMLElement;
  pips: HTMLElement | null;
}

/**
 * Grupo de botões no canto inferior direito, como no Unite: a Patada grande e os
 * outros em volta, com a recarga girando. Mouse e toque; o teclado usa J K L I e Espaço.
 */
export function MoveButtons(cat: FighterId, source: MoveButtonsSource): { el: HTMLElement; update(): void } {
  const keys = MOVES_DATA.rules.keys;
  const parts = new Map<ButtonId, Parts>();

  for (const id of ORDER) {
    const move = id === "salto" ? null : moveIn(cat, id);
    const name = move?.name ?? MOVES_DATA.jump.name;
    const key = id === "salto" ? keys.salto : keys[id];
    const time = h("span", { class: "mv__time", "aria-hidden": "true" });
    const charges = move?.recharge.charges;
    const pips = charges ? h("span", { class: "mv__pips", "aria-hidden": "true" }, ...Array.from({ length: charges }, () => h("i"))) : null;
    const el = h(
      "button",
      {
        class: `mv mv--${id}`,
        type: "button",
        tabindex: "-1",
        // Golpes já tocam o próprio som: sem o som de menu (spec 019).
        "data-sfx": "off",
        "aria-label": `${name} (${key})`,
        title: `${name} · tecla ${key}`,
      },
      h("span", { class: "mv__name" }, name),
      h("kbd", { class: "mv__key" }, key === "Espaço" ? "Esp" : key),
      time,
      ...(pips ? [pips] : []),
    ) as HTMLButtonElement;

    // pointerdown: dispara na hora e não rouba o foco (as teclas continuam no jogo).
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      if (id === "salto") return source.jump();
      source.pointerHeld.add(id);
      source.press(id);
    });
    const up = () => {
      if (id === "salto" || !source.pointerHeld.has(id)) return;
      source.pointerHeld.delete(id);
      source.release(id);
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    parts.set(id, { el, time, pips });
  }

  const el = h("div", { class: "moves", role: "group", "aria-label": "Golpes" }, ...ORDER.map((id) => parts.get(id)!.el));

  function update(): void {
    for (const id of ORDER) {
      const p = parts.get(id)!;
      const v = id === "salto" ? source.jumpView() : source.slotView(id);
      const cooling = v.left > 0 && v.total > 0;
      const progress = v.energy !== undefined ? v.energy / 100 : cooling ? 1 - v.left / v.total : 1;
      p.el.style.setProperty("--p", progress.toFixed(3));
      if (v.hold !== undefined) p.el.style.setProperty("--hold", v.hold.toFixed(3));
      else p.el.style.removeProperty("--hold");
      p.el.classList.toggle("is-ready", v.ready);
      p.el.classList.toggle("is-cooling", !v.ready && v.energy === undefined);
      p.el.classList.toggle("is-holding", v.hold !== undefined);
      p.el.classList.toggle("is-queued", !!v.queued);
      p.el.classList.toggle("is-energy", v.energy !== undefined);
      const text =
        v.energy !== undefined ? (v.ready ? "" : `${Math.floor(v.energy)}%`) : !v.ready && v.left > 0.05 && id !== "padrao" ? v.left.toFixed(v.left < 1 ? 1 : 0) : "";
      if (p.time.textContent !== text) p.time.textContent = text;
      if (p.pips && v.maxCharges)
        [...p.pips.children].forEach((pip, i) => pip.classList.toggle("is-full", i < (v.charges ?? 0)));
    }
  }

  return { el, update };
}
