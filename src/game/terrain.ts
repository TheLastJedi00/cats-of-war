import {
  FLOOR_BOUNDS,
  furniture,
  HOUSE,
  inRect,
  pxRect,
  TILE,
  type Furniture,
  type Level,
  type Point,
  type Rect,
} from "../data/house";

/** O que se move pela sala: pé em (x, y) e a altura em que está. */
export interface Body {
  x: number;
  y: number;
  level: Level;
}

/** Diz se um móvel já tombou nesta rodada (cadeiras, "planta", "rack" para a TV). */
export type TippedFn = (id: string) => boolean;

interface Plat {
  r: Rect;
  /** 3 = mais alto que qualquer salto (TV e fios no fundo do rack). */
  level: number;
  id: string;
}

const isChair = (f: Furniture) => f.kind === "cadeira";
const PLANTA = furniture("planta");
const RACK = furniture("rack");
const TV_CONE = (RACK.mechanic.cone as [number, number][]).map(([x, y]) => ({ x: x * TILE, y: y * TILE }));
/** Cadeira tombada: deitada de lado, 4×2 tiles, um tile abaixo do topo dela. */
export const chairTippedRect = (f: Furniture): Rect => ({ x: f.rect[0] * TILE, y: (f.rect[1] + 1) * TILE, w: 4 * TILE, h: 2 * TILE });

export function inPoly(poly: Point[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

export const inTvCone = (x: number, y: number) => inPoly(TV_CONE, x, y);
export const TV_CONE_PX = TV_CONE;
/**
 * Para onde a luz da TV atrai os mobs voadores (spec 030): o meio do cone, longe da tela.
 * Média dos vértices, empurrada para dentro do cone se cair fora.
 */
export const TV_TARGET: Point = (() => {
  const c = { x: TV_CONE.reduce((s, p) => s + p.x, 0) / TV_CONE.length, y: TV_CONE.reduce((s, p) => s + p.y, 0) / TV_CONE.length };
  if (inPoly(TV_CONE, c.x, c.y)) return c;
  const far = TV_CONE.reduce((a, b) => (b.y > a.y ? b : a));
  return { x: (c.x + far.x) / 2, y: (c.y + far.y) / 2 };
})();

/**
 * Terreno da sala por alturas, sem Phaser: onde dá para ficar em cima, o que bloqueia
 * no chão, onde o gato se esconde. Muda com o que tombou na rodada.
 */
export class Terrain {
  constructor(private readonly tipped: TippedFn = () => false) {}

  /** Tampos (e faixas altas) de pé agora. */
  platforms(): Plat[] {
    const out: Plat[] = [];
    for (const f of HOUSE.furniture) {
      if (isChair(f) && this.tipped(f.id)) continue;
      for (const p of f.top) out.push({ r: pxRect(p.rect), level: p.level, id: f.id });
      for (const b of f.blocks ?? []) out.push({ r: pxRect(b), level: 3, id: f.id });
    }
    return out;
  }

  /** A altura mais alta embaixo do ponto, até `max`. */
  supportAt(x: number, y: number, max: number): { level: Level; id: string | null } {
    let level = 0;
    let id: string | null = null;
    for (const p of this.platforms())
      if (p.level <= max && p.level > level && inRect(p.r, x, y)) {
        level = p.level;
        id = p.id;
      }
    return { level: level as Level, id };
  }

  higherAt(x: number, y: number, level: number): boolean {
    return this.platforms().some((p) => p.level > level && inRect(p.r, x, y));
  }

  /** Onde pousa um salto que saiu da altura `from`: sobe no máximo uma. */
  landLevel(x: number, y: number, from: number): Level {
    return this.supportAt(x, y, from + 1).level;
  }

  /** Sólidos do chão para `who` (pernas, encosto, cadeira tombada, TV caída, fresta onde não cabe). */
  solids(who: string): Rect[] {
    const out: Rect[] = [];
    for (const f of HOUSE.furniture) {
      for (const s of f.solid) out.push(pxRect(s));
      if (f.legs) {
        if (this.tipped(f.id)) {
          out.push(chairTippedRect(f));
          continue;
        }
        const r = pxRect(f.rect);
        const l = f.legs * TILE;
        for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]])
          out.push({ x: r.x + 6 + ax * (r.w - 12 - l), y: r.y + 6 + ay * (r.h - 12 - l), w: l, h: l });
      }
      for (const u of f.under ?? []) if (u.blocks?.includes(who)) out.push(pxRect(u.rect));
    }
    if (this.tipped("rack")) out.push(pxRect(RACK.tip!.fallen!));
    return out;
  }

  inBounds(x: number, y: number): boolean {
    return x >= FLOOR_BOUNDS.x0 && x <= FLOOR_BOUNDS.x1 && y >= FLOOR_BOUNDS.y0 && y <= FLOOR_BOUNDS.y1;
  }

  /** Jarro de pé: elipse sólida na base da planta. */
  potHit(x: number, y: number): boolean {
    if (this.tipped("planta")) return false;
    const [cx, cy, r] = PLANTA.pot!;
    return Math.hypot(x - cx * TILE, (y - cy * TILE) * 1.6) < r * TILE;
  }

  /** O pé não pode ficar aqui, no chão. */
  blocked(x: number, y: number, who: string): boolean {
    if (!this.inBounds(x, y) || this.potHit(x, y)) return true;
    return this.solids(who).some((r) => inRect(r, x, y));
  }

  /** O gato não cabe aqui embaixo (o Chico na fresta do sofá). */
  tight(x: number, y: number, who: string): boolean {
    return HOUSE.furniture.some((f) => (f.under ?? []).some((u) => u.blocks?.includes(who) && inRect(pxRect(u.rect), x, y)));
  }

  /**
   * Um passo andando. Em cima de um móvel, o mais alto na frente é parede e sair da borda
   * cai para a altura de baixo.
   */
  walk(b: Body, nx: number, ny: number, who: string): "moved" | "blocked" | "fell" {
    if (b.level === 0) {
      if (this.blocked(nx, ny, who)) return "blocked";
      b.x = nx;
      b.y = ny;
      return "moved";
    }
    if (!this.inBounds(nx, ny) || this.higherAt(nx, ny, b.level)) return "blocked";
    const dir = { x: nx - b.x, y: ny - b.y };
    b.x = nx;
    b.y = ny;
    return this.settle(b, who, dir) ? "fell" : "moved";
  }

  /** Cai até o que estiver embaixo (borda, cadeira que tombou). Devolve true se caiu. */
  settle(b: Body, who: string, dir: Point = { x: 0, y: 0 }): boolean {
    if (b.level === 0) return false;
    const s = this.supportAt(b.x, b.y, b.level).level;
    if (s >= b.level) return false;
    b.level = s;
    if (s === 0) this.nudgeOut(b, dir, who, 1);
    return true;
  }

  /**
   * Um passo no ar. Bate na lateral de um móvel mais alto que o salto alcança; no chão
   * (agachando, antes de sair) os sólidos ainda bloqueiam.
   */
  fly(b: Body, nx: number, ny: number, from: number, who: string, offGround = true): boolean {
    if (!this.inBounds(nx, ny) || this.higherAt(nx, ny, from + 1)) return false;
    if (!offGround && b.level === 0 && this.blocked(nx, ny, who)) return false;
    b.x = nx;
    b.y = ny;
    return true;
  }

  /** Pouso: fica na altura alcançada; no chão dentro de um sólido, volta para fora dele. */
  land(b: Body, from: number, dir: Point, who: string): Level {
    b.level = this.landLevel(b.x, b.y, from);
    if (b.level === 0) this.nudgeOut(b, dir, who, -1);
    return b.level;
  }

  private nudgeOut(b: Body, dir: Point, who: string, sign: 1 | -1): void {
    const k = Math.hypot(dir.x, dir.y);
    const d = k ? { x: (dir.x / k) * 2 * sign, y: (dir.y / k) * 2 * sign } : { x: 0, y: 2 };
    for (let i = 0; i < 40 && this.blocked(b.x, b.y, who); i++) {
      b.x += d.x;
      b.y += d.y;
    }
  }

  inPlant(x: number, y: number): boolean {
    if (this.tipped("planta")) return false;
    const [cx, cy, r] = PLANTA.circle!;
    return Math.hypot(x - cx * TILE, (y - cy * TILE) * 1.15) < r * TILE;
  }

  private zone(list: "inside" | "shade", x: number, y: number): Furniture | null {
    return (
      HOUSE.furniture.find((f) => !(isChair(f) && this.tipped(f.id)) && (f[list] ?? []).some((r) => inRect(pxRect(r), x, y))) ?? null
    );
  }

  private under(x: number, y: number, who: string): Furniture | null {
    return HOUSE.furniture.find((f) => (f.under ?? []).some((u) => !u.blocks?.includes(who) && inRect(pxRect(u.rect), x, y))) ?? null;
  }

  /** Móvel que esconde quem está no chão aqui (nome), ou null. */
  cover(x: number, y: number, who: string): { name: string; id: string } | null {
    const f = this.zone("inside", x, y) ?? this.under(x, y, who);
    if (f) return { name: f.name, id: f.id };
    if (this.inPlant(x, y)) return { name: PLANTA.name, id: PLANTA.id };
    return null;
  }

  shade(x: number, y: number): boolean {
    return this.zone("shade", x, y) !== null;
  }

  /** Na luz da TV ligada (só chega até o móvel baixo). */
  lit(x: number, y: number, level: number, tvOn: boolean): boolean {
    return tvOn && level <= 1 && inTvCone(x, y);
  }

  /** Para desenhar: quem está em cima de um móvel fica na frente dele. */
  sortY(x: number, y: number, level: number): number {
    if (level <= 0) return y;
    const s = this.supportAt(x, y, level);
    if (!s.id) return y;
    const f = furniture(s.id);
    return Math.max(y, (f.rect[1] + f.rect[3]) * TILE + 1);
  }
}

