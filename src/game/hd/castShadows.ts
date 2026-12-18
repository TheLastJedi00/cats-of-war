import Phaser from "phaser";
import { blobPlacement, GROUND_KEY, shadowBounds, shadowDir, SHADOW_DEPTH, type ActorGround, type ShadowDir } from "./shadowDir";

export { GROUND_KEY, type ActorGround };

/**
 * Sombras projetadas do visual HD-2D (spec 028). Móveis e arranhadores: silhueta cisalhada para
 * longe da luz principal (dia: janela; noite: TV), desenhada e borrada uma vez. Personagens:
 * mancha suave esticada na mesma direção (mudam de quadro e de lugar o tempo todo).
 */
const PAD = 4;

/** Silhueta preta, cisalhada e borrada de uma imagem (canvas). */
function shearedCanvas(src: CanvasImageSource, w: number, h: number, dir: ShadowDir): { c: HTMLCanvasElement; dx: number; dy: number } {
  const b = shadowBounds(w, h, dir, PAD);
  const sil = document.createElement("canvas");
  sil.width = w;
  sil.height = h;
  const s = sil.getContext("2d")!;
  s.drawImage(src, 0, 0);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = "#000";
  s.fillRect(0, 0, w, h);
  const c = document.createElement("canvas");
  c.width = b.w;
  c.height = b.h;
  const g = c.getContext("2d")!;
  g.filter = "blur(2px)";
  // Ponto (u, v) do sprite → (u + (h - v)·sx, (h - v)·sy) a partir do pé.
  g.setTransform(1, 0, -dir.sx, -dir.sy, -b.dx + h * dir.sx, -b.dy + h * dir.sy);
  g.drawImage(sil, 0, 0);
  return { c, dx: b.dx, dy: b.dy };
}

/** Mancha suave para os personagens. */
function blobTexture(scene: Phaser.Scene): string {
  const key = "hd:blob";
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, 32, 16)!;
    const g = t.getContext();
    const gr = g.createRadialGradient(16, 8, 0, 16, 8, 16);
    gr.addColorStop(0, "rgba(0,0,0,1)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.setTransform(1, 0, 0, 0.5, 0, 4);
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    t.refresh();
  }
  return key;
}

/** Quem projeta sombra fixa: móveis (`house:f:*`), TV e arranhadores (`post-*`). */
const STATIC = /^(house:f:|house:tv$|post-)/;
const ACTOR = /^(sheet:|mob:|kitten_)/;

export class CastShadows {
  private readonly statics = new Map<Phaser.GameObjects.Image, Phaser.GameObjects.Image>();
  private readonly blobs = new Map<Phaser.GameObjects.Sprite, Phaser.GameObjects.Image>();
  private seq = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly night: boolean,
  ) {}

  update(on: boolean): void {
    const alpha = this.night ? 0.35 : 0.28;
    const seen = new Set<Phaser.GameObjects.GameObject>();
    for (const go of [...this.scene.children.list]) {
      if (!(go instanceof Phaser.GameObjects.Image) && !(go instanceof Phaser.GameObjects.Sprite)) continue;
      const key = go.texture.key;
      if (key.endsWith(":eyes") || key.startsWith("hd:")) continue;
      if (STATIC.test(key) && go.rotation === 0) {
        seen.add(go);
        this.staticShadow(go, on, alpha);
      } else if (go instanceof Phaser.GameObjects.Sprite && ACTOR.test(key)) {
        seen.add(go);
        this.blob(go, on, alpha);
      }
    }
    for (const [src, sh] of this.statics) if (!seen.has(src) || !src.active) (sh.destroy(), this.statics.delete(src));
    for (const [src, sh] of this.blobs) if (!seen.has(src) || !src.active) (sh.destroy(), this.blobs.delete(src));
    // Móvel tombando (rotação): a sombra some até ele parar.
    for (const [src, sh] of this.statics) if (src.rotation !== 0) sh.setVisible(false);
  }

  private staticShadow(img: Phaser.GameObjects.Image, on: boolean, alpha: number): void {
    let sh = this.statics.get(img);
    if (!sh && !on) return;
    if (!sh) {
      const w = img.width;
      const h = img.height;
      const left = img.x - img.displayOriginX;
      const foot = img.y - img.displayOriginY + h;
      const dir = shadowDir(this.night, left + w / 2, foot);
      if (!dir) {
        // Sem sombra (longe da TV): marca para não tentar de novo.
        sh = this.scene.add.image(0, 0, "__WHITE").setVisible(false);
        this.statics.set(img, sh);
        return;
      }
      const { c, dx, dy } = shearedCanvas(img.texture.getSourceImage() as CanvasImageSource, w, h, dir);
      const key = `hd:sh:${this.seq++}`;
      this.scene.textures.addCanvas(key, c);
      sh = this.scene.add.image(left + dx, foot + dy, key).setOrigin(0, 0).setDepth(SHADOW_DEPTH);
      sh.setData("cast", true);
      this.statics.set(img, sh);
    }
    sh.setVisible(on && img.visible && sh.getData("cast") === true).setAlpha(alpha);
  }

  private blob(sp: Phaser.GameObjects.Sprite, on: boolean, alpha: number): void {
    let sh = this.blobs.get(sp);
    if (!sh && !on) return;
    if (!sh) {
      sh = this.scene.add.image(0, 0, blobTexture(this.scene)).setDepth(SHADOW_DEPTH);
      this.blobs.set(sp, sh);
    }
    const at = blobPlacement(sp.y, sp.getData(GROUND_KEY) as ActorGround | undefined);
    const dir = shadowDir(this.night, sp.x, at.y);
    if (!on || !dir || !sp.visible) {
      sh.setVisible(false);
      return;
    }
    const len = Math.hypot(dir.sx, dir.sy);
    const h = sp.displayHeight * 0.6;
    sh.setPosition(sp.x + dir.sx * h * 0.5 * at.scale, at.y + dir.sy * h * 0.5 * at.scale)
      .setRotation(Math.atan2(dir.sy, dir.sx))
      .setScale(Math.max(0.6, (len * h) / 24) * at.scale, 0.7 * at.scale)
      .setAlpha(alpha * sp.alpha * at.alpha)
      .setVisible(true);
  }

  destroy(): void {
    for (const sh of this.statics.values()) sh.destroy();
    for (const sh of this.blobs.values()) sh.destroy();
    this.statics.clear();
    this.blobs.clear();
  }
}
