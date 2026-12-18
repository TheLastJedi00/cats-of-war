/**
 * Luzes da sala no visual HD-2D (spec 028), derivadas de house.json: cada luz nasce de uma
 * área que já tem regra (raio de sol, cone da TV, janela, cozinha, corredor). Puro: a cena
 * só copia esta lista para o LightsManager do Phaser.
 */
import { HOUSE, ROOM_H, TILE } from "../../data/house";
import { sunPoly, TV } from "../houseEvents";

export interface LightSpec {
  id: string;
  x: number;
  y: number;
  radius: number;
  /** 0xRRGGBB */
  color: number;
  intensity: number;
  /** Altura da luz em frações do raio (mais alta = luz mais espalhada e uniforme). */
  zNormal: number;
  /** Luz em cone (Phaser `setCone`): direção e larguras em radianos. */
  cone?: { rotation: number; inner: number; outer: number };
}

export interface Spot {
  x: number;
  y: number;
  /** O gato deste jogador (foco maior). */
  own: boolean;
  /** Tom do aliado (cor da classe). */
  color?: number;
}

export interface Flash {
  x: number;
  y: number;
  color: number;
  /** Idade em s. */
  age: number;
}

export interface RoomLightsInput {
  night: boolean;
  tvOn: boolean;
  /** Tempo dos eventos da sala (balanço do sol). */
  sunT: number;
  /** Tempo para a cintilação da TV (padrão: sunT). */
  t?: number;
  spots?: Spot[];
  flashes?: Flash[];
}

export { MAX_LIGHTS } from "./quality";
import { MAX_LIGHTS } from "./quality";
/** Flash de golpe que acerta, em s. */
export const FLASH_S = 0.12;
/** Dia mais baixo (fix 029): com o sol e a janela por cima, o piso branco não estoura. */
export const AMBIENT = { day: 0xd8d2de, night: 0x5c64a2 } as const;
/** Piso de luz dos personagens à noite. */
export const ACTOR_FLOOR = 0.55;

const opening = (id: string) => HOUSE.openings.find((o) => o.id === id)!;
const JANELA = opening("janela");
const COZINHA = opening("cozinha");
const CORREDOR = opening("corredor");
const RIGHT = (HOUSE.floor.x + HOUSE.floor.w) * TILE;

