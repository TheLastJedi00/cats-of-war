import Phaser from "phaser";
import { playSfx } from "../audio/sounds";
import type { RoachWorld } from "../combat/roach";
import {
  distRect,
  furniture,
  HAZARDS,
  inRect,
  HOUSE,
  ITEM_KINDS,
  LEVEL_Z,
  pxRect,
  ROOM_H,
  ROOM_W,
  TILE,
  type Furniture,
  type ItemKind,
  type Point,
} from "../data/house";
import { floatText } from "./effects";
import { houseArt, type FurnitureSprite } from "./houseArt";
import { DirtLayer, HouseFx } from "./houseFx";
import { DOOR, doorState, sunPoly, TvSwitch, type DoorState } from "./houseEvents";
import { CHINELADA, FALL_S, HouseProps, TIP_S, type PropEvent, type PropItem } from "./houseProps";
import { MessState } from "./mess";
import type { JumpScale } from "./PlayerCat";
import { chairTippedRect, Terrain, TV_CONE_PX, TV_TARGET } from "./terrain";
import { WALL_H } from "./stack/walls";
import { useFake3D } from "./stack/Fake3DTransformer";
import { DoorLeaf } from "./stack/DoorLeaf";
import { HouseStacks, type StackSource } from "./stack/HouseStacks";
import { boxesOf, TV_Z } from "./stack/model";

export interface HouseMapOptions {
  /** Tempo dos eventos da sala em s (porta, TV, sol). No Lobby, o relógio do servidor. */
  eventTime: () => number;
  /** Bagunça ligada (Treino). No Lobby a sala fica sempre arrumada. */
  mess: boolean;
  /** Linha do registro. */
  log?: (html: string) => void;
  /** Noite (partida, spec 009): sem sol, porta da entrada fechada e a sala no escuro. */
  night?: boolean;
}

const DOOR_BOX = { x: 150, y: 0, w: 230, h: 260 };
const ITEM_BOX = { w: 48, h: 40, ox: 24, oy: 30 };
const MESA = furniture("mesa");
const RACK = furniture("rack");
const PLANTA = furniture("planta");
const SAPATEIRA = furniture("sapateira");
const ALMOFADAS = furniture("sofa").mechanic as unknown as { jumpDistance: number; jumpAir: number; jumpHeight: number };
const footBottom = (f: Furniture) => (f.rect[1] + f.rect[3]) * TILE;

interface Anim {
  item: PropItem;
  kind: "fall" | "slide";
  t: number;
  dur: number;
  from: Point & { z: number };
  to: Point;
  edge?: Point;
  rot0: number;
  rot1: number;
}

interface Drip {
  x: number;
  y: number;
  z: number;
  until: number;
  next: number;
}

interface Tipping {
  id: string;
  dir: 1 | -1;
  t: number;
  img: Phaser.GameObjects.Image;
  done: boolean;
}

/**
 * A sala no Phaser: chão, paredes, móveis com profundidade pelo pé, TV, porta animada,
 * luz da TV, raio de sol, itens, poças, sujeira e móveis tombando. As regras moram em
 * terrain, houseEvents, houseProps e mess; aqui é o desenho.
 */
