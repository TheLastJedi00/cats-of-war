import Phaser from "phaser";
import type { HouseMap } from "../HouseMap";
import { CastShadows } from "./castShadows";
import { Dust } from "./dust";
import { NormalQueue } from "./hdTextures";
import { EYE_COLOR, eyeMask } from "./eyes";
import { actorTint, AMBIENT, MAX_LIGHTS, roomLights, type Flash, type LightSpec, type Spot } from "./lights";
import { FpsGuard, features, graphics, type Gfx, type GfxFeatures } from "./quality";
import { Fake3D } from "../stack/Fake3D";
import { focusRadii } from "./focus";
import { FocusBlurController, registerFocusBlur } from "./FocusBlur";

/** Profundidade a partir da qual nada recebe luz (véu, nomes, números, "!"). */
export const UNLIT_DEPTH = 9500;
/** Marca de objeto emissivo (olhos, poeira): nunca recebe luz. */
export const HD_UNLIT = "hdUnlit";
/** Texturas que são leitura, não mundo: ícones de status sobre os alvos e as sombras/peças do próprio HD. */
const UNLIT_TEXTURE = (key: string) => key === "status" || key.startsWith("hd:");

/** Personagens: gatos, baratas e filhotes (à noite usam o piso de luz, spec 028). */
const ACTOR = /^(sheet:|mob:|kitten_)/;
const isActor = (go: Phaser.GameObjects.GameObject): go is Phaser.GameObjects.Sprite =>
  go instanceof Phaser.GameObjects.Sprite && ACTOR.test(go.texture.key) && !go.texture.key.endsWith(":eyes");
/** Gato: `sheet:<id>:<anim>`. */
const catOf = (key: string) => (key.startsWith("sheet:") ? key.split(":")[1] : null);
const HD_TINT = "hdTint";

/** O que a cena conta para a luz: o próprio gato e os aliados (holofote, spec 028). */
export interface HdHooks {
  self?: () => { x: number; y: number; visible: boolean } | null;
  allies?: () => { x: number; y: number; color: number }[];
  /** Aviso no registro da cena (queda automática de gráficos). */
  log?: (html: string) => void;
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
  private readonly shadows: CastShadows;
  private readonly dust: Dust;
  /** Falso 3D (spec 029): perspectiva e móveis em volume, no mesmo nível de gráficos. */
  readonly fake3d: Fake3D;
  /** Abaixo de 45 fps por 5 s: desce um nível, uma vez por sessão. */
  private readonly fps = new FpsGuard();
  /** Pós da câmera e glow da TV, criados uma vez e ligados/desligados pelo nível. */
  private post: { grade?: Phaser.Filters.ColorMatrix; focus?: FocusBlurController | null; vignette?: Phaser.Filters.Vignette; tvGlow?: Phaser.Filters.Glow | null } = {};
  /** Olhos de cada gato à vista (sprite sem luz por cima do gato). */
  private readonly eyes = new Map<Phaser.GameObjects.Sprite, { eye: Phaser.GameObjects.Sprite; glow: Phaser.Filters.Glow | null }>();

