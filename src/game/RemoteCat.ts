import type Phaser from "phaser";
import type { CatId } from "../net/MatchService";
import { RemoteTrack } from "../net/interpolation";
import type { PosUpdate } from "../net/RoomChannel";
import { sheetKey } from "./cat";
import type { LobbyScene } from "./LobbyScene";

/** Gato de outro jogador: posição vinda da rede, suavizada pelo RemoteTrack. Sem física. */
export class RemoteCat {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly label: Phaser.GameObjects.Text;
  private track = new RemoteTrack();
  private seen = false;

  constructor(
    private readonly scene: LobbyScene,
    readonly uid: string,
    name: string,
    private character: CatId,
    spawn: { x: number; y: number },
  ) {
    this.sprite = scene.add.sprite(spawn.x, spawn.y, sheetKey(character, "stand")).setOrigin(0.5, 1);
    scene.playAnim(this.sprite, character, "stand");
    this.label = scene.makeLabel(name, "#c9c3e6");
    this.place(spawn.x, spawn.y);
  }

  push(pos: PosUpdate, now: number): void {
    this.track.push(pos, now);
  }

  setName(name: string): void {
    this.label.setText(name);
  }

  setCharacter(id: CatId): void {
    if (id === this.character) return;
    this.character = id;
    this.scene.playAnim(this.sprite, id, "stand");
  }

  update(now: number): void {
    const s = this.track.sample(now);
    if (!s) return;
    if (!this.seen) {
      this.seen = true;
      this.sprite.setVisible(true);
    }
    this.place(s.x, s.y);
    this.scene.playAnim(this.sprite, this.character, s.anim);
  }

  /** Sai da sala com uma fumacinha. */
  remove(): void {
    this.scene.puff(this.sprite.x, this.sprite.y - 10);
    this.sprite.destroy();
    this.label.destroy();
  }

  private place(x: number, y: number): void {
    this.sprite.setPosition(Math.round(x), Math.round(y)).setDepth(y);
    this.label.setPosition(Math.round(x), Math.round(y - 30));
  }
}
