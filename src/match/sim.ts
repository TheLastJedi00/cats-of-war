import { cloudAlive, cloudTouches, DUST_STUN_S, type DustCloud } from "../combat/dust";
import type { MobAI } from "../combat/mobAI";
import { createMobAI } from "../combat/mobFactory";
import { MothAI } from "../combat/moth";
import { OPEN_WORLD, type CatView, type RoachState, type RoachWorld } from "../combat/roach";
import type { Point } from "../combat/shapes";
import { FLOOR_BOUNDS, ROACH_ENTRIES, type Level, type RoachEntry } from "../data/house";
import { getMob, mobReduction, type MobId, type MobSide } from "../data/mobs";
import type { CatId } from "../net/MatchService";
import { hordes, HOUR_S, NIGHT_S, phaseAt, PREP_S, schedule, spawnsBetween, type EntryId, type NightPlan } from "./night";
import { BELL_DETECTION_BONUS, GoldenBell, type BellEvent, type BellState } from "./bell";
import { Scoreboard, type ScoreJSON } from "./score";
import { WhimTracker, type WhimSummary } from "./whims";
import { kittenDamage, Litter } from "./kittens";

/**
 * Simulação da noite no navegador do anfitrião (spec 009), sem Phaser e sem rede:
 * faz nascer os mobs pelo plano (baratas e, do tier 2 em diante, mariposas — spec 030),
 * roda a IA de cada um contra os gatos, aplica os golpes que chegam dos jogadores e mantém
 * o placar. O tempo `t` é em segundos desde o começo da partida (relógio do servidor),
 * igual em todos os navegadores.
 */

/** O anfitrião manda no máximo um Pó das Asas por gato a cada tanto (o gato decide a imunidade), s. */
export const DUST_BITE_EVERY_S = 3;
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

export type SimStatus = "stun" | "blind" | "taunt" | "slow";

/** Ações que os jogadores mandam ao anfitrião. */
export type SimAction =
  | { type: "hit"; uid: string; cat: CatId; roach: string; dmg: number; chinelo?: boolean; crit?: boolean }
  | { type: "status"; uid: string; cat: CatId; roach: string; status: SimStatus; secs: number }
  | { type: "push"; uid: string; cat: CatId; roach: string; dx: number; dy: number; px: number }
  | { type: "faint"; uid: string; cat: CatId }
  | { type: "tag"; uid: string; cat: CatId }
  | { type: "slipper_hit"; uid: string; cat: CatId; targetUid: string }
  | { type: "mess_pts"; uid: string; cat: CatId; pct: number }
  /** Ninhada em Ação (spec 027): os filhotes nascem no anfitrião, que aplica as patadas. */
  | { type: "summon"; uid: string; cat: CatId };

/** Ataque de mob num gato: o próprio gato aplica o dano (ou a tontura do pó). */
export interface Bite {
  to: string;
  roach: string;
  kind: "bite" | "charge" | "dodge" | "dust";
  base: number;
  dir?: Point;
  knockback?: number;
  /** Pó das Asas (spec 030): segundos de tontura. */
  stun?: number;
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
  /** Mob (spec 030); ausente = barata. */
  m?: MobId;
  /** Último Pó das Asas (spec 030): posição, apoio e quando saiu (s). */
  px?: number;
  py?: number;
  pl?: Level;
  pt?: number;
}

export interface Snapshot {
  t: number;
  set: Record<string, RoachSnap>;
  removed: string[];
}

export interface SimRoach {
  id: string;
  mob: MobId;
  ai: MobAI;
  entry: RoachEntry;
}

export interface StepResult {
  bites: Bite[];
  /** Baratas que foram embora ao amanhecer. */
  gone: string[];
  bellEvents: BellEvent[];
  whimFinished: WhimSummary | null;
}

const entryOf = (id: EntryId) => ROACH_ENTRIES.find((e) => e.id === id)!;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const roam = (): Point => ({
  x: FLOOR_BOUNDS.x0 + 24 + Math.random() * (FLOOR_BOUNDS.x1 - FLOOR_BOUNDS.x0 - 48),
  y: FLOOR_BOUNDS.y0 + 24 + Math.random() * (FLOOR_BOUNDS.y1 - FLOOR_BOUNDS.y0 - 48),
});
const FAR: CatView = { x: -1e5, y: -1e5, detection: 0, hidden: true, airborne: false, level: 0 };

