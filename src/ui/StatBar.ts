import { h } from "./dom";

/** Barra de atributo segmentada (escala 1–100, 10 segmentos). */
export function StatBar(label: string, value: number, color = "var(--color-gold)"): HTMLElement {
  const filled = Math.round(value / 10);
  const segs = h("span", { class: "stat__bar", "aria-hidden": "true" });
  for (let i = 0; i < 10; i++) segs.append(h("i", { class: i < filled ? "on" : "" }));
  const el = h(
    "div",
    { class: "stat", role: "meter", "aria-label": label, "aria-valuemin": 1, "aria-valuemax": 100, "aria-valuenow": value },
    h("span", { class: "stat__label" }, label),
    segs,
    h("span", { class: "stat__value" }, String(value)),
  );
  el.style.setProperty("--stat-c", color);
  return el;
}
