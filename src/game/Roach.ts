import Phaser from "phaser";
import { playSfx, ROACH_SFX_GAIN } from "../audio/sounds";
import type { MobAI } from "../combat/mobAI";
import { createMobAI } from "../combat/mobFactory";
import type { CatView, Lane, RoachEvent, RoachState, RoachWorld } from "../combat/roach";
import type { Point } from "../combat/shapes";
import { MOB_ANIM_IDS, MOB_ANIMS, mobReduction, mobSpriteUrl, type Mob, type MobAnim, type MobSide } from "../data/mobs";
import { LEVEL_Z, type Level } from "../data/house";
import type { HouseMap } from "./HouseMap";
import { GROUND_KEY } from "./hd/castShadows";
import { makeLabel, puff } from "./scene";
import { Bleed, isAiStatus, TARGET_STATUSES, type Target, type TargetStatus } from "./targets";

const sheet = (id: string, anim: MobAnim, side: MobSide) => `mob:${id}:${anim}:${side}`;
const SIDES: MobSide[] = ["right", "left"];

/** Carrega as spritesheets de um mob (chamar no preload). */
export function preloadMob(scene: Phaser.Scene, id: string): void {
  for (const a of MOB_ANIM_IDS) for (const s of SIDES) scene.load.spritesheet(sheet(id, a, s), mobSpriteUrl(id, a, s), { frameWidth: 32, frameHeight: 32 });
}

function createAnims(scene: Phaser.Scene, id: string): void {
  for (const a of MOB_ANIM_IDS)
    for (const s of SIDES) {
      const key = sheet(id, a, s);
      if (scene.anims.exists(key)) continue;
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(key, { start: 0, end: MOB_ANIMS[a].frames - 1 }),
        frameRate: MOB_ANIMS[a].fps,
        repeat: a === "dead" || a === "hurt" ? 0 : -1,
      });
    }
}

/** O que o desenho precisa saber de uma barata (da IA local ou da rede). */
export interface RoachView {
  x: number;
  y: number;
  level: Level;
  hp: number;
  anim: MobAnim;
  side: MobSide;
  state: RoachState;
  lane: Lane | null;
}

/** Sprite, sombra, barra de HP, ícones e o aviso da investida de uma barata. */
export class RoachSprite {
  readonly top = 26;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly warn: Phaser.GameObjects.Graphics;
  private readonly bang: Phaser.GameObjects.Text;
  private readonly icons: Phaser.GameObjects.Image[];
  private shownAnim = "";
  /** Voador (mariposa, spec 030): sombra no apoio abaixo e balanço do voo. */
  private readonly flying: boolean;

  constructor(
    scene: Phaser.Scene,
    private readonly mob: Mob,
    at: Point,
    private readonly map: HouseMap,
    private readonly charge: { width?: number },
  ) {
    createAnims(scene, mob.id);
    this.flying = Boolean(mob.flying);
    this.shadow = scene.add.image(at.x, at.y, "shadow").setOrigin(0.5, 0.5);
    this.sprite = scene.add.sprite(at.x, at.y, sheet(mob.id, "idle", "left")).setOrigin(0.5, 1);
    this.bar = scene.add.graphics().setDepth(10000);
    this.warn = scene.add.graphics().setDepth(3);
    this.bang = scene.add
      .text(0, 0, "!", { fontFamily: "VT323", fontSize: "20px", color: "#f26368", stroke: "#0b0a14", strokeThickness: 3, resolution: 4 })
      .setOrigin(0.5, 1)
      .setDepth(10002)
      .setVisible(false);
    this.icons = TARGET_STATUSES.map((_, i) => scene.add.image(0, 0, "status", i).setVisible(false));
  }

