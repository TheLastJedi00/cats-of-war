import type { Level } from "../data/house";
import { mobAttack, type Mob, type MobAnim, type MobAttack, type MobSide } from "../data/mobs";
import type { DustDrop, MobAI } from "./mobAI";
import { OPEN_WORLD, SLOW_PCT, type CatView, type Lane, type RoachEvent, type RoachOptions, type RoachState, type RoachStatus, type RoachWorld } from "./roach";
import { HIT_PAD, inLine, type Point } from "./shapes";

/** Pó mais rápido perseguindo um gato a até tanto, px. */
export const MOTH_NEAR_PX = 160;
/** Intervalo do pó perseguindo de perto, s. */
export const MOTH_NEAR_DUST_S = 1.6;
/** Nos últimos tanto do aviso já desce ao nível do alvo (dá para interceptar), s. */
export const MOTH_DESCEND_S = 0.2;
/** Caída depois de ter o mergulho interrompido, s. */
export const MOTH_INTERRUPT_S = 0.8;
/** Mostra a animação do pó por tanto, s. */
const DUST_ANIM_S = 0.25;
/** Piscar de dano, s. */
const HURT_S = 0.15;
/** Passeio pela sala inteira: troca de ponto depois de tanto, s. */
const ROAM_REPICK_S = 6;
/** Zigue-zague em volta da luz da TV: raio, px. */
const TV_ORBIT = { rx: 46, ry: 22 };

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * IA da mariposa (spec 030), sem Phaser: voa na altura do móvel alto passando por cima de
 * tudo, solta Pó das Asas, é atraída pela luz da TV e mergulha até o nível do gato. Um golpe
 * durante o aviso ou o mergulho anula a investida e a derruba (`interrupted`); depois de
 * mergulhar fica parada no nível do gato (`recover`) antes de subir de novo.
 * `level` é a altura em que ela pode ser acertada agora.
 */
export class MothAI implements MobAI {
  readonly charge: MobAttack;
  readonly dust: MobAttack;
  readonly flyLevel: Level;
  x: number;
  y: number;
  level: Level;
  hp: number;
  state: RoachState = "wander";
  aggro = false;
  side: MobSide = "left";
  lane: Lane | null = null;
  /** Último pó solto (vai pela rede). */
  lastDust: DustDrop | null = null;
  /** Indo para a luz da TV agora. */
  attracted = false;
  private target: { x: number; y: number; level: Level } | null = null;
  private t0 = 0;
  private diveReadyAt = 0;
  private dustAt: number | null = null;
  private dustAnimUntil = 0;
  private drops: number[] = [];
  private farFor = 0;
  private wanderTo: Point;
  private wanderAt = 0;
  private resolved = false;
  private moving = false;
  private deadAt = 0;
  private hurtUntil = 0;
  private lastNow = 0;
  private orbit = 0;
  private readonly until = new Map<RoachStatus, number>();
  private world: RoachWorld = OPEN_WORLD;
  private exitTo: Point | null = null;

  constructor(
    readonly mob: Mob,
    readonly home: Point,
    private readonly rng: () => number = Math.random,
    readonly entry: Point = home,
    private readonly opts: RoachOptions = {},
  ) {
    this.charge = mobAttack(mob, "mergulho");
    this.dust = mobAttack(mob, "po-das-asas");
    this.flyLevel = mob.flyLevel ?? 2;
    this.level = this.flyLevel;
    this.x = entry.x;
    this.y = entry.y;
    this.hp = mob.stats.hp;
    this.wanderTo = { ...home };
    this.orbit = rng() * Math.PI * 2;
  }

  get alive(): boolean {
    return this.state !== "dead" && this.state !== "gone";
  }

  get anim(): MobAnim {
    if (this.state === "dead") return "dead";
    if (this.lastNow < this.hurtUntil || this.state === "interrupted") return "hurt";
    if (this.state === "windup") return "windup";
    if (this.state === "charge") return "charge";
    if (this.state === "recover") return "idle";
    if (this.lastNow < this.dustAnimUntil) return "bite";
    return this.moving ? "run" : "idle";
  }

  has(s: RoachStatus, now: number): boolean {
    return (this.until.get(s) ?? 0) > now;
  }

  flag(s: RoachStatus, secs: number, now: number): void {
    if (!this.alive) return;
    this.until.set(s, Math.max(this.until.get(s) ?? 0, now + secs));
  }

  leave(to: Point): void {
    if (!this.alive) return;
    this.state = "leave";
    this.exitTo = { ...to };
    this.aggro = false;
    this.lane = null;
    this.target = null;
    this.level = this.flyLevel;
    this.until.clear();
  }

