import type Phaser from "phaser";
import { DUST_LIFE_S, DUST_RADIUS } from "../combat/dust";
import { LEVEL_Z, type Level } from "../data/house";
import type { HouseMap } from "./HouseMap";

interface Mote {
  dx: number;
  dy: number;
  r: number;
  phase: number;
}

/**
 * Nuvem de Pó das Asas no chão ou num tampo (spec 030): pontinhos cintilando que caem
 * da mariposa e ficam no apoio até sumir (2,5 s). Só desenho; quem decide a tontura é o
 * DustGuard (treino) ou o anfitrião (partida).
 */
export class DustFx {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly motes: Mote[];

  constructor(
    scene: Phaser.Scene,
    readonly x: number,
    readonly y: number,
    readonly level: Level,
    readonly at: number,
    map: HouseMap,
  ) {
    this.g = scene.add.graphics().setDepth(map.sortY(x, y, level) + 0.3);
    this.motes = Array.from({ length: 16 }, () => {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * DUST_RADIUS;
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.55, r: Math.random() < 0.3 ? 2 : 1, phase: Math.random() * 6 };
    });
  }

  /** Desenha; devolve false quando acabou (e se destrói). */
  update(now: number): boolean {
    const age = now - this.at;
    if (age >= DUST_LIFE_S) {
      this.g.destroy();
      return false;
    }
    const z = LEVEL_Z[this.level];
    const fall = Math.min(1, age / 0.3);
    const alpha = age > DUST_LIFE_S - 0.6 ? (DUST_LIFE_S - age) / 0.6 : 1;
    const g = this.g.clear();
    g.fillStyle(0xd9c48a, 0.16 * alpha).fillEllipse(this.x, this.y - z, DUST_RADIUS * 2, DUST_RADIUS * 1.1);
    for (const m of this.motes) {
      const tw = 0.5 + 0.5 * Math.sin(now * 9 + m.phase);
      const lift = (1 - fall) * 18;
      g.fillStyle(tw > 0.75 ? 0xfff3c4 : 0xd9c48a, alpha * (0.45 + 0.55 * tw));
      g.fillRect(Math.round(this.x + m.dx), Math.round(this.y - z + m.dy - lift - 2 * Math.sin(now * 2 + m.phase)), m.r, m.r);
    }
    return true;
  }

  destroy(): void {
    this.g.destroy();
  }
}
