import Phaser from "phaser";
import { ROOM_H, ROOM_W } from "../../data/house";
import type { Gfx } from "../hd/quality";
import type { HouseMap } from "../HouseMap";
import type { LightSpec } from "../hd/lights";
import { BackWall } from "./BackWall";
import { Fake3DCamera } from "./Fake3DCamera";
import { registerTransformer, useFake3D } from "./Fake3DTransformer";
import { DS_K } from "./perspective";
import { registerPerspective } from "./PerspectiveFilter";

/**
 * Falso 3D da sala (spec 029): perspectiva de DS na câmera principal (plano B) e sprites 2D em
 * pé. Segue o nível de gráficos da spec 028: Alto e Médio ligam, Baixo (e o Canvas) desliga.
 */
export class Fake3D {
  readonly camera: Fake3DCamera | null;
  private readonly wall: BackWall | null = null;
  private level: Gfx = "baixo";
  private readonly onAdd = (go: Phaser.GameObjects.GameObject) => {
    useFake3D(go);
    this.wall?.watch(go);
  };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: HouseMap,
  ) {
    const webgl = registerPerspective(scene) && registerTransformer(scene);
    this.camera = webgl ? new Fake3DCamera(scene, ROOM_W, ROOM_H) : null;
    if (!webgl) return;
    this.wall = new BackWall(scene, (scene.sys.game.config.backgroundColor as Phaser.Display.Color).rgba);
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
    this.wall?.setFrame(this.camera?.frame ?? null);
  }

  /** Luz da parede do fundo (fora da cena iluminada): as luzes da spec 028 deste quadro. */
  setLights(lights: LightSpec[] | null, ambient: number): void {
    this.wall?.setLights(lights, ambient);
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

  get gfx(): Gfx {
    return this.level;
  }

  update(): void {
    const before = this.camera?.frame;
    this.camera?.update();
    if (this.camera && this.camera.frame !== before) this.wall?.setFrame(this.camera.frame);
  }

  destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, this.onAdd);
    this.camera?.destroy();
    this.wall?.destroy();
  }
}
