import Phaser from "phaser";
import { ROOM_H, ROOM_W } from "../data/house";
import { houseArt } from "./houseArt";

/**
 * Camada de sujeira: um canvas do tamanho da sala, por cima do chão, onde ficam pintados
 * cacos, terra, pelos e pegadas de terra até o fim da rodada.
 */
export class DirtLayer {
  readonly ctx: CanvasRenderingContext2D;
  private readonly tex: Phaser.Textures.CanvasTexture;
  private dirty = false;

  constructor(scene: Phaser.Scene) {
    this.tex = scene.textures.exists("house:dirt")
      ? (scene.textures.get("house:dirt") as Phaser.Textures.CanvasTexture)
      : scene.textures.createCanvas("house:dirt", ROOM_W, ROOM_H)!;
    this.ctx = this.tex.getContext();
    this.clear();
    scene.add.image(0, 0, "house:dirt").setOrigin(0, 0).setDepth(1);
  }

  /** Marca para subir para a tela no fim do quadro. */
  touch(): void {
    this.dirty = true;
  }

  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.tex.refresh();
  }

  clear(): void {
    this.ctx.clearRect(0, 0, ROOM_W, ROOM_H);
    this.dirty = true;
  }

  dot(x: number, y: number, size: number, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), size, size);
    this.dirty = true;
  }

  paw(x: number, y: number, color: string, alpha = 0.75): void {
    this.ctx.globalAlpha = alpha;
    houseArt().paintPaw(this.ctx, x, y, color);
    this.ctx.globalAlpha = 1;
    this.dirty = true;
  }

  shards(x: number, y: number, r: number, colors: string[], seed: number): void {
    houseArt().paintShards(this.ctx, x, y, r, colors, seed);
    this.dirty = true;
  }

  soil(x: number, y: number, r: number, seed: number): void {
    houseArt().paintDirt(this.ctx, x, y, r, seed);
    this.dirty = true;
  }
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: number;
  css: string;
  size: number;
  life: number;
  t: number;
  /** Gruda na camada de sujeira quando bate no chão. */
  stick: boolean;
  /** Brilha e some (faíscas). */
  glow: boolean;
}

export interface BurstOptions {
  speed?: number;
  up?: number;
  life?: number;
  size?: number;
  stick?: boolean;
  glow?: boolean;
}

const GRAVITY = 260;

/** Partículas da sala: cacos, terra, respingos, poeira e faíscas. As que grudam viram sujeira. */
export class HouseFx {
  private parts: Particle[] = [];
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    readonly dirt: DirtLayer,
  ) {
    this.g = scene.add.graphics().setDepth(9100);
  }

  burst(x: number, y: number, z: number, n: number, colors: string[], o: BurstOptions = {}): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (o.speed ?? 60) * (0.4 + Math.random());
      const css = colors[Math.floor(Math.random() * colors.length)];
      this.parts.push({
        x,
        y,
        z,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.6,
        vz: (o.up ?? 70) * (0.5 + Math.random()),
        color: Phaser.Display.Color.HexStringToColor(css).color,
        css,
        size: o.size ?? (Math.random() > 0.6 ? 2 : 1),
        life: o.life ?? 1.2,
        t: 0,
        stick: !!o.stick,
        glow: !!o.glow,
      });
    }
  }

  /** Uma gota parada no ar que cai (água pingando da borda do móvel). */
  drop(x: number, y: number, z: number, css: string): void {
    this.parts.push({ x, y, z, vx: 0, vy: 0, vz: 0, color: Phaser.Display.Color.HexStringToColor(css).color, css, size: 2, life: 1, t: 0, stick: false, glow: false });
  }

  update(dt: number): void {
    this.g.clear();
    for (const p of this.parts) {
      p.t += dt;
      p.vz -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z <= 0) {
        p.z = 0;
        if (p.stick) {
          this.dirt.dot(p.x, p.y, p.size, p.css);
          p.t = p.life;
          continue;
        }
        p.vz = -p.vz * 0.3;
        p.vx *= 0.6;
        p.vy *= 0.6;
      }
      this.g.fillStyle(p.color, p.glow ? 1 - p.t / p.life : 1);
      this.g.fillRect(Math.round(p.x), Math.round(p.y - p.z), p.size, p.size);
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    this.dirt.flush();
  }

  clear(): void {
    this.parts = [];
    this.g.clear();
    this.dirt.clear();
  }
}