/** Mistura a cor da classe com branco para o foco do aliado. */
export const spotTint = (c: number) => {
  const ch = (s: number) => Math.round(((c >> s) & 255) * 0.5 + 120);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Quantas luzes desenham a faixa da TV. */
export const TV_LIGHTS = 3;
/** Recuo das luzes da TV atrás da tela, em tiles: o leque já tem largura ao passar por ela. */
const TV_BACK = 2;

/**
 * Luz da TV (fix 029.2): leques lado a lado ao longo da tela, tirados do mesmo polígono da regra
 * de jogo (`TV.cone`: 2 pontos da tela e depois 2 do lado do sofá). Uma luz só, no meio do rack,
 * virava uma lanterna e deixava os cantos da faixa no escuro.
 */
function tvLights(intensity: number, color: number, flick: number): LightSpec[] {
  const [s0, s1, f1, f0] = TV.cone;
  const lerp = (a: readonly number[], b: readonly number[], u: number) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  return Array.from({ length: TV_LIGHTS }, (_, i) => {
    const u = (i + 0.5) / TV_LIGHTS;
    const [sx, sy] = lerp(s0, s1, u);
    const [fx, fy] = lerp(f0, f1, u);
    const len = Math.hypot(fx - sx, fy - sy);
    const ux = (fx - sx) / len;
    const uy = (fy - sy) / len;
    return {
      id: `tv:${i}`,
      x: (sx - ux * TV_BACK) * TILE,
      y: (sy - uy * TV_BACK) * TILE,
      radius: (len + TV_BACK) * 1.6 * TILE,
      color,
      intensity: intensity * flick,
      zNormal: 0.6,
      cone: { rotation: Math.atan2(uy, ux), inner: 0.6, outer: 1.6 },
    };
  });
}

/** Luzes ao longo da faixa de sol/luar (o Phaser não tem luz em polígono). */
function beam(prefix: string, t: number, color: number, intensity: number): LightSpec[] {
  const p = sunPoly(t);
  const ax = (p[0].x + p[1].x) / 2;
  const ay = (p[0].y + p[1].y) / 2;
  const bx = (p[2].x + p[3].x) / 2;
  const by = (p[2].y + p[3].y) / 2;
  const width = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
  return [0.22, 0.68].map((u, i) => ({
    id: `${prefix}:${i}`,
    x: ax + (bx - ax) * u,
    y: ay + (by - ay) * u,
    radius: width * 1.1,
    color,
    intensity: intensity * (1 - u * 0.4),
    zNormal: 0.6,
  }));
}

export function roomLights(o: RoomLightsInput): LightSpec[] {
  const night = o.night;
  const t = o.t ?? o.sunT;
  const winY = ((JANELA.from + JANELA.to) / 2) * TILE;
  const fixed: LightSpec[] = [
    { id: "preenchimento", x: RIGHT, y: winY, radius: night ? 1100 : 1700, color: night ? 0x5a6ec8 : 0xffeccd, intensity: night ? 0.16 : 0.06, zNormal: 0.8 },
    // Sol de dia (acompanha o balanço); luar parado à noite (o polígono no meio do balanço).
    ...(night ? beam("luar", 0, 0x7896ff, 0.55) : beam("sol", o.sunT, 0xffcd82, 0.15)),
    { id: "janela", x: RIGHT - 10, y: winY, radius: night ? 180 : 260, color: night ? 0x8aa4ff : 0xfff4e0, intensity: night ? 0.45 : 0.03, zNormal: 0.35 },
  ];
  if (o.tvOn) {
    const flick = 0.85 + 0.1 * Math.sin(t * 23) + 0.05 * Math.sin(t * 7.3);
    fixed.push(...tvLights(night ? 0.65 : 0.04, night ? 0x6eaaf0 : 0x8cc8ff, flick));
  }
  // Cozinha e corredor: a mesma luz nos dois vãos.
  const doorway = { radius: night ? 120 : 140, color: night ? 0xb4dcff : 0xffdcaa, intensity: night ? 0.45 : 0.08, zNormal: 0.3 };
  fixed.push({ id: "cozinha", x: TILE * 1.2, y: ((COZINHA.from + COZINHA.to) / 2) * TILE, ...doorway });
  fixed.push({ id: "corredor", x: ((CORREDOR.from + CORREDOR.to) / 2) * TILE, y: ROOM_H - TILE * 1.2, ...doorway });

  const spots: LightSpec[] = night
    ? (o.spots ?? []).map((s, i) =>
        s.own
          ? // Largo e de queda suave (fix 029): uma área de leitura, não um buraco de luz.
            { id: `holofote:${i}`, x: s.x, y: s.y - 12, radius: 200, color: 0xffe8c8, intensity: 0.72, zNormal: 0.6 }
          : { id: `holofote:${i}`, x: s.x, y: s.y - 12, radius: 120, color: spotTint(s.color ?? 0xffffff), intensity: 0.45, zNormal: 0.6 },
      )
    : [];

  const flashes: LightSpec[] = (o.flashes ?? [])
    .filter((f) => f.age >= 0 && f.age < FLASH_S)
    .sort((a, b) => a.age - b.age)
    .map((f, i) => ({ id: `flash:${i}`, x: f.x, y: f.y, radius: night ? 64 : 48, color: f.color, intensity: 1 - f.age / FLASH_S, zNormal: 0.3 }));

  return [...fixed, ...spots, ...flashes].slice(0, MAX_LIGHTS);
}

const rgb = (c: number): [number, number, number] => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
export const luminance = ([r, g, b]: readonly number[]) => 0.3 * r + 0.59 * g + 0.11 * b;

/** Luz que chega em (x, y), na mesma conta do shader do Phaser (normal plana), em 0..1 por canal. */
export function lightAt(lights: LightSpec[], ambient: number, x: number, y: number): [number, number, number] {
  return lightAtRaw(lights, ambient, x, y).map((v) => Math.min(1, v)) as [number, number, number];
}

/** A mesma conta de `lightAt`, sem o corte em 1: mostra quanto a soma das luzes passa do teto. */
export function lightAtRaw(lights: LightSpec[], ambient: number, x: number, y: number): [number, number, number] {
  const out = rgb(ambient);
  for (const L of lights) {
    const dx = x - L.x;
    const dy = y - L.y;
    const z = L.zNormal * L.radius;
    const len = Math.hypot(dx, dy, z);
    let att = Math.max(0, Math.min(1, 1 - (len * len) / (L.radius * L.radius)));
    if (!att) continue;
    if (L.cone) {
      const d = Math.hypot(dx, dy);
      const dot = d > 0 ? (dx * Math.cos(L.cone.rotation) + dy * Math.sin(L.cone.rotation)) / d : 1;
      const outer = Math.cos(L.cone.outer / 2);
      const inner = Math.cos(L.cone.inner / 2);
      const u = Math.max(0, Math.min(1, (dot - outer) / (inner - outer)));
      att *= u * u * (3 - 2 * u);
      if (!att) continue;
    }
    const k = att * (z / len) * L.intensity;
    const c = rgb(L.color);
    for (let i = 0; i < 3; i++) out[i] += c[i] * k;
  }
  return out;
}

/** Tint de um personagem à noite: a luz do lugar, nunca abaixo do piso de 55% de luminância. */
export function actorTint(lights: LightSpec[], ambient: number, x: number, y: number, floor = ACTOR_FLOOR): number {
  let c = lightAt(lights, ambient, x, y);
  const lum = luminance(c);
  if (lum < floor) {
    const k = floor / Math.max(lum, 1e-3);
    c = c.map((v) => Math.min(1, v * k)) as [number, number, number];
    // Canal estourado: completa com cinza até o piso.
    const rest = floor - luminance(c);
    if (rest > 0) c = c.map((v) => Math.min(1, v + rest)) as [number, number, number];
  }
  // Para cima: o piso não pode se perder no arredondamento de 8 bits.
  const ch = (v: number) => Math.min(255, Math.ceil(v * 255 - 1e-9));
  return (ch(c[0]) << 16) | (ch(c[1]) << 8) | ch(c[2]);
}
