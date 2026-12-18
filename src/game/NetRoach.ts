import type Phaser from "phaser";
import { mobAttackSoundId, playSfx, ROACH_SFX_GAIN } from "../audio/sounds";
import { LEVEL_Z, type Level } from "../data/house";
import { mobReduction, type Mob, type MobAnim } from "../data/mobs";
import type { RoachSnap, SimStatus } from "../match/sim";
import type { HouseMap } from "./HouseMap";
import { DustFx } from "./DustFx";
import { activeIcons, interruptedLabel, RoachSprite, type RoachView } from "./Roach";
import { puff } from "./scene";
import { Bleed, isAiStatus, type Target, type TargetStatus } from "./targets";

/** O que a barata da rede manda ao anfitrião quando apanha. */
export interface RoachSink {
  hit(id: string, dmg: number, chinelo?: boolean): void;
  status(id: string, status: SimStatus, secs: number): void;
  push(id: string, dx: number, dy: number, px: number): void;
}

/** Suavização da posição recebida (por s). */
const FOLLOW = 12;
/** Longe demais da última posição: pula direto. */
const SNAP_PX = 80;
const HURT_S = 0.15;
/** Prevista derrotada e ainda viva no anfitrião depois disso: o golpe se perdeu. */
const REVIVE_S = 1.5;
/** Mostra a animação do Pó das Asas por tanto, s. */
const DUST_ANIM_S = 0.25;
/** Ataque em linha de cada mob (investida da barata, mergulho da mariposa). */
const lineAttack = (mob: Mob) => mob.attacks.find((a) => a.shape === "line" || a.shape === "dive") ?? mob.attacks[0];

/**
 * Barata da partida (spec 009): quem decide é o anfitrião; aqui ela só é desenhada,
 * seguindo o último estado recebido. Golpes do jogador viram ações para o anfitrião, e o
 * dano aparece na hora (previsto), sem esperar a resposta.
 */
export class NetRoach implements Target {
  readonly name: string;
  readonly reduction: number;
  readonly top = 26;
  readonly defeatText: string;
  ghostHitAt = 0;
  private readonly sprite: RoachSprite;
  private readonly until = new Map<TargetStatus, number>();
  private readonly bleed = new Bleed();
  private readonly view: RoachView;
  private target: RoachSnap;
  /** HP previsto: o recebido menos o que este jogador já bateu e ainda não voltou. */
  private predicted: number;
  private killedAt = -1;
  private hurtUntil = 0;
  private moving = false;
  private last = { x: 0, y: 0 };
  private dustAnimUntil = 0;
  /** Nuvens de pó desta mariposa (só desenho). */
  private readonly clouds: DustFx[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    readonly id: string,
    readonly mob: Mob,
    snap: RoachSnap,
    private readonly map: HouseMap,
    private readonly sink: RoachSink,
  ) {
    this.name = mob.name;
    this.reduction = mobReduction(mob);
    this.defeatText = `<b>${mob.name}</b> derrotada: +${mob.points}.`;
    this.target = snap;
    this.predicted = snap.h;
    this.view = { x: snap.x, y: snap.y, level: snap.l, hp: snap.h, anim: "idle", side: snap.f ? "right" : "left", state: snap.s, lane: null };
    this.last = { x: snap.x, y: snap.y };
    this.sprite = new RoachSprite(scene, mob, snap, map, lineAttack(mob));
    puff(scene, snap.x, snap.y - 6);
  }

  get alive(): boolean {
    return this.killedAt < 0;
  }
  get level(): Level {
    return this.view.level;
  }
  get x(): number {
    return this.view.x;
  }
  set x(v: number) {
    this.view.x = v;
  }
  get y(): number {
    return this.view.y;
  }
  set y(v: number) {
    this.view.y = v;
  }

  /** Estado novo vindo do anfitrião. */
  receive(snap: RoachSnap, now: number): void {
    if (snap.h < this.target.h) this.hurtUntil = now + HURT_S;
    if (snap.s !== this.target.s) this.stateSound(snap);
    // Spec 030: Pó das Asas novo (o anfitrião manda o último pó: px, py, pl, pt).
    if (snap.pt !== undefined && snap.pt !== this.target.pt && snap.px !== undefined && snap.py !== undefined) {
      this.clouds.push(new DustFx(this.scene, snap.px, snap.py, snap.pl ?? 0, now, this.map));
      this.dustAnimUntil = now + DUST_ANIM_S;
      const id = mobAttackSoundId(this.mob.id, "po-das-asas");
      if (id) playSfx(id, { gain: ROACH_SFX_GAIN });
    }
    // O HP só cai: o previsto fica com o menor entre o que este jogador já bateu e o recebido.
    this.predicted = Math.min(this.predicted, snap.h);
    // Prevista derrotada, mas o anfitrião segue mandando: ela não caiu (golpe perdido). Volta.
    if (!this.alive && now - this.killedAt > REVIVE_S) {
      this.killedAt = -1;
      this.predicted = snap.h;
    }
    this.target = snap;
  }