export interface HideInput {
  x: number;
  y: number;
  level: Level;
  /** No chão (não no ar). */
  grounded: boolean;
  tvOn: boolean;
  /** Atacou ou tomou dano há pouco. */
  revealed: boolean;
  /** Sumiço da Nezuko. */
  invisible: boolean;
  who: string;
}

export interface HideState {
  hidden: boolean;
  /** Nome do esconderijo em que está (mesmo revelado). */
  cover: string;
  shade: boolean;
  lit: boolean;
  /** Dentro da toca (cura). */
  toca: boolean;
  /** Na folhagem (as folhas tremem ao andar). */
  plant: boolean;
}

/** Escondido, Sombra e luz da TV num ponto. */
export function hideState(t: Terrain, o: HideInput): HideState {
  const onFloor = o.level === 0 && o.grounded;
  const lit = t.lit(o.x, o.y, o.level, o.tvOn);
  const c = onFloor ? t.cover(o.x, o.y, o.who) : null;
  const covered = !!c || o.invisible;
  const hidden = covered && !lit && !o.revealed;
  return {
    hidden,
    cover: c?.name ?? (o.invisible ? "Sumiço" : ""),
    shade: onFloor && !hidden && t.shade(o.x, o.y),
    lit,
    toca: c?.id === "toca",
    plant: c?.id === "planta",
  };
}
