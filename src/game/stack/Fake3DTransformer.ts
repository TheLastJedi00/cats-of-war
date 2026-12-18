import Phaser from "phaser";
import { toScene, toScreen, type PerspCam } from "./perspective";
import { registerNode } from "./PerspectiveFilter";

/**
 * *Render node* do falso 3D (spec 029, plano B): depois do cálculo normal dos 4 cantos de uma
 * imagem (em px do framebuffer da câmera), compensa o `PerspectiveFilter` que vem depois.
 *
 * - `floor`: nada muda (chão, sombras, cacos, móveis tombados): ganha a perspectiva com o chão.
 * - `bill` (padrão): sprite 2D. O pé vai para onde o filtro o leva e os cantos ficam à mesma
 *   distância dele na tela: depois do filtro, sai em pé e sem escala.
 * - `quad3d`: peça de móvel (tampo ou face) com os 4 cantos dados no mundo, com altura. Cada
 *   canto sobe `z · s(chão)` na mesma coluna do seu pé: as verticais saem retas e a altura
 *   encolhe com a distância. A posição da imagem não conta (vale a do modo 2D).
 */
export const TRANSFORMER_NODE = "Fake3DTransformer";

export type F3DMode = "floor" | "bill" | "quad3d";

/** O que o transformer precisa saber da câmera neste quadro. `null` = falso 3D desligado. */
export interface Fake3DFrame {
  /** Área visível (w, h, k e zoom; x e y não são usados aqui). */
  cam: PerspCam;
  /** Folga do framebuffer à esquerda e acima da área visível, em px. */
  side: number;
  top: number;
}

const frames = new WeakMap<Phaser.Cameras.Scene2D.Camera, Fake3DFrame>();
export const setFrame = (camera: Phaser.Cameras.Scene2D.Camera, f: Fake3DFrame | null) => (f ? frames.set(camera, f) : frames.delete(camera));

/** Texturas que ficam no chão. */
const FLOOR_KEY = /^(house:room|house:door|house:tipped:|house:planta-caida|house:tv-caida|house:dirt|house:stack-shadow|hd:sh:|hd:blob|shadow$)/;
const keyModes = new Map<string, F3DMode>();
function keyMode(key: string | undefined): F3DMode {
  if (!key) return "bill";
  let m = keyModes.get(key);
  if (!m) keyModes.set(key, (m = FLOOR_KEY.test(key) ? "floor" : "bill"));
  return m;
}

interface NodeData {
  mode?: F3DMode;
  /** `quad3d`: cantos (x, y, z) no mundo, na ordem da textura: cima-esq., baixo-esq., baixo-dir., cima-dir. */
  pts?: ArrayLike<number>;
  /** `quad3d`: some quando a face fica de costas para a câmera (folha da porta, fix 029). */
  cull?: boolean;
}

type GO = Phaser.GameObjects.GameObject & {
  texture?: Phaser.Textures.Texture;
  renderNodeData?: Record<string, NodeData>;
};

class Fake3DTransformer extends Phaser.Renderer.WebGL.RenderNodes.TransformerImage {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(manager, { name: TRANSFORMER_NODE, role: "Transformer" } as never);
  }

  run(
    ctx: Phaser.Renderer.WebGL.DrawingContext,
    go: Phaser.GameObjects.GameObject,
    texturer: Phaser.Renderer.WebGL.RenderNodes.RenderNode,
    parent?: Phaser.GameObjects.Components.TransformMatrix,
    element?: unknown,
  ): void {
    super.run(ctx, go as never, texturer as never, parent as never, element as never);
    const fr = frames.get(ctx.camera as Phaser.Cameras.Scene2D.Camera);
    if (!fr) return;
    const g = go as GO;
    const data = g.renderNodeData?.[TRANSFORMER_NODE];
    const mode = data?.mode ?? keyMode(g.texture?.key);
    if (mode === "floor") return;
    const q = this.quad;
    const { cam, side, top } = fr;
    if (mode === "quad3d" && data?.pts) {
      // Matriz da câmera (mundo → framebuffer), sem a transformação da imagem.
      const v = (ctx.camera as Phaser.Cameras.Scene2D.Camera).getViewMatrix(!ctx.useCanvas);
      const m = [v.a, v.b, v.c, v.d, v.e, v.f];
      const w = data.pts;
      for (let i = 0, j = 0; i < 8; i += 2, j += 3) {
        const fx = m[0] * w[j] + m[2] * w[j + 1] + m[4];
        const fy = m[1] * w[j] + m[3] * w[j + 1] + m[5];
        const foot = toScreen(cam, fx - side, fy - top);
        const p = toScene(cam, foot.x, foot.y - w[j + 2] * cam.zoom * foot.s);
        q[i] = p.x + side;
        q[i + 1] = p.y + top;
      }
      // De frente, os cantos (cima-esq., baixo-esq., baixo-dir., cima-dir.) giram com área
      // negativa na tela (y para baixo); de costas, positiva: a peça vira um ponto e some.
      if (data.cull) {
        let area = 0;
        for (let i = 0; i < 8; i += 2) area += q[i] * q[(i + 3) % 8] - q[(i + 2) % 8] * q[i + 1];
        if (area > 0) for (let i = 2; i < 8; i += 2) [q[i], q[i + 1]] = [q[0], q[1]];
      }
      return;
    }
    // Sprite 2D: pé (origem do objeto) levado pelo filtro; cantos à mesma distância dele.
    const m = (this as unknown as { _calcMatrix: Phaser.GameObjects.Components.TransformMatrix })._calcMatrix.matrix;
    const ax = m[4] - side;
    const ay = m[5] - top;
    const a = toScreen(cam, ax, ay);
    for (let i = 0; i < 8; i += 2) {
      const p = toScene(cam, a.x + (q[i] - side - ax), a.y + (q[i + 1] - top - ay));
      q[i] = p.x + side;
      q[i + 1] = p.y + top;
    }
  }
}

export function registerTransformer(scene: Phaser.Scene): boolean {
  return registerNode(scene, TRANSFORMER_NODE, Fake3DTransformer);
}

/** Usa o transformer do falso 3D num objeto (imagem, sprite ou texto). */
export function useFake3D(go: Phaser.GameObjects.GameObject, data?: NodeData): void {
  const o = go as GO & { setRenderNodeRole?: (role: string, node: string, data?: object) => unknown; customRenderNodes?: Record<string, unknown> };
  if (!o.setRenderNodeRole || !("texture" in o) || !registerTransformer(go.scene)) return;
  if (!o.customRenderNodes?.Transformer) o.setRenderNodeRole("Transformer", TRANSFORMER_NODE, data ?? {});
  else if (data) Object.assign((o.renderNodeData![TRANSFORMER_NODE] ??= {}), data);
}
