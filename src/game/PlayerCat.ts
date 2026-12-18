import Phaser from "phaser";
import { GROUND_KEY } from "./hd/castShadows";
import { playSfx } from "../audio/sounds";
import type { AnimId, Character } from "../data/characters";
import type { Slot } from "../data/moves";
import { LEVEL_Z, type Level, type Point } from "../data/house";
import { CatFighter } from "../combat/CatFighter";
import { sheetKey } from "./cat";
import { animFor } from "./movement";
import { makeLabel, playAnim } from "./scene";
import type { HouseMap } from "./HouseMap";
import type { Body } from "./terrain";

export interface CatState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Altura do salto (0 no chão ou em cima de um móvel). */
  z: number;
  /** Altura em que o gato está: 0 chão, 1 móvel baixo, 2 móvel alto. */
  level: Level;
  hidden: boolean;
  anim: AnimId;
}

/** Ajuste do salto (almofadas do sofá). */
export interface JumpScale {
  distance: number;
  air: number;
  height: number;
}

/**
 * Gato do jogador na sala. Sem física do Phaser: o terreno por alturas (terrain.ts)
 * decide onde o pé pode ir, quando o salto sobe num móvel e quando o gato cai da borda.
 * O sprite é desenhado `z` px acima do pé, com a sombra no tampo do que está embaixo.
 */
