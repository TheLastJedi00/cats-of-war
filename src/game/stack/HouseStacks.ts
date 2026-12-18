import Phaser from "phaser";
import { normalMap, SPRITE_NORMALS } from "../hd/normals";
import { useFake3D } from "./Fake3DTransformer";
import { dominant, shade, SIDE_SHADE, sliceSpec, type Crop } from "./model";
import { SHADOW_DEPTH } from "../hd/shadowDir";
import { shadowRects, type PlacedStack } from "./stackShadows";

/**
 * Peças em volume dos móveis (spec 029). Cada caixa vira tampo, frente e laterais, cortados nas
 * alturas em que alguma caixa da pilha começa ou termina (faixas): desenhadas faixa a faixa, de
 * baixo para cima, dão a mesma ordem das fatias de 1 px do preview com ~40 imagens por móvel.
 *
 * - Frente (sul): o recorte da arte de `house.js`, em pé no lado sul da caixa.
 * - Laterais: a cor dominante de cada altura da frente, 18% mais escura.
 * - Tampo: o recorte do tampo (ou cor sólida), deitado na altura `z1`.
 *
 * Normal map próprio: tampos com o relevo da spec 028; frente para o sul e laterais para fora.
 */

/** Normais (RGB) das faces em pé, inclinadas 45° para cima (spec 028: R = leste, G baixo = sul). */
const N_SOUTH = [128, 37, 218];
const N_WEST = [37, 128, 218];
const N_EAST = [218, 128, 218];
const N_FLAT = [128, 128, 255];

interface Frame {
  name: string;
  w: number;
  h: number;
  /** Desenha a cor e a normal da peça na posição (x, y) do atlas. */
  paint(g: CanvasRenderingContext2D, n: CanvasRenderingContext2D, x: number, y: number): void;
}

export interface StackSource extends PlacedStack {
  /** Canvas do sprite do móvel e o deslocamento dele (`spr.ox`, `-spr.oy`). */
  canvas: HTMLCanvasElement;
  ox: number;
  /** Profundidade da pilha (`footBottom` hoje). */
  depth: number;
}

const fill = (g: CanvasRenderingContext2D, c: number[] | string, x: number, y: number, w: number, h: number) => {
  g.fillStyle = typeof c === "string" ? c : `rgb(${c[0]},${c[1]},${c[2]})`;
  g.fillRect(x, y, w, h);
};

