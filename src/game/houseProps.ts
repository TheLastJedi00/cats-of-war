import {
  distRect,
  FLOOR_BOUNDS,
  furniture,
  HOUSE,
  inRect,
  ITEM_KINDS,
  ITEMS,
  LEVEL_Z,
  pxRect,
  TILE,
  TIP_REACH,
  type ItemKind,
  type Level,
  type Point,
  type Rect,
} from "../data/house";
import type { MessState } from "./mess";

/** Queda de um copo ou controle até o chão, s. */
export const FALL_S = 0.35;
/** Animação de um móvel tombando, s. */
export const TIP_S = 0.35;

export interface ChineladaDef {
  stock: number;
  windupMs: number;
  radius: number;
  reach: number;
  dropAt: number;
  roachDamage: number;
  catStunMs: number;
}
export const CHINELADA = furniture("sapateira").mechanic as unknown as ChineladaDef;

export interface PropItem {
  id: string;
  kind: ItemKind;
  x: number;
  y: number;
  level: Level;
  /** Móvel em que começou (null no chão). */
  on: string | null;
  /** Já caiu (copo e controle não levantam mais). */
  down: boolean;
  /** Chinelo: giro no chão. */
  rot: number;
  dir: 1 | -1;
  /** Alguém está em cima agora (só derruba ao chegar). */
  touching: boolean;
  /** Controle no chão: recarga do botão. */
  readyAt: number;
}

export type PropEvent =
  /** Copo ou controle caindo da borda do móvel até `to` (no chão). */
  | { type: "fall"; item: PropItem; from: Point & { z: number }; edge: Point; to: Point }
  /** Chinelo chutado pelo chão. */
  | { type: "kick"; item: PropItem; from: Point; to: Point }
  /** Botão do controle apertado (ao cair ou ao ser pisado). */
  | { type: "tv"; item: PropItem }
  | { type: "tip"; id: string; dir: 1 | -1 }
  /** Chinelo da sapateira começou a cair: sombra em (x, y). */
  | { type: "chinelada"; x: number; y: number; at: number }
  | { type: "chinelada_land"; x: number; y: number }
  | { type: "no_chinelo" };

const SAPATEIRA = pxRect(furniture("sapateira").rect);
const PLANTA = furniture("planta");
const TIPPABLE = HOUSE.furniture.filter((f) => f.tip).map((f) => f.id);

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const clampFloor = (p: Point): Point => ({ x: clamp(p.x, FLOOR_BOUNDS.x0, FLOOR_BOUNDS.x1), y: clamp(p.y, FLOOR_BOUNDS.y0, FLOOR_BOUNDS.y1) });

/** Área que um golpe físico precisa tocar para tombar o móvel. */
export function tipRect(id: string): Rect {
  const f = furniture(id);
  if (id === "planta") {
    const [cx, cy, r] = PLANTA.pot!;
    return { x: (cx - r) * TILE, y: (cy - r) * TILE, w: 2 * r * TILE, h: 1.4 * r * TILE };
  }
  // Cadeira: ela toda. Rack: bater nele derruba a TV que está no fundo.
  return pxRect(f.rect);
}

/** O chinelo caído acerta quem está no círculo embaixo dele. */
export const chineladaHits = (land: Point, x: number, y: number) => Math.hypot(x - land.x, (y - land.y) * 1.4) < CHINELADA.radius;

/**
 * Itens da sala numa rodada, sem Phaser: copos e controles que caem ao passar, chinelos
 * chutados, a chinelada da sapateira e os móveis que tombam com golpe físico. Tudo que
 * muda a sala vira um evento no MessState.
 */
export class HouseProps {
  items: PropItem[];
  stock = CHINELADA.stock;
  /** Chinelo da sapateira caindo. */
  falling: { x: number; y: number; at: number } | null = null;

  constructor(readonly mess: MessState) {
    this.items = ITEMS.map((d) => ({
      id: d.id,
      kind: d.kind,
      x: d.at[0] * TILE,
      y: d.at[1] * TILE,
      level: d.level,
      on: d.on,
      down: false,
      rot: 0,
      dir: 1,
      touching: false,
      readyAt: 0,
    }));
  }

  /** Um passo andando de `from` a `to` na altura `level`. No ar não derruba nada. */
  walk(from: Point, to: Point, level: Level, grounded: boolean, now: number): PropEvent[] {
    if (!grounded || Math.hypot(to.x - from.x, to.y - from.y) < 0.3) return [];
    const ev: PropEvent[] = [];
    for (const it of this.items) {
      if (it.level !== level) {
        it.touching = false;
        continue;
      }
      const near = Math.hypot(it.x - to.x, it.y - to.y) < ITEM_KINDS[it.kind].touch + 6;
      if (near && !it.touching) ev.push(...this.knock(it, { x: to.x - from.x, y: to.y - from.y }, now));
      it.touching = near;
    }
    return ev;
  }

  /** Patada: derruba um item pequeno na frente; na frente da sapateira, derruba um chinelo dela. */
  patada(x: number, y: number, face: Point, level: Level, now: number): PropEvent[] {
    const hx = x + face.x * 14;
    const hy = y + face.y * 10;
    for (const it of this.items)
      if (it.level === level && (!it.down || it.kind === "chinelo") && Math.hypot(it.x - hx, it.y - hy) < 18) return this.knock(it, face, now);
    const s = SAPATEIRA;
    if (level === 0 && x < s.x + s.w + CHINELADA.reach && y > s.y && y < s.y + s.h) return this.dropChinelo(y, now);
    return [];
  }

