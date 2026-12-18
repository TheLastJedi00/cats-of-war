import Phaser from "phaser";
import { ROOM_H, ROOM_W } from "../../data/house";
import type { Gfx } from "../hd/quality";
import type { HouseMap } from "../HouseMap";
import { RoomWalls } from "./RoomWalls";
import { Fake3DCamera } from "./Fake3DCamera";
import { registerTransformer, useFake3D } from "./Fake3DTransformer";
import { DS_K, toScreen } from "./perspective";
import { registerPerspective } from "./PerspectiveFilter";

/**
 * Falso 3D da sala (spec 029): perspectiva de DS na câmera principal (plano B) e sprites 2D em
 * pé. Segue o nível de gráficos da spec 028: Alto e Médio ligam, Baixo (e o Canvas) desliga.
 */
export class Fake3D {
  readonly camera: Fake3DCamera | null;
  private readonly walls: RoomWalls | null = null;
  private level: Gfx = "baixo";
  private readonly onAdd = (go: Phaser.GameObjects.GameObject) => useFake3D(go);

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: HouseMap,
  ) {
    const webgl = registerPerspective(scene) && registerTransformer(scene);
    this.camera = webgl ? new Fake3DCamera(scene, ROOM_W, ROOM_H) : null;
    if (!webgl) return;
    this.walls = new RoomWalls(scene);
    for (const go of scene.children.list) useFake3D(go);
    scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, this.onAdd);
  }

  get on(): boolean {
    return this.camera?.on ?? false;
  }

  /** `shadows`: camada de sombras da spec 028. */
  setLevel(g: Gfx, shadows: boolean): void {
    this.level = g;
    this.camera?.set(g === "baixo" ? 0 : DS_K);
    this.map.setFake3D(this.on, shadows);
    this.walls?.setOn(this.on);
  }

  /**
   * Deslocamento (mundo) a somar na posição das luzes do Phaser. O shader de luz põe a luz com a
   * matriz da câmera incluindo a posição da viewport, mas o pixel vem do framebuffer dela, que
   * começa em (0, 0): com a viewport na folga (-side, -top), a luz sairia do lugar.
   */
  lightOffset(): { x: number; y: number } {
    const fr = this.camera?.frame;
    return fr ? { x: fr.side / fr.cam.zoom, y: fr.top / fr.cam.zoom } : { x: 0, y: 0 };
  }

  /** Ponto do mundo (no chão) → px da área visível da tela, já com a perspectiva. */
  worldToScreen(x: number, y: number): { x: number; y: number; s: number } {
    const cam = this.scene.cameras.main;
    const v = cam.getViewMatrix(true);
    const fx = v.a * x + v.c * y + v.e;
    const fy = v.b * x + v.d * y + v.f;
    const fr = this.camera?.frame;
    if (!fr) return { x: fx - cam.x, y: fy - cam.y, s: 1 };
    return toScreen(fr.cam, fx - fr.side, fy - fr.top);
  }

  get gfx(): Gfx {
    return this.level;
  }

  update(): void {
    this.camera?.update();
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.onAdd);
    this.camera?.destroy();
    this.walls?.destroy();
  }
}
