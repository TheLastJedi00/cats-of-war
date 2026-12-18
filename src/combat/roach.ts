import type { Level } from "../data/house";
import { mobAttack, type Mob, type MobAnim, type MobAttack, type MobSide } from "../data/mobs";
import type { MobAI } from "./mobAI";
import { HIT_PAD, inLine, inMelee, type Point } from "./shapes";

/** O que a barata enxerga do gato. */
export interface CatView {
  x: number;
  y: number;
  /** Raio em que o gato é percebido (160 − Furtividade × 1,2). */
  detection: number;
  /** Camuflado ou invisível. */
  hidden: boolean;
  /** No ar durante o salto. */
  airborne: boolean;
  /** Altura do gato na sala (0 se não informada). */
  level?: Level;
  /** Folhas da planta tremendo aqui (o gato andou na folhagem). */
  shake?: Point | null;
  /** O gato está entre as folhas da planta. */
  inPlant?: boolean;
}

/** O que a barata sabe da sala (spec 008). Sem sala, tudo é chão livre. */
export interface RoachWorld {
  /** Altura do que está embaixo de (x, y), até `max`. */
  supportAt(x: number, y: number, max: number): Level;
  /** Não entra aqui (a toca). */
  blocked(x: number, y: number): boolean;
  /** Na luz da TV ligada. */
  lit(x: number, y: number, level: number): boolean;
  /** Na poça: anda na metade. */
  puddle(x: number, y: number): boolean;
  /**
   * Ponto no cone da TV ligada que atrai mobs voadores (spec 030); null/ausente com a TV
   * desligada. Necessário porque a luz só chega ao móvel baixo (`lit` é false no nível 2).
   */
  tvTarget?(): Point | null;
}

export const OPEN_WORLD: RoachWorld = { supportAt: () => 0, blocked: () => false, lit: () => false, puddle: () => false };

/** Escalar um móvel, s. */
export const CLIMB_S = 0.8;
/** Distância da planta em que a folha tremendo chama a barata, px. */
export const INVESTIGATE_PX = 200;
/** Na poça anda nesta fração da velocidade. */
const PUDDLE_SPEED = 0.5;
/** Fugindo da luz: mais rápida que perseguindo. */
const FLEE_SPEED = 1.3;
/** Passeio pela sala inteira: troca de ponto depois de tanto tempo, mesmo sem chegar, s. */
const ROAM_REPICK_S = 10;
/** Tentativas para achar um ponto de passeio fora da luz e da toca. */
const ROAM_TRIES = 8;

/** Partida (spec 009): passeio pela sala inteira e sem reaparecer. */
export interface RoachOptions {
  /** Sorteia um ponto da sala para passear. Sem isso, passeia perto de `home`. */
  roam?: () => Point;
  /** Derrotada volta pela entrada (treino). Padrão: true. */
  respawn?: boolean;
}

export type RoachEvent =
  | { type: "aggro" }
  | { type: "lost" }
  | { type: "windup"; lane: Lane }
  | { type: "bite"; base: number }
  | { type: "charge_hit"; base: number; dir: Point; knockback: number }
  | { type: "dodge" }
  | { type: "respawn" }
  | { type: "climb"; to: Level }
  | { type: "flee" }
  | { type: "investigate"; at: Point }
  /** Chegou na planta e o gato ainda estava lá: revela. */
  | { type: "found" }
  /** Amanheceu: saiu pela entrada. */
  | { type: "gone" }
  /** Spec 030: soltou uma nuvem de Pó das Asas em (x, y), no apoio `level`. */
  | { type: "dust"; x: number; y: number; level: Level };

/** Estados da IA dos mobs. `interrupted`: mergulho anulado por um golpe (mariposa, spec 030). */
export type RoachState = "wander" | "chase" | "bite_windup" | "windup" | "charge" | "recover" | "climb" | "investigate" | "leave" | "interrupted" | "dead" | "gone";
/** Lentidão (spec 027): Bola de Pelo e Sopro Protetor. */
export type RoachStatus = "stun" | "blind" | "taunt" | "slow";
/** Quanto a Lentidão tira da velocidade. */
export const SLOW_PCT = 0.35;

