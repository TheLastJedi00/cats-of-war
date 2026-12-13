import Phaser from "phaser";
import type { AnimId, Character } from "../data/characters";
import type { Slot } from "../data/moves";
import { CatFighter } from "../combat/CatFighter";
import { sheetKey } from "./cat";
import { animFor } from "./movement";
import { makeLabel, playAnim, type PlazaObstacles } from "./plaza";

/** Do centro da caixa das patas até o pé do sprite (a caixa tem 8 px de altura). */
const FEET_TO_GROUND = 5;
/** No ar, o gato é desenhado na frente do que está perto do chão. */
const AIR_DEPTH = 40;

export interface CatState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  anim: AnimId;
}

/**
 * Gato do jogador: a física fica numa caixa nas patas (que não sobe no salto) e o
 * sprite é desenhado `z` px acima dela, com a sombra no chão.
 */
export class PlayerCat {
  readonly feet: Phaser.GameObjects.Zone;
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  readonly label: Phaser.GameObjects.Text;
  fighter: CatFighter;
  char: Character;
  horiz: "right" | "left" = "right";
  /** Para onde o gato está virado (golpes de direção saem para cá). */
  face = { x: 1, y: 0 };
  z = 0;
  anim: AnimId = "stand";
  /** Chamado no primeiro quadro no chão depois do salto. */
  onLand?: () => void;
  private idleMs = 0;
  /** Pousou em cima de um obstáculo baixo: atravessa até sair dele. */
  private ghost = false;
  private vel = { x: 0, y: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    char: Character,
    name: string,
    color: string,
    private readonly obstacles: PlazaObstacles,
  ) {
    this.char = char;
    this.fighter = new CatFighter(char);
    this.feet = scene.add.zone(x, y - FEET_TO_GROUND, 16, 8);
    scene.physics.add.existing(this.feet);
    this.body.setCollideWorldBounds(true);
    scene.physics.add.collider(this.feet, obstacles.high);
    scene.physics.add.collider(this.feet, obstacles.low, undefined, () => !this.passLow, this);

    this.shadow = scene.add.image(x, y - 1, "shadow").setOrigin(0.5, 0.5);
    this.sprite = scene.add.sprite(x, y, sheetKey(char.id, "stand")).setOrigin(0.5, 1);
    playAnim(this.sprite, char.id, "stand");
    this.label = makeLabel(scene, name, color);
    this.render();
  }

  get body(): Phaser.Physics.Arcade.Body {
    return this.feet.body as Phaser.Physics.Arcade.Body;
  }

  /** Pé do gato, no chão. */
  get x(): number {
    return this.feet.x;
  }

  get y(): number {
    return this.feet.y + FEET_TO_GROUND;
  }

  get passLow(): boolean {
    return this.fighter.airborne || this.ghost;
  }

  get state(): CatState {
    return { x: this.x, y: this.y, vx: this.vel.x, vy: this.vel.y, z: Math.round(this.z * 10) / 10, anim: this.anim };
  }

  setCharacter(char: Character): void {
    if (char.id === this.char.id) return;
    this.char = char;
    this.fighter = new CatFighter(char);
    playAnim(this.sprite, char.id, "stand");
  }

  /** Salta na direção em que está andando; parado, pula no lugar. */
  jump(now: number): boolean {
    const k = Math.hypot(this.vel.x, this.vel.y);
    return this.fighter.startJump(k ? { x: this.vel.x / k, y: this.vel.y / k } : { x: 0, y: 0 }, now);
  }

  /**
   * Um quadro. `vx`/`vy` é a velocidade pedida no chão (ignorada durante o salto).
   * Devolve o golpe guardado no ar, para sair no pouso.
   */
  update(dtMs: number, vx: number, vy: number, anim?: AnimId): Slot | null {
    const dt = dtMs / 1000;
    let queued: Slot | null = null;

    if (this.fighter.jumping) {
      const r = this.fighter.stepJump(dt);
      queued = r.queued;
      const step = r.step!;
      this.vel = dt > 0 ? { x: step.dx / dt, y: step.dy / dt } : { x: 0, y: 0 };
      this.body.setVelocity(this.vel.x, this.vel.y);
      this.z = step.z;
      this.anim = this.horiz === "right" ? "jump_right" : "jump_left";
      this.sprite.anims.stop();
      this.sprite.setTexture(sheetKey(this.char.id, this.anim), step.frame);
      if (step.justLanded) {
        this.ghost = this.scene.physics.overlap(this.feet, this.obstacles.low);
        this.onLand?.();
      }
      this.idleMs = 0;
    } else {
      this.vel = { x: vx, y: vy };
      this.body.setVelocity(vx, vy);
      this.z = 0;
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
    if (this.ghost && !this.fighter.airborne && !this.scene.physics.overlap(this.feet, this.obstacles.low)) this.ghost = false;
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

  /** Teleporta (Unhada na Sombra). */
  teleport(x: number, y: number): void {
    this.body.reset(x, y - FEET_TO_GROUND);
    this.render();
  }

  render(): void {
    const x = Math.round(this.x);
    const ground = Math.round(this.y);
    this.sprite.setPosition(x, Math.round(this.y - this.z)).setDepth(ground + (this.z > 0 ? AIR_DEPTH : 0));
    this.shadow
      .setPosition(x, ground - 1)
      .setScale(Math.max(0.5, 1 - this.z / 40))
      .setDepth(ground - 2);
    this.label.setPosition(x, Math.round(this.y - this.z - 30));
  }
}
