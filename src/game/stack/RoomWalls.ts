import Phaser from "phaser";
import { useFake3D } from "./Fake3DTransformer";
import { backWallPieces, verticalQuad, WALL_H } from "./walls";

/** Normal (RGB) de face em pé virada para o sul, inclinada 45° para cima (a das frentes dos móveis). */
const N_SOUTH = "rgb(128,37,218)";
/** Caixa da porta em `house:door` (a mesma de `HouseMap`). */
const DOOR = { x: 150, w: 230 };
/** Paredes e porta ficam logo acima do chão (0) e abaixo da porta plana (1.5). */
export const WALL_DEPTH = 0.5;

/**
 * Paredes do falso 3D (fix da spec 029): peças `quad3d` da câmera principal, como as frentes dos
 * móveis. Na mesma cena, os móveis encostados tapam a parede pela ordem de desenho, a luz vem
 * do `setLighting` como no resto da sala e os filtros da 028 trabalham numa imagem opaca. (Antes
 * a parede ficava numa câmera de fundo, e o tilt-shift borrava o alfa dos móveis por cima dela.)
 */
export class RoomWalls {
  private readonly pieces: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene) {
    const tex = faceTexture(scene);
    for (const p of backWallPieces()) {
      const name = `back:${p.u0}`;
      if (!tex.has(name)) tex.add(name, 0, p.u0, 0, p.u1 - p.u0, WALL_H);
      this.add(scene.add.image(0, 0, tex.key, name), p.pts, WALL_DEPTH);
    }
    // Parte de cima da porta (o vão ou a folha fechada), na frente da parede.
    const door = scene.textures.get("house:door");
    if (!door.has("wall")) door.add("wall", 0, 0, 0, DOOR.w, WALL_H);
    this.add(scene.add.image(0, 0, "house:door", "wall"), verticalQuad(DOOR.x, WALL_H, DOOR.x + DOOR.w, WALL_H, 0, WALL_H), WALL_DEPTH + 0.01);
  }

  private add(img: Phaser.GameObjects.Image, pts: number[], depth: number): void {
    img.setOrigin(0, 0).setDepth(depth).setVisible(false);
    useFake3D(img, { mode: "quad3d", pts });
    this.pieces.push(img);
  }

  setOn(on: boolean): void {
    for (const p of this.pieces) p.setVisible(on);
  }

  destroy(): void {
    for (const p of this.pieces) p.destroy();
    this.pieces.length = 0;
  }
}

/** Face da parede do fundo (linhas 0–95 de `house:room`) com normal virada para o sul. */
function faceTexture(scene: Phaser.Scene): Phaser.Textures.Texture {
  const key = "house:wall-face";
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const room = scene.textures.get("house:room").getSourceImage() as HTMLCanvasElement;
  const color = document.createElement("canvas");
  const normal = document.createElement("canvas");
  color.width = normal.width = room.width;
  color.height = normal.height = WALL_H;
  color.getContext("2d")!.drawImage(room, 0, 0, room.width, WALL_H, 0, 0, room.width, WALL_H);
  const n = normal.getContext("2d")!;
  n.fillStyle = N_SOUTH;
  n.fillRect(0, 0, normal.width, normal.height);
  const tex = scene.textures.addCanvas(key, color)!;
  tex.setDataSource(normal);
  return tex;
}