  constructor(
    protected readonly scene: Phaser.Scene,
    protected readonly map: HouseMap,
    protected readonly hooks: HdHooks = {},
  ) {
    this.level = this.effective(graphics().level);
    this.f = features(this.level);
    this.offGfx = graphics().onChange((g) => this.setLevel(g));
    this.normals = new NormalQueue(scene);
    this.shadows = new CastShadows(scene, map.night);
    this.dust = new Dust(scene, map);
    this.fake3d = new Fake3D(scene, map);
    this.apply();
    // Depois de toda a lógica do quadro (a MatchScene mexe nos gatos remotos depois do super.update).
    const tick = (_t: number, deltaMs: number) => {
      this.watchFps(deltaMs / 1000);
      this.update();
    };
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, tick);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, tick);
      this.destroy();
    });
  }

  private watchFps(dt: number): void {
    if (this.level === "baixo" || !this.fps.sample(dt)) return;
    const g = graphics().autoLower();
    if (g) this.hooks.log?.(`Gráficos ajustados para ${g === "medio" ? "Médio" : "Baixo"} para manter o jogo fluido.`);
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
    // O ☰ pausa a cena (sem POST_UPDATE), mas ela segue desenhando: aplica já, sem esperar o menu fechar.
    this.update();
  }

  /** Liga ou desliga as camadas do nível atual. */
  protected apply(): void {
    const lights = this.scene.lights;
    this.map.setHdLight(this.f.light);
    this.fake3d.setLevel(this.level, this.f.shadows);
    this.applyPost();
    if (!this.f.light) {
      lights.disable();
      return;
    }
    lights.enable();
    lights.setAmbientColor(this.map.night ? AMBIENT.night : AMBIENT.day);
    while (this.pool.length < MAX_LIGHTS) this.pool.push(lights.addLight(0, 0, 0, 0xffffff, 0));
  }

  /** Cor (dia quente, noite fria) → blur em volta do gato → vinheta, na câmera; glow na faixa de luz da TV. */
  private applyPost(): void {
    if (this.scene.sys.renderer.type !== Phaser.WEBGL) return;
    const night = this.map.night;
    const fl = this.scene.cameras.main.filters.external;
    const p = this.post;
    if (this.f.grade && !p.grade) {
      p.grade = fl.addColorMatrix();
      // Dia sem contraste extra (fix 029): o piso branco já fica perto do teto.
      p.grade.colorMatrix.saturate(night ? 0.1 : 0.15);
      if (night) p.grade.colorMatrix.contrast(0.1, true);
    }
    // Blur em volta do gato (fix 029), no lugar do tilt-shift da 028 (faixa fixa que caía no gato).
    if (this.f.tilt && p.focus === undefined) {
      const cam = this.scene.cameras.main;
      p.focus = registerFocusBlur(this.scene) ? new FocusBlurController(cam) : null;
      if (p.focus) fl.add(p.focus);
    }
    if (this.f.grade && !p.vignette) p.vignette = fl.addVignette(0.5, 0.5, 0.9, night ? 0.32 : 0.18, night ? 0x06061a : 0x140f24);
    if (this.f.bloom && p.tvGlow === undefined) {
      const glow = this.map.tvGlowObject;
      glow.enableFilters();
      p.tvGlow = glow.filters?.internal.addGlow(0x9fd8ff, 6, 0, 1, false, 8, 10) ?? null;
    }
    if (p.grade) p.grade.active = this.f.grade;
    if (p.focus) p.focus.active = this.f.tilt;
    if (p.vignette) p.vignette.active = this.f.grade;
    if (p.tvGlow) p.tvGlow.active = this.f.bloom;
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
    this.fake3d.update();
    if (this.f.light) {
      const flashes: Flash[] = this.flashes.map((f) => ({ x: f.x, y: f.y, color: f.color, age: now - f.born }));
      this.specs = roomLights({ night: this.map.night, tvOn: this.map.tvOn, sunT: this.map.eventTime(), t: now, spots: this.spots(), flashes });
      const off = this.fake3d.lightOffset();
      this.pool.forEach((light, i) => {
        const s = this.specs[i];
        if (!s) {
          light.setRadius(0).setIntensity(0);
          return;
        }
        light.x = s.x + off.x;
        light.y = s.y + off.y;
        light.setRadius(s.radius).setColor(s.color).setIntensity(s.intensity);
        // O shader do Phaser já escala altura e raio pelo zoom do mesmo jeito: a altura vai em px do
        // mundo, como em `lightAt` (fix 029). Multiplicar pelo zoom aqui punha a luz acima do próprio
        // raio com zoom 2 e `zNormal` > 0,5 (o holofote apagava) e deixava todas mais fracas.
        light.setZ(s.zNormal * s.radius);
        if (s.cone) light.setCone(s.cone.rotation, s.cone.inner, s.cone.outer);
        else light.disableCone();
      });
    }
    this.updateFocus();
    this.shadows.update(this.f.shadows);
    this.dust.update(this.f.dust);
    // Relevo: normal map de cada textura do mundo, uma vez (spec 028).
    if (this.f.relief) this.normals.run();
    while (this.flashes.length && now - this.flashes[0].born > 1) this.flashes.shift();
    this.lightObjects();
  }

  /** Centro do blur no gato do jogador (ou no alvo da câmera), na tela já com a perspectiva. */
  private updateFocus(): void {
    const fc = this.post.focus;
    if (!fc?.active) return;
    const cam = this.scene.cameras.main;
    const { width: w, height: h } = this.scene.scale.gameSize;
    const me = this.hooks.self?.() ?? (cam as unknown as { _follow?: { x: number; y: number } | null })._follow ?? null;
    const p = me ? this.fake3d.worldToScreen(me.x, me.y) : { x: w / 2, y: h / 2, s: 1 };
    // Meio do corpo do gato, não o pé.
    fc.centerX = p.x;
    fc.centerY = p.y - 14 * cam.zoom * p.s;
    const r = focusRadii(w, h);
    fc.r0 = r.r0;
    fc.r1 = r.r1;
  }

  /** Objetos do mundo recebem luz; nomes, números e o que fica acima do véu, não. */
  protected lightObjects(): void {
    const on = this.f.light;
    const night = on && this.map.night;
    const cats: Phaser.GameObjects.Sprite[] = [];
    for (const go of [...this.scene.children.list]) {
      const lit = go as Phaser.GameObjects.GameObject & { lighting?: boolean; depth: number; setLighting?: (v: boolean) => unknown };
      if (!lit.setLighting) continue;
      const actor = isActor(go);
      // À noite os personagens não usam a luz do shader: recebem a luz do lugar como tint, com piso de 55%.
      const want = on && lit.depth < UNLIT_DEPTH && !(go instanceof Phaser.GameObjects.Text) && !(night && actor) && !go.getData(HD_UNLIT) && !("texture" in go && UNLIT_TEXTURE((go as Phaser.GameObjects.Image).texture.key));
      if (lit.lighting !== want) lit.setLighting(want);
      if (actor) {
        this.nightTint(go, night);
        if (catOf(go.texture.key)) cats.push(go);
      }
    }
    this.updateEyes(cats, night);
  }

  /** Piso de luz (spec 028). Não briga com o tint do jogo (Muralha, Surto): só mexe no tint que ele mesmo pôs. */
  private nightTint(sp: Phaser.GameObjects.Sprite, night: boolean): void {
    const mine = sp.getData(HD_TINT) as number | undefined;
    const gameTint = sp.isTinted && sp.tintTopLeft !== mine;
    if (!night) {
      if (mine !== undefined && !gameTint) sp.clearTint();
      if (mine !== undefined) sp.setData(HD_TINT, undefined);
      return;
    }
    if (gameTint) return;
    const t = actorTint(this.specs, AMBIENT.night, sp.x, sp.y - 8);
    sp.setTint(t).setData(HD_TINT, t);
  }

  /** Spritesheet só com os olhos de uma animação do gato (uma vez por textura). */
  private eyeTexture(key: string): string | null {
    const eyeKey = `${key}:eyes`;
    const tm = this.scene.textures;
    if (tm.exists(eyeKey)) return eyeKey;
    const hex = EYE_COLOR[catOf(key) ?? ""];
    if (!hex || !tm.exists(key)) return null;
    const img = tm.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(eyeMask(data, hex)), c.width, c.height), 0, 0);
    tm.addSpriteSheet(eyeKey, c as unknown as HTMLImageElement, { frameWidth: 32, frameHeight: 32 });
    return eyeKey;
  }

  /** Olhos acesos à noite na cor de cada gato; somem quando o gato está escondido, camuflado, invisível ou desmaiado. */
  private updateEyes(cats: Phaser.GameObjects.Sprite[], night: boolean): void {
    const seen = new Set(cats);
    for (const [cat, e] of this.eyes)
      if (!seen.has(cat) || !cat.active) {
        e.eye.destroy();
        this.eyes.delete(cat);
      }
    for (const cat of cats) {
      const show = night && cat.visible && cat.alpha >= 0.99;
      let e = this.eyes.get(cat);
      if (!show) {
        e?.eye.setVisible(false);
        continue;
      }
      const key = this.eyeTexture(cat.texture.key);
      if (!key) continue;
      if (!e) {
        const eye = this.scene.add.sprite(0, 0, key, 0);
        eye.setLighting(false).setData(HD_UNLIT, true);
        e = { eye, glow: null };
        this.eyes.set(cat, e);
      }
      const { eye } = e;
      eye
        .setTexture(key, cat.frame.name)
        .setPosition(cat.x, cat.y)
        .setOrigin(cat.originX, cat.originY)
        .setScale(cat.scaleX, cat.scaleY)
        .setFlip(cat.flipX, cat.flipY)
        .setRotation(cat.rotation)
        .setDepth(cat.depth + 0.001)
        .setVisible(true);
      // Glow só no Alto (bloom).
      if (this.f.bloom && !e.glow) {
        eye.enableFilters();
        e.glow = eye.filters?.internal.addGlow(parseInt(EYE_COLOR[catOf(cat.texture.key)!].slice(1), 16), 3, 0, 1, false, 8, 6) ?? null;
      }
      if (e.glow) e.glow.active = this.f.bloom;
    }
  }

  destroy(): void {
    this.offGfx();
    this.normals.destroy();
    this.shadows.destroy();
    this.dust.destroy();
    this.fake3d.destroy();
    for (const e of this.eyes.values()) e.eye.destroy();
    this.eyes.clear();
    for (const l of this.pool) this.scene.lights?.removeLight(l);
    this.pool.length = 0;
  }
}