export interface Lane {
  from: Point;
  to: Point;
}

/** Piscar de dano, s. */
const HURT_S = 0.15;

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * IA da barata, sem Phaser: passeia perto de onde nasceu, percebe o gato pelo raio
 * de detecção dele, persegue, morde quem encosta e investe em linha reta.
 * Golpes em linha não acertam quem está no ar: o salto esquiva a investida.
 * O tempo vem de fora (`now`, em segundos).
 */
export class RoachAI implements MobAI {
  readonly bite: MobAttack;
  readonly charge: MobAttack;
  x: number;
  y: number;
  /** Altura na sala: 0 chão, 1 móvel baixo, 2 móvel alto. */
  level: Level = 0;
  hp: number;
  state: RoachState = "wander";
  aggro = false;
  side: MobSide = "left";
  lane: Lane | null = null;
  private t0 = 0;
  private biteReadyAt = 0;
  private chargeReadyAt = 0;
  private farFor = 0;
  private wanderTo: Point;
  private wanderAt = 0;
  private resolved = false;
  private moving = false;
  private deadAt = 0;
  private hurtUntil = 0;
  private lastNow = 0;
  private readonly until = new Map<RoachStatus, number>();
  private world: RoachWorld = OPEN_WORLD;
  private climbTo: Level = 0;
  private fleeing = false;
  private lookAt: Point | null = null;
  private exitTo: Point | null = null;

  constructor(
    readonly mob: Mob,
    readonly home: Point,
    private readonly rng: () => number = Math.random,
    /** Onde aparece (na entrada da sala); sem isso, em casa. */
    readonly entry: Point = home,
    private readonly opts: RoachOptions = {},
  ) {
    this.bite = mobAttack(mob, "mordida");
    this.charge = mobAttack(mob, "investida");
    this.x = entry.x;
    this.y = entry.y;
    this.hp = mob.stats.hp;
    this.wanderTo = { ...home };
  }

  get alive(): boolean {
    return this.state !== "dead" && this.state !== "gone";
  }

  /** Amanheceu: vai embora por `to`, sem ligar para os gatos. */
  leave(to: Point): void {
    if (!this.alive) return;
    this.state = "leave";
    this.exitTo = { ...to };
    this.aggro = false;
    this.lane = null;
    this.until.clear();
  }

  get anim(): MobAnim {
    if (this.state === "dead") return "dead";
    if (this.lastNow < this.hurtUntil) return "hurt";
    if (this.state === "bite_windup") return "bite";
    if (this.state === "climb") return "idle";
    if (this.state === "windup") return "windup";
    if (this.state === "charge") return "charge";
    return this.moving ? "run" : "idle";
  }

  has(s: RoachStatus, now: number): boolean {
    return (this.until.get(s) ?? 0) > now;
  }

  flag(s: RoachStatus, secs: number, now: number): void {
    if (!this.alive) return;
    this.until.set(s, Math.max(this.until.get(s) ?? 0, now + secs));
  }

  /** Aplica dano; devolve true se derrubou. Apanhar faz perceber o gato. */
  damage(amount: number, now: number): boolean {
    if (!this.alive) return false;
    this.lastNow = now;
    this.hp = Math.max(0, this.hp - amount);
    this.hurtUntil = now + HURT_S;
    this.aggro = true;
    this.farFor = 0;
    if (this.hp > 0) return false;
    this.state = "dead";
    this.deadAt = now;
    this.lane = null;
    this.until.clear();
    return true;
  }

  push(dx: number, dy: number, px: number): void {
    const k = Math.hypot(dx, dy) || 1;
    this.x += (dx / k) * px;
    this.y += (dy / k) * px;
  }

