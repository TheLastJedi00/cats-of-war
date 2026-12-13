import { OPEN_WORLD, RoachAI, type CatView, type RoachState, type RoachWorld } from "../combat/roach";
import type { Point } from "../combat/shapes";
import { FLOOR_BOUNDS, ROACH_ENTRIES, type Level, type RoachEntry } from "../data/house";
import { getMob, type MobSide } from "../data/mobs";
import type { CatId } from "../net/MatchService";
import { phaseAt, PREP_S, NIGHT_S, schedule, spawnsBetween, type EntryId, type NightPlan } from "./night";
import { Scoreboard, type ScoreJSON } from "./score";

/**
 * Simulação da noite no navegador do anfitrião (spec 009), sem Phaser e sem rede:
 * faz nascer as baratas pelo plano, roda a IA de cada uma contra os gatos, aplica os
 * golpes que chegam dos jogadores e mantém o placar. O tempo `t` é em segundos desde o
 * começo da partida (relógio do servidor), igual em todos os navegadores.
 */

const MOB = getMob("barata");
/** Depois de amanhecer, a noite acaba mesmo que alguma barata se enrosque, s. */
const DAWN_GRACE_S = 20;
/** Diferença mínima de posição para mandar de novo, px. */
const MOVE_EPS = 0.75;

/** O que o anfitrião sabe de cada gato. */
export interface SimCat {
  uid: string;
  cat: CatId;
  x: number;
  y: number;
  level: Level;
  /** Raio em que é percebido. */
  detection: number;
  /** Escondido, camuflado ou invisível. */
  hidden: boolean;
  airborne: boolean;
  fainted: boolean;
  shake?: Point | null;
  inPlant?: boolean;
}

export type SimStatus = "stun" | "blind" | "taunt";

/** Ações que os jogadores mandam ao anfitrião. */
export type SimAction =
  | { type: "hit"; uid: string; cat: CatId; roach: string; dmg: number; chinelo?: boolean }
  | { type: "status"; uid: string; cat: CatId; roach: string; status: SimStatus; secs: number }
  | { type: "push"; uid: string; cat: CatId; roach: string; dx: number; dy: number; px: number }
  | { type: "faint"; uid: string; cat: CatId };

/** Ataque de barata num gato: o próprio gato aplica o dano. */
export interface Bite {
  to: string;
  roach: string;
  kind: "bite" | "charge" | "dodge";
  base: number;
  dir?: Point;
  knockback?: number;
}

/** Estado de uma barata como vai pela rede. */
export interface RoachSnap {
  x: number;
  y: number;
  /** Altura (0 a 2). */
  l: Level;
  /** Estado da IA. */
  s: RoachState;
  /** HP. */
  h: number;
  /** Virada para a direita (1) ou esquerda (0). */
  f: 0 | 1;
  /** Faixa da investida (aviso e investida): de (ax, ay) até (bx, by). */
  ax?: number;
  ay?: number;
  bx?: number;
  by?: number;
}

export interface Snapshot {
  t: number;
  set: Record<string, RoachSnap>;
  removed: string[];
}

export interface SimRoach {
  id: string;
  ai: RoachAI;
  entry: RoachEntry;
}

export interface StepResult {
  bites: Bite[];
  /** Baratas que foram embora ao amanhecer. */
  gone: string[];
}

const entryOf = (id: EntryId) => ROACH_ENTRIES.find((e) => e.id === id)!;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const roam = (): Point => ({
  x: FLOOR_BOUNDS.x0 + 24 + Math.random() * (FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0 - 48),
  y: FLOOR_BOUNDS.y0 + 24 + Math.random() * (FLOOR_BOUNDS.y1 - FLOOR_BOUNDS.y0 - 48),
});
const FAR: CatView = { x: -1e5, y: -1e5, detection: 0, hidden: true, airborne: false, level: 0 };

export function snapOf(ai: RoachAI): RoachSnap {
  const s: RoachSnap = { x: Math.round(ai.x * 10) / 10, y: Math.round(ai.y * 10) / 10, l: ai.level, s: ai.state, h: Math.round(ai.hp), f: ai.side === "right" ? 1 : 0 };
  if (ai.lane) Object.assign(s, { ax: Math.round(ai.lane.from.x), ay: Math.round(ai.lane.from.y), bx: Math.round(ai.lane.to.x), by: Math.round(ai.lane.to.y) });
  return s;
}

