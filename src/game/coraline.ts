import Phaser from "phaser";
import type { FloorItem } from "../combat/items";
import { ITEM_LIFE_S } from "../combat/items";
import { LEVEL_Z, type Point } from "../data/house";
import type { Litter } from "../match/kittens";
import { puff } from "./scene";

/**
 * Desenho do que a Coraline põe em campo (spec 027): caças e petiscos no chão e os
 * filhotes da Ninhada. A regra fica em `combat/items.ts` e `match/kittens.ts`; aqui é só tela.
 */
const KITTEN = "kitten_frajola";
const CACA = "item_caca";
const PETISCO = "item_petisco";
/** Os últimos 2 s no chão piscam, avisando que o item vai sumir. */
const BLINK_S = 2;

export function preloadCoraline(scene: Phaser.Scene): void {
  scene.load.spritesheet(KITTEN, `/assets/sprites/${KITTEN}.png`, { frameWidth: 16, frameHeight: 16 });
  scene.load.spritesheet(CACA, `/assets/sprites/${CACA}.png`, { frameWidth: 16, frameHeight: 16 });
  scene.load.spritesheet(PETISCO, `/assets/sprites/${PETISCO}.png`, { frameWidth: 16, frameHeight: 16 });
}

function ensureAnims(scene: Phaser.Scene): void {
  if (scene.anims.exists("kitten_walk")) return;
  scene.anims.create({ key: "kitten_walk", frames: scene.anims.generateFrameNumbers(KITTEN, { start: 0, end: 3 }), frameRate: 8, repeat: -1 });
  scene.anims.create({ key: "kitten_attack", frames: scene.anims.generateFrameNumbers(KITTEN, { start: 4, end: 5 }), frameRate: 7, repeat: 0 });
}

const itemTexture = (i: Pick<FloorItem, "kind" | "v">) => (i.kind === "caca" ? { key: CACA, frame: i.v % 3 } : { key: PETISCO, frame: 0 });

/** Caça arremessada voando em arco até onde cai; depois o item no chão assume. */
export function throwItem(scene: Phaser.Scene, from: Point & { z: number }, to: Point & { z: number }, item: Pick<FloorItem, "kind" | "v">, ms: number): void {
  const tex = itemTexture(item);
  const img = scene.add.image(from.x, from.y - from.z, tex.key, tex.frame).setDepth(9500);
  const s = { k: 0 };
  scene.tweens.add({
    targets: s,
    k: 1,
    duration: ms,
    onUpdate: () => {
      const arc = Math.sin(s.k * Math.PI) * 18;
      img.setPosition(from.x + (to.x - from.x) * s.k, from.y - from.z + (to.y - to.z - (from.y - from.z)) * s.k - arc);
      img.setAngle(s.k * 540);
    },
    onComplete: () => img.destroy(),
  });
}

/** Itens no chão: um sprite por item, piscando no fim da vida. */
export class FloorItemsView {
  private readonly imgs = new Map<string, Phaser.GameObjects.Image>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: (x: number, y: number, level: number) => number,
  ) {}

  sync(items: FloorItem[], now: number): void {
    const keep = new Set<string>();
    for (const i of items) {
      if (i.by) continue;
      keep.add(i.id);
      let img = this.imgs.get(i.id);
      if (!img) {
        const tex = itemTexture(i);
        img = this.scene.add.image(i.x, i.y - LEVEL_Z[i.level as 0 | 1 | 2] - 4, tex.key, tex.frame);
        img.setDepth(this.depth(i.x, i.y, i.level));
        this.imgs.set(i.id, img);
      }
      const left = ITEM_LIFE_S[i.kind] - (now - i.t);
      img.setAlpha(left < BLINK_S && Math.floor(now * 8) % 2 ? 0.25 : 1);
      img.y = i.y - LEVEL_Z[i.level as 0 | 1 | 2] - 4 + (Math.floor(now * 3) % 2 ? -1 : 0);
    }
    for (const [id, img] of this.imgs)
      if (!keep.has(id)) {
        img.destroy();
        this.imgs.delete(id);
      }
  }

  destroy(): void {
    for (const img of this.imgs.values()) img.destroy();
    this.imgs.clear();
  }
}

/** Filhotes de uma ninhada: andam atrás do parceiro e dão patadas. */
export class KittensView {
  private readonly sprites: Phaser.GameObjects.Sprite[];

  constructor(
    private readonly scene: Phaser.Scene,
    readonly litter: Litter,
    private readonly depth: (x: number, y: number, level: number) => number,
  ) {
    ensureAnims(scene);
    this.sprites = litter.kittens.map((k) => {
      puff(scene, k.x, k.y - LEVEL_Z[k.level] - 6);
      return scene.add.sprite(k.x, k.y - LEVEL_Z[k.level], KITTEN, 0).setOrigin(0.5, 0.9);
    });
  }

  update(now: number, dt: number): void {
    this.litter.kittens.forEach((k, i) => {
      const s = this.sprites[i];
      const ty = k.y - LEVEL_Z[k.level];
      const dx = k.x - s.x;
      const dy = ty - s.y;
      // Corre atrás do lugar dele (sem teleportar quando o parceiro anda).
      const step = Math.min(1, dt * 10);
      s.x += dx * step;
      s.y += dy * step;
      if (Math.abs(dx) > 0.5) s.setFlipX(dx < 0);
      const striking = now - k.struckAt < 0.3;
      if (striking) {
        if (s.anims.currentAnim?.key !== "kitten_attack") s.play("kitten_attack");
      } else if (Math.hypot(dx, dy) > 1.5) {
        if (s.anims.currentAnim?.key !== "kitten_walk" || !s.anims.isPlaying) s.play("kitten_walk");
      } else {
        s.stop();
        s.setFrame(0);
      }
      s.setDepth(this.depth(k.x, k.y, k.level) + 1);
    });
  }

  destroy(): void {
    for (const s of this.sprites) {
      puff(this.scene, s.x, s.y - 6);
      s.destroy();
    }
  }
}
