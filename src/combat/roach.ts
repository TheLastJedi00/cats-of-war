import type { Level } from "../data/house";
import { mobAttack, type Mob, type MobAnim, type MobAttack, type MobSide } from "../data/mobs";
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
}

export type RoachEvent =
  | { type: "aggro" }
  | { type: "lost" }
  | { type: "windup"; lane: Lane }
  | { type: "bite"; base: number }
  | { type: "charge_hit"; base: number; dir: Point; knockback: number }
  | { type: "dodge" }
  | { type: "respawn" };

export type RoachState = "wander" | "chase" | "bite_windup" | "windup" | "charge" | "recover" | "dead";
export type RoachStatus = "stun" | "blind" | "taunt";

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
export class RoachAI {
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

  constructor(
    readonly mob: Mob,
    readonly home: Point,
    private readonly rng: () => number = Math.random,
    /** Onde aparece (na entrada da sala); sem isso, em casa. */
    readonly entry: Point = home,
  ) {
    this.bite = mobAttack(mob, "mordida");
    this.charge = mobAttack(mob, "investida");
    this.x = entry.x;
    this.y = entry.y;
    this.hp = mob.stats.hp;
    this.wanderTo = { ...home };
  }

  get alive(): boolean {
    return this.state !== "dead";
  }

  get anim(): MobAnim {
    if (this.state === "dead") return "dead";
    if (this.lastNow < this.hurtUntil) return "hurt";
    if (this.state === "bite_windup") return "bite";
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

  step(now: number, dt: number, cat: CatView): RoachEvent[] {
    this.lastNow = now;
    this.moving = false;
    const ev: RoachEvent[] = [];

    if (this.state === "dead") {
      if (now - this.deadAt >= this.mob.respawnMs / 1000 - 1e-9) {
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

    this.updateAwareness(now, dt, d, touching, cat, ev);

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
          if (inMelee(this, cat, this.bite.range + 2)) ev.push({ type: "bite", base: this.bite.damageBase });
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
    if (touching && now >= this.biteReadyAt) {
      this.state = "bite_windup";
      this.t0 = now;
      this.face(toward.x);
      return;
    }
    const minR = this.charge.minRange ?? 0;
    if (d >= minR && d <= this.charge.range && now >= this.chargeReadyAt) {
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
    this.x = lane.from.x + (lane.to.x - lane.from.x) * p;
    this.y = lane.from.y + (lane.to.y - lane.from.y) * p;
    if (!this.resolved && (inLine(prev, this, this.charge.width ?? 16, cat) || dist(this, cat) <= (this.charge.width ?? 16) / 2 + HIT_PAD)) {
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
    if (p >= 1) {
      this.state = "recover";
      this.t0 = now;
      this.lane = null;
      this.chargeReadyAt = now + this.charge.cooldown;
    }
  }

  private wander(now: number, dt: number): void {
    const w = this.mob.wander;
    if (now >= this.wanderAt || dist(this, this.wanderTo) < 3) {
      this.wanderTo = { x: this.home.x + (this.rng() * 2 - 1) * w.rx, y: this.home.y + (this.rng() * 2 - 1) * w.ry };
      this.wanderAt = now + w.repickMs / 1000;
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

  private move(dir: Point, px: number): void {
    if (px <= 0) return;
    this.x += dir.x * px;
    this.y += dir.y * px;
    this.moving = true;
    this.face(dir.x);
  }

  private face(dx: number): void {
    if (Math.abs(dx) > 0.1) this.side = dx > 0 ? "right" : "left";
  }

  private respawn(now: number): void {
    this.x = this.home.x;
    this.y = this.home.y;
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