  step(now: number, dt: number, cat: CatView, world: RoachWorld = OPEN_WORLD): RoachEvent[] {
    this.world = world;
    this.lastNow = now;
    this.moving = false;
    const ev: RoachEvent[] = [];

    if (this.state === "gone") return ev;
    if (this.state === "leave") {
      const to = this.exitTo!;
      const d = dist(this, to);
      const px = this.mob.stats.chaseSpeed * dt;
      if (d <= px + 1) {
        this.x = to.x;
        this.y = to.y;
        this.state = "gone";
        ev.push({ type: "gone" });
      } else this.move({ x: (to.x - this.x) / d, y: (to.y - this.y) / d }, px, true);
      return ev;
    }
    if (this.state === "dead") {
      if (this.opts.respawn !== false && now - this.deadAt >= this.mob.respawnMs / 1000 - 1e-9) {
        this.respawn(now);
        ev.push({ type: "respawn" });
      }
      return ev;
    }

    const d = dist(this, cat);
    const touching = inMelee(this, cat, this.bite.range);

    if (this.has("stun", now)) {
      // Atordoada: para tudo. Cancela o aviso e a investida (a recarga conta igual).
      if (this.state === "windup" || this.state === "charge") this.chargeReadyAt = now + this.charge.cooldown;
      if (this.state !== "wander" && this.state !== "chase") this.state = this.aggro ? "chase" : "wander";
      this.lane = null;
      return ev;
    }

    // Luz da TV: foge para o lado mais perto que está no escuro.
    if (world.lit(this.x, this.y, this.level)) {
      if (!this.fleeing) ev.push({ type: "flee" });
      this.fleeing = true;
      if (this.state === "windup" || this.state === "charge") this.chargeReadyAt = now + this.charge.cooldown;
      this.lane = null;
      if (this.state !== "chase") this.state = "wander";
      this.move({ x: this.fleeSide(), y: 0 }, this.mob.stats.chaseSpeed * FLEE_SPEED * dt, true);
      return ev;
    }
    this.fleeing = false;

    if (this.state === "climb") {
      if (now - this.t0 >= CLIMB_S - 1e-9) {
        this.level = this.climbTo;
        this.state = "chase";
      }
      return ev;
    }

    this.updateAwareness(now, dt, d, touching, cat, ev);

    if (this.state === "wander" && !this.aggro && cat.shake && dist(this, cat.shake) <= INVESTIGATE_PX) {
      this.state = "investigate";
      this.lookAt = { ...cat.shake };
      ev.push({ type: "investigate", at: this.lookAt });
    }
    if (this.state === "investigate") {
      if (this.aggro) {
        // Encostou no gato entre as folhas: achou.
        if (cat.inPlant) ev.push({ type: "found" });
        this.state = "chase";
        this.lookAt = null;
      } else {
        const to = this.lookAt!;
        const dd = dist(this, to);
        if (dd > 4) this.move({ x: (to.x - this.x) / dd, y: (to.y - this.y) / dd }, Math.min(this.mob.stats.speed * dt, dd));
        else {
          if (cat.inPlant && dist(this, cat) < 90) ev.push({ type: "found" });
          this.state = "wander";
          this.wanderAt = 0;
          this.lookAt = null;
        }
        return ev;
      }
    }

    switch (this.state) {
      case "wander":
        if (this.aggro) {
          this.state = "chase";
          this.chase(now, d, touching, cat, ev);
        } else this.wander(now, dt);
        break;
      case "chase":
        if (!this.aggro) {
          this.state = "wander";
          this.wander(now, dt);
        } else this.chase(now, d, touching, cat, ev, dt);
        break;
      case "bite_windup":
        if (now - this.t0 >= this.bite.windupMs / 1000 - 1e-9) {
          this.biteReadyAt = now + this.bite.cooldown;
          if (inMelee(this, cat, this.bite.range + 2) && (cat.level ?? 0) === this.level) ev.push({ type: "bite", base: this.bite.damageBase });
          this.state = "chase";
        }
        break;
      case "windup":
        if (now - this.t0 >= this.charge.windupMs / 1000 - 1e-9) {
          this.state = "charge";
          this.t0 = now;
          this.resolved = false;
        }
        break;
      case "charge":
        this.dash(now, cat, ev);
        break;
      case "recover":
        if (now - this.t0 >= this.mob.recoverMs / 1000 - 1e-9) this.state = this.aggro ? "chase" : "wander";
        break;
    }
    return ev;
  }

