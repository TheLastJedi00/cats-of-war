import type { RankGainResult, RankId, RankQueue } from "../match/ranks";
import { h } from "./dom";

/**
 * Ícones pixel art 12×12 das 7 patentes (spec 024), desenhados em grade 12×12
 * com SVG `crispEdges` para renderização nítida em qualquer escala.
 */
const PIXEL_ICONS: Record<RankId, string> = {
  // Caixa de papelão
  filhote_de_caixa: `
    <rect x="2" y="3" width="8" height="2" fill="#e0b585"/>
    <rect x="1" y="5" width="10" height="6" fill="#c89f72"/>
    <rect x="2" y="5" width="8" height="5" fill="#b08456"/>
    <rect x="5" y="3" width="2" height="4" fill="#6b4423"/>
    <rect x="1" y="5" width="10" height="1" fill="#6b4423"/>
  `,
  // Novelo
  gato_de_apartamento: `
    <rect x="3" y="2" width="6" height="8" fill="#9b8fd6"/>
    <rect x="2" y="3" width="8" height="6" fill="#9b8fd6"/>
    <rect x="3" y="4" width="6" height="1" fill="#f2ecff"/>
    <rect x="4" y="6" width="5" height="1" fill="#5e5199"/>
    <rect x="3" y="8" width="4" height="1" fill="#f2ecff"/>
    <rect x="8" y="9" width="3" height="1" fill="#c7bfff"/>
  `,
  // Janela com lua
  sentinela_da_janela: `
    <rect x="2" y="1" width="8" height="10" fill="#3a3458"/>
    <rect x="3" y="2" width="6" height="8" fill="#1e2a4a"/>
    <rect x="6" y="3" width="2" height="3" fill="#ffd166"/>
    <rect x="5" y="4" width="1" height="1" fill="#ffd166"/>
    <rect x="2" y="5" width="8" height="1" fill="#9a93b8"/>
    <rect x="5" y="1" width="1" height="10" fill="#9a93b8"/>
  `,
  // Coleira com plaquinha
  malhado_de_quintal: `
    <rect x="2" y="3" width="8" height="3" fill="#5fd38d"/>
    <rect x="1" y="4" width="10" height="2" fill="#3aa669"/>
    <rect x="5" y="6" width="2" height="1" fill="#ffd166"/>
    <rect x="4" y="7" width="4" height="3" fill="#ffd166"/>
    <rect x="5" y="8" width="2" height="1" fill="#fff4c2"/>
  `,
  // Relógio 03:00
  terror_das_3h: `
    <rect x="3" y="2" width="6" height="8" fill="#ff5d73"/>
    <rect x="2" y="3" width="8" height="6" fill="#ff5d73"/>
    <rect x="3" y="3" width="6" height="6" fill="#141221"/>
    <rect x="5" y="4" width="1" height="3" fill="#ffd166"/>
    <rect x="5" y="6" width="3" height="1" fill="#ffd166"/>
    <rect x="2" y="1" width="2" height="1" fill="#ffd166"/>
    <rect x="8" y="1" width="2" height="1" fill="#ffd166"/>
  `,
  // Telhado com coroa
  soberano_do_telhado: `
    <rect x="3" y="2" width="1" height="3" fill="#ffd166"/>
    <rect x="5" y="1" width="2" height="4" fill="#ffd166"/>
    <rect x="8" y="2" width="1" height="3" fill="#ffd166"/>
    <rect x="3" y="4" width="6" height="1" fill="#f5a623"/>
    <rect x="5" y="6" width="2" height="1" fill="#9a93b8"/>
    <rect x="3" y="7" width="6" height="1" fill="#9a93b8"/>
    <rect x="1" y="8" width="10" height="2" fill="#4a426e"/>
    <rect x="2" y="10" width="8" height="1" fill="#2a2542"/>
  `,
  // Faraó Felino (coroa egípcia + olho dourado)
  farao_felino: `
    <rect x="2" y="1" width="2" height="3" fill="#ffd166"/>
    <rect x="5" y="1" width="2" height="3" fill="#5fa8e8"/>
    <rect x="8" y="1" width="2" height="3" fill="#ffd166"/>
    <rect x="2" y="4" width="8" height="2" fill="#f5a623"/>
    <rect x="2" y="7" width="8" height="3" fill="#ffd166"/>
    <rect x="3" y="8" width="6" height="1" fill="#0b0a14"/>
    <rect x="5" y="7" width="2" height="3" fill="#0b0a14"/>
    <rect x="5" y="8" width="1" height="1" fill="#5fd38d"/>
  `,
};

/**
 * Ícones pixel art 12×12 dos Prêmios Surpresa e da coroa do Gato Alfa (fix da spec 024):
 * substituem os emojis, que fugiam do estilo do app e variavam por sistema.
 */
export type PixelGlyph = "shield" | "jump" | "slipper" | "feather" | "spark" | "chaos" | "crown" | "bell" | "roach" | "faint";

