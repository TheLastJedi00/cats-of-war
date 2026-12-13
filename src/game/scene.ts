import Phaser from "phaser";
import { ANIM_FRAMES, ANIM_IDS, animFps, CHARACTERS, isJumpAnim, type AnimId } from "../data/characters";
import { spriteUrl } from "../ui/SpriteAnimator";
import { animKey, sheetKey } from "./cat";

/** Fumacinha: 3 quadros de 16 px. */
export const PUFF_FRAME = 16;
export const PUFF_FRAMES = 3;

/** Carrega as spritesheets dos 3 gatos (chamar no preload). */
export function preloadCats(scene: Phaser.Scene): void {
  for (const c of CHARACTERS)
    for (const a of ANIM_IDS) scene.load.spritesheet(sheetKey(c.id, a), spriteUrl(c.id, a), { frameWidth: 32, frameHeight: 32 });
}

/** Texturas e animações comuns às cenas: sombra, fumacinha e as animações dos gatos. */
export function setupShared(scene: Phaser.Scene): void {
  if (!scene.textures.exists("shadow")) {
    const shadow = scene.textures.createCanvas("shadow", 18, 6)!;
    drawShadow(shadow.getContext(), 18, 6);
    shadow.refresh();
    const p = scene.textures.createCanvas("puff", PUFF_FRAME * PUFF_FRAMES, PUFF_FRAME)!;
    drawPuff(p.getContext());
    for (let f = 0; f < PUFF_FRAMES; f++) p.add(f, 0, f * PUFF_FRAME, 0, PUFF_FRAME, PUFF_FRAME);
    p.refresh();
  }
  if (!scene.anims.exists("puff"))
    scene.anims.create({ key: "puff", frames: Array.from({ length: PUFF_FRAMES }, (_, f) => ({ key: "puff", frame: f })), frameRate: 10, repeat: 0 });
  for (const c of CHARACTERS)
    for (const a of ANIM_IDS) {
      const key = animKey(c.id, a);
      if (scene.anims.exists(key)) continue;
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(sheetKey(c.id, a), { start: 0, end: ANIM_FRAMES[a] - 1 }),
        frameRate: animFps(c.class, a),
        repeat: isJumpAnim(a) ? 0 : -1,
      });
    }
}

export interface FollowCamera {
  /** Afasta a câmera `steps` níveis de zoom (mirante da toca); 0 volta ao normal. */
  zoomOut(steps: number): void;
  off(): void;
}

/** Câmera presa ao mundo, seguindo o alvo, com zoom inteiro pelo tamanho da tela (2 a 4). */
export function followCamera(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, worldW: number, worldH: number): FollowCamera {
  const cam = scene.cameras.main;
  cam.setBounds(0, 0, worldW, worldH);
  cam.setRoundPixels(true);
  cam.startFollow(target, true, 0.15, 0.15);
  let out = 0;
  const applyZoom = () => {
    const { width, height } = scene.scale.gameSize;
    const base = Phaser.Math.Clamp(Math.floor(Math.min(width / 480, height / 320)), 2, 4);
    cam.setZoom(Math.max(1, base - out));
  };
  applyZoom();
  scene.scale.on("resize", applyZoom);
  return {
    zoomOut(steps: number) {
      if (steps === out) return;
      out = steps;
      applyZoom();
    },
    off: () => scene.scale.off("resize", applyZoom),
  };
}

export function playAnim(sprite: Phaser.GameObjects.Sprite, id: string, anim: AnimId): void {
  const key = animKey(id, anim);
  if (sprite.anims.currentAnim?.key !== key || (!sprite.anims.isPlaying && !isJumpAnim(anim))) sprite.play(key);
}

/** Fumacinha de 3 quadros na posição (x, y). */
export function puff(scene: Phaser.Scene, x: number, y: number): void {
  const p = scene.add.sprite(Math.round(x), Math.round(y), "puff", 0).setDepth(9999);
  p.play("puff");
  p.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => p.destroy());
}

export function makeLabel(scene: Phaser.Scene, text: string, color: string): Phaser.GameObjects.Text {
  return scene.add
    .text(0, 0, text, { fontFamily: "VT323", fontSize: "16px", color, stroke: "#0b0a14", strokeThickness: 3, resolution: 4 })
    .setOrigin(0.5, 1)
    .setDepth(10000);
}

/** Sombra no chão: elipse escura que encolhe quando o gato sobe. */
function drawShadow(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - w / 2) / (w / 2), (y + 0.5 - h / 2) / (h / 2));
      if (d > 1) continue;
      ctx.fillStyle = `rgba(11, 10, 20, ${d < 0.6 ? 0.45 : 0.28})`;
      ctx.fillRect(x, y, 1, 1);
    }
}

function drawPuff(ctx: CanvasRenderingContext2D): void {
  const shades = ["#e8e4f6", "#b9b2d6", "#7d76a0"];
  for (let f = 0; f < PUFF_FRAMES; f++) {
    const ox = f * PUFF_FRAME;
    const r = 3 + f * 2;
    for (let y = 0; y < PUFF_FRAME; y++)
      for (let x = 0; x < PUFF_FRAME; x++) {
        const d = Math.hypot(x - 7.5, y - 8.5);
        const ring = f === 0 ? d <= r : d <= r && d > r - 2 && (x + y + f) % 2 === 0;
        if (!ring) continue;
        ctx.fillStyle = shades[f];
        ctx.fillRect(ox + x, y, 1, 1);
      }
  }
}
