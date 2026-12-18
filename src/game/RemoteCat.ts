import type Phaser from "phaser";
import { GROUND_KEY } from "./hd/castShadows";
import { playSfx, REMOTE_SFX_GAIN } from "../audio/sounds";
import type { AnimId } from "../data/characters";
import { LEVEL_Z, type Level } from "../data/house";
import type { CatId } from "../net/MatchService";
import { RemoteTrack } from "../net/interpolation";
import type { PosUpdate } from "../net/RoomChannel";
import { sheetKey } from "./cat";
import type { HouseMap } from "./HouseMap";
import { makeLabel, playAnim, puff } from "./scene";

/** Gato de outro jogador: posição vinda da rede, suavizada pelo RemoteTrack. Sem física. */
export class RemoteCat {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private track = new RemoteTrack();
  private seen = false;
  private wasJumping = false;
  /** Quando true, toca som de salto pela animação recebida (ex.: Lobby, sem MatchChannel.sfx). */
  jumpSfx = false;
  /** Altura e esconderijo chegam com a posição (o último valor recebido). */
  private level: Level = 0;
  private hidden = false;
  private baseZ = 0;
  /** HP na partida (spec 009); 0 = desmaiado. */
  hp: number | null = null;
  /** Último ponto desenhado (pé), para a IA do anfitrião. */
  readonly at = { x: 0, y: 0, z: 0 };
  private readonly zz: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly uid: string,
    name: string,
    private character: CatId,
    spawn: { x: number; y: number },
    private readonly map: HouseMap,
  ) {
    this.shadow = scene.add.image(spawn.x, spawn.y - 1, "shadow");
    this.sprite = scene.add.sprite(spawn.x, spawn.y, sheetKey(character, "stand")).setOrigin(0.5, 1);
    playAnim(this.sprite, character, "stand");
    this.label = makeLabel(scene, name, "#c9c3e6");
    this.zz = scene.add
      .text(0, 0, "zZ", { fontFamily: "VT323", fontSize: "14px", color: "#c9c3e6", stroke: "#0b0a14", strokeThickness: 3, resolution: 4 })
      .setOrigin(0.5, 1)
      .setDepth(10001)
      .setVisible(false);
    this.place(spawn.x, spawn.y);
  }

  push(pos: PosUpdate, now: number): void {
    this.track.push(pos, now);
    this.level = pos.level ?? 0;
    this.hidden = pos.hidden ?? false;
    if (pos.hp !== undefined) this.hp = pos.hp;
  }

  get catId(): CatId {
    return this.character;
  }

  get currentLevel(): Level {
    return this.level;
  }

  get isHidden(): boolean {
    return this.hidden;
  }

  get fainted(): boolean {
    return this.hp === 0;
  }

  setName(name: string): void {
    this.label.setText(name);
  }

  setCharacter(id: CatId): void {
    if (id === this.character) return;
    this.character = id;
    playAnim(this.sprite, id, "stand");
  }

  update(now: number, dt = 1 / 60): void {
    const s = this.track.sample(now);
    if (!s) return;
    if (!this.seen) {
      this.seen = true;
      this.sprite.setVisible(true);
      this.wasJumping = s.anim === "jump_right" || s.anim === "jump_left";
    }
    this.baseZ += (LEVEL_Z[this.level] - this.baseZ) * Math.min(1, dt * 14);
    this.place(s.x, s.y, s.z);
    // Desmaiado: deitado (sentado), apagado e com "zZ".
    const anim: AnimId = this.fainted ? "sit" : s.anim;
    const jumping = anim === "jump_right" || anim === "jump_left";
    if (this.jumpSfx && jumping && !this.wasJumping) {
      playSfx("jump", { gain: REMOTE_SFX_GAIN });
    }
    this.wasJumping = jumping;
    playAnim(this.sprite, this.character, anim);
    this.sprite.setAlpha(this.fainted ? 0.5 : 1);
    this.zz.setVisible(this.fainted && !this.hidden).setPosition(Math.round(s.x) + 8, Math.round(s.y - this.baseZ - 26 - Math.sin(now / 300) * 2));
  }

  /** Sai da sala com uma fumacinha. */
  remove(): void {
    puff(this.scene, this.sprite.x, this.sprite.y - 10);
    this.zz.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
    this.label.destroy();
  }

  /** Pé em (x, y) na altura em que está; o sprite sobe o móvel + o salto. Escondido, some para os outros. */
  private place(x: number, y: number, jumpZ = 0): void {
    this.at.x = x;
    this.at.y = y;
    this.at.z = jumpZ;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const depth = this.map.sortY(x, y, this.level) + (jumpZ > 0 ? 1.7 : 0.7);
    this.sprite
      .setPosition(rx, Math.round(y - this.baseZ - jumpZ))
      .setDepth(depth)
      .setVisible(this.seen && !this.hidden);
    this.sprite.setData(GROUND_KEY, { y: ry - this.baseZ, lift: Math.max(0, jumpZ) });
    this.shadow
      .setPosition(rx, ry - 1 - this.baseZ)
      .setScale(Math.max(0.5, 1 - jumpZ / 40))
      .setDepth(depth - 0.05)
      .setVisible(!this.hidden);
    this.label.setPosition(rx, Math.round(y - this.baseZ - jumpZ - 30)).setVisible(!this.hidden);
  }
}