  private updateAwareness(now: number, dt: number, d: number, touching: boolean, cat: CatView, ev: RoachEvent[]): void {
    const taunted = this.has("taunt", now);
    const lose = () => {
      this.aggro = false;
      this.farFor = 0;
      ev.push({ type: "lost" });
    };
    if (this.has("blind", now) && !taunted) {
      if (this.aggro) lose();
      return;
    }
    if (taunted) {
      if (!this.aggro) {
        this.aggro = true;
        ev.push({ type: "aggro" });
      }
      this.farFor = 0;
      return;
    }
    if (!this.aggro) {
      if ((!cat.hidden && d <= cat.detection) || touching) {
        this.aggro = true;
        this.farFor = 0;
        ev.push({ type: "aggro" });
      }
      return;
    }
    if (cat.hidden && !touching) return lose();
    this.farFor = d > this.mob.leash.range ? this.farFor + dt : 0;
    if (this.farFor >= this.mob.leash.ms / 1000 - 1e-9) lose();
  }

  private chase(now: number, d: number, touching: boolean, cat: CatView, ev: RoachEvent[], dt = 0): void {
    const toward = { x: (cat.x - this.x) / (d || 1), y: (cat.y - this.y) / (d || 1) };
    const catLevel = cat.level ?? 0;
    // Gato em cima de um móvel: chega embaixo e escala.
    if (catLevel > this.level && d < 140) {
      const s = this.world.supportAt(this.x, this.y, catLevel);
      if (s > this.level) {
        this.state = "climb";
        this.t0 = now;
        this.climbTo = s;
        ev.push({ type: "climb", to: s });
        return;
      }
    }
    const same = catLevel === this.level;
    if (touching && same && now >= this.biteReadyAt) {
      this.state = "bite_windup";
      this.t0 = now;
      this.face(toward.x);
      return;
    }
    const minR = this.charge.minRange ?? 0;
    if (same && d >= minR && d <= this.charge.range && now >= this.chargeReadyAt) {
      this.state = "windup";
      this.t0 = now;
      this.face(toward.x);
      const from = { x: this.x, y: this.y };
      this.lane = { from, to: { x: from.x + toward.x * this.charge.range, y: from.y + toward.y * this.charge.range } };
      ev.push({ type: "windup", lane: this.lane });
      return;
    }
    if (d > this.bite.range) this.move(toward, Math.min(this.mob.stats.chaseSpeed * dt, d - this.bite.range));
  }

  private dash(now: number, cat: CatView, ev: RoachEvent[]): void {
    const lane = this.lane!;
    const p = Math.min(1, (now - this.t0) / ((this.charge.dashMs ?? 300) / 1000));
    const prev = { x: this.x, y: this.y };
    const nx = lane.from.x + (lane.to.x - lane.from.x) * p;
    const ny = lane.from.y + (lane.to.y - lane.from.y) * p;
    const w = this.world;
    const stop = (this.level === 0 && w.blocked(nx, ny)) || (w.lit(nx, ny, this.level) && !w.lit(this.x, this.y, this.level));
    if (!stop) {
      this.x = nx;
      this.y = ny;
      this.settle();
    }
    if (!this.resolved && (cat.level ?? 0) === this.level && (inLine(prev, this, this.charge.width ?? 16, cat) || dist(this, cat) <= (this.charge.width ?? 16) / 2 + HIT_PAD)) {
      this.resolved = true;
      if (cat.airborne) ev.push({ type: "dodge" });
      else {
        const len = Math.hypot(lane.to.x - lane.from.x, lane.to.y - lane.from.y) || 1;
        ev.push({
          type: "charge_hit",
          base: this.charge.damageBase,
          dir: { x: (lane.to.x - lane.from.x) / len, y: (lane.to.y - lane.from.y) / len },
          knockback: this.charge.knockback ?? 0,
        });
      }
    }
    if (p >= 1 || stop) {
      this.state = "recover";
      this.t0 = now;
      this.lane = null;
      this.chargeReadyAt = now + this.charge.cooldown;
    }
  }