  /** Desenha `v`; `fade` some com a barata derrotada; `active` são os ícones de status. */
  render(v: RoachView, now: number, fade: number, alive: boolean, active: number[]): void {
    const x = Math.round(v.x);
    const y = Math.round(v.y);
    const key = sheet(this.mob.id, v.anim, v.side);
    if (this.shownAnim !== key) {
      this.shownAnim = key;
      this.sprite.play(key);
    }
    const z = LEVEL_Z[v.level];
    const depth = this.map.sortY(v.x, v.y, v.level) + 0.6;
    if (this.flying) {
      // Sombra no tampo/chão embaixo; o corpo balança no ar enquanto voa.
      const below = this.map.terrain.supportAt(v.x, v.y, v.level).level;
      const bob = alive && v.level > below ? Math.round(Math.sin(now * 7) * 2) : 0;
      const zs = LEVEL_Z[below];
      const high = (z - zs) / 40;
      this.sprite.setPosition(x, y + 2 - z + bob).setDepth(depth).setAlpha(fade);
      // Sombra do Falso 3D no tampo/chão embaixo, esmaecendo com a altura do voo.
      this.sprite.setData(GROUND_KEY, { y: y - zs, lift: Math.max(0, z - zs - bob) });
      this.shadow
        .setPosition(x, y - zs)
        .setDepth(this.map.sortY(v.x, v.y, below) + 0.55)
        .setAlpha(fade * Math.max(0.35, 1 - high * 0.5))
        .setScale(Math.max(0.6, 1 - high * 0.3), Math.max(0.5, 0.9 - high * 0.3));
    } else {
      this.sprite.setPosition(x, y + 2 - z).setDepth(depth).setAlpha(fade);
      this.shadow.setPosition(x, y - z).setDepth(depth - 0.05).setAlpha(fade).setScale(1.1, 1);
    }

    // Aviso da investida: faixa vermelha piscando no chão e "!" em cima.
    this.warn.clear();
    const lane = v.lane;
    if (lane && (v.state === "windup" || v.state === "charge")) {
      const a = v.state === "windup" ? 0.3 + 0.2 * Math.sin(now * 30) : 0.22;
      this.warn.lineStyle(this.charge.width ?? 16, 0xf26368, a).lineBetween(lane.from.x, lane.from.y - 2, lane.to.x, lane.to.y - 2);
    }
    this.bang.setVisible(v.state === "windup" && Math.floor(now * 8) % 2 === 0).setPosition(x, y - z - this.top - 4);

    this.bar.clear();
    if (alive) {
      const bw = 18;
      const bx = x - bw / 2;
      const by = y - z - this.top;
      const p = Math.max(0, v.hp) / this.mob.stats.hp;
      this.bar.fillStyle(0x0b0a14, 0.9).fillRect(bx - 1, by - 1, bw + 2, 4);
      this.bar.fillStyle(0x3a3458).fillRect(bx, by, bw, 2);
      this.bar.fillStyle(0xf26368).fillRect(bx, by, Math.round(bw * p), 2);
    }

    this.icons.forEach((icon) => icon.setVisible(false));
    active.forEach((i, n) => {
      this.icons[i]
        .setVisible(true)
        .setPosition(x - ((active.length - 1) * 8) / 2 + n * 8, y - z - this.top - 10)
        .setDepth(10001);
    });
  }

  destroy(): void {
    for (const o of [this.sprite, this.shadow, this.bar, this.warn, this.bang, ...this.icons]) o.destroy();
  }
}

/** "INTERROMPIDA!" subindo e sumindo em cima da mariposa (spec 030). */
export function interruptedLabel(scene: Phaser.Scene, x: number, y: number): void {
  const t = makeLabel(scene, "INTERROMPIDA!", "#ffd166").setPosition(Math.round(x), Math.round(y)).setDepth(10003);
  scene.tweens.add({ targets: t, y: y - 18, alpha: 0, duration: 900, ease: "Quad.easeOut", onComplete: () => t.destroy() });
}

/** Texto do log ao derrotar um mob (concorda com o gênero do nome). */
export const defeatedWord = (mob: Mob): string => (mob.id === "barata" || mob.id === "mariposa" ? "derrotada" : "derrotado");

