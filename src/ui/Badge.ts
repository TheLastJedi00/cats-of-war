import { CLASSES, type ClassId } from "../data/characters";
import { h } from "./dom";

export function Badge(cls: ClassId): HTMLElement {
  return h("span", { class: `badge badge--${cls}` }, CLASSES[cls].name);
}
