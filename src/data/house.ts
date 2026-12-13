import raw from "./house.json";
import { MOVES_DATA } from "./moves";

/** Retângulo em tiles: x, y, largura, altura. */
export type TileRect = [number, number, number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}

export type Level = 0 | 1 | 2;
export type ItemKind = "copo" | "controle" | "chinelo";
export type TipKind = "cadeira" | "jarro" | "tv";

export interface Platform {
  rect: TileRect;
  level: Level;
}

export interface Furniture {
  id: string;
  name: string;
  /** "cadeira" nas 4 cadeiras (mesmo desenho e regras). */
  kind?: string;
  rect: TileRect;
  /** Tampos: onde dá para ficar em cima, e em que altura. */
  top: Platform[];
  /** Faixas mais altas que qualquer salto (TV e fios no fundo do rack). */
  blocks?: TileRect[];
  /** Dentro: Escondido. */
  inside?: TileRect[];
  /** Embaixo, numa fresta: Escondido; `blocks` = gatos que não cabem. */
  under?: { rect: TileRect; blocks?: string[] }[];
  /** Embaixo, aberto: Sombra. */
  shade?: TileRect[];
  /** Sólidos no chão (pernas da mesa, encosto do sofá). */
  solid: TileRect[];
  /** Cadeiras: lado das pernas, em tiles (4 sólidos nos cantos). */
  legs?: number;
  tv?: TileRect;
  circle?: [number, number, number];
  pot?: [number, number, number];
  tip?: { kind: TipKind; fallen?: TileRect; shards?: number | [number, number, number]; dirt?: number; lie?: number };
  mechanic: Record<string, unknown> & { id: string; name?: string; description?: string };
}

export interface ItemDef {
  id: string;
  kind: ItemKind;
  at: [number, number];
  level: Level;
  /** Móvel em que está (null no chão). */
  on: string | null;
}

interface HouseData {
  name: string;
  tile: number;
  size: { w: number; h: number };
  floor: { x: number; y: number; w: number; h: number };
  rules: Record<string, string>;
  levels: { id: Level; name: string; z: number }[];
  openings: {
    id: string;
    name: string;
    wall: "top" | "left" | "right" | "bottom";
    from: number;
    to: number;
    cats: boolean;
    roachEntry: [number, number] | null;
    roachHome: [number, number] | null;
  }[];
  trainingPosts: [number, number][];
  catSpawn: [number, number][];
  physicalMoves: { tipReach: number; ids: string[]; notPhysical: string[]; areas: Record<string, string> };
  itemKinds: {
    copo: { name: string; touch: number; puddleRadius: number; dripS: number; grip: number; wetSpeed: number; wetS: number; roachSpeed: number; description: string };
    controle: { name: string; touch: number; toggleCooldown: number; description: string };
    chinelo: { name: string; touch: number; kick: number; description: string };
  };
  items: ItemDef[];
  hazards: {
    cacos: { name: string; damagePerS: number; description: string };
    terra: { name: string; pawS: number; description: string };
    agua: { name: string; pawS: number; dryS: number; description: string };
    faisca: { name: string; radius: number; damage: number; stunMs: number; everyS: number; description: string };
  };
  mess: { weights: Record<ItemKind | TipKind, number>; labels: [number, string][]; note: string };
  furniture: Furniture[];
  events: (Record<string, unknown> & { id: string; name: string; description: string })[];
}

export const HOUSE = raw as unknown as HouseData;
// Móveis sem tampo ou sem sólidos (a planta) ficam com listas vazias.
for (const f of HOUSE.furniture) {
  f.top ??= [];
  f.solid ??= [];
}
export const TILE = HOUSE.tile;
export const ROOM_W = HOUSE.size.w * TILE;
export const ROOM_H = HOUSE.size.h * TILE;
export const LEVEL_Z = HOUSE.levels.map((l) => l.z);
export const LEVEL_NAMES = HOUSE.levels.map((l) => l.name);
export const ITEMS = HOUSE.items;
export const ITEM_KINDS = HOUSE.itemKinds;
export const HAZARDS = HOUSE.hazards;

/** Onde o pé de um gato ou barata pode ficar: o chão, com folga das paredes. */
export const FLOOR_BOUNDS = {
  x0: HOUSE.floor.x * TILE + 7,
  y0: HOUSE.floor.y * TILE + 3,
  x1: (HOUSE.floor.x + HOUSE.floor.w) * TILE - 7,
  y1: (HOUSE.floor.y + HOUSE.floor.h) * TILE - 2,
};

export const pxRect = (r: TileRect | readonly number[]): Rect => ({ x: r[0] * TILE, y: r[1] * TILE, w: r[2] * TILE, h: r[3] * TILE });
export const tilePoint = (p: readonly number[]): Point => ({ x: p[0] * TILE, y: p[1] * TILE });
export const inRect = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
/** Distância de um ponto até um retângulo (0 dentro). */
export const distRect = (r: Rect, x: number, y: number) =>
  Math.hypot(Math.max(r.x - x, 0, x - (r.x + r.w)), Math.max(r.y - y, 0, y - (r.y + r.h)));

export function furniture(id: string): Furniture {
  const f = HOUSE.furniture.find((x) => x.id === id);
  if (!f) throw new Error(`Móvel desconhecido: ${id}`);
  return f;
}

export function houseEvent<T = Record<string, number>>(id: string): T {
  const e = HOUSE.events.find((x) => x.id === id);
  if (!e) throw new Error(`Evento desconhecido: ${id}`);
  return e as unknown as T;
}

export interface RoachEntry {
  id: string;
  name: string;
  /** Onde aparece (na abertura). */
  at: Point;
  /** Onde passeia depois de entrar. */
  home: Point;
}

export const ROACH_ENTRIES: RoachEntry[] = HOUSE.openings
  .filter((o) => o.roachEntry && o.roachHome)
  .map((o) => ({ id: o.id, name: o.name, at: tilePoint(o.roachEntry!), home: tilePoint(o.roachHome!) }));

export const CAT_SPAWNS: Point[] = HOUSE.catSpawn.map(tilePoint);

/** Golpes físicos tombam itens grandes e derrubam pequenos (campo `physical` no moves.json). */
const PHYSICAL = new Set(MOVES_DATA.moves.filter((m) => m.physical).map((m) => m.id));
export const isPhysical = (moveId: string) => PHYSICAL.has(moveId);
export const TIP_REACH = HOUSE.physicalMoves.tipReach;

/** Quantas vezes cada tipo aparece numa rodada (os chinelos contam os 4 da sapateira). */
export const MESS_COUNTS: Record<ItemKind | TipKind, number> = {
  copo: ITEMS.filter((i) => i.kind === "copo").length,
  controle: ITEMS.filter((i) => i.kind === "controle").length,
  chinelo: ITEMS.filter((i) => i.kind === "chinelo").length + Number(furniture("sapateira").mechanic.stock),
  cadeira: HOUSE.furniture.filter((f) => f.tip?.kind === "cadeira").length,
  jarro: 1,
  tv: 1,
};
export const MESS_TOTAL = (Object.keys(MESS_COUNTS) as (ItemKind | TipKind)[]).reduce((s, k) => s + HOUSE.mess.weights[k] * MESS_COUNTS[k], 0);

/** Nome da faixa do medidor de bagunça (0 a 100). */
export function messLabel(pct: number): string {
  let label = HOUSE.mess.labels[0][1];
  for (const [min, name] of HOUSE.mess.labels) if (pct >= min) label = name;
  return label;
}