  /** Pouso em cima de um móvel (a sapateira derruba um chinelo). */
  landedOn(furnitureId: string | null, y: number, now: number): PropEvent[] {
    return furnitureId === "sapateira" ? this.dropChinelo(y, now) : [];
  }

  /**
   * Golpe físico com área circular (x, y, r): tomba o que é grande (em qualquer altura)
   * e derruba o que é pequeno na mesma altura. `fromX` é de onde veio, para o lado da queda.
   */
  physicalHit(x: number, y: number, r: number, level: Level, fromX: number, now: number): PropEvent[] {
    const ev: PropEvent[] = [];
    for (const id of TIPPABLE) {
      if (this.mess.isTipped(id)) continue;
      const rect = tipRect(id);
      if (distRect(rect, x, y) > r + TIP_REACH) continue;
      const dir: 1 | -1 = rect.x + rect.w / 2 >= fromX ? 1 : -1;
      this.mess.apply({ t: now, type: "tip", id, dir });
      ev.push({ type: "tip", id, dir });
    }
    for (const it of this.items) {
      if (it.level !== level || (it.down && it.kind !== "chinelo")) continue;
      if (Math.hypot(it.x - x, it.y - y) <= r + 6) ev.push(...this.knock(it, { x: it.x - x, y: it.y - y }, now));
    }
    return ev;
  }

  /** Avança a chinelada: o chinelo cai depois do aviso e fica no chão. */
  step(now: number): PropEvent[] {
    const f = this.falling;
    if (!f || now - f.at < CHINELADA.windupMs / 1000 - 1e-9) return [];
    this.falling = null;
    const id = `chinelo-s${CHINELADA.stock - this.stock}`;
    const rot = Math.sin(now * 13) * 0.8;
    this.items.push({ id, kind: "chinelo", x: f.x, y: f.y, level: 0, on: null, down: true, rot, dir: 1, touching: true, readyAt: 0 });
    this.mess.apply({ t: now, type: "item", id, kind: "chinelo", x: f.x, y: f.y, dir: 1 });
    return [{ type: "chinelada_land", x: f.x, y: f.y }];
  }

  private dropChinelo(y: number, now: number): PropEvent[] {
    if (this.falling) return [];
    if (this.stock <= 0) return [{ type: "no_chinelo" }];
    const s = SAPATEIRA;
    this.stock--;
    this.falling = { x: s.x + s.w + CHINELADA.dropAt, y: clamp(y, s.y + 20, s.y + s.h - 10), at: now };
    return [{ type: "chinelada", ...this.falling }];
  }

  private knock(it: PropItem, dir: Point, now: number): PropEvent[] {
    const k = Math.hypot(dir.x, dir.y);
    let dx = k ? dir.x / k : 0;
    let dy = k ? dir.y / k : 1;

    if (it.kind === "chinelo") {
      const from = { x: it.x, y: it.y };
      const to = clampFloor({ x: it.x + dx * ITEM_KINDS.chinelo.kick, y: it.y + dy * ITEM_KINDS.chinelo.kick });
      it.x = to.x;
      it.y = to.y;
      it.rot += (dx >= 0 ? 1 : -1) * 1.3;
      it.down = true;
      it.touching = true;
      this.mess.apply({ t: now, type: "item", id: it.id, kind: "chinelo", x: to.x, y: to.y, dir: dx >= 0 ? 1 : -1 });
      return [{ type: "kick", item: it, from, to }];
    }

    if (it.down) {
      // Controle no chão: pisar aperta o botão.
      if (it.kind !== "controle" || now < it.readyAt) return [];
      it.readyAt = now + ITEM_KINDS.controle.toggleCooldown;
      return [{ type: "tv", item: it }];
    }

    // Cai pela borda do móvel na direção do passo (o rack só tem a frente livre).
    if (it.on === "rack" && dy >= 0) {
      dx = 0;
      dy = -1;
    }
    const top = furniture(it.on!).top.find((t) => t.level === it.level)!;
    const r = pxRect(top.rect);
    let x = it.x;
    let y = it.y;
    while (inRect(r, x, y)) {
      x += dx * 3;
      y += dy * 3;
    }
    const edge = { x, y };
    const to = clampFloor({ x: x + dx * 10, y: y + dy * 10 });
    const from = { x: it.x, y: it.y, z: LEVEL_Z[it.level] };
    it.x = to.x;
    it.y = to.y;
    it.level = 0;
    it.down = true;
    it.touching = false;
    it.dir = dx >= 0 ? 1 : -1;
    this.mess.apply({ t: now + FALL_S, type: "item", id: it.id, kind: it.kind, x: to.x, y: to.y, dir: it.dir });
    const ev: PropEvent[] = [{ type: "fall", item: it, from, edge, to }];
    if (it.kind === "controle") {
      it.readyAt = now + ITEM_KINDS.controle.toggleCooldown;
      ev.push({ type: "tv", item: it });
    }
    return ev;
  }
}