/** Peças de uma pilha: quadros do atlas, cantos no mundo e ordem de desenho. */
function piecesOf(src: StackSource): { frames: Frame[]; pieces: { frame: string; pts: number[] }[] } {
  const frames: Frame[] = [];
  const pieces: { frame: string; pts: number[] }[] = [];
  const read = (c: Crop) => {
    const g = src.canvas.getContext("2d", { willReadFrequently: true })!;
    return g.getImageData(c.x - src.ox, c.y, c.w, c.h).data;
  };
  const sides = src.boxes.map((b) => sliceSpec(read(b.front), b.front.w, b.front.h));
  const cuts = [...new Set(src.boxes.flatMap((b) => [b.z0, b.z1]))].sort((a, b) => a - b);
  const byNorth = src.boxes.map((b, i) => ({ b, i })).sort((p, q) => p.b.y - q.b.y);
  const X = src.x;
  const Y = src.y;
  let seq = 0;
  const add = (frame: Frame, pts: number[]) => {
    frames.push(frame);
    pieces.push({ frame: frame.name, pts });
  };
  for (let c = 0; c + 1 < cuts.length; c++) {
    const za = cuts[c];
    const zb = cuts[c + 1];
    const n = zb - za;
    for (const { b, i } of byNorth) {
      if (b.z0 > za || b.z1 < zb) continue;
      const x0 = X + b.x;
      const x1 = x0 + b.w;
      const yN = Y + b.y;
      const yS = yN + b.h;
      // Frente: linhas da frente das alturas za..zb (a de cima do recorte está em z1).
      const fr: Crop = { x: b.front.x, y: b.front.y + (b.z1 - zb), w: b.w, h: n };
      add(
        {
          name: `f${seq++}`,
          w: b.w,
          h: n,
          paint: (g, nm, x, y) => {
            g.drawImage(src.canvas, fr.x - src.ox, fr.y, fr.w, fr.h, x, y, fr.w, fr.h);
            fill(nm, N_SOUTH, x, y, fr.w, fr.h);
          },
        },
        [x0, yS, zb, x0, yS, za, x1, yS, za, x1, yS, zb],
      );
      // Laterais: uma coluna de cor por altura, esticada na profundidade.
      const col = (normal: number[]): Frame => ({
        name: `s${seq++}`,
        w: 1,
        h: n,
        paint: (g, nm, x, y) => {
          for (let k = za; k < zb; k++) fill(g, shade(sides[i][k - b.z0].side, SIDE_SHADE), x, y + (zb - 1 - k), 1, 1);
          fill(nm, normal, x, y, 1, n);
        },
      });
      add(col(N_WEST), [x0, yN, zb, x0, yN, za, x0, yS, za, x0, yS, zb]);
      add(col(N_EAST), [x1, yS, zb, x1, yS, za, x1, yN, za, x1, yN, zb]);
    }
    // Tampos que terminam nesta altura.
    for (const { b } of byNorth) {
      if (b.z1 !== zb || !b.top) continue;
      const x0 = X + b.x;
      const x1 = x0 + b.w;
      const yN = Y + b.y;
      const yS = yN + b.h;
      const top = b.top;
      add(
        {
          name: `t${seq++}`,
          w: b.w,
          h: b.h,
          paint: (g, nm, x, y) => {
            if ("solid" in top) {
              fill(g, top.solid, x, y, b.w, b.h);
              fill(nm, N_FLAT, x, y, b.w, b.h);
              return;
            }
            g.drawImage(src.canvas, top.x - src.ox, top.y, top.w, top.h, x, y, top.w, top.h);
            if (top.patch?.length) {
              // O que o 2D pinta em pé sobre o tampo vira caixa própria: o tampo fica liso ali.
              const c = dominant(g.getImageData(x, y, top.w, top.h).data);
              if (c) for (const r of top.patch) fill(g, c, x + r.x - top.x, y + r.y - top.y, r.w, r.h);
            }
            const px = g.getImageData(x, y, top.w, top.h).data;
            nm.putImageData(new ImageData(new Uint8ClampedArray(normalMap(px, top.w, top.h, SPRITE_NORMALS)), top.w, top.h), x, y);
          },
        },
        [x0, yN, zb, x0, yS, zb, x1, yS, zb, x1, yN, zb],
      );
    }
  }
  return { frames, pieces };
}

/** Atlas de uma pilha: quadros um embaixo do outro, com 1 px de folga. */
function buildAtlas(scene: Phaser.Scene, key: string, frames: Frame[]): void {
  if (scene.textures.exists(key)) return;
  const W = Math.max(...frames.map((f) => f.w));
  const H = frames.reduce((h, f) => h + f.h + 1, 0);
  const color = document.createElement("canvas");
  const normal = document.createElement("canvas");
  color.width = normal.width = W;
  color.height = normal.height = H;
  const g = color.getContext("2d", { willReadFrequently: true })!;
  const nm = normal.getContext("2d")!;
  let y = 0;
  const at: { name: string; y: number; f: Frame }[] = [];
  for (const f of frames) {
    f.paint(g, nm, 0, y);
    at.push({ name: f.name, y, f });
    y += f.h + 1;
  }
  const tex = scene.textures.addCanvas(key, color)!;
  for (const a of at) tex.add(a.name, 0, 0, a.y, a.f.w, a.f.h);
  tex.setDataSource(normal);
}

/** Alfa das sombras (os da spec 028). */
const SHADOW_ALPHA = { day: 0.28, night: 0.35 };
const SHADOW_BLUR = 1.5;