export class PlayerCat {
  /** Ponto que a câmera segue (pé do gato). */
  readonly feet: Phaser.GameObjects.Zone;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  readonly label: Phaser.GameObjects.Text;
  /** Marca do esconderijo (só o dono vê). */
  readonly mark: Phaser.GameObjects.Text;
  fighter: CatFighter;
  char: Character;
  readonly body: Body;
  horiz: "right" | "left" = "right";
  /** Para onde o gato está virado (golpes de direção saem para cá). */
  face = { x: 1, y: 0 };
  /** Altura total do desenho: altura do móvel + arco do salto. */
  z = 0;
  /** Só o arco do salto. */
  jumpZ = 0;
  anim: AnimId = "stand";
  hidden = false;
  /** Altura de onde saiu o salto em andamento. */
  jumpFrom: Level = 0;
  /** Chamado ao iniciar um salto (`bounced` = trampolim do sofá). */
  onJump?: (bounced: boolean) => void;
  /** Chamado no pouso: altura em que pousou, de onde saiu e o móvel embaixo. */
  onLand?: (level: Level, from: Level, on: string | null) => void;
  /** Chamado ao cair da borda de um móvel. */
  onFall?: (level: Level) => void;
  /** Chamado quando bate num lugar em que não cabe (o Chico na fresta do sofá). */
  onTight?: () => void;
  private idleMs = 0;
  private baseZ = 0;
  private vel = { x: 0, y: 0 };
  private jumpDir: Point = { x: 0, y: 0 };
  private crouching = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    char: Character,
    name: string,
    color: string,
    private readonly map: HouseMap,
  ) {
    this.char = char;
    this.fighter = new CatFighter(char);
    this.body = { x, y, level: 0 };
    this.feet = scene.add.zone(x, y, 16, 8);
    this.shadow = scene.add.image(x, y - 1, "shadow").setOrigin(0.5, 0.5);
    this.sprite = scene.add.sprite(x, y, sheetKey(char.id, "stand")).setOrigin(0.5, 1);
    playAnim(this.sprite, char.id, "stand");
    this.label = makeLabel(scene, name, color);
    this.mark = scene.add
      .text(0, 0, "◆", { fontFamily: "VT323", fontSize: "12px", color: "#a66bff", stroke: "#0b0a14", strokeThickness: 2, resolution: 4 })
      .setOrigin(0.5, 1)
      .setDepth(10001)
      .setVisible(false);
    this.render();
  }

  /** Pé do gato. */
  get x(): number {
    return this.body.x;
  }

  get y(): number {
    return this.body.y;
  }

  get level(): Level {
    return this.body.level;
  }

  /** No chão de verdade (não no ar). Agachando para o salto ainda conta. */
  get grounded(): boolean {
    return !this.fighter.airborne;
  }

  get state(): CatState {
    return {
      x: this.x,
      y: this.y,
      vx: this.vel.x,
      vy: this.vel.y,
      z: Math.round(this.jumpZ * 10) / 10,
      level: this.level,
      hidden: this.hidden,
      anim: this.anim,
    };
  }

  setCharacter(char: Character): void {
    if (char.id === this.char.id) return;
    this.char = char;
    this.fighter = new CatFighter(char);
    playAnim(this.sprite, char.id, "stand");
  }

  /** Salta na direção em que está andando; parado, pula no lugar. */
  jump(now: number, scale?: JumpScale): boolean {
    const k = Math.hypot(this.vel.x, this.vel.y);
    const dir = k ? { x: this.vel.x / k, y: this.vel.y / k } : { x: 0, y: 0 };
    if (!this.fighter.startJump(dir, now, scale)) return false;
    this.jumpFrom = this.level;
    this.jumpDir = dir;
    const bounced = !!scale;
    playSfx(bounced ? "jump_bounce" : "jump");
    this.onJump?.(bounced);
    return true;
  }

  /**
   * Um quadro. `vx`/`vy` é a velocidade pedida no chão (ignorada durante o salto).
   * Devolve o golpe guardado no ar, para sair no pouso.
   */
  update(dtMs: number, vx: number, vy: number, anim?: AnimId): Slot | null {
    const dt = dtMs / 1000;
    const t = this.map.terrain;
    const who = this.char.id;
    const b = this.body;
    let queued: Slot | null = null;

    if (this.fighter.jumping) {
      const r = this.fighter.stepJump(dt);
      queued = r.queued;
      const step = r.step!;
      this.crouching = step.phase === "crouch";
      const off = step.phase === "air";
      t.fly(b, b.x + step.dx, b.y, this.jumpFrom, who, off);
      t.fly(b, b.x, b.y + step.dy, this.jumpFrom, who, off);
      this.vel = dt > 0 ? { x: step.dx / dt, y: step.dy / dt } : { x: 0, y: 0 };
      const target = t.landLevel(b.x, b.y, this.jumpFrom);
      this.baseZ += (LEVEL_Z[target] - this.baseZ) * Math.min(1, dt * 14);
      this.jumpZ = step.z;
      this.anim = this.horiz === "right" ? "jump_right" : "jump_left";
      this.sprite.anims.stop();
      this.sprite.setTexture(sheetKey(this.char.id, this.anim), step.frame);
      if (step.justLanded) {
        const from = this.jumpFrom;
        t.land(b, from, this.jumpDir, who);
        playSfx("land", { gain: who === "nezuko" ? 0.45 : who === "chico" ? 1 : 0.8 });
        this.onLand?.(b.level, from, t.supportAt(b.x, b.y, b.level).id);
      }
      this.idleMs = 0;
    } else {
      this.vel = { x: vx, y: vy };
      const before = b.level;
      const r1 = vx ? t.walk(b, b.x + vx * dt, b.y, who) : "moved";
      const r2 = vy ? t.walk(b, b.x, b.y + vy * dt, who) : "moved";
      if (r1 === "blocked" || r2 === "blocked") {
        playSfx("collision");
        if (b.level === 0 && t.tight(b.x + Math.sign(vx) * 6, b.y + Math.sign(vy) * 6, who)) this.onTight?.();
      }
      // A cadeira pode tombar com o gato em cima.
      t.settle(b, who);
      if (b.level < before) {
        playSfx("land", { gain: who === "nezuko" ? 0.45 : 0.85 });
        this.onFall?.(b.level);
      }
      this.baseZ += (LEVEL_Z[b.level] - this.baseZ) * Math.min(1, dt * 16);
      this.jumpZ = 0;
      this.idleMs = vx || vy ? 0 : this.idleMs + dtMs;
      this.anim = anim ?? animFor(vx, vy, this.idleMs);
      playAnim(this.sprite, this.char.id, this.anim);
      if (vx || vy) {
        const k = Math.hypot(vx, vy);
        this.face = { x: vx / k, y: vy / k };
      }
      if (vx > 0) this.horiz = "right";
      else if (vx < 0) this.horiz = "left";
    }
    this.z = this.baseZ + this.jumpZ;
    this.render();
    return queued;
  }

  /** Vira para um ponto (a Patada mira sozinha). */
  lookAt(x: number, y: number): void {
    const dx = x - this.x;
    const dy = y - this.y;
    const k = Math.hypot(dx, dy) || 1;
    this.face = { x: dx / k, y: dy / k };
    if (Math.abs(this.face.x) > 0.2) this.horiz = this.face.x > 0 ? "right" : "left";
  }

  /** Teleporta (Unhada na Sombra) se o ponto serve na altura em que está. Devolve se foi. */
  teleport(x: number, y: number): boolean {
    const t = this.map.terrain;
    const ok = this.level === 0 ? !t.blocked(x, y, this.char.id) : t.supportAt(x, y, this.level).level === this.level && !t.higherAt(x, y, this.level);
    if (!ok) return false;
    this.body.x = x;
    this.body.y = y;
    this.render();
    return true;
  }

  /** Desenho: o dono vê o gato escondido a 40% com uma marca roxa. */
  render(): void {
    const x = Math.round(this.x);
    const foot = Math.round(this.y);
    const jumping = this.fighter.jumping && !this.crouching;
    const sortLevel = jumping ? Math.max(this.level, this.jumpFrom + 1) : this.level;
    const depth = (jumping ? Math.max(foot, this.map.sortY(this.x, this.y, sortLevel)) + 1 : this.map.sortY(this.x, this.y, this.level)) + 0.7;
    this.sprite.setPosition(x, Math.round(this.y - this.z)).setDepth(depth);
    this.feet.setPosition(x, Math.round(this.y - this.baseZ));
    const ground = this.fighter.jumping ? this.map.terrain.landLevel(this.x, this.y, this.jumpFrom) : this.level;
    // Sombra do Falso 3D: no chão embaixo, não no sprite que sobe no pulo.
    const groundY = foot - LEVEL_Z[ground];
    this.sprite.setData(GROUND_KEY, { y: groundY, lift: Math.max(0, groundY - Math.round(this.y - this.z)) });
    this.shadow
      .setPosition(x, foot - 1 - LEVEL_Z[ground])
      .setScale(Math.max(0.5, 1 - this.jumpZ / 40))
      .setDepth(depth - 0.05)
      .setVisible(!this.hidden);
    this.label.setPosition(x, Math.round(this.y - this.z - 30)).setVisible(!this.hidden);
    this.mark.setPosition(x, Math.round(this.y - this.z - 30)).setVisible(this.hidden);
  }
}