export function snapOf(ai: MobAI): RoachSnap {
  const s: RoachSnap = { x: Math.round(ai.x * 10) / 10, y: Math.round(ai.y * 10) / 10, l: ai.level, s: ai.state, h: Math.round(ai.hp), f: ai.side === "right" ? 1 : 0 };
  if (ai.lane) Object.assign(s, { ax: Math.round(ai.lane.from.x), ay: Math.round(ai.lane.from.y), bx: Math.round(ai.lane.to.x), by: Math.round(ai.lane.to.y) });
  if (ai.mob.id !== "barata") s.m = ai.mob.id;
  if (ai instanceof MothAI && ai.lastDust) {
    const d = ai.lastDust;
    Object.assign(s, { px: d.x, py: d.y, pl: d.level, pt: Math.round(d.t * 100) / 100 });
  }
  return s;
}

const changed = (a: RoachSnap | undefined, b: RoachSnap) =>
  !a || a.s !== b.s || a.h !== b.h || a.l !== b.l || a.f !== b.f || a.ax !== b.ax || a.pt !== b.pt || Math.hypot(a.x - b.x, a.y - b.y) >= MOVE_EPS;

export class MatchSim {
  readonly score: Scoreboard;
  readonly bell: GoldenBell | null;
  readonly whims: WhimTracker;
  readonly solo: boolean;
  private readonly list = new Map<string, SimRoach>();
  /** Alvo atual de cada barata (uid do gato). */
  private readonly target = new Map<string, string>();
  private readonly sent = new Map<string, RoachSnap>();
  private removedSince: string[] = [];
  private lastT: number;
  private now = 0;
  private dawn = false;
  private spawnedCount = 0;
  private lastCats: SimCat[] = [];
  private readonly hordeCleared = new Set<number>();
  private readonly hordeEndSpawns: number[];
  /** Ninhadas ativas por uid da dona, com o gato que leva o crédito. */
  private readonly litters = new Map<string, { litter: Litter; cat: CatId }>();
  /** Nuvens de Pó das Asas no chão e nos móveis (spec 030). */
  private clouds: DustCloud[] = [];
  /** Último Pó das Asas mandado a cada gato (uid → s). */
  private readonly dustSent = new Map<string, number>();

  constructor(
    readonly plan: NightPlan,
    /** Baratas já tratadas até este tempo (retomada). */
    from = -Infinity,
    score?: Scoreboard,
    opts?: { solo?: boolean; bell?: Partial<BellState> | null },
  ) {
    this.lastT = from;
    this.score = score ?? new Scoreboard();
    this.solo = Boolean(opts?.solo);
    this.bell = this.solo ? null : GoldenBell.from(opts?.bell);
    this.whims = new WhimTracker(plan.seed, this.solo);
    let acc = 0;
    this.hordeEndSpawns = hordes(plan).map((h) => {
      acc += h.total;
      return acc;
    });
    if (from > -Infinity) this.spawnedCount = schedule(plan).filter((s) => s.at <= from).length;
  }