/** Sombra de uma pilha: as pegadas das fatias numa textura própria, borrada uma vez. */
function shadowImage(scene: Phaser.Scene, src: StackSource, night: boolean): Phaser.GameObjects.Image | null {
  const rects = shadowRects([src], night);
  if (!rects.length) return null;
  const pad = 4;
  const x0 = Math.floor(Math.min(...rects.map((r) => r.x))) - pad;
  const y0 = Math.floor(Math.min(...rects.map((r) => r.y))) - pad;
  const x1 = Math.ceil(Math.max(...rects.map((r) => r.x + r.w))) + pad;
  const y1 = Math.ceil(Math.max(...rects.map((r) => r.y + r.h))) + pad;
  const key = `house:stack-shadow:${night ? "noite" : "dia"}:${src.id}`;
  if (!scene.textures.exists(key)) {
    const sil = document.createElement("canvas");
    sil.width = x1 - x0;
    sil.height = y1 - y0;
    const g = sil.getContext("2d")!;
    g.fillStyle = "#000";
    for (const r of rects) g.fillRect(Math.round(r.x - x0), Math.round(r.y - y0), r.w, r.h);
    const c = document.createElement("canvas");
    c.width = sil.width;
    c.height = sil.height;
    const b = c.getContext("2d")!;
    b.filter = `blur(${SHADOW_BLUR}px)`;
    b.drawImage(sil, 0, 0);
    scene.textures.addCanvas(key, c);
  }
  const img = scene.add.image(x0, y0, key).setOrigin(0, 0).setDepth(SHADOW_DEPTH).setAlpha(night ? SHADOW_ALPHA.night : SHADOW_ALPHA.day).setVisible(false);
  img.setData("hdUnlit", true);
  return img;
}

export class HouseStacks {
  private readonly groups = new Map<string, Phaser.GameObjects.Image[]>();
  private readonly shadows = new Map<string, Phaser.GameObjects.Image>();
  private readonly hidden = new Set<string>();
  private on = false;
  private shadowsOn = false;

  constructor(scene: Phaser.Scene, sources: StackSource[], night: boolean) {
    for (const src of sources) {
      const key = `house:stack:${src.id}`;
      const { frames, pieces } = piecesOf(src);
      buildAtlas(scene, key, frames);
      const imgs = pieces.map((p, i) => {
        const img = scene.add.image(src.x, src.y, key, p.frame).setOrigin(0, 0).setDepth(src.depth + i * 1e-5).setVisible(false);
        useFake3D(img, { mode: "quad3d", pts: p.pts });
        return img;
      });
      this.groups.set(src.id, imgs);
      const sh = shadowImage(scene, src, night);
      if (sh) this.shadows.set(src.id, sh);
    }
  }

  /** Sombras das pilhas (no lugar das silhuetas da spec 028 nos móveis). */
  setShadows(on: boolean): void {
    if (on === this.shadowsOn) return;
    this.shadowsOn = on;
    this.refresh();
  }

  /** Falso 3D ligado ou desligado (pilhas no lugar dos sprites dos móveis). */
  setOn(on: boolean): void {
    this.on = on;
    this.refresh();
  }

  /** Móvel tombando ou quebrado: a pilha some e volta o sprite de hoje. */
  hide(id: string, hidden: boolean): void {
    if (hidden) this.hidden.add(id);
    else this.hidden.delete(id);
    this.refresh();
  }

  /** A pilha deste móvel está à vista (o sprite dele fica escondido). */
  shows(id: string): boolean {
    return this.on && this.groups.has(id) && !this.hidden.has(id);
  }

  get ids(): string[] {
    return [...this.groups.keys()];
  }

  private refresh(): void {
    for (const [id, imgs] of this.groups) {
      const v = this.shows(id);
      for (const img of imgs) img.setVisible(v);
      this.shadows.get(id)?.setVisible(v && this.shadowsOn);
    }
  }
}
