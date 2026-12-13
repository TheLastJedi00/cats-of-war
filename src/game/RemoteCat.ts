import type Phaser from "phaser";
import { LEVEL_Z, type Level } from "../data/house";
import type { CatId } from "../net/MatchService";
import { RemoteTrack } from "../net/interpolation";
import type { PosUpdate } from "../net/RoomChannel";
import { sheetKey } from "./cat";
import type { HouseMap } from "./HouseMap";
import type { LobbyScene } from "./LobbyScene";

/** Gato de outro jogador: posição vinda da rede, suavizada pelo RemoteTrack. Sem física. */
export class RemoteCat {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private track = new RemoteTrack();
  private seen = false;
  /** Altura e esconderijo chegam com a posição (o último valor recebido). */
  private level: Level = 0;
  private hidden = false;
  private baseZ = 0;

  constructor(
    private readonly scene: LobbyScene,
    readonly uid: string,
    name: string,
    private character: CatId,
    spawn: { x: number; y: number },
    private readonly map: HouseMap,
  ) {
    this.shadow = scene.add.image(spawn.x, spawn.y - 1, "shadow");
    this.sprite = scene.add.sprite(spawn.x, spawn.y, sheetKey(character, "stand")).setOrigin(0.5, 1);
    scene.playAnim(this.sprite, character, "stand");
    this.label = scene.makeLabel(name, "#c9c3e6");
    this.place(spawn.x, spawn.y);
  }

  push(pos: PosUpdate, now: number): void {
    this.track.push(pos, now);
    this.level = pos.level ?? 0;
    this.hidden = pos.hidden ?? false;
  }

  setName(name: string): void {
    this.label.setText(name);
  }

  setCharacter(id: CatId): void {
    if (id === this.character) return;
    this.character = id;
    this.scene.playAnim(this.sprite, id, "stand");
  }

  update(now: number, dt = 1 / 60): void {
    const s = this.track.sample(now);
    if (!s) return;
    if (!this.seen) {
      this.seen = true;
      this.sprite.setVisible(true);
    }
    this.baseZ += (LEVEL_Z[this.level] - this.baseZ) * Math.min(1, dt * 14);
    this.place(s.x, s.y, s.z);
    this.scene.playAnim(this.sprite, this.character, s.anim);
  }

  /** Sai da sala com uma fumacinha. */
  remove(): void {
    this.scene.puff(this.sprite.x, this.sprite.y - 10);
    this.sprite.destroy();
    this.shadow.destroy();
    this.label.destroy();
  }

  /** Pé em (x, y) na altura em que está; o sprite sobe o móvel + o salto. Escondido, some para os outros. */
  private place(x: number, y: number, jumpZ = 0): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const depth = this.map.sortY(x, y, this.level) + (jumpZ > 0 ? 1.7 : 0.7);
    this.sprite
      .setPosition(rx, Math.round(y - this.baseZ - jumpZ))
      .setDepth(depth)
      .setVisible(this.seen && !this.hidden);
    this.shadow
      .setPosition(rx, ry - 1 - this.baseZ)
      .setScale(Math.max(0.5, 1 - jumpZ / 40))
      .setDepth(depth - 0.05)
      .setVisible(!this.hidden);
    this.label.setPosition(rx, Math.round(y - this.baseZ - jumpZ - 30)).setVisible(!this.hidden);
  }
}
