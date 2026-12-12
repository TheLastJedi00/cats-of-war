import { h } from "./dom";

export type AlertKind = "info" | "success" | "error";

export function Alert(kind: AlertKind, text: string | Node): HTMLElement {
  return h("div", { class: `alert alert--${kind}`, role: kind === "error" ? "alert" : "status" }, text);
}
