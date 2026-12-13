import { furniture, HOUSE, ITEM_KINDS, messLabel, TILE, type ItemKind, type TipKind } from "../data/house";

/**
 * Bagunça da rodada como uma lista de eventos aplicados em ordem. Nada se conserta
 * sozinho: o copo não volta, a poça não seca, a TV não religa. Rever a lista desde o
 * começo reconstrói a sala (pronto para ir pela rede na spec da partida).
 */
export type MessEvent =
  /** Item pequeno parou no chão em (x, y): caiu do móvel ou foi chutado. */
  | { t: number; type: "item"; id: string; kind: ItemKind; x: number; y: number; dir: 1 | -1 }
  /** Móvel grande tombou para o lado `dir`. */
  | { t: number; type: "tip"; id: string; dir: 1 | -1 };

export interface Puddle {
  x: number;
  y: number;
  born: number;
}

export type HazardKind = "cacos" | "terra";
export interface Hazard {
  kind: HazardKind;
  x: number;
  y: number;
  r: number;
  /** Cacos de vidro (TV) ou de barro (jarro), para o desenho. */
  glass?: boolean;
}

const LABELS: Record<ItemKind | TipKind, string> = {
  copo: "Copos derrubados",
  controle: "Controles no chão",
  chinelo: "Chinelos espalhados",
  cadeira: "Cadeiras tombadas",
  jarro: "Jarro espatifado",
  tv: "TV quebrada",
};
const ORDER = Object.keys(LABELS) as (ItemKind | TipKind)[];

const PUDDLE_MIN = 8;
const COPO = ITEM_KINDS.copo;
const PLANTA = furniture("planta");
const RACK = furniture("rack");

/** Elipse achatada no chão (1,6 de proporção), como as poças e a sujeira são desenhadas. */
const inFloorEllipse = (cx: number, cy: number, r: number, x: number, y: number) => Math.hypot(x - cx, (y - cy) * 1.6) < r;

export const tipKind = (id: string): TipKind => furniture(id).tip!.kind;

export class MessState {
  readonly events: MessEvent[] = [];
  score = 0;
  tvBroken = false;
  readonly puddles: Puddle[] = [];
  readonly hazards: Hazard[] = [];
  private readonly counted = new Map<string, ItemKind | TipKind>();
  private readonly tipped = new Map<string, 1 | -1>();
  private readonly items = new Map<string, { x: number; y: number; dir: 1 | -1 }>();

  static replay(events: MessEvent[]): MessState {
    const m = new MessState();
    for (const e of events) m.apply(e);
    return m;
  }

  get pct(): number {
    return Math.min(100, Math.round(this.score));
  }

  get label(): string {
    return messLabel(this.pct);
  }

  /** Aplica um evento. Devolve true se é a primeira vez daquela coisa (somou pontos). */
  apply(e: MessEvent): boolean {
    this.events.push(e);
    const kind = e.type === "item" ? e.kind : tipKind(e.id);
    const first = !this.counted.has(e.id);
    if (first) {
      this.counted.set(e.id, kind);
      this.score += HOUSE.mess.weights[kind];
    }
    if (e.type === "item") {
      this.items.set(e.id, { x: e.x, y: e.y, dir: e.dir });
      if (e.kind === "copo" && first) this.puddles.push({ x: e.x + e.dir * 10, y: e.y + 4, born: e.t });
      return first;
    }
    if (this.tipped.has(e.id)) return first;
    this.tipped.set(e.id, e.dir);
    if (kind === "jarro") {
      const [cx, cy] = PLANTA.pot!;
      const t = PLANTA.tip!;
      const sx = (cx + e.dir * 0.8) * TILE;
      const sy = cy * TILE;
      this.hazards.push({ kind: "terra", x: sx + e.dir * 10, y: sy, r: t.dirt! * TILE }, { kind: "cacos", x: sx, y: sy, r: (t.shards as number) * TILE });
    }
    if (kind === "tv") {
      this.tvBroken = true;
      const [gx, gy, gr] = RACK.tip!.shards as number[];
      this.hazards.push({ kind: "cacos", x: gx * TILE, y: gy * TILE, r: gr * TILE, glass: true });
    }
    return first;
  }

  isTipped(id: string): boolean {
    return this.tipped.has(id);
  }

  tipDir(id: string): 1 | -1 | undefined {
    return this.tipped.get(id);
  }

  /** Onde o item pequeno está no chão (undefined se ainda no lugar). */
  itemAt(id: string): { x: number; y: number; dir: 1 | -1 } | undefined {
    return this.items.get(id);
  }

  /** Raio da poça no tempo t: cresce enquanto a água escorre e fica. */
  puddleRadius(p: Puddle, t: number): number {
    if (t < p.born) return 0;
    return Math.min(COPO.puddleRadius, PUDDLE_MIN + ((COPO.puddleRadius - PUDDLE_MIN) * (t - p.born)) / COPO.dripS);
  }

  inPuddle(x: number, y: number, t: number): boolean {
    return this.puddles.some((p) => inFloorEllipse(p.x, p.y, this.puddleRadius(p, t), x, y));
  }

  inHazard(kind: HazardKind, x: number, y: number): boolean {
    return this.hazards.some((h) => h.kind === kind && inFloorEllipse(h.x, h.y, h.r, x, y));
  }

  /** O que quebrou, agrupado na ordem do medidor. */
  broken(): { label: string; count: number }[] {
    const n = new Map<ItemKind | TipKind, number>();
    for (const k of this.counted.values()) n.set(k, (n.get(k) ?? 0) + 1);
    return ORDER.filter((k) => n.has(k)).map((k) => ({ label: LABELS[k], count: n.get(k)! }));
  }
}
