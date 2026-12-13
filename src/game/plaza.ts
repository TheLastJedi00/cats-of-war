import Phaser from "phaser";
import { ANIM_FRAMES, ANIM_IDS, animFps, CHARACTERS, isJumpAnim, type AnimId } from "../data/characters";
import { spriteUrl } from "../ui/SpriteAnimator";
import { animKey, sheetKey } from "./cat";
import { drawGlow, drawGround, drawPuff, LAYOUT, PROPS, PUFF_FRAME, PUFF_FRAMES, WORLD_H, WORLD_W } from "./world";

/** Obstáculos da praça: os baixos o gato pula; os altos (e a mureta) bloqueiam sempre. */
export interface PlazaObstacles {
  low: Phaser.Physics.Arcade.StaticGroup;
  high: Phaser.Physics.Arcade.StaticGroup;
}

/** Carrega as spritesheets dos 3 gatos (chamar no preload). */
export function preloadCats(scene: Phaser.Scene): void {
  for (const c of CHARACTERS)
    for (const a of ANIM_IDS) scene.load.spritesheet(sheetKey(c.id, a), spriteUrl(c.id, a), { frameWidth: 32, frameHeight: 32 });
}

/** Monta a praça: chão, objetos com colisão nas bases, postes com luz e os limites do mundo. */
export function buildPlaza(scene: Phaser.Scene): PlazaObstacles {
  createTextures(scene);
  createAnims(scene);
  scene.physics.world.setBounds(32, 40, WORLD_W - 64, WORLD_H - 72);
  scene.add.image(0, 0, "ground").setOrigin(0, 0).setDepth(0);

  const low = scene.physics.add.staticGroup();
  const high = scene.physics.add.staticGroup();
  for (const item of LAYOUT) {
    const def = PROPS[item.prop];
    scene.add.image(item.x, item.y, def.key).setOrigin(0.5, 1).setDepth(item.y);
    const zone = scene.add.zone(item.x, item.y - def.body.h / 2, def.body.w, def.body.h);
    (def.low ? low : high).add(zone);
    if (item.prop === "lamp") scene.add.image(item.x, item.y - 4, "glow").setDepth(1);
  }
  return { low, high };
}

/** Câmera presa ao mundo, seguindo o alvo, com zoom inteiro pelo tamanho da tela. */
export function followCamera(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject): () => void {
  const cam = scene.cameras.main;
  cam.setBounds(0, 0, WORLD_W, WORLD_H);
  cam.setRoundPixels(true);
  cam.startFollow(target, true, 0.15, 0.15);
  const applyZoom = () => {
    const { width, height } = scene.scale.gameSize;
    cam.setZoom(Phaser.Math.Clamp(Math.floor(Math.min(width / 480, height / 320)), 2, 4));
  };
  applyZoom();
  scene.scale.on("resize", applyZoom);
  return () => scene.scale.off("resize", applyZoom);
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

function createTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists("ground")) return;
  const ground = scene.textures.createCanvas("ground", WORLD_W, WORLD_H)!;
  drawGround(ground.getContext());
  ground.refresh();

  for (const def of Object.values(PROPS)) {
    const t = scene.textures.createCanvas(def.key, def.w, def.h)!;
    def.draw(t.getContext());
    t.refresh();
  }

  const glow = scene.textures.createCanvas("glow", 120, 120)!;
  drawGlow(glow.getContext(), 120);
  glow.refresh();

  const shadow = scene.textures.createCanvas("shadow", 18, 6)!;
  drawShadow(shadow.getContext(), 18, 6);
  shadow.refresh();

  const p = scene.textures.createCanvas("puff", PUFF_FRAME * PUFF_FRAMES, PUFF_FRAME)!;
  drawPuff(p.getContext());
  for (let f = 0; f < PUFF_FRAMES; f++) p.add(f, 0, f * PUFF_FRAME, 0, PUFF_FRAME, PUFF_FRAME);
  p.refresh();
}

function createAnims(scene: Phaser.Scene): void {
  if (!scene.anims.exists("puff")) {
    scene.anims.create({
      key: "puff",
      frames: Array.from({ length: PUFF_FRAMES }, (_, f) => ({ key: "puff", frame: f })),
      frameRate: 10,
      repeat: 0,
    });
  }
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
