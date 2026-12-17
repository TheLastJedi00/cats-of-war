import Phaser from "phaser";
import { ROOM_W } from "../../data/house";
import { lightAt, type LightSpec } from "../hd/lights";
import type { Fake3DFrame } from "./Fake3DTransformer";
import { toScreen } from "./perspective";

/** Altura da face pintada da parede do fundo (linhas 0–95 de `house:room`). */
export const WALL_H = 96;
/** Largura de cada faixa da parede: a luz é amostrada nas bordas de cada uma. */
const STRIP = 64;
/** Caixa da porta em `house:door` (a mesma de `HouseMap`). */
const DOOR = { x: 150, w: 230 };

const hex = ([r, g, b]: number[]) => (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);

/**
 * Parede do fundo do falso 3D (spec 029). Fica em pé, numa câmera de fundo sem filtro (atrás da
 * principal, que tem fundo transparente): faixas de `house:room` e a parte de cima da porta,
 * postas no pé da parede projetado e escaladas pelo `s` dele. Em linhas de 1 px, cada linha
 * arredondava para um lado e as listras e a porta viravam ruído; em pé e inteira, não.
 * Fora da cena iluminada, a luz chega por `setTint` (ambiente + luzes no pé da parede).
 */
export class BackWall {
  readonly cam: Phaser.Cameras.Scene2D.Camera;
  private readonly strips: { img: Phaser.GameObjects.Image; x0: number; x1: number }[] = [];
  private readonly door: Phaser.GameObjects.Image;
  private readonly pieces = new Set<Phaser.GameObjects.GameObject>();
  private frame: Fake3DFrame | null = null;
  private lights: LightSpec[] | null = null;
  private ambient = 0xffffff;

  constructor(
    private readonly scene: Phaser.Scene,
    bg: string,
  ) {
    const room = scene.textures.get("house:room");
    for (let x = 0; x < ROOM_W; x += STRIP) {
      const w = Math.min(STRIP, ROOM_W - x);
      const name = `wall:${x}`;
      if (!room.has(name)) room.add(name, 0, x, 0, w, WALL_H);
      const img = scene.add.image(0, 0, "house:room", name).setOrigin(0, 1).setVisible(false);
      this.strips.push({ img, x0: x, x1: x + w });
    }
    const door = scene.textures.get("house:door");
    if (!door.has("wall")) door.add("wall", 0, 0, 0, DOOR.w, WALL_H);
    this.door = scene.add.image(0, 0, "house:door", "wall").setOrigin(0, 1).setVisible(false);
    for (const s of this.strips) this.pieces.add(s.img);
    this.pieces.add(this.door);
    for (const p of this.pieces) p.setData("hdUnlit", true);

    const main = scene.cameras.main;
    this.cam = scene.cameras.add(0, 0, scene.scale.gameSize.width, scene.scale.gameSize.height, false, "fake3d:wall");
    this.cam.setBackgroundColor(bg).setVisible(false);
    // Desenhada antes da câmera principal.
    const list = scene.cameras.cameras;
    list.splice(list.indexOf(this.cam), 1);
    list.unshift(this.cam);
    main.ignore([...this.pieces]);
    for (const go of scene.children.list) this.watch(go);
    this.cam.on(Phaser.Cameras.Scene2D.Events.PRE_RENDER, () => this.place());
  }

  /** Todo objeto que não é da parede fica fora da câmera dela. */
  watch(go: Phaser.GameObjects.GameObject): void {
    if (!this.pieces.has(go)) this.cam.ignore(go);
  }

  setFrame(frame: Fake3DFrame | null): void {
    this.frame = frame;
    const on = !!frame;
    this.cam.setVisible(on);
    for (const p of this.pieces) (p as Phaser.GameObjects.Image).setVisible(on);
    if (on) this.cam.setSize(frame.cam.w, frame.cam.h);
  }

  /** Luzes do quadro (spec 028); `null` = sem luz dinâmica (Baixo). */
  setLights(lights: LightSpec[] | null, ambient: number): void {
    this.lights = lights;
    this.ambient = ambient;
  }

  /** Depois do `follow` da câmera principal, antes de desenhar: pé da parede projetado. */
  private place(): void {
    const fr = this.frame;
    if (!fr) return;
    const main = this.scene.cameras.main;
    const v = main.getViewMatrix(true);
    const foot = (x: number) => toScreen(fr.cam, v.a * x + v.c * WALL_H + v.e - fr.side, v.b * x + v.d * WALL_H + v.f - fr.top);
    const tint = (x: number) => (this.lights ? hex(lightAt(this.lights, this.ambient, x, WALL_H)) : 0xffffff);
    for (const s of this.strips) {
      const a = foot(s.x0);
      const b = foot(s.x1);
      s.img.setPosition(a.x, a.y).setScale((b.x - a.x) / (s.x1 - s.x0), main.zoom * a.s);
      const l = tint(s.x0);
      const r = tint(s.x1);
      s.img.setTint(l, r, l, r);
    }
    const d0 = foot(DOOR.x);
    const d1 = foot(DOOR.x + DOOR.w);
    const t = tint(DOOR.x + DOOR.w / 2);
    this.door.setPosition(d0.x, d0.y).setScale((d1.x - d0.x) / DOOR.w, main.zoom * d0.s).setTint(t);
  }

  destroy(): void {
    this.scene.cameras.remove(this.cam);
  }
}
