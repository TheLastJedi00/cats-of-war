import { h } from "./dom";

export function Panel(opts: { title?: string; class?: string }, ...children: (Node | string | null)[]): HTMLElement {
  return h(
    "section",
    { class: `panel${opts.class ? " " + opts.class : ""}` },
    opts.title ? h("h2", { class: "panel__title" }, opts.title) : null,
    ...children,
  );
}