export class HouseMap {
  terrain: Terrain;
  mess = new MessState();
  props: HouseProps;
  readonly tv = new TvSwitch();
  readonly fx: HouseFx;
  /** Quem andou na folhagem por último (as folhas tremem até aqui). */
  shakeUntil = 0;
  private readonly art = houseArt();
  private readonly furn = new Map<string, { f: Furniture; img: Phaser.GameObjects.Image; spr: FurnitureSprite }>();
  private tvImg!: Phaser.GameObjects.Image;
  private tvGlow!: Phaser.GameObjects.Image;
  /** Móveis em volume do falso 3D (spec 029). */
  private stacks: HouseStacks | null = null;
  /** Folha da porta em pé (falso 3D, fix 029). */
  private leaf: DoorLeaf | null = null;
  private fake3d = false;
  private doorTex!: Phaser.Textures.CanvasTexture;
  private roomImg!: Phaser.GameObjects.Image;
  private doorImg!: Phaser.GameObjects.Image;
  private doorA = -1;
  private bang!: Phaser.GameObjects.Text;
  private floorG!: Phaser.GameObjects.Graphics;
  private itemImgs = new Map<string, Phaser.GameObjects.Image>();
  private stockImgs: Phaser.GameObjects.Image[] = [];
  private fallingImg!: Phaser.GameObjects.Image;
  private anims: Anim[] = [];
  private drips: Drip[] = [];
  private tips: Tipping[] = [];
  private broken: Phaser.GameObjects.Image[] = [];
  private wetPrints: { x: number; y: number; born: number }[] = [];
  private sparksAt = 0;
  private zapReadyAt = new WeakMap<object, number>();
  private plantImgX = 0;
  /** Véu azul da noite (só no visual de antes). */
  private veil: Phaser.GameObjects.Rectangle | null = null;
  /** Luz dinâmica ligada (spec 028): sol e cone da TV viram luz, não polígono chapado. */
  private hdLight = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: HouseMapOptions,
  ) {
    this.terrain = new Terrain((id) => this.mess.isTipped(id));
    this.props = new HouseProps(this.mess);
    this.build();
    this.fx = new HouseFx(scene, new DirtLayer(scene));
  }

  get messEnabled(): boolean {
    return this.opts.mess;
  }

  get night(): boolean {
    return this.opts.night === true;
  }

  eventTime(): number {
    return this.opts.eventTime();
  }

  get tvOn(): boolean {
    return this.tv.on(this.eventTime());
  }

  door(): DoorState {
    // De noite a porta da entrada não abre (as baratas passam por baixo dela).
    if (this.night) return { phase: "closed", a: 0, t: 0, next: Infinity };
    return doorState(this.eventTime());
  }

  /** O raio de sol existe (de dia). */
  get sunOn(): boolean {
    return !this.night;
  }

  /** Profundidade de quem está em (x, y) na altura `level`. */
  sortY(x: number, y: number, level: number): number {
    return this.terrain.sortY(x, y, level);
  }

  /** O que a barata sabe da sala agora. */
  roachWorld(now: number): RoachWorld {
    const t = this.terrain;
    const toca = pxRect(furniture("toca").rect);
    const on = this.tvOn;
    return {
      supportAt: (x, y, max) => t.supportAt(x, y, max).level,
      blocked: (x, y) => inRect(toca, x, y),
      lit: (x, y, level) => t.lit(x, y, level, on),
      puddle: (x, y) => this.mess.inPuddle(x, y, now),
      // Spec 030: a mariposa voa até a luz da TV ligada.
      tvTarget: () => (on ? TV_TARGET : null),
    };
  }

  /** Faíscas da TV caída: choque em quem está perto (no máximo a cada 2 s por alvo). */
  sparkAt(target: object, now: number): { damage: number; stunMs: number } | null {
    const t = target as { x: number; y: number };
    if (!this.mess.tvBroken || (this.zapReadyAt.get(target) ?? 0) > now) return null;
    if (distRect(pxRect(RACK.tip!.fallen!), t.x, t.y) > HAZARDS.faisca.radius) return null;
    this.zapReadyAt.set(target, now + HAZARDS.faisca.everyS);
    this.fx.burst(t.x, t.y, 12, 8, ["#ffd166", "#ffffff"], { speed: 40, up: 60, life: 0.35, glow: true });
    return { damage: HAZARDS.faisca.damage, stunMs: HAZARDS.faisca.stunMs };
  }

  /** Salto saindo de cima do sofá: as almofadas são trampolim. */
  jumpScale(cat: { x: number; y: number; level: number }): JumpScale | undefined {
    if (cat.level === 0 || this.terrain.supportAt(cat.x, cat.y, cat.level).id !== "sofa") return undefined;
    floatText(this.scene, cat.x, cat.y - 40 - LEVEL_Z[cat.level], "Boing!", "#3a7bd5");
    return { distance: ALMOFADAS.jumpDistance, air: ALMOFADAS.jumpAir, height: ALMOFADAS.jumpHeight };
  }

  /** Aperta o botão da TV (controle). */
  toggleTv(why: string): void {
    if (!this.tv.toggle(this.eventTime())) {
      this.log(`${why}, mas a TV está quebrada.`);
      return;
    }
    this.log(`${why}: TV <b>${this.tvOn ? "ligada" : "desligada"}</b>.`);
  }

  /** Faixa de brilho da tela da TV (emissivo com glow no visual HD-2D, spec 028). */
  get tvGlowObject(): Phaser.GameObjects.Image {
    return this.tvGlow;
  }

  /** Visual HD-2D (spec 028): com luz dinâmica, some o véu da noite e o sol/TV chapados. */
  setHdLight(on: boolean): void {
    this.hdLight = on;
    this.veil?.setVisible(!on);
  }

  /** Falso 3D (spec 029): móveis em volume no lugar dos sprites (os tombados voltam ao sprite). */
  setFake3D(on: boolean, shadows: boolean): void {
    this.fake3d = on && !!this.leaf;
    this.leaf?.setOn(this.fake3d);
    // A porta plana passa a mostrar só o vão (ou volta a ter a folha): redesenha.
    this.doorA = -1;
    this.stacks?.setOn(on);
    this.stacks?.setShadows(shadows);
    // A face da parede do fundo sai do chão e vai em pé (RoomWalls).
    if (on) {
      this.roomImg.setCrop(0, WALL_H, ROOM_W, ROOM_H - WALL_H);
      this.doorImg.setCrop(0, WALL_H - DOOR_BOX.y, DOOR_BOX.w, DOOR_BOX.h - WALL_H + DOOR_BOX.y);
    } else {
      this.roomImg.setCrop();
      this.doorImg.setCrop();
    }
    this.syncStacks();
  }

  /** Esconde o sprite de quem está em volume; mostra o de quem não está (e não quebrou). */
  private syncStacks(): void {
    const st = this.stacks;
    if (!st) return;
    for (const { f, img } of this.furn.values()) if (st.ids.includes(f.id)) img.setVisible(!st.shows(f.id) && !this.tips.some((t) => t.id === f.id && t.done));
    this.tvImg.setVisible(!st.shows("tv") && !this.tips.some((t) => t.id === "rack" && t.done));
  }

  // ---------- Montagem ----------

  private build(): void {
    const s = this.scene;
    const art = this.art;
    if (!s.textures.exists("house:room")) {
      const room = s.textures.createCanvas("house:room", ROOM_W, ROOM_H)!;
      art.drawRoom(room.getContext());
      room.refresh();
    }
    this.roomImg = s.add.image(0, 0, "house:room").setOrigin(0, 0).setDepth(0);

    this.doorTex = s.textures.exists("house:door")
      ? (s.textures.get("house:door") as Phaser.Textures.CanvasTexture)
      : s.textures.createCanvas("house:door", DOOR_BOX.w, DOOR_BOX.h)!;
    this.doorImg = s.add.image(DOOR_BOX.x, DOOR_BOX.y, "house:door").setOrigin(0, 0).setDepth(1.5);
    this.bang = s.add
      .text(DOOR.hinge[0] * TILE + 110, 64, "!", { fontFamily: "VT323", fontSize: "22px", color: "#ffd166", stroke: "#0b0a14", strokeThickness: 3, resolution: 4 })
      .setOrigin(0.5, 1)
      .setDepth(10001)
      .setVisible(false);

    this.floorG = s.add.graphics().setDepth(2);
    // Noite: um véu azul-escuro por cima da sala (abaixo dos nomes e números).
    if (this.night) this.veil = s.add.rectangle(0, 0, ROOM_W, ROOM_H, 0x0b1030, 0.32).setOrigin(0, 0).setDepth(9500);

    for (const f of HOUSE.furniture) {
      const back = f.kind === "cadeira" ? (f.rect[1] < MESA.rect[1] ? "n" : "s") : null;
      const spr = art.furnitureSprite(f, back);
      const key = `house:f:${f.id}`;
      if (!s.textures.exists(key)) s.textures.addCanvas(key, spr.c);
      const left = f.rect[0] * TILE + (spr.ox ?? 0);
      const top = f.rect[1] * TILE + spr.oy;
      const img = s.add.image(0, 0, key);
      // Pivô no pé (para tombar): base do jarro na planta, meio da base nos outros.
      const pivot = f.id === "planta" ? { x: PLANTA.pot![0] * TILE, y: PLANTA.pot![1] * TILE } : { x: left + spr.c.width / 2, y: top + spr.c.height };
      img.setOrigin((pivot.x - left) / spr.c.width, (pivot.y - top) / spr.c.height).setPosition(pivot.x, pivot.y);
      img.setDepth(f.id === "planta" ? PLANTA.pot![1] * TILE : footBottom(f));
      if (f.id === "planta") this.plantImgX = pivot.x;
      this.furn.set(f.id, { f, img, spr });
      if (spr.tv) {
        if (!s.textures.exists("house:tv")) s.textures.addCanvas("house:tv", spr.tv.c);
        const tv = spr.tv;
        this.tvImg = s.add.image(tv.x + tv.c.width / 2, tv.y + tv.c.height, "house:tv").setOrigin(0.5, 1).setDepth(footBottom(RACK) + 2);
        this.tvGlow = s.add
          .image(tv.x + 2, tv.y - 2, "__WHITE")
          .setOrigin(0, 0)
          .setDisplaySize(tv.c.width - 4, 2)
          .setTint(0x9fd8ff)
          .setAlpha(0.6)
          .setDepth(footBottom(RACK) + 2.1);
      }
    }

    this.buildStacks();

    // Chinelos da sapateira, em cima dela.
    const sap = pxRect(SAPATEIRA.rect);
    for (let i = 0; i < CHINELADA.stock; i++)
      this.stockImgs.push(
        s.add
          .image(sap.x + sap.w / 2, sap.y + 40 + i * 22 - LEVEL_Z[1], this.itemTexture("chinelo", false, 1))
          .setOrigin(ITEM_BOX.ox / ITEM_BOX.w, ITEM_BOX.oy / ITEM_BOX.h)
          .setDepth(footBottom(SAPATEIRA) + 0.5),
      );
    this.fallingImg = s.add
      .image(0, 0, this.itemTexture("chinelo", false, 1))
      .setOrigin(ITEM_BOX.ox / ITEM_BOX.w, ITEM_BOX.oy / ITEM_BOX.h)
      .setDepth(9050)
      .setVisible(false);
    this.placeItems();
  }

  /** Pilhas do falso 3D (spec 029), montadas da mesma arte dos sprites. Só no WebGL. */
  private buildStacks(): void {
    if (this.scene.sys.renderer.type !== Phaser.WEBGL) return;
    const sources: StackSource[] = [];
    for (const { f, spr } of this.furn.values()) {
      const back = f.kind === "cadeira" ? (f.rect[1] < MESA.rect[1] ? "n" : "s") : null;
      const boxes = boxesOf(f.kind ?? f.id, Math.round(f.rect[2] * TILE), Math.round(f.rect[3] * TILE), -spr.oy, back);
      if (!boxes) continue;
      sources.push({ id: f.id, x: f.rect[0] * TILE, y: f.rect[1] * TILE, boxes, canvas: spr.c, ox: spr.ox ?? 0, depth: footBottom(f) });
      if (spr.tv) {
        const [tx, ty, , th] = RACK.tv!;
        const tvBoxes = boxesOf("tv", spr.tv.c.width, Math.round(th * TILE), 0)!;
        sources.push({ id: "tv", x: tx * TILE, y: ty * TILE, boxes: tvBoxes, canvas: spr.tv.c, ox: 0, depth: footBottom(RACK) + 2 });
        // Brilho da tela: borda de cima, do lado da tela (norte), no topo da pilha da TV.
        const x0 = tx * TILE + 2;
        const x1 = tx * TILE + spr.tv.c.width - 2;
        const yN = ty * TILE;
        useFake3D(this.tvGlow, { mode: "quad3d", pts: [x0, yN, TV_Z.z1 + 2, x0, yN, TV_Z.z1, x1, yN, TV_Z.z1, x1, yN, TV_Z.z1 + 2] });
      }
    }
    this.stacks = new HouseStacks(this.scene, sources, this.night);
    this.leaf = new DoorLeaf(this.scene, this.art);
    this.syncStacks();
  }

  /** Textura de um item pequeno (desenhada uma vez). */
  private itemTexture(kind: ItemKind, down: boolean, dir: number): string {
    const key = `house:item:${kind}:${down ? 1 : 0}:${dir > 0 ? "r" : "l"}`;
    if (!this.scene.textures.exists(key)) {
      const t = this.scene.textures.createCanvas(key, ITEM_BOX.w, ITEM_BOX.h)!;
      this.art.ITEM_DRAW[kind](t.getContext(), ITEM_BOX.ox, ITEM_BOX.oy, down, kind === "chinelo" ? 0 : dir);
      t.refresh();
    }
    return key;
  }

  private itemImg(it: PropItem): Phaser.GameObjects.Image {
    let img = this.itemImgs.get(it.id);
    if (!img) {
      img = this.scene.add.image(0, 0, this.itemTexture(it.kind, it.down, it.dir)).setOrigin(ITEM_BOX.ox / ITEM_BOX.w, ITEM_BOX.oy / ITEM_BOX.h);
      this.itemImgs.set(it.id, img);
    }
    return img;
  }

  private placeItem(it: PropItem): void {
    const img = this.itemImg(it);
    img.setTexture(this.itemTexture(it.kind, it.down && it.kind !== "chinelo", it.dir));
    img.setPosition(Math.round(it.x), Math.round(it.y - LEVEL_Z[it.level]));
    img.setRotation(it.kind === "chinelo" ? it.rot : 0);
    img.setDepth(this.sortY(it.x, it.y, it.level) + 0.5);
  }

  private placeItems(): void {
    for (const it of this.props.items) if (!this.anims.some((a) => a.item === it)) this.placeItem(it);
    this.stockImgs.forEach((img, i) => img.setVisible(i < this.props.stock));
  }

  // ---------- Rodada ----------

  /** Nova rodada: a sala volta arrumada. */
  newRound(): void {
    this.mess = new MessState();
    this.props = new HouseProps(this.mess);
    this.terrain = new Terrain((id) => this.mess.isTipped(id));
    this.tv.broken = false;
    this.anims = [];
    this.drips = [];
    this.wetPrints = [];
    for (const t of this.tips) t.img.setRotation(0);
    this.tips = [];
    this.broken.forEach((b) => b.destroy());
    this.broken = [];
    for (const { f, img } of this.furn.values()) img.setVisible(true).setRotation(0).setPosition(f.id === "planta" ? this.plantImgX : img.x, img.y);
    this.tvImg.setVisible(true).setRotation(0).setY(this.tvImg.getData("y0") ?? this.tvImg.y);
    this.tvGlow.setVisible(true);
    if (this.stacks) for (const id of this.stacks.ids) this.stacks.hide(id, false);
    this.syncStacks();
    this.itemImgs.forEach((img) => img.destroy());
    this.itemImgs.clear();
    this.fallingImg.setVisible(false);
    this.fx.clear();
    this.placeItems();
  }

  /** Mostra o que as regras dos itens decidiram (quedas, chutes, tombos, chinelada). */
  handle(events: PropEvent[], now: number, who: string): void {
    for (const e of events) {
      switch (e.type) {
        case "fall":
          this.anims.push({ item: e.item, kind: "fall", t: 0, dur: FALL_S, from: e.from, to: e.to, edge: e.edge, rot0: 0, rot1: 0 });
          this.itemImg(e.item).setDepth(9040);
          playSfx("item_fall");
          if (e.item.kind === "copo") this.log(`<b>${who}</b> derrubou um <b>copo</b>.`);
          break;
        case "kick":
          playSfx("slipper_hit", { gain: 0.7 });
          this.anims.push({
            item: e.item,
            kind: "slide",
            t: 0,
            dur: 0.25,
            from: { ...e.from, z: 0 },
            to: e.to,
            rot0: e.item.rot - (e.item.dir > 0 ? 1.3 : -1.3),
            rot1: e.item.rot,
          });
          break;
        case "tv":
          if (e.item.level === 0 && !this.anims.some((a) => a.item === e.item)) {
            playSfx("remote_click");
            floatText(this.scene, e.item.x, e.item.y - 16, "clic!", "#f2ecff");
            this.toggleTv(`${who} pisou no controle`);
          }
          break;
        case "tip":
          this.startTip(e.id, e.dir, now);
          break;
        case "chinelada":
          playSfx("item_fall");
          this.log(`<b>${who}</b> derrubou um <b>chinelo</b> da sapateira (${this.props.stock} sobrando).`);
          break;
        case "chinelada_land":
          playSfx("slipper_hit");
          floatText(this.scene, e.x, e.y - 24, "PÁ!", "#e8423a", true);
          this.scene.cameras.main.shake(120, 0.004);
          this.fx.burst(e.x, e.y, 2, 8, ["#8a83a8", "#b9b2d6"], { speed: 40, up: 30, life: 0.4 });
          break;
        case "no_chinelo":
          floatText(this.scene, (SAPATEIRA.rect[0] + SAPATEIRA.rect[2]) * TILE + 30, SAPATEIRA.rect[1] * TILE + 60, "acabaram os chinelos", "#c9c3e6");
          break;
      }
    }
    this.placeItems();
  }

  private startTip(id: string, dir: 1 | -1, now: number): void {
    const img = id === "rack" ? this.tvImg : this.furn.get(id)!.img;
    if (id === "rack") {
      this.tvImg.setData("y0", this.tvImg.y);
      this.tvGlow.setVisible(false);
      this.tv.broken = true;
      playSfx("tv_fall");
    } else if (id === "planta") {
      playSfx("plant_fall");
    } else {
      playSfx("item_fall", { gain: 0.8 });
    }
    img.setDepth(img.depth + 0.01);
    this.tips.push({ id, dir, t: now, img, done: false });
    // Em volume, o móvel volta ao sprite para tombar (os estados quebrados são planos).
    this.stacks?.hide(id === "rack" ? "tv" : id, true);
    img.setVisible(true);
  }

  private finishTip(tp: Tipping): void {
    tp.done = true;
    const s = this.scene;
    const art = this.art;
    const dirt = this.fx.dirt;
    s.cameras.main.shake(250, 0.006);
    if (tp.id.startsWith("cadeira")) {
      const f = this.furn.get(tp.id)!.f;
      const r = chairTippedRect(f);
      const spr = art.chairTippedSprite(tp.dir);
      const key = `house:tipped:${tp.id}:${tp.dir}`;
      if (!s.textures.exists(key)) s.textures.addCanvas(key, spr.c);
      tp.img.setVisible(false);
      this.broken.push(s.add.image(r.x + spr.ox, r.y + spr.oy, key).setOrigin(0, 0).setDepth(r.y + r.h));
      playSfx("chair_fall");
      this.fx.burst(r.x + r.w / 2, r.y + r.h, 0, 16, ["#8a83a8", "#b9b2d6"], { speed: 50, up: 30, life: 0.6 });
      floatText(s, r.x + r.w / 2, r.y - 10, "CRASH!", "#e8423a", true);
      this.log("Uma <b>cadeira</b> tombou.");
      return;
    }
    if (tp.id === "planta") {
      const [cx, cy] = PLANTA.pot!;
      const t = PLANTA.tip!;
      const sx = (cx + tp.dir * 0.8) * TILE;
      const sy = cy * TILE;
      dirt.soil(sx + tp.dir * 10, sy, t.dirt! * TILE, 71);
      dirt.shards(sx, sy, (t.shards as number) * TILE, art.CLAY, 72);
      const fl = art.plantFallenSprite(tp.dir);
      const key = `house:planta-caida:${tp.dir}`;
      if (!s.textures.exists(key)) s.textures.addCanvas(key, fl.c);
      const lx = (cx + tp.dir * t.lie! * 0.5) * TILE;
      tp.img.setVisible(false);
      this.broken.push(s.add.image(Math.round(lx - fl.bx), Math.round(sy - fl.by), key).setOrigin(0, 0).setDepth(sy));
      playSfx("plant_break");
      this.fx.burst(sx, sy, 20, 26, art.CLAY, { speed: 90, up: 90, stick: true, size: 2 });
      this.fx.burst(sx, sy, 20, 30, ["#4a3222", "#6a4a32"], { speed: 70, up: 60, stick: true });
      floatText(s, sx, sy - 40, "CRASH!", "#e8423a", true);
      this.log("O <b>jarro</b> se espatifou: cacos e terra no chão.");
      return;
    }
    // TV
    const fallen = RACK.tip!.fallen!;
    const fr = pxRect(fallen);
    const spr = art.tvFallenSprite(fallen);
    if (!s.textures.exists("house:tv-caida")) s.textures.addCanvas("house:tv-caida", spr.c);
    tp.img.setVisible(false);
    this.broken.push(s.add.image(fr.x, fr.y + spr.oy, "house:tv-caida").setOrigin(0, 0).setDepth(fr.y + fr.h));
    playSfx("tv_break");
    const [gx, gy, gr] = RACK.tip!.shards as number[];
    dirt.shards(gx * TILE, gy * TILE, gr * TILE, art.GLASS, 81);
    dirt.shards(gx * TILE - 90, gy * TILE + 4, gr * TILE * 0.6, art.GLASS, 82);
    this.fx.burst(gx * TILE, gy * TILE, 10, 40, art.GLASS, { speed: 110, up: 80, stick: true });
    this.fx.burst(gx * TILE, gy * TILE, 10, 16, ["#ffd166", "#ffffff"], { speed: 90, up: 120, life: 0.5, glow: true });
    floatText(s, gx * TILE, gy * TILE - 40, "CRASH!", "#e8423a", true);
    this.log("A <b>TV</b> caiu e estourou: a luz acabou e ela solta faíscas.");
  }

  private landItem(a: Anim, now: number): void {
    const it = a.item;
    this.placeItem(it);
    if (it.kind === "copo") {
      playSfx("glass_break");
      floatText(this.scene, it.x, it.y - 18, "Splash!", "#3a7bd5");
      this.fx.burst(it.x, it.y, 2, 14, ["#6eb4f0", "#9fd8ff", "#ffffff"], { speed: 50, up: 60, life: 0.6 });
      this.drips.push({ x: a.edge!.x, y: a.edge!.y, z: a.from.z, until: now + ITEM_KINDS.copo.dripS, next: 0 });
      this.log("A água escorre: a poça não seca.");
    } else if (it.kind === "controle") {
      playSfx("remote_click");
      floatText(this.scene, it.x, it.y - 18, "clic!", "#f2ecff");
      this.fx.burst(it.x, it.y, 2, 4, ["#f5a623", "#2b2938"], { speed: 40, up: 50, life: 0.5 });
      this.toggleTv("O controle caiu e apertou o botão");
    }
  }

  /** Pegada molhada (some em 20 s). */
  wetPrint(x: number, y: number, now: number): void {
    this.wetPrints.push({ x, y, born: now });
  }

  // ---------- Quadro ----------

  update(now: number, dt: number): void {
    const et = this.eventTime();
    const d = this.door();
    if (Math.abs(d.a - this.doorA) > 0.001) {
      this.doorA = d.a;
      const ctx = this.doorTex.getContext();
      ctx.clearRect(0, 0, DOOR_BOX.w, DOOR_BOX.h);
      ctx.save();
      ctx.translate(-DOOR_BOX.x, -DOOR_BOX.y);
      this.art.drawDoor(ctx, d.a, !this.fake3d);
      ctx.restore();
      this.doorTex.refresh();
    }
    this.leaf?.set(d.a);
    this.bang.setVisible(d.phase === "warn" && Math.floor(et * 8) % 2 === 1);

    // Itens caindo e deslizando
    for (const a of this.anims) {
      a.t += dt;
      const u = Math.min(1, a.t / a.dur);
      const img = this.itemImg(a.item);
      if (a.kind === "slide") {
        const e = 1 - (1 - u) ** 2;
        img.setPosition(a.from.x + (a.to.x - a.from.x) * e, a.from.y + (a.to.y - a.from.y) * e).setRotation(a.rot0 + (a.rot1 - a.rot0) * e);
        img.setDepth(img.y + 0.5);
      } else {
        const x = a.from.x + (a.to.x - a.from.x) * u;
        const y = a.from.y + (a.to.y - a.from.y) * u;
        const z = a.from.z * (1 - u) + 72 * u * (1 - u);
        img.setTexture(this.itemTexture(a.item.kind, u > 0.5, a.item.dir)).setPosition(Math.round(x), Math.round(y - z));
      }
      if (u >= 1 && a.kind === "fall") this.landItem(a, now);
    }
    const doneSlides = this.anims.filter((a) => a.t >= a.dur);
    this.anims = this.anims.filter((a) => a.t < a.dur);
    for (const a of doneSlides) if (a.kind === "slide") this.placeItem(a.item);

    // Água pingando da borda
    for (const dr of this.drips)
      if (now <= dr.until && now > dr.next) {
        dr.next = now + 0.12;
        this.fx.drop(dr.x + (Math.random() - 0.5) * 6, dr.y, dr.z, "#6eb4f0");
      }
    this.drips = this.drips.filter((dr) => now <= dr.until);

    // Móveis tombando
    for (const tp of this.tips) {
      if (tp.done) continue;
      const u = Math.min(1, (now - tp.t) / TIP_S);
      if (tp.id === "rack") tp.img.setRotation(-u * u * 0.9).setY((tp.img.getData("y0") as number) - u * 50);
      else tp.img.setRotation((tp.dir * u * u * Math.PI) / 2);
      if (u >= 1) this.finishTip(tp);
    }

    // Chinelo da sapateira caindo
    const f = this.props.falling;
    this.fallingImg.setVisible(!!f);
    if (f) {
      const u = Math.min(1, (now - f.at) / (CHINELADA.windupMs / 1000));
      this.fallingImg.setPosition(f.x, f.y - (1 - u) * 120).setRotation(u * 6);
    }

    // Faíscas da TV quebrada
    if (this.tv.broken && this.tips.some((t) => t.id === "rack" && t.done) && now > this.sparksAt) {
      this.sparksAt = now + 0.3 + Math.random() * 0.6;
      const fr = pxRect(RACK.tip!.fallen!);
      this.fx.burst(fr.x + Math.random() * fr.w, fr.y + Math.random() * fr.h, 8, 6, ["#ffd166", "#ffffff", "#9fd8ff"], { speed: 50, up: 80, life: 0.4, glow: true });
    }

    // Folhagem tremendo
    const leaf = this.furn.get("planta")!.img;
    if (!this.mess.isTipped("planta")) leaf.setX(this.plantImgX + (now < this.shakeUntil ? Math.round(Math.sin(now * 60)) : 0));

    this.wetPrints = this.wetPrints.filter((p) => now - p.born < HAZARDS.agua.dryS);
    this.tvGlow.setAlpha(this.tvOn ? 0.5 + 0.2 * Math.sin(now * 23) : 0);
    this.drawFloor(now, et);
    this.fx.update(dt);
  }

  private drawFloor(now: number, et: number): void {
    const g = this.floorG;
    g.clear();
    // Poças: elipse azul com borda, onda que cresce e some, e brilho.
    for (const p of this.mess.puddles) {
      const r = this.mess.puddleRadius(p, now);
      if (r <= 0) continue;
      g.fillStyle(0x6eb4f0, 0.42).fillEllipse(p.x, p.y, r * 2, (r * 2) / 1.6);
      g.lineStyle(1, 0x468cd2, 0.5).strokeEllipse(p.x, p.y, r * 2, (r * 2) / 1.6);
      const rr = (now * 14 + p.born * 7) % r;
      g.lineStyle(1, 0xe6f5ff, 0.5 * (1 - rr / r)).strokeEllipse(p.x, p.y, rr * 2, (rr * 2) / 1.6);
      g.fillStyle(0xffffff, 0.7).fillRect(Math.round(p.x - r * 0.4), Math.round(p.y - r * 0.25), Math.round(r * 0.3), 2);
    }
    // Pegadas molhadas secando
    for (const w of this.wetPrints) {
      g.fillStyle(0x4a8fd0, 0.6 * (1 - (now - w.born) / HAZARDS.agua.dryS));
      const x = Math.round(w.x);
      const y = Math.round(w.y);
      g.fillRect(x - 1, y, 3, 2).fillRect(x - 2, y - 2, 1, 1).fillRect(x, y - 3, 1, 1).fillRect(x + 2, y - 2, 1, 1);
    }
    // Raio de sol (só de dia)
    // Com luz dinâmica (spec 028) a luz faz o volume; fica só um véu leve para marcar a área de regra.
    if (this.sunOn) g.fillStyle(0xffd678, this.hdLight ? 0.12 : 0.32).fillPoints(sunPoly(et) as Phaser.Math.Vector2[], true);
    // Luz da TV
    if (this.tvOn) g.fillStyle(0x96cdff, (this.hdLight ? 0.4 : 1) * (0.15 + 0.03 * Math.sin(now * 23) + 0.02 * Math.sin(now * 7))).fillPoints(TV_CONE_PX as Phaser.Math.Vector2[], true);
    // Sombra do chinelo que vai cair
    const f = this.props.falling;
    if (f) {
      const u = Math.min(1, (now - f.at) / (CHINELADA.windupMs / 1000));
      const r = CHINELADA.radius * (0.3 + 0.7 * u);
      g.fillStyle(0x2a2540, 0.2 + 0.3 * u).fillEllipse(f.x, f.y, r * 2, (r * 2) / 1.4);
    }
  }

  private log(html: string): void {
    this.opts.log?.(html);
  }
}
