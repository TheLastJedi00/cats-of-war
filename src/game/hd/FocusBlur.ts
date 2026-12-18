import Phaser from "phaser";
import { registerNode } from "../stack/PerspectiveFilter";
import { FOCUS } from "./focus";

/**
 * Blur em volta do gato (fix da spec 029): filtro externo da câmera principal no lugar do
 * tilt-shift da 028. Nítido num círculo em volta do gato, rampa suave e blur de até
 * `FOCUS.maxBlur` px nas bordas (a mesma conta de `focusAmount`).
 */
export const FOCUS_NODE = "FilterFocusBlur";

const FRAG = `#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 resolution;
uniform vec2 center;
uniform float r0;
uniform float r1;
uniform float maxBlur;
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)
void main ()
{
    vec2 p = vec2(outTexCoord.x, 1.0 - outTexCoord.y) * resolution;
    float t = smoothstep(r0, r1, distance(p, center));
    vec4 c = texture2D(uMainSampler, outTexCoord);
    if (t <= 0.0) {
        gl_FragColor = c;
        return;
    }
    float rad = t * maxBlur;
    vec4 acc = c;
    for (int i = 0; i < 12; i++) {
        float a = float(i) * 0.5235988;
        float r = mod(float(i), 2.0) < 0.5 ? rad : rad * 0.5;
        acc += texture2D(uMainSampler, outTexCoord + vec2(cos(a), sin(a)) * r / resolution);
    }
    gl_FragColor = acc / 13.0;
}
`;

/** Centro (px da área do filtro, y para baixo) e raios, atualizados a cada quadro. */
export class FocusBlurController extends Phaser.Filters.Controller {
  centerX = 0;
  centerY = 0;
  r0 = 0;
  r1 = 1;
  maxBlur: number = FOCUS.maxBlur;

  constructor(camera: Phaser.Cameras.Scene2D.Camera) {
    super(camera, FOCUS_NODE);
  }
}

class FilterFocusBlur extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(FOCUS_NODE, manager, undefined as unknown as string, FRAG);
  }

  setupUniforms(c: FocusBlurController, ctx: Phaser.Renderer.WebGL.DrawingContext): void {
    const pm = this.programManager;
    pm.setUniform("resolution", [ctx.width, ctx.height]);
    pm.setUniform("center", [c.centerX, c.centerY]);
    pm.setUniform("r0", c.r0);
    pm.setUniform("r1", c.r1);
    pm.setUniform("maxBlur", c.maxBlur);
  }
}

export function registerFocusBlur(scene: Phaser.Scene): boolean {
  return registerNode(scene, FOCUS_NODE, FilterFocusBlur);
}
