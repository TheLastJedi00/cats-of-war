import Phaser from "phaser";
import { RoachAI, type CatView, type RoachEvent, type RoachWorld } from "../combat/roach";
import type { Point } from "../combat/shapes";
import { MOB_ANIM_IDS, MOB_ANIMS, mobReduction, mobSpriteUrl, type Mob, type MobAnim, type MobSide } from "../data/mobs";
import { LEVEL_Z, type Level } from "../data/house";
import type { HouseMap } from "./HouseMap";
import { puff } from "./scene";
import { Bleed, TARGET_STATUSES, type Target, type TargetStatus } from "./targets";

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

/** Barata no campo de treino: a IA pura (RoachAI) + sprite, sombra, HP, ícones e o aviso da investida. */
export class Roach implements Target {
  readonly ai: RoachAI;
  readonly name: string;
  readonly reduction: number;
  readonly top = 26;
  readonly defeatText: string;
  ghostHitAt = 0;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics;
  private readonly warn: Phaser.GameObjects.Graphics;
  private readonly bang: Phaser.GameObjects.Text;
  private readonly icons: Phaser.GameObjects.Image[];
  private readonly until = new Map<TargetStatus, number>();
  private readonly bleed = new Bleed();
  private shownAnim = "";
  private deadAt = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly mob: Mob,
    at: Point,
    home: Point,
    private readonly map: HouseMap,
  ) {
    createAnims(scene, mob.id);
    this.ai = new RoachAI(mob, home, Math.random, at);
    this.name = mob.name;
    this.reduction = mobReduction(mob);
    this.defeatText = `<b>${mob.name}</b> derrotada. Outra entra em ${(mob.respawnMs / 1000).toLocaleString("pt-BR")} s.`;
    this.shadow = scene.add.image(home.x, home.y, "shadow").setOrigin(0.5, 0.5);
    this.sprite = scene.add.sprite(home.x, home.y, sheet(mob.id, "idle", "left")).setOrigin(0.5, 1);
    this.bar = scene.add.graphics().setDepth(10000);
    this.warn = scene.add.graphics().setDepth(3);
    this.bang = scene.add
      .text(0, 0, "!", { fontFamily: "VT323", fontSize: "20px", color: "#f26368", stroke: "#0b0a14", strokeThickness: 3, resolution: 4 })
      .setOrigin(0.5, 1)
      .setDepth(10002)
      .setVisible(false);
    this.icons = TARGET_STATUSES.map((_, i) => scene.add.image(0, 0, "status", i).setVisible(false));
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
    const killed = this.ai.damage(amount, now);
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

  flag(s: TargetStatus, secs: number, now: number): void {
    if (!this.alive) return;
    this.until.set(s, Math.max(this.until.get(s) ?? 0, now + secs));
    if (s === "stun" || s === "blind" || s === "taunt") this.ai.flag(s, secs, now);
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
    for (const o of [this.sprite, this.shadow, this.bar, this.warn, this.bang, ...this.icons]) o.destroy();
  }

  private render(now: number): void {
    const ai = this.ai;
    const x = Math.round(ai.x);
    const y = Math.round(ai.y);
    const key = sheet(this.mob.id, ai.anim, ai.side);
    if (this.shownAnim !== key) {
      this.shownAnim = key;
      this.sprite.play(key);
    }
    const fade = this.alive ? 1 : Math.max(0, 1 - (now - this.deadAt) / (this.mob.respawnMs / 1000));
    const z = LEVEL_Z[ai.level];
    const depth = this.map.sortY(ai.x, ai.y, ai.level) + 0.6;
    this.sprite.setPosition(x, y + 2 - z).setDepth(depth).setAlpha(fade);
    this.shadow.setPosition(x, y - z).setDepth(depth - 0.05).setAlpha(fade).setScale(1.1, 1);

    // Aviso da investida: faixa vermelha piscando no chão e "!" em cima.
    this.warn.clear();
    const lane = ai.lane;
    if (lane && (ai.state === "windup" || ai.state === "charge")) {
      const a = ai.state === "windup" ? 0.3 + 0.2 * Math.sin(now * 30) : 0.22;
      this.warn.lineStyle(ai.charge.width ?? 16, 0xf26368, a).lineBetween(lane.from.x, lane.from.y - 2, lane.to.x, lane.to.y - 2);
    }
    this.bang.setVisible(ai.state === "windup" && Math.floor(now * 8) % 2 === 0).setPosition(x, y - z - this.top - 4);

    this.bar.clear();
    if (this.alive) {
      const bw = 18;
      const bx = x - bw / 2;
      const by = y - z - this.top;
      const p = ai.hp / this.mob.stats.hp;
      this.bar.fillStyle(0x0b0a14, 0.9).fillRect(bx - 1, by - 1, bw + 2, 4);
      this.bar.fillStyle(0x3a3458).fillRect(bx, by, bw, 2);
      this.bar.fillStyle(0xf26368).fillRect(bx, by, Math.round(bw * p), 2);
    }

    const active = TARGET_STATUSES.map((s, i) => [s, i] as const).filter(([s]) => (this.until.get(s) ?? 0) > now);
    this.icons.forEach((icon) => icon.setVisible(false));
    active.forEach(([, i], n) => {
      this.icons[i]
        .setVisible(true)
        .setPosition(x - ((active.length - 1) * 8) / 2 + n * 8, y - z - this.top - 10)
        .setDepth(10001);
    });
  }
}
