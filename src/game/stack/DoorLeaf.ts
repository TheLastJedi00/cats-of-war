import Phaser from "phaser";
import type { HouseArt } from "../houseArt";
import { useFake3D } from "./Fake3DTransformer";
import { SIDE_SHADE, WOOD } from "./model";
import { DOOR_LEAF, doorLeaf, WALL_H } from "./walls";

/** Normal (RGB) de face em pé virada para o sul (a das frentes dos móveis). */
const N_SOUTH = "rgb(128,37,218)";
const shadeHex = (f: number) => {
  const c = Math.round(255 * f);
  return (c << 16) | (c << 8) | c;
};

/**
 * Folha da porta de entrada em pé no falso 3D (fix da spec 029): gira na dobradiça como peça
 * `quad3d`, com frente, verso (a frente espelhada, mais escura) e a espessura da borda livre.
 * A parede mostra só o vão; no Baixo continua a porta plana de `drawDoor`.
 */
export class DoorLeaf {
  private readonly front: Phaser.GameObjects.Image;
  private readonly back: Phaser.GameObjects.Image;
  private readonly edge: Phaser.GameObjects.Image;
  private a = -1;
  private on = false;

  constructor(scene: Phaser.Scene, art: HouseArt) {
    const key = "house:wall-door-leaf";
    if (!scene.textures.exists(key)) {
      const { hx, w, h } = DOOR_LEAF;
      // A porta fechada de `drawDoor`, só a folha (linhas 14–95 da parede).
      const full = document.createElement("canvas");
      full.width = hx + w;
      full.height = WALL_H;
      art.drawDoor(full.getContext("2d")!, 0);
      const color = document.createElement("canvas");
      const normal = document.createElement("canvas");
      color.width = normal.width = w;
      color.height = normal.height = h;
      color.getContext("2d")!.drawImage(full, hx, WALL_H - h, w, h, 0, 0, w, h);
      const n = normal.getContext("2d")!;
      n.fillStyle = N_SOUTH;
      n.fillRect(0, 0, w, h);
      scene.textures.addCanvas(key, color)!.setDataSource(normal);
    }
    this.front = scene.add.image(0, 0, key).setOrigin(0, 0);
    this.back = scene.add.image(0, 0, key).setOrigin(0, 0).setTint(shadeHex(SIDE_SHADE));
    this.edge = scene.add.image(0, 0, "__WHITE").setOrigin(0, 0).setTint(parseInt(WOOD.dark.slice(1), 16));
    const d = doorLeaf(0);
    const init: [Phaser.GameObjects.Image, number[]][] = [
      [this.front, d.front],
      [this.back, d.back],
      [this.edge, d.edge],
    ];
    for (const [img, pts] of init) {
      img.setVisible(false).setDepth(d.depth);
      useFake3D(img, { mode: "quad3d", pts, cull: img !== this.edge });
    }
  }

  setOn(on: boolean): void {
    this.on = on;
    for (const img of [this.front, this.back, this.edge]) img.setVisible(on);
    this.a = -1;
  }

  /** Abertura da porta (0 fechada, 1 aberta). */
  set(a: number): void {
    if (!this.on || Math.abs(a - this.a) < 0.001) return;
    this.a = a;
    const d = doorLeaf(a);
    const parts: [Phaser.GameObjects.Image, number[]][] = [
      [this.front, d.front],
      [this.back, d.back],
      [this.edge, d.edge],
    ];
    for (const [img, pts] of parts) {
      useFake3D(img, { mode: "quad3d", pts });
      img.setDepth(d.depth);
    }
  }
}
