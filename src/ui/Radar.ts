const NS = "http://www.w3.org/2000/svg";

/** Pontos do polígono: um eixo por valor, o primeiro no topo, sentido horário. Escala 0 a 100. */
export function radarPoints(values: number[], r: number, cx: number, cy: number): [number, number][] {
  const n = values.length;
  return values.map((v, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const k = (Math.max(0, Math.min(100, v)) / 100) * r;
    return [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
  });
}

export interface RadarSeries {
  values: number[];
  color: string;
  label: string;
  /** Série em destaque (cheia). As outras ficam tracejadas, para comparar. */
  main?: boolean;
}

function el(tag: string, attrs: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

const pts = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** Radar de atributos em SVG (Catdex da spec 001). */
export function Radar(opts: { axes: string[]; series: RadarSeries[]; size?: number }): SVGSVGElement {
  const S = opts.size ?? 280;
  const R = S * 0.33;
  const c = S / 2;
  const n = opts.axes.length;
  const main = opts.series.find((s) => s.main) ?? opts.series[0];
  const svg = el("svg", {
    class: "radar",
    viewBox: `0 0 ${S} ${S}`,
    role: "img",
    "aria-label": `Atributos de ${main.label}: ${opts.axes.map((a, i) => `${a} ${main.values[i]}`).join(", ")}`,
  }) as SVGSVGElement;

  for (const ring of [25, 50, 75, 100]) {
    svg.append(el("polygon", { class: "radar__ring", points: pts(radarPoints(Array(n).fill(ring), R, c, c)) }));
  }
  radarPoints(Array(n).fill(100), R, c, c).forEach(([x, y], i) => {
    svg.append(el("line", { class: "radar__axis", x1: c, y1: c, x2: x, y2: y }));
    const [lx, ly] = radarPoints(Array(n).fill(100), R + 24, c, c)[i];
    const t = el("text", { class: "radar__label", x: lx, y: ly + 4, "text-anchor": Math.abs(lx - c) < 4 ? "middle" : lx > c ? "start" : "end" });
    t.textContent = opts.axes[i];
    svg.append(t);
  });

  const ordered = [...opts.series.filter((s) => s !== main), main];
  for (const s of ordered) {
    const isMain = s === main;
    const p = radarPoints(s.values, R, c, c);
    svg.append(
      el("polygon", {
        class: `radar__series${isMain ? " radar__series--main" : ""}`,
        points: pts(p),
        fill: isMain ? s.color : "none",
        stroke: s.color,
        ...(isMain ? {} : { "stroke-dasharray": "4 4" }),
      }),
    );
    if (isMain) for (const [x, y] of p) svg.append(el("rect", { class: "radar__dot", x: x - 3, y: y - 3, width: 6, height: 6, fill: s.color }));
  }
  return svg;
}