const PIXEL_GLYPHS: Record<PixelGlyph, string> = {
  // Escudo (Muralha da Casa)
  shield: `
    <rect x="2" y="1" width="8" height="6" fill="#4a90e2"/>
    <rect x="3" y="7" width="6" height="2" fill="#4a90e2"/>
    <rect x="4" y="9" width="4" height="1" fill="#4a90e2"/>
    <rect x="5" y="10" width="2" height="1" fill="#4a90e2"/>
    <rect x="3" y="2" width="2" height="4" fill="#9fd8ff"/>
    <rect x="5" y="2" width="2" height="7" fill="#2f6bb0"/>
  `,
  // Seta de salto (Acrobata da Sala)
  jump: `
    <rect x="5" y="1" width="2" height="1" fill="#f5a623"/>
    <rect x="4" y="2" width="4" height="1" fill="#f5a623"/>
    <rect x="3" y="3" width="6" height="1" fill="#f5a623"/>
    <rect x="5" y="4" width="2" height="4" fill="#f5a623"/>
    <rect x="2" y="9" width="8" height="1" fill="#9a93b8"/>
    <rect x="1" y="10" width="10" height="1" fill="#3a3458"/>
  `,
  // Chinelo (Mestre do Chinelo)
  slipper: `
    <rect x="3" y="1" width="6" height="10" fill="#ff5d73"/>
    <rect x="4" y="2" width="4" height="8" fill="#f2ecff"/>
    <rect x="4" y="4" width="4" height="1" fill="#c23a52"/>
    <rect x="5" y="3" width="2" height="1" fill="#c23a52"/>
  `,
  // Pena (Intocável)
  feather: `
    <rect x="7" y="1" width="2" height="1" fill="#f2ecff"/>
    <rect x="6" y="2" width="3" height="2" fill="#f2ecff"/>
    <rect x="5" y="4" width="3" height="2" fill="#f2ecff"/>
    <rect x="4" y="6" width="3" height="2" fill="#c9c3e6"/>
    <rect x="3" y="8" width="2" height="1" fill="#c9c3e6"/>
    <rect x="2" y="9" width="2" height="2" fill="#9a93b8"/>
  `,
  // Faísca de crítico (Golpe de Mestre)
  spark: `
    <rect x="5" y="0" width="2" height="12" fill="#ffd166"/>
    <rect x="0" y="5" width="12" height="2" fill="#ffd166"/>
    <rect x="4" y="4" width="4" height="4" fill="#ffd166"/>
    <rect x="5" y="5" width="2" height="2" fill="#f2ecff"/>
    <rect x="2" y="2" width="1" height="1" fill="#ffd166"/>
    <rect x="9" y="9" width="1" height="1" fill="#ffd166"/>
    <rect x="9" y="2" width="1" height="1" fill="#ffd166"/>
    <rect x="2" y="9" width="1" height="1" fill="#ffd166"/>
  `,
  // Caco de vaso quebrado (Agente do Caos)
  chaos: `
    <rect x="2" y="6" width="8" height="4" fill="#b07a4c"/>
    <rect x="3" y="10" width="6" height="1" fill="#6a4a32"/>
    <rect x="4" y="6" width="1" height="2" fill="#6a4a32"/>
    <rect x="7" y="7" width="1" height="2" fill="#6a4a32"/>
    <rect x="2" y="2" width="2" height="2" fill="#b07a4c"/>
    <rect x="8" y="1" width="2" height="2" fill="#b07a4c"/>
    <rect x="5" y="3" width="1" height="1" fill="#ff5d73"/>
    <rect x="10" y="4" width="1" height="1" fill="#ff5d73"/>
  `,
  // Guizo Dourado
  bell: `
    <rect x="5" y="0" width="2" height="2" fill="#b8860b"/>
    <rect x="4" y="2" width="4" height="1" fill="#ffd166"/>
    <rect x="3" y="3" width="6" height="2" fill="#ffd166"/>
    <rect x="2" y="5" width="8" height="3" fill="#ffd166"/>
    <rect x="1" y="8" width="10" height="1" fill="#b8860b"/>
    <rect x="4" y="3" width="1" height="3" fill="#fff4c2"/>
    <rect x="5" y="9" width="2" height="2" fill="#b8860b"/>
  `,
  // Barata (baratas derrotadas no perfil, spec 025)
  roach: `
    <rect x="3" y="3" width="6" height="7" fill="#6a4a32"/>
    <rect x="4" y="2" width="4" height="1" fill="#6a4a32"/>
    <rect x="4" y="4" width="4" height="5" fill="#8a5a36"/>
    <rect x="5" y="4" width="1" height="5" fill="#3d2a1c"/>
    <rect x="2" y="0" width="1" height="2" fill="#9a93b8"/>
    <rect x="9" y="0" width="1" height="2" fill="#9a93b8"/>
    <rect x="1" y="5" width="2" height="1" fill="#3d2a1c"/>
    <rect x="9" y="5" width="2" height="1" fill="#3d2a1c"/>
    <rect x="1" y="8" width="2" height="1" fill="#3d2a1c"/>
    <rect x="9" y="8" width="2" height="1" fill="#3d2a1c"/>
  `,
  // "Zzz" (desmaios no perfil, spec 025)
  faint: `
    <rect x="5" y="1" width="5" height="1" fill="#9fd8ff"/>
    <rect x="8" y="2" width="1" height="1" fill="#9fd8ff"/>
    <rect x="7" y="3" width="1" height="1" fill="#9fd8ff"/>
    <rect x="5" y="4" width="5" height="1" fill="#9fd8ff"/>
    <rect x="1" y="6" width="4" height="1" fill="#c7bfff"/>
    <rect x="3" y="7" width="1" height="1" fill="#c7bfff"/>
    <rect x="2" y="8" width="1" height="1" fill="#c7bfff"/>
    <rect x="1" y="9" width="4" height="1" fill="#c7bfff"/>
  `,
  // Coroa (Gato Alfa)
  crown: `
    <rect x="1" y="3" width="1" height="5" fill="#ffd166"/>
    <rect x="5" y="2" width="2" height="6" fill="#ffd166"/>
    <rect x="10" y="3" width="1" height="5" fill="#ffd166"/>
    <rect x="2" y="5" width="8" height="3" fill="#ffd166"/>
    <rect x="1" y="8" width="10" height="2" fill="#b8860b"/>
    <rect x="5" y="6" width="2" height="1" fill="#ff5d73"/>
  `,
};

