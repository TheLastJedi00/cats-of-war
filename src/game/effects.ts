import Phaser from "phaser";
import type { Point } from "../combat/shapes";

/**
 * Efeitos dos golpes desenhados em código, por cima dos sprites. Cada um some sozinho.
 * Profundidade alta para ficar na frente da praça.
 */
const FX_DEPTH = 9000;

function fade(scene: Phaser.Scene, obj: Phaser.GameObjects.GameObject & { setAlpha(a: number): unknown }, ms: number, extra: object = {}): void {
  scene.tweens.add({ targets: obj, alpha: 0, duration: ms, ease: "Stepped", easeParams: [4], ...extra, onComplete: () => obj.destroy() });
}

const angleOf = (f: Point) => Math.atan2(f.y, f.x);

/** Contorno escuro por baixo dos riscos, para aparecer no piso branco. */
const OUTLINE = 0x2a2540;
/** Patada vermelha; a terceira (potencializada) sai azul e maior (spec 008: o branco sumia no piso). */
export const SWIPE_COLOR = 0xe8423a;
export const SWIPE_BOOSTED = 0x3a7bd5;

/** Patada: arco de três riscos à frente, com contorno escuro. */
export function swipe(scene: Phaser.Scene, x: number, y: number, face: Point, boosted: boolean): void {
  const g = scene.add.graphics().setDepth(FX_DEPTH);
  const a = angleOf(face);
  const r = boosted ? 16 : 12;
  const w = boosted ? 2 : 1;
  for (const [width, color] of [
    [w + 2, OUTLINE],
    [w, boosted ? SWIPE_BOOSTED : SWIPE_COLOR],
  ] as const) {
    g.lineStyle(width, color, 1);
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.arc(x, y, r + i * 3, a - 0.9, a + 0.9);
      g.strokePath();
    }
  }
  fade(scene, g, 180);
}

/** Onda em volta (Miado Trovão): anel que cresce até o raio. */
export function ring(scene: Phaser.Scene, x: number, y: number, radius: number, color: number): void {
  const g = scene.add.graphics().setDepth(FX_DEPTH);
  const state = { r: 6 };
  scene.tweens.add({
    targets: state,
    r: radius,
    duration: 360,
    onUpdate: () => {
      g.clear();
      g.lineStyle(2, color, 1);
      g.strokeEllipse(x, y, state.r * 2, state.r * 1.3);
      g.lineStyle(1, color, 0.5);
      g.strokeEllipse(x, y, state.r * 1.6, state.r * 1.04);
    },
    onComplete: () => fade(scene, g, 180),
  });
}

/** Rastro em linha (Barrigada, Arranque). */
export function trail(scene: Phaser.Scene, a: Point, b: Point, width: number, color: number): void {
  const g = scene.add.graphics().setDepth(FX_DEPTH - 1);
  g.lineStyle(width, color, 0.25);
  g.lineBetween(a.x, a.y, b.x, b.y);
  g.lineStyle(2, color, 0.9);
  g.lineBetween(a.x, a.y, b.x, b.y);
  fade(scene, g, 320);
}

/** Cone curto à frente (Miau-Miau-Miau). */
export function cone(scene: Phaser.Scene, x: number, y: number, face: Point, range: number, angleDeg: number): void {
  const g = scene.add.graphics().setDepth(FX_DEPTH);
  const a = angleOf(face);
  const half = (angleDeg / 2) * (Math.PI / 180);
  g.fillStyle(0xf5a623, 0.35);
  g.slice(x, y, range, a - half, a + half, false);
  g.fillPath();
  g.lineStyle(1, 0xb8860b, 1);
  g.slice(x, y, range, a - half, a + half, false);
  g.strokePath();
  fade(scene, g, 120);
}