  private stateSound(snap: RoachSnap): void {
    const play = (id: Parameters<typeof playSfx>[0] | null) => id && playSfx(id, { gain: ROACH_SFX_GAIN });
    if (this.mob.id === "mariposa") {
      if (snap.s === "windup") play("moth_dive_warn");
      else if (snap.s === "charge") play(mobAttackSoundId("mariposa", "mergulho"));
      else if (snap.s === "interrupted") {
        play("moth_interrupt");
        interruptedLabel(this.scene, snap.x, snap.y - LEVEL_Z[snap.l] - this.top - 6);
      }
      return;
    }
    if (snap.s === "charge") play(mobAttackSoundId(this.mob.id, "investida"));
    else if (snap.s === "bite_windup") play(mobAttackSoundId(this.mob.id, "mordida"));
  }

  /** Saiu da partida (derrotada ou foi embora). */
  vanish(now: number): void {
    if (this.killedAt < 0) this.killedAt = now;
  }

  damage(amount: number, now: number): boolean {
    if (!this.alive) return false;
    this.sink.hit(this.id, amount);
    return this.predict(amount, now);
  }

  /** Esmagada pelo chinelo. */
  crush(dmg: number, now: number): boolean {
    if (!this.alive) return false;
    this.sink.hit(this.id, dmg, true);
    return this.predict(dmg, now);
  }

  private predict(amount: number, now: number): boolean {
    this.predicted -= amount;
    this.hurtUntil = now + HURT_S;
    if (this.predicted > 0) return false;
    this.killedAt = now;
    this.until.clear();
    this.bleed.clear();
    return true;
  }

  push(dx: number, dy: number, px: number): void {
    if (!this.alive) return;
    this.sink.push(this.id, dx, dy, px);
    const k = Math.hypot(dx, dy) || 1;
    this.view.x += (dx / k) * px;
    this.view.y += (dy / k) * px;
  }

  has(s: TargetStatus, now: number): boolean {
    return (this.until.get(s) ?? 0) > now;
  }

  flag(s: TargetStatus, secs: number, now: number): void {
    if (!this.alive) return;
    this.until.set(s, Math.max(this.until.get(s) ?? 0, now + secs));
    if (isAiStatus(s)) this.sink.status(this.id, s, secs);
  }

  startBleed(now: number): void {
    if (!this.alive) return;
    this.bleed.start(now);
    this.flag("bleed", 2, now);
  }

  /** Um quadro: segue o estado recebido e desenha. Devolve o dano de sangramento deste quadro. */
  update(now: number, dt: number): number {
    const t = this.target;
    const v = this.view;
    if (Math.hypot(t.x - v.x, t.y - v.y) > SNAP_PX) {
      v.x = t.x;
      v.y = t.y;
    } else {
      const k = Math.min(1, dt * FOLLOW);
      v.x += (t.x - v.x) * k;
      v.y += (t.y - v.y) * k;
    }
    const speed = dt > 0 ? Math.hypot(v.x - this.last.x, v.y - this.last.y) / dt : 0;
    this.moving = speed > 8;
    this.last = { x: v.x, y: v.y };
    v.level = t.l;
    v.side = t.f ? "right" : "left";
    v.state = t.s;
    v.hp = Math.max(0, Math.min(t.h, this.predicted));
    v.lane = t.ax !== undefined && t.ay !== undefined && t.bx !== undefined && t.by !== undefined ? { from: { x: t.ax, y: t.ay }, to: { x: t.bx, y: t.by } } : null;
    v.anim = this.animFor(now);
    for (let i = this.clouds.length - 1; i >= 0; i--) if (!this.clouds[i].update(now)) this.clouds.splice(i, 1);
    const fade = this.alive ? 1 : Math.max(0, 1 - (now - this.killedAt) / 0.6);
    this.sprite.render(v, now, fade, this.alive, activeIcons(this.until, now));
    return this.alive ? this.bleed.tick(now) : 0;
  }

  /** Já sumiu de vez (pode ser apagada). */
  faded(now: number): boolean {
    return !this.alive && now - this.killedAt > 0.6;
  }

  destroy(): void {
    this.sprite.destroy();
    for (const c of this.clouds) c.destroy();
    this.clouds.length = 0;
  }

  private animFor(now: number): MobAnim {
    if (!this.alive) return "dead";
    if (now < this.hurtUntil || this.view.state === "interrupted") return "hurt";
    switch (this.view.state) {
      case "bite_windup":
        return "bite";
      case "windup":
        return "windup";
      case "charge":
        return "charge";
      case "climb":
      case "recover":
        return "idle";
    }
    if (now < this.dustAnimUntil) return "bite";
    return this.moving ? "run" : "idle";
  }
}