const changed = (a: RoachSnap | undefined, b: RoachSnap) =>
  !a || a.s !== b.s || a.h !== b.h || a.l !== b.l || a.f !== b.f || a.ax !== b.ax || Math.hypot(a.x - b.x, a.y - b.y) >= MOVE_EPS;

export class MatchSim {
  readonly score: Scoreboard;
  private readonly list = new Map<string, SimRoach>();
  /** Alvo atual de cada barata (uid do gato). */
  private readonly target = new Map<string, string>();
  private readonly sent = new Map<string, RoachSnap>();
  private removedSince: string[] = [];
  private lastT: number;
  private now = 0;
  private dawn = false;
  private spawnedCount = 0;

  constructor(
    readonly plan: NightPlan,
    /** Baratas já tratadas até este tempo (retomada). */
    from = -Infinity,
    score?: Scoreboard,
  ) {
    this.lastT = from;
    this.score = score ?? new Scoreboard();
    if (from > -Infinity) this.spawnedCount = schedule(plan).filter((s) => s.at <= from).length;
  }

  /** Novo anfitrião: continua do último estado publicado. */
  static resume(plan: NightPlan, t: number, roaches: Record<string, RoachSnap>, score: Partial<ScoreJSON> | null): MatchSim {
    const sim = new MatchSim(plan, t, Scoreboard.from(score));
    const byId = new Map(schedule(plan).map((s) => [s.id, s]));
    for (const [id, r] of Object.entries(roaches ?? {})) {
      const spawn = byId.get(id);
      if (!spawn || r.s === "dead" || r.s === "gone") continue;
      const sr = sim.add(id, spawn.entry);
      sr.ai.x = r.x;
      sr.ai.y = r.y;
      sr.ai.level = r.l;
      sr.ai.hp = r.h;
      sr.ai.side = r.f ? "right" : "left";
      sim.sent.set(id, { ...r });
    }
    sim.now = t;
    return sim;
  }

  get alive(): number {
    return this.list.size;
  }

  /** Quantas já nasceram na noite. */
  get spawned(): number {
    return this.spawnedCount;
  }

  /** Amanheceu e não sobrou barata (ou passou da tolerância). */
  get ended(): boolean {
    return this.dawn && (this.list.size === 0 || this.now >= PREP_S + NIGHT_S + DAWN_GRACE_S);
  }

  roaches(): { id: string; x: number; y: number; hp: number; level: Level }[] {
    return [...this.list.values()].map((r) => ({ id: r.id, x: r.ai.x, y: r.ai.y, hp: r.ai.hp, level: r.ai.level }));
  }

  roach(id: string): RoachAI | undefined {
    return this.list.get(id)?.ai;
  }

  private add(id: string, entry: EntryId): SimRoach {
    const e = entryOf(entry);
    const sr: SimRoach = { id, entry: e, ai: new RoachAI(MOB, e.home, Math.random, e.at, { roam, respawn: false }) };
    this.list.set(id, sr);
    return sr;
  }

  private remove(id: string): void {
    if (!this.list.delete(id)) return;
    this.target.delete(id);
    if (this.sent.delete(id)) this.removedSince.push(id);
  }