/** Ícones de status ativos (índices em TARGET_STATUSES). */
export function activeIcons(until: Map<TargetStatus, number>, now: number): number[] {
  return TARGET_STATUSES.map((s, i) => [s, i] as const)
    .filter(([s]) => (until.get(s) ?? 0) > now)
    .map(([, i]) => i);
}

/** Mob no campo de treino: a IA pura (RoachAI ou MothAI) + o desenho (RoachSprite). */
export class Roach implements Target {
  readonly ai: MobAI;
  readonly name: string;
  readonly reduction: number;
  readonly top = 26;
  readonly defeatText: string;
  ghostHitAt = 0;
  private readonly view: RoachSprite;
  private readonly until = new Map<TargetStatus, number>();
  private readonly bleed = new Bleed();
  private deadAt = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly mob: Mob,
    at: Point,
    home: Point,
    map: HouseMap,
  ) {
    this.ai = createMobAI(mob, home, Math.random, at);
    this.name = mob.name;
    this.reduction = mobReduction(mob);
    this.defeatText = `<b>${mob.name}</b> ${defeatedWord(mob)}. Outra entra em ${(mob.respawnMs / 1000).toLocaleString("pt-BR")} s.`;
    this.view = new RoachSprite(scene, mob, home, map, this.ai.charge);
    puff(scene, home.x, home.y - 6);
    this.render(0);
  }

  get alive(): boolean {
    return this.ai.alive;
  }
  /** Altura em que está (sobe nos móveis atrás do gato). */
  get level(): Level {
    return this.ai.level;
  }
  get x(): number {
    return this.ai.x;
  }
  set x(v: number) {
    this.ai.x = v;
  }
  get y(): number {
    return this.ai.y;
  }
  set y(v: number) {
    this.ai.y = v;
  }

  damage(amount: number, now: number): boolean {
    const diving = this.ai.state === "windup" || this.ai.state === "charge";
    const killed = this.ai.damage(amount, now);
    if (!killed && diving && this.ai.state === "interrupted") {
      interruptedLabel(this.scene, this.x, this.y - LEVEL_Z[this.level] - this.top - 6);
      playSfx("moth_interrupt", { gain: ROACH_SFX_GAIN });
    }
    if (killed) {
      this.deadAt = now;
      this.until.clear();
      this.bleed.clear();
    }
    return killed;
  }

  push(dx: number, dy: number, px: number): void {
    if (this.alive) this.ai.push(dx, dy, px);
  }

  has(s: TargetStatus, now: number): boolean {
    return (this.until.get(s) ?? 0) > now;
  }

  flag(s: TargetStatus, secs: number, now: number): void {
    if (!this.alive) return;
    this.until.set(s, Math.max(this.until.get(s) ?? 0, now + secs));
    if (isAiStatus(s)) this.ai.flag(s, secs, now);
  }

  startBleed(now: number): void {
    if (!this.alive) return;
    this.bleed.start(now);
    this.flag("bleed", 2, now);
  }

  /** Um quadro: IA, sangramento e desenho. Devolve os eventos da IA e o dano de sangramento. */
  update(now: number, dt: number, cat: CatView, bounds: { x0: number; y0: number; x1: number; y1: number }, world?: RoachWorld): { events: RoachEvent[]; bleed: number } {
    const events = this.ai.step(now, dt, cat, world);
    if (events.some((e) => e.type === "respawn")) puff(this.scene, this.x, this.y - 6);
    this.ai.x = Phaser.Math.Clamp(this.ai.x, bounds.x0, bounds.x1);
    this.ai.y = Phaser.Math.Clamp(this.ai.y, bounds.y0, bounds.y1);
    const bleed = this.alive ? this.bleed.tick(now) : 0;
    this.render(now);
    return { events, bleed };
  }

  destroy(): void {
    this.view.destroy();
  }

  private render(now: number): void {
    const fade = this.alive ? 1 : Math.max(0, 1 - (now - this.deadAt) / (this.mob.respawnMs / 1000));
    this.view.render(this.ai, now, fade, this.alive, activeIcons(this.until, now));
  }
}
