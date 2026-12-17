import Phaser from "phaser";

/**
 * Filtro de perspectiva do falso 3D (spec 029, plano B). Primeiro filtro da câmera principal:
 * cada linha da tela lê a linha `pivot + y'/s` da cena e escala na horizontal por
 * `s = 1 + y'/far` em volta do centro (`y'` = distância até a linha `pivot`, negativa acima).
 * Amostragem *nearest*: serrilhado de DS no fundo, em vez de borrão.
 */
export const PERSPECTIVE_NODE = "FilterFake3DPerspective";

const FRAG = `#pragma phaserTemplate(shaderName)
precision highp float;
uniform sampler2D uMainSampler;
uniform vec2 resolution;
uniform float far;
uniform float pivotY;
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)
void main ()
{
    vec2 p = vec2(outTexCoord.x, 1.0 - outTexCoord.y) * resolution;
    float yp = p.y - pivotY;
    float s = 1.0 + yp / far;
    vec2 q = vec2(resolution.x * 0.5 + (p.x - resolution.x * 0.5) / s, pivotY + yp / s);
    q = (floor(q) + 0.5) / resolution;
    gl_FragColor = boundedSampler(uMainSampler, vec2(q.x, 1.0 - q.y));
}
`;

/** Parâmetros do filtro, em px do framebuffer da câmera. */
export class PerspectiveController extends Phaser.Filters.Controller {
  /** `F = altura visível / k`. */
  far = 1e9;
  /** Linha da base da área visível (escala 1). */
  pivotY = 0;

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, PERSPECTIVE_NODE);
  }
}

class FilterPerspective extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(PERSPECTIVE_NODE, manager, undefined as unknown as string, FRAG);
  }

  setupUniforms(controller: PerspectiveController, ctx: Phaser.Renderer.WebGL.DrawingContext): void {
    const pm = this.programManager;
    pm.setUniform("resolution", [ctx.width, ctx.height]);
    pm.setUniform("far", controller.far);
    pm.setUniform("pivotY", controller.pivotY);
  }
}

/** Registra um *render node* no renderer do jogo (uma vez por jogo). Falso no Canvas. */
export function registerNode(scene: Phaser.Scene, name: string, ctor: Function): boolean {
  const renderer = scene.sys.renderer;
  if (renderer.type !== Phaser.WEBGL) return false;
  const mgr = (renderer as Phaser.Renderer.WebGL.WebGLRenderer).renderNodes;
  const ctors = (mgr as unknown as { _nodeConstructors: Record<string, Function> })._nodeConstructors;
  if (!ctors[name]) mgr.addNodeConstructor(name, ctor);
  return true;
}

export function registerPerspective(scene: Phaser.Scene): boolean {
  return registerNode(scene, PERSPECTIVE_NODE, FilterPerspective);
}
