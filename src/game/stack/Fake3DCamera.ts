import Phaser from "phaser";
import { setFrame, type Fake3DFrame } from "./Fake3DTransformer";
import { framing } from "./perspective";
import { PerspectiveController } from "./PerspectiveFilter";

/**
 * Moldura da câmera principal no falso 3D (spec 029). O topo da tela lê linhas da cena acima
 * da área visível e, por ser mais estreito, colunas dos lados: a câmera passa a desenhar uma
 * área maior (viewport com folga acima e dos lados, para fora do canvas) e o filtro de
 * perspectiva traz só o que aparece. O alvo continua no centro da área visível e os limites
 * continuam sendo os da sala.
 *
 * `symmetric`: folga também embaixo, do tamanho da de cima, para o centro do framebuffer ser o
 * da área visível (tilt-shift e vinheta da spec 028 são centrados no framebuffer).
 */
export class Fake3DCamera {
  private readonly ctrl: PerspectiveController;
  private k = 0;
  private symmetric = false;
  private key = "";
  frame: Fake3DFrame | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly worldW: number,
    private readonly worldH: number,
  ) {
    const cam = scene.cameras.main;
    this.ctrl = new PerspectiveController(cam);
    this.ctrl.active = false;
    cam.filters.internal.add(this.ctrl, 0);
  }

  /** `k = 0` desliga. */
  set(k: number, symmetric: boolean): void {
    this.k = k;
    this.symmetric = symmetric;
    this.update();
  }

  get on(): boolean {
    return this.k > 0;
  }

  /** Folga do framebuffer embaixo (em px da tela). */
  get bottom(): number {
    return this.frame && this.symmetric ? this.frame.top : 0;
  }

  /** Refaz a moldura quando a tela, o zoom ou a perspectiva mudam. Chamar a cada quadro. */
  update(): void {
    const cam = this.scene.cameras.main;
    const { width: w, height: h } = this.scene.scale.gameSize;
    const key = `${w}x${h}:${cam.zoom}:${this.k}:${this.symmetric}`;
    if (key === this.key) return;
    this.key = key;
    const zoom = cam.zoom;
    if (this.k <= 0) {
      this.frame = null;
      this.ctrl.active = false;
      setFrame(cam, null);
      cam.setViewport(0, 0, w, h);
      cam.setFollowOffset(0, 0);
      cam.setBounds(0, 0, this.worldW, this.worldH);
      return;
    }
    const { top, side } = framing(w, h, this.k);
    const bottom = this.symmetric ? top : 0;
    cam.setViewport(-side, -top, w + 2 * side, h + top + bottom);
    // A câmera centra o alvo no framebuffer; o centro da área visível fica (top - bottom)/2 px abaixo.
    cam.setFollowOffset(0, (top - bottom) / (2 * zoom));
    cam.setBounds(-side / zoom, -top / zoom, this.worldW + (2 * side) / zoom, this.worldH + (top + bottom) / zoom);
    this.ctrl.active = true;
    this.ctrl.far = h / this.k;
    this.ctrl.pivotY = top + h;
    this.frame = { cam: { x: 0, y: 0, zoom, w, h, k: this.k }, side, top };
    setFrame(cam, this.frame);
  }

  destroy(): void {
    const cam = this.scene.cameras.main;
    setFrame(cam, null);
    cam.filters?.internal.remove(this.ctrl);
  }
}
