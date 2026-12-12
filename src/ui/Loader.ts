import { h } from "./dom";

// Pegada de gato 7x6 em pixels.
const PAW = ["..#.#..", "#.....#", "..###..", ".#####.", ".#####.", "..###.."];

function pawSvg(): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 7 6");
  svg.setAttribute("shape-rendering", "crispEdges");
  svg.classList.add("loader__paw");
  PAW.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== "#") return;
      const r = document.createElementNS(ns, "rect");
      r.setAttribute("x", String(x));
      r.setAttribute("y", String(y));
      r.setAttribute("width", "1");
      r.setAttribute("height", "1");
      svg.append(r);
    }),
  );
  return svg;
}

/** Três pegadas acendendo em sequência, como passos. */
export function Loader(label = "Carregando"): HTMLElement {
  return h("div", { class: "loader", role: "img", "aria-label": label }, pawSvg(), pawSvg(), pawSvg());
}