  /** Dano; no aviso ou no mergulho, anula a investida e derruba a mariposa no nível do alvo. */
  damage(amount: number, now: number): boolean {
    if (!this.alive) return false;
    this.lastNow = now;
    if ((this.state === "windup" || this.state === "charge") && this.target) this.interrupt(now);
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
    if (this.dustAt === null) this.dustAt = now + this.dust.cooldown;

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
      } else this.fly({ x: (to.x - this.x) / d, y: (to.y - this.y) / d }, px);
      return ev;
    }
    if (this.state === "dead") {
      if (this.opts.respawn !== false && now - this.deadAt >= this.mob.respawnMs / 1000 - 1e-9) {
        this.respawn(now);
        ev.push({ type: "respawn" });
      }
      return ev;
    }

    // Atordoada: cancela o mergulho e cai no apoio abaixo até passar.
    if (this.has("stun", now)) {
      if (this.state === "windup" || this.state === "charge") this.diveReadyAt = now + this.charge.cooldown;
      if (this.state !== "interrupted" && this.state !== "recover") this.state = this.aggro ? "chase" : "wander";
      this.lane = null;
      this.target = null;
      this.level = world.supportAt(this.x, this.y, this.flyLevel);
      return ev;
    }

    const d = dist(this, cat);
    switch (this.state) {
      case "windup":
        if (now - this.t0 >= this.charge.windupMs / 1000 - MOTH_DESCEND_S - 1e-9) this.level = this.target!.level;
        if (now - this.t0 >= this.charge.windupMs / 1000 - 1e-9) {
          this.state = "charge";
          this.t0 = now;
          this.resolved = false;
        }
        return ev;
      case "charge":
        this.dive(now, cat, ev);
        return ev;
      case "recover":
        if (now - this.t0 >= this.mob.recoverMs / 1000 - 1e-9) this.rise();
        return ev;
      case "interrupted":
        if (now - this.t0 >= MOTH_INTERRUPT_S - 1e-9) this.rise();
        return ev;
    }

    // Voando (wander / chase): sempre na altura de voo.
    this.level = this.flyLevel;
    this.updateAwareness(now, dt, d, cat, ev);
    this.state = this.aggro ? "chase" : "wander";

    const taunted = this.has("taunt", now);
    const tv = taunted ? null : (world.tvTarget?.() ?? null);
    this.attracted = tv !== null;

    if (this.aggro && this.canDive(now, d)) {
      this.startDive(now, cat, ev);
      return ev;
    }
    if (tv) this.hoverAt(tv, now, dt);
    else if (this.aggro) this.chase(d, cat, dt);
    else this.wander(now, dt);

    this.maybeDust(now, d, ev);
    return ev;
  }

  private canDive(now: number, d: number): boolean {
    return now >= this.diveReadyAt && d >= (this.charge.minRange ?? 0) && d <= this.charge.range;
  }

  private startDive(now: number, cat: CatView, ev: RoachEvent[]): void {
    this.state = "windup";
    this.t0 = now;
    this.target = { x: cat.x, y: cat.y, level: (cat.level ?? 0) as Level };
    this.face(cat.x - this.x);
    this.lane = { from: { x: this.x, y: this.y }, to: { x: cat.x, y: cat.y } };
    ev.push({ type: "windup", lane: this.lane });
  }

  private dive(now: number, cat: CatView, ev: RoachEvent[]): void {
    const lane = this.lane!;
    const target = this.target!;
    const p = Math.min(1, (now - this.t0) / ((this.charge.dashMs ?? 320) / 1000));
    const prev = { x: this.x, y: this.y };
    this.x = lane.from.x + (lane.to.x - lane.from.x) * p;
    this.y = lane.from.y + (lane.to.y - lane.from.y) * p;
    this.level = target.level;
    this.moving = true;
    const w = this.charge.width ?? 20;
    if (!this.resolved && (cat.level ?? 0) === target.level && (inLine(prev, this, w, cat) || dist(this, cat) <= w / 2 + HIT_PAD)) {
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
      this.diveReadyAt = now + this.charge.cooldown;
    }
  }

  private interrupt(now: number): void {
    this.state = "interrupted";
    this.t0 = now;
    this.level = this.target!.level;
    this.lane = null;
    this.target = null;
    this.diveReadyAt = now + this.charge.cooldown;
  }

  private rise(): void {
    this.level = this.flyLevel;
    this.target = null;
    this.state = this.aggro ? "chase" : "wander";
  }

  private maybeDust(now: number, d: number, ev: RoachEvent[]): void {
    if (now < this.dustAt!) return;
    this.dustAt = now + (this.aggro && d <= MOTH_NEAR_PX ? MOTH_NEAR_DUST_S : this.dust.cooldown);
    const life = this.dust.lifeS ?? 2.5;
    this.drops = this.drops.filter((t) => now - t < life);
    if (this.drops.length >= (this.dust.maxClouds ?? 3)) return;
    this.drops.push(now);
    const level = this.world.supportAt(this.x, this.y, this.flyLevel);
    this.lastDust = { x: Math.round(this.x), y: Math.round(this.y), level, t: now };
    this.dustAnimUntil = now + DUST_ANIM_S;
    ev.push({ type: "dust", x: this.lastDust.x, y: this.lastDust.y, level });
  }

  private updateAwareness(now: number, dt: number, d: number, cat: CatView, ev: RoachEvent[]): void {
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
      if (!cat.hidden && d <= cat.detection) {
        this.aggro = true;
        this.farFor = 0;
        ev.push({ type: "aggro" });
      }
      return;
    }
    if (cat.hidden) return lose();
    this.farFor = d > this.mob.leash.range ? this.farFor + dt : 0;
    if (this.farFor >= this.mob.leash.ms / 1000 - 1e-9) lose();
  }

  /** Persegue por cima de tudo; perto demais para mergulhar, recua um pouco. */
  private chase(d: number, cat: CatView, dt: number): void {
    const toward = { x: (cat.x - this.x) / (d || 1), y: (cat.y - this.y) / (d || 1) };
    const minR = this.charge.minRange ?? 0;
    const speed = this.mob.stats.chaseSpeed * dt;
    if (d < minR) this.fly({ x: -toward.x, y: -toward.y }, Math.min(speed, minR - d));
    else if (d > minR + 24) this.fly(toward, Math.min(speed, d - minR - 24));
    this.face(toward.x);
  }

  /** Zigue-zague em volta do ponto da TV. */
  private hoverAt(tv: Point, now: number, dt: number): void {
    this.orbit += dt * 2.2;
    const to = { x: tv.x + Math.cos(this.orbit) * TV_ORBIT.rx, y: tv.y + Math.sin(this.orbit * 1.7) * TV_ORBIT.ry };
    const d = dist(this, to);
    if (d > 1) this.fly({ x: (to.x - this.x) / d, y: (to.y - this.y) / d }, Math.min(this.mob.stats.speed * dt, d));
    this.wanderAt = now;
  }

  private wander(now: number, dt: number): void {
    const w = this.mob.wander;
    if (now >= this.wanderAt || dist(this, this.wanderTo) < 3) {
      if (this.opts.roam) {
        this.wanderTo = { ...this.opts.roam() };
        this.wanderAt = now + ROAM_REPICK_S;
      } else {
        this.wanderTo = { x: this.home.x + (this.rng() * 2 - 1) * w.rx, y: this.home.y + (this.rng() * 2 - 1) * w.ry };
        this.wanderAt = now + w.repickMs / 1000;
      }
    }
    const d = dist(this, this.wanderTo);
    if (d < 1) return;
    const dir = { x: (this.wanderTo.x - this.x) / d, y: (this.wanderTo.y - this.y) / d };
    // Voo errático: desvia de lado e volta.
    const zig = Math.sin(now * 6) * 0.7;
    const z = { x: dir.x - zig * dir.y, y: dir.y + zig * dir.x };
    const k = Math.hypot(z.x, z.y) || 1;
    this.fly({ x: z.x / k, y: z.y / k }, Math.min(this.mob.stats.speed * dt, d));
  }

  /** Voa: ignora toca, poças e luz (passa por cima de tudo). */
  private fly(dir: Point, px: number): void {
    if (px <= 0) return;
    if (this.has("slow", this.lastNow)) px *= 1 - SLOW_PCT;
    this.x += dir.x * px;
    this.y += dir.y * px;
    this.face(dir.x);
    this.moving = true;
  }

  private face(dx: number): void {
    if (Math.abs(dx) > 0.1) this.side = dx > 0 ? "right" : "left";
  }

  private respawn(now: number): void {
    this.x = this.entry.x;
    this.y = this.entry.y;
    this.level = this.flyLevel;
    this.hp = this.mob.stats.hp;
    this.state = "wander";
    this.aggro = false;
    this.farFor = 0;
    this.lane = null;
    this.target = null;
    this.hurtUntil = 0;
    this.diveReadyAt = now + 1;
    this.dustAt = now + this.dust.cooldown;
    this.drops = [];
    this.wanderAt = 0;
  }
}