  /** Um passo da noite até `t`. */
  step(t: number, dt: number, cats: SimCat[], world: RoachWorld = OPEN_WORLD): StepResult {
    this.now = t;
    for (const s of spawnsBetween(this.plan, this.lastT, t)) {
      this.add(s.id, s.entry);
      this.spawnedCount++;
    }
    this.lastT = t;

    if (!this.dawn && phaseAt(t) === "dawn") {
      this.dawn = true;
      for (const r of this.list.values()) {
        const exit = ROACH_ENTRIES.reduce((a, b) => (dist(r.ai, b.at) < dist(r.ai, a.at) ? b : a));
        r.ai.leave(exit.at);
      }
    }

    const bites: Bite[] = [];
    const gone: string[] = [];
    for (const r of [...this.list.values()]) {
      const who = this.pick(r, cats, t);
      const view: CatView = who
        ? { x: who.x, y: who.y, detection: who.detection, hidden: who.hidden, airborne: who.airborne, level: who.level, shake: who.shake, inPlant: who.inPlant }
        : FAR;
      for (const e of r.ai.step(t, dt, view, world)) {
        if (e.type === "aggro" && who) this.target.set(r.id, who.uid);
        else if (e.type === "lost") this.target.delete(r.id);
        else if (e.type === "bite" && who) bites.push({ to: who.uid, roach: r.id, kind: "bite", base: e.base });
        else if (e.type === "charge_hit" && who) bites.push({ to: who.uid, roach: r.id, kind: "charge", base: e.base, dir: e.dir, knockback: e.knockback });
        else if (e.type === "dodge" && who) bites.push({ to: who.uid, roach: r.id, kind: "dodge", base: 0 });
        else if (e.type === "gone") gone.push(r.id);
      }
      r.ai.x = clamp(r.ai.x, FLOOR_BOUNDS.x0, FLOOR_BOUNDS.x1);
      r.ai.y = clamp(r.ai.y, FLOOR_BOUNDS.y0, FLOOR_BOUNDS.y1);
    }
    for (const id of gone) this.remove(id);
    return { bites, gone };
  }

  /** Gato que esta barata enxerga: o provocador, o alvo atual ou o mais perto que dá para perceber. */
  private pick(r: SimRoach, cats: SimCat[], t: number): SimCat | null {
    const up = cats.filter((c) => !c.fainted);
    const current = this.target.get(r.id);
    if (current) {
      const c = up.find((x) => x.uid === current);
      if (c) return c;
      // O alvo desmaiou ou saiu: a barata perde o gato (vê ninguém) e escolhe outro no próximo quadro.
      if (r.ai.aggro && !r.ai.has("taunt", t)) return null;
      this.target.delete(r.id);
    }
    const seen = up.filter((c) => !c.hidden);
    const pool = seen.length ? seen : up;
    if (!pool.length) return null;
    return pool.reduce((a, b) => (dist(r.ai, b) < dist(r.ai, a) ? b : a));
  }

  /** Aplica uma ação de um jogador. */
  apply(a: SimAction, now: number): void {
    if (a.type === "faint") {
      this.score.faint(a.cat);
      return;
    }
    const r = this.list.get(a.roach);
    if (!r || !r.ai.alive) return;
    if (a.type === "hit") {
      const dmg = Math.max(0, Math.min(a.dmg, r.ai.hp));
      this.score.damage(a.cat, dmg);
      if (r.ai.damage(a.dmg, now)) {
        this.score.kill(a.cat, a.chinelo);
        this.remove(r.id);
      } else if (!this.target.has(r.id)) this.target.set(r.id, a.uid);
      return;
    }
    if (a.type === "status") {
      r.ai.flag(a.status, a.secs, now);
      if (a.status === "taunt") {
        this.target.set(r.id, a.uid);
        r.ai.aggro = true;
      }
      return;
    }
    r.ai.push(a.dx, a.dy, a.px);
  }

  /** Dano sem dono (faíscas da TV): atordoa e pode derrubar. */
  zap(id: string, dmg: number, stunSecs: number, now: number): void {
    const r = this.list.get(id);
    if (!r || !r.ai.alive) return;
    r.ai.flag("stun", stunSecs, now);
    if (r.ai.damage(dmg, now)) {
      this.score.kill(null);
      this.remove(id);
    }
  }

  /** Baratas que mudaram desde o último envio e as que saíram. `full` manda todas. */
  snapshot(full = false): Snapshot {
    const set: Record<string, RoachSnap> = {};
    for (const r of this.list.values()) {
      const s = snapOf(r.ai);
      if (full || changed(this.sent.get(r.id), s)) {
        set[r.id] = s;
        this.sent.set(r.id, s);
      }
    }
    const removed = this.removedSince;
    this.removedSince = [];
    return { t: this.now, set, removed };
  }

  /** Lado para o desenho. */
  static side(f: 0 | 1): MobSide {
    return f ? "right" : "left";
  }
}