/** Nuvem de pelos (Tempestade de Pelos): pontilhado que gira devagar. A cena destrói no fim. */
export function cloud(scene: Phaser.Scene, x: number, y: number, radius: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(FX_DEPTH - 2);
  const draw = (t: number) => {
    g.clear();
    g.fillStyle(0x9b6bdf, 0.18);
    g.fillEllipse(x, y, radius * 2, radius * 1.3);
    for (let i = 0; i < 70; i++) {
      const a = i * 2.39996 + t * 0.6;
      const d = Math.sqrt((i + 0.5) / 70) * radius;
      g.fillStyle(i % 3 ? 0x8a83a8 : 0x7440d0, 0.7);
      g.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.65), 2, 2);
    }
  };
  draw(0);
  const timer = scene.time.addEvent({ delay: 100, loop: true, callback: () => draw(scene.time.now / 1000) });
  g.once(Phaser.GameObjects.Events.DESTROY, () => timer.remove());
  return g;
}

/** Corte em X (Unhada na Sombra). */
export function slash(scene: Phaser.Scene, x: number, y: number): void {
  const g = scene.add.graphics().setDepth(FX_DEPTH);
  g.lineStyle(4, OUTLINE, 1);
  g.lineBetween(x - 8, y - 8, x + 8, y + 8);
  g.lineBetween(x + 8, y - 8, x - 8, y + 8);
  g.lineStyle(2, 0x7440d0, 1);
  g.lineBetween(x - 8, y - 8, x + 8, y + 8);
  g.lineBetween(x + 8, y - 8, x - 8, y + 8);
  g.lineStyle(1, SWIPE_COLOR, 1);
  g.lineBetween(x - 6, y - 6, x + 6, y + 6);
  fade(scene, g, 250);
}

/** Poeira do pouso. O do Chico é maior. */
export function dust(scene: Phaser.Scene, x: number, y: number, big: boolean): void {
  const g = scene.add.graphics().setDepth(y + 1);
  const n = big ? 8 : 4;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    g.fillStyle(0x8a83a8, 0.8);
    g.fillRect(x + side * (4 + (i >> 1) * 3), y - 2 - (i % 3), 2, 2);
  }
  fade(scene, g, 350, { y: -3 });
}

/** Imagem residual (Três da Manhã): cópia do quadro atual que some. */
export function ghost(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite): Phaser.GameObjects.Image {
  const img = scene.add
    .image(sprite.x, sprite.y, sprite.texture.key, sprite.frame.name)
    .setOrigin(sprite.originX, sprite.originY)
    .setDepth(sprite.depth - 1)
    .setTint(0xf5a623)
    .setAlpha(0.55);
  fade(scene, img, 400);
  return img;
}

/** Número de dano subindo. Crítico em dourado. */
export function floatText(scene: Phaser.Scene, x: number, y: number, text: string, color: string, big = false): void {
  const t = scene.add
    .text(Math.round(x + (Math.random() - 0.5) * 14), Math.round(y - Math.random() * 6), text, {
      fontFamily: "VT323",
      fontSize: big ? "18px" : "14px",
      color,
      stroke: "#0b0a14",
      strokeThickness: 3,
      resolution: 4,
    })
    .setOrigin(0.5, 1)
    .setDepth(10002);
  scene.tweens.add({ targets: t, y: t.y - 16, duration: 700, ease: "Quad.out" });
  fade(scene, t, 900, { delay: 0 });
}

/** Bola de Pelo (Cabral, spec 027): bolinha marrom voando em linha, com fiapos ficando para trás. */
export function hairball(scene: Phaser.Scene, a: Point, b: Point): void {
  const g = scene.add.graphics().setDepth(FX_DEPTH);
  const s = { k: 0 };
  scene.tweens.add({
    targets: s,
    k: 1,
    duration: 140,
    onUpdate: () => {
      const x = a.x + (b.x - a.x) * s.k;
      const y = a.y + (b.y - a.y) * s.k;
      g.clear();
      g.lineStyle(1, 0xb07a4c, 0.7);
      g.lineBetween(a.x + (b.x - a.x) * Math.max(0, s.k - 0.25), a.y + (b.y - a.y) * Math.max(0, s.k - 0.25), x, y);
      g.fillStyle(OUTLINE, 1).fillCircle(x, y, 4);
      g.fillStyle(0xb07a4c, 1).fillCircle(x, y, 3);
      g.fillStyle(0xe0b48a, 1).fillRect(x - 1, y - 2, 2, 1);
    },
    onComplete: () => fade(scene, g, 120),
  });
}