export function PixelIcon(id: PixelGlyph, size = 24, title?: string): HTMLElement {
  const wrap = h("span", { class: `rank-icon pixel-icon pixel-icon--${id}`, "aria-hidden": title ? undefined : "true", title });
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;
  wrap.innerHTML = `<svg viewBox="0 0 12 12" width="${size}" height="${size}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${PIXEL_GLYPHS[id]}</svg>`;
  return wrap;
}

export function RankIcon(id: RankId, size = 32): HTMLElement {
  const wrap = h("span", { class: `rank-icon rank-icon--${id}`, "aria-hidden": "true" });
  wrap.style.width = `${size}px`;
  wrap.style.height = `${size}px`;
  wrap.innerHTML = `<svg viewBox="0 0 12 12" width="${size}" height="${size}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${PIXEL_ICONS[id]}</svg>`;
  return wrap;
}

/**
 * Barra de patente da tela de resultado (spec 024): mostra fila (SOLO/MULTIPLAYER),
 * patente atual, progresso antigo (dourado escuro) + ganho (dourado claro) e
 * celebração "SUBIU DE PATENTE!" ao cruzar uma faixa.
 */
export function RankProgressBar(queue: RankQueue, res: RankGainResult): HTMLElement {
  const after = res.progressAfter;
  const oldPct = res.leveledUp ? 0 : res.progressBefore.pct;
  const gainPct = Math.max(0, after.pct - oldPct);

  const fmt = (n: number) => n.toLocaleString("pt-BR");
  const rangeText = after.next ? `${fmt(after.points)} / ${fmt(after.next.minPoints)}` : `${fmt(after.points)} (MÁX)`;

  const bar = h(
    "div",
    { class: "rank-bar__track", role: "progressbar", "aria-valuenow": String(after.pct), "aria-valuemin": "0", "aria-valuemax": "100" },
    h("div", { class: "rank-bar__old", style: `width:${oldPct}%` }),
    h("div", { class: "rank-bar__gain", style: `left:${oldPct}%;width:${gainPct}%` }),
  );

  const children: HTMLElement[] = [
    h(
      "div",
      { class: "rank-bar__head" },
      h("span", { class: "rank-bar__queue" }, queue === "solo" ? "SOLO" : "MULTIPLAYER"),
      h("span", { class: "rank-bar__gain-num" }, `+${res.gain} pts`),
    ),
    h(
      "div",
      { class: "rank-bar__row" },
      RankIcon(res.rankAfter.id, 36),
      h(
        "div",
        { class: "rank-bar__info" },
        h("strong", { class: "rank-bar__name", style: `color:${res.rankAfter.color}` }, res.rankAfter.name),
        h("span", { class: "rank-bar__range" }, rangeText),
      ),
    ),
    bar,
  ];

  if (res.leveledUp) {
    children.push(
      h(
        "div",
        { class: "rank-bar__levelup", role: "status" },
        RankIcon(res.rankAfter.id, 44),
        h(
          "div",
          {},
          h("b", {}, "SUBIU DE PATENTE!"),
          h("p", {}, `${res.rankBefore.name} → ${res.rankAfter.name}`),
        ),
      ),
    );
  }

  return h("section", { class: "rank-bar panel", "aria-label": "Progresso de patente" }, ...children);
}