  private wander(now: number, dt: number): void {
    const w = this.mob.wander;
    if (now >= this.wanderAt || dist(this, this.wanderTo) < 3) {
      if (this.opts.roam) {
        this.wanderTo = this.roamPoint();
        this.wanderAt = now + ROAM_REPICK_S;
      } else {
        this.wanderTo = { x: this.home.x + (this.rng() * 2 - 1) * w.rx, y: this.home.y + (this.rng() * 2 - 1) * w.ry };
        this.wanderAt = now + w.repickMs / 1000;
      }
    }
    const d = dist(this, this.wanderTo);
    if (d < 1) return;
    const dir = { x: (this.wanderTo.x - this.x) / d, y: (this.wanderTo.y - this.y) / d };
    // Zigue-zague: desvia de lado e volta.
    const zig = Math.sin(now * 9) * 0.5;
    const z = { x: dir.x - zig * dir.y, y: dir.y + zig * dir.x };
    const k = Math.hypot(z.x, z.y) || 1;
    this.move({ x: z.x / k, y: z.y / k }, Math.min(this.mob.stats.speed * dt, d));
  }

  /** Ponto da sala para passear, fora da luz da TV e da toca. */
  private roamPoint(): Point {
    const w = this.world;
    let p = this.opts.roam!();
    for (let i = 1; i < ROAM_TRIES && (w.blocked(p.x, p.y) || w.lit(p.x, p.y, 0)); i++) p = this.opts.roam!();
    return { ...p };
  }

  /** Anda: não entra na toca nem na luz, anda devagar na poça e cai da borda. */
  private move(dir: Point, px: number, fleeing = false): void {
    if (px <= 0) return;
    const w = this.world;
    if (this.level === 0 && w.puddle(this.x, this.y)) px *= PUDDLE_SPEED;
    if (this.has("slow", this.lastNow)) px *= 1 - SLOW_PCT;
    const nx = this.x + dir.x * px;
    const ny = this.y + dir.y * px;
    this.face(dir.x);
    if (this.level === 0 && w.blocked(nx, ny)) return;
    if (!fleeing && w.lit(nx, ny, this.level) && !w.lit(this.x, this.y, this.level)) return;
    this.x = nx;
    this.y = ny;
    this.moving = true;
    this.settle();
  }

  private settle(): void {
    if (this.level === 0) return;
    const s = this.world.supportAt(this.x, this.y, this.level);
    if (s < this.level) this.level = s;
  }

  /** Lado mais perto fora da luz: -1 esquerda, 1 direita. */
  private fleeSide(): number {
    const w = this.world;
    for (let d = 20; d <= 600; d += 20) {
      if (!w.lit(this.x - d, this.y, this.level)) return -1;
      if (!w.lit(this.x + d, this.y, this.level)) return 1;
    }
    return -1;
  }

  private face(dx: number): void {
    if (Math.abs(dx) > 0.1) this.side = dx > 0 ? "right" : "left";
  }

  private respawn(now: number): void {
    this.x = this.entry.x;
    this.y = this.entry.y;
    this.level = 0;
    this.hp = this.mob.stats.hp;
    this.state = "wander";
    this.aggro = false;
    this.farFor = 0;
    this.lane = null;
    this.hurtUntil = 0;
    this.biteReadyAt = now;
    this.chargeReadyAt = now + 1;
    this.wanderAt = 0;
  }
}
