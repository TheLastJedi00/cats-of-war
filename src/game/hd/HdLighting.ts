import Phaser from "phaser";
import type { HouseMap } from "../HouseMap";
import { NormalQueue } from "./hdTextures";
import { AMBIENT, MAX_LIGHTS, roomLights, type Flash, type LightSpec, type Spot } from "./lights";
import { features, graphics, type Gfx, type GfxFeatures } from "./quality";

/** Profundidade a partir da qual nada recebe luz (véu, nomes, números, "!"). */
export const UNLIT_DEPTH = 9500;

/** O que a cena conta para a luz: o próprio gato e os aliados (holofote, spec 028). */
export interface HdHooks {
  self?: () => { x: number; y: number; visible: boolean } | null;
  allies?: () => { x: number; y: number; color: number }[];
}

/**
 * Luz dinâmica do visual HD-2D (spec 028): liga o LightsManager, copia `roomLights` para um
 * pool fixo de luzes do Phaser a cada quadro e acende os objetos do mundo (`setLighting`).
 * Segue o nível de gráficos: no Baixo, tudo volta ao visual de antes.
 */
export class HdLighting {
  protected f: GfxFeatures;
  protected level: Gfx;
  protected readonly pool: Phaser.GameObjects.Light[] = [];
  protected specs: LightSpec[] = [];
  private readonly flashes: { x: number; y: number; color: number; born: number }[] = [];
  private readonly offGfx: () => void;
  private readonly normals: NormalQueue;

  constructor(
    protected readonly scene: Phaser.Scene,
    protected readonly map: HouseMap,
    protected readonly hooks: HdHooks = {},
  ) {
    this.level = this.effective(graphics().level);
    this.f = features(this.level);
    this.offGfx = graphics().onChange((g) => this.setLevel(g));
    this.normals = new NormalQueue(scene);
    this.apply();
    // Depois de toda a lógica do quadro (a MatchScene mexe nos gatos remotos depois do super.update).
    const tick = () => this.update();
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, tick);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, tick);
      this.destroy();
    });
  }

  get gfx(): Gfx {
    return this.level;
  }

  get feats(): GfxFeatures {
    return this.f;
  }

  /** Renderer Canvas não tem luz: fica no Baixo sem gravar a escolha. */
  private effective(g: Gfx): Gfx {
    return this.scene.sys.renderer.type === Phaser.WEBGL ? g : "baixo";
  }

  setLevel(g: Gfx): void {
    const next = this.effective(g);
    if (next === this.level) return;
    this.level = next;
    this.f = features(next);
    this.apply();
  }

  /** Liga ou desliga as camadas do nível atual. */
  protected apply(): void {
    const lights = this.scene.lights;
    this.map.setHdLight(this.f.light);
    if (!this.f.light) {
      lights.disable();
      return;
    }
    lights.enable();
    lights.setAmbientColor(this.map.night ? AMBIENT.night : AMBIENT.day);
    while (this.pool.length < MAX_LIGHTS) this.pool.push(lights.addLight(0, 0, 0, 0xffffff, 0));
  }

  /** Golpe que acertou: luz curta na cor da classe. */
  flash(x: number, y: number, color: number): void {
    this.flashes.push({ x, y, color, born: this.scene.time.now / 1000 });
    if (this.flashes.length > 8) this.flashes.shift();
  }

  protected spots(): Spot[] {
    if (!this.f.spot) return [];
    const out: Spot[] = [];
    const me = this.hooks.self?.();
    if (me?.visible) out.push({ x: me.x, y: me.y, own: true });
    for (const a of this.hooks.allies?.() ?? []) out.push({ x: a.x, y: a.y, own: false, color: a.color });
    return out;
  }

  update(): void {
    const scene = this.scene;
    const now = scene.time.now / 1000;
    if (this.f.light) {
      const flashes: Flash[] = this.flashes.map((f) => ({ x: f.x, y: f.y, color: f.color, age: now - f.born }));
      this.specs = roomLights({ night: this.map.night, tvOn: this.map.tvOn, sunT: this.map.eventTime(), t: now, spots: this.spots(), flashes });
      const zoom = scene.cameras.main.zoom;
      this.pool.forEach((light, i) => {
        const s = this.specs[i];
        if (!s) {
          light.setRadius(0).setIntensity(0);
          return;
        }
        light.x = s.x;
        light.y = s.y;
        light.setRadius(s.radius).setColor(s.color).setIntensity(s.intensity);
        // O shader divide a altura pelo zoom da câmera: compensa para a luz ser a mesma em qualquer zoom.
        light.setZ(s.zNormal * s.radius * zoom);
        if (s.cone) light.setCone(s.cone.rotation, s.cone.inner, s.cone.outer);
        else light.disableCone();
      });
    }
    // Relevo: normal map de cada textura do mundo, uma vez (spec 028).
    if (this.f.relief) this.normals.run();
    while (this.flashes.length && now - this.flashes[0].born > 1) this.flashes.shift();
    this.lightObjects();
  }

  /** Objetos do mundo recebem luz; nomes, números e o que fica acima do véu, não. */
  protected lightObjects(): void {
    const on = this.f.light;
    for (const go of this.scene.children.list) {
      const lit = go as Phaser.GameObjects.GameObject & { lighting?: boolean; depth: number; setLighting?: (v: boolean) => unknown };
      if (!lit.setLighting) continue;
      const want = on && lit.depth < UNLIT_DEPTH && !(go instanceof Phaser.GameObjects.Text) && this.litByDefault(go);
      if (lit.lighting !== want) lit.setLighting(want);
    }
  }

  /** Gancho para as fases seguintes (personagens à noite usam tint, não luz). */
  protected litByDefault(_go: Phaser.GameObjects.GameObject): boolean {
    return true;
  }

  destroy(): void {
    this.offGfx();
    this.normals.destroy();
    for (const l of this.pool) this.scene.lights?.removeLight(l);
    this.pool.length = 0;
  }
}