  /** Novo anfitrião: continua do último estado publicado. */
  static resume(
    plan: NightPlan,
    t: number,
    roaches: Record<string, RoachSnap>,
    score: Partial<ScoreJSON> | null,
    opts?: { solo?: boolean; bell?: Partial<BellState> | null },
  ): MatchSim {
    const sim = new MatchSim(plan, t, Scoreboard.from(score), opts);
    const byId = new Map(schedule(plan).map((s) => [s.id, s]));
    for (const [id, r] of Object.entries(roaches ?? {})) {
      const spawn = byId.get(id);
      if (!spawn || r.s === "dead" || r.s === "gone") continue;
      const sr = sim.add(id, spawn.entry, spawn.mob);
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

  roaches(): { id: string; mob: MobId; x: number; y: number; hp: number; level: Level }[] {
    return [...this.list.values()].map((r) => ({ id: r.id, mob: r.mob, x: r.ai.x, y: r.ai.y, hp: r.ai.hp, level: r.ai.level }));
  }

  /** Nuvens de pó vivas (spec 030). */
  dustClouds(): readonly DustCloud[] {
    return this.clouds;
  }

  /** Ninhada ativa de um jogador (spec 027). */
  litter(uid: string): Litter | undefined {
    return this.litters.get(uid)?.litter;
  }

  roach(id: string): MobAI | undefined {
    return this.list.get(id)?.ai;
  }

  private add(id: string, entry: EntryId, mob: MobId = "barata"): SimRoach {
    const e = entryOf(entry);
    const sr: SimRoach = { id, mob, entry: e, ai: createMobAI(getMob(mob), e.home, Math.random, e.at, { roam, respawn: false }) };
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
    this.lastCats = cats;
    for (const s of spawnsBetween(this.plan, this.lastT, t)) {
      this.add(s.id, s.entry, s.mob);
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

    const bellHolder = this.bell?.holder ?? null;
    const effectiveCats = bellHolder
      ? cats.map((c) =>
          c.uid === bellHolder
            ? { ...c, hidden: false, detection: c.detection + BELL_DETECTION_BONUS }
            : c,
        )
      : cats;

    const bites: Bite[] = [];
    const gone: string[] = [];
    for (const r of [...this.list.values()]) {
      const who = this.pick(r, effectiveCats, t);
      const view: CatView = who
        ? { x: who.x, y: who.y, detection: who.detection, hidden: who.hidden, airborne: who.airborne, level: who.level, shake: who.shake, inPlant: who.inPlant }
        : FAR;
      for (const e of r.ai.step(t, dt, view, world)) {
        if (e.type === "aggro" && who) this.target.set(r.id, who.uid);
        else if (e.type === "lost") this.target.delete(r.id);
        else if (e.type === "bite" && who) {
          bites.push({ to: who.uid, roach: r.id, kind: "bite", base: e.base });
          this.score.takeDamage(who.cat, e.base);
          this.whims.recordDamageTaken(who.cat, e.base);
        } else if (e.type === "charge_hit" && who) {
          bites.push({ to: who.uid, roach: r.id, kind: "charge", base: e.base, dir: e.dir, knockback: e.knockback });
          this.score.takeDamage(who.cat, e.base);
          this.whims.recordDamageTaken(who.cat, e.base);
        } else if (e.type === "dodge" && who) {
          bites.push({ to: who.uid, roach: r.id, kind: "dodge", base: 0 });
          this.score.dodge(who.cat);
          if (!who.hidden) this.whims.record("gato_arisco", who.cat, 1);
        } else if (e.type === "dust") this.clouds.push({ x: e.x, y: e.y, level: e.level, at: t, owner: r.id });
        else if (e.type === "gone") gone.push(r.id);
      }
      r.ai.x = clamp(r.ai.x, FLOOR_BOUNDS.x0, FLOOR_BOUNDS.x1);
      r.ai.y = clamp(r.ai.y, FLOOR_BOUNDS.y0, FLOOR_BOUNDS.y1);
    }
    for (const id of gone) this.remove(id);
    this.stepDust(t, cats, bites);
    this.stepLitters(t, cats);

    // Limpeza rápida de horda (+2/s restante antes da próxima hora)
    if (!this.dawn && this.list.size === 0 && t >= PREP_S) {
      const hIdx = Math.min(3, Math.floor((t - PREP_S) / HOUR_S));
      if (!this.hordeCleared.has(hIdx) && this.spawnedCount >= this.hordeEndSpawns[hIdx]) {
        this.hordeCleared.add(hIdx);
        const nextAt = PREP_S + (hIdx + 1) * HOUR_S;
        const remaining = Math.floor(nextAt - t);
        if (remaining > 0) this.score.addFastClear(remaining);
      }
    }

    // Guizo Dourado (multiplayer)
    let bellEvents: BellEvent[] = [];
    if (this.bell) {
      const bRes = this.bell.step(t, dt, cats);
      bellEvents = bRes.events;
      if (bRes.creditedCat && bRes.creditedSec > 0) this.score.addBellTime(bRes.creditedCat, bRes.creditedSec);
      if (bRes.finishBonusCat) this.score.awardBellFinish(bRes.finishBonusCat);
    }

    // Caprichos de Gato
    const wRes = this.whims.step(t, this.bell?.holderCat ?? null);
    if (wRes.finished && wRes.finished.completed) {
      for (const winnerCat of wRes.finished.winners) {
        this.score.awardWhim(winnerCat, wRes.finished.pointsAwarded);
      }
    }

    return { bites, gone, bellEvents, whimFinished: wRes.finished };
  }

  /**
   * Pó das Asas (spec 030): gato que pisa numa nuvem recebe uma mordida `dust`. O anfitrião
   * manda no máximo uma a cada 3 s por gato; quem decide tontura, imunidade e Muralha é o
   * próprio gato (DustGuard), como no resto do dano.
   */
  private stepDust(t: number, cats: SimCat[], bites: Bite[]): void {
    if (!this.clouds.length) return;
    this.clouds = this.clouds.filter((c) => cloudAlive(c, t));
    for (const c of cats) {
      if (c.fainted || c.airborne) continue;
      if (t - (this.dustSent.get(c.uid) ?? -Infinity) < DUST_BITE_EVERY_S) continue;
      const cloud = this.clouds.find((d) => cloudTouches(d, c, t));
      if (!cloud) continue;
      this.dustSent.set(c.uid, t);
      bites.push({ to: c.uid, roach: cloud.owner, kind: "dust", base: 0, stun: DUST_STUN_S });
    }
  }

  /** Patadas dos filhotes: dano com os atributos da Coraline e crédito para ela. */
  private stepLitters(t: number, cats: SimCat[]): void {
    if (!this.litters.size) return;
    const targets = [...this.list.values()].filter((r) => r.ai.alive).map((r) => ({ id: r.id, x: r.ai.x, y: r.ai.y, level: r.ai.level }));
    for (const [uid, { litter, cat }] of this.litters) {
      if (litter.done(t)) {
        this.litters.delete(uid);
        continue;
      }
      for (const s of litter.step(t, cats, targets)) {
        const target = this.list.get(s.target);
        const { damage, crit } = kittenDamage(mobReduction(getMob(target?.mob ?? "barata")));
        this.apply({ type: "hit", uid, cat, roach: s.target, dmg: damage, crit }, t);
      }
    }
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
    if (a.type === "tag") {
      const attacker = this.lastCats.find((c) => c.uid === a.uid);
      if (attacker && this.bell) this.bell.trySteal(now, attacker, this.lastCats);
      return;
    }
    if (a.type === "slipper_hit") {
      this.bell?.dropBySlipper(now, a.targetUid);
      return;
    }
    if (a.type === "mess_pts") {
      this.score.addMess(a.cat, a.pct);
      return;
    }
    if (a.type === "summon") {
      this.litters.set(a.uid, { litter: new Litter(a.uid, now, this.lastCats), cat: a.cat });
      return;
    }
    const r = this.list.get(a.roach);
    if (!r || !r.ai.alive) return;
    if (a.type === "hit") {
      const prevTarget = this.target.get(r.id);
      const dmg = Math.max(0, Math.min(a.dmg, r.ai.hp));
      this.score.damage(a.cat, dmg, a.crit);
      if (r.ai.damage(a.dmg, now)) {
        this.score.kill(a.cat, a.chinelo, r.mob);
        if (a.chinelo) this.whims.record("hora_do_chinelo", a.cat, 1);
        if (prevTarget && prevTarget !== a.uid) this.whims.record("anjo_da_guarda", a.cat, 1);
        this.remove(r.id);
      } else if (!this.target.has(r.id)) this.target.set(r.id, a.uid);
      return;
    }
    if (a.type === "status") {
      r.ai.flag(a.status, a.secs, now);
      if (a.status === "taunt") {
        this.target.set(r.id, a.uid);
        r.ai.aggro = true;
        this.score.taunt(a.cat);
      }
      this.whims.record("anjo_da_guarda", a.cat, 1);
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
      this.score.kill(null, false, r.mob);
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
