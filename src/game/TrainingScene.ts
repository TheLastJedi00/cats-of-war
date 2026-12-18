import Phaser from "phaser";
import { basicAttackSoundId, HOLD_SOUNDS, mobAttackSoundId, moveSoundId, playSfx, ROACH_SFX_GAIN, type NetSfxId } from "../audio/sounds";
import type { SfxVoice } from "../audio/sfx";
import { SpecialSound } from "../audio/specialSound";
import { MURALHA_S, NINHADA_S, RONRONAR_R, SURTO_S, TRES_S, type HitOptions } from "../combat/CatFighter";
import { CACA_VARIANTS, ItemField, itemHeal, type FloorItem, type ItemKind } from "../combat/items";
import { kittenDamage, Litter, type KittenCat } from "../match/kittens";
import { FloorItemsView, KittensView, preloadCoraline, throwItem } from "./coraline";
import { lerpRange } from "../combat/formulas";
import type { CooldownView } from "../combat/recharge";
import { behind, inCircle, inCone, inLine, nearestInRange, pointAhead, type Point } from "../combat/shapes";
import { CHARACTERS, CLASSES, getCharacter } from "../data/characters";
import { moveIn, type Move, type Slot } from "../data/moves";
import { cloud, cone, dust, floatText, ghost, hairball, ring, slash, swipe, trail } from "./effects";
import { isTyping, releaseButtonFocus } from "./input";
import { mergeKeys, stick } from "./joystick";
import { velocityFor } from "./movement";
import { pausableClock } from "../match/pause";
import { followCamera, preloadCats, puff, setupShared, type FollowCamera } from "./scene";
import { CatRoom } from "./catRoom";
import { HouseMap, type HouseMapOptions } from "./HouseMap";
import { HdLighting, type HdHooks } from "./hd/HdLighting";
import { PlayerCat } from "./PlayerCat";
import { drawStatusIcons, POST_STATUSES, ScratchPost } from "./ScratchPost";
import type { Target } from "./targets";
import { DustFx } from "./DustFx";
import { preloadMob, Roach } from "./Roach";
import { cloudAlive, cloudTouches, DustGuard, type DustCloud } from "../combat/dust";
import { CHINELADA, chineladaHits, type PropEvent } from "./houseProps";
import type { CatView, RoachEvent } from "../combat/roach";
import { getMob, type MobId } from "../data/mobs";
import { catDerived } from "../data/dex";
import { CAT_SPAWNS, FLOOR_BOUNDS, furniture, HOUSE, TILE, LEVEL_NAMES, LEVEL_Z, ROACH_ENTRIES, ROOM_H, ROOM_W, tilePoint, type Level, type RoachEntry } from "../data/house";

export interface TrainingData {
  characterId: string;
  playerName: string;
  onReady?: () => void;
  /** Uma linha do registro de golpes (HTML simples, com <b>). */
  onLog?: (html: string) => void;
}

/** Estado do gato para o HUD. */
export interface TrainingStatus {
  hp: number;
  maxHp: number;
  shield: number;
  energy: number;
  embalo: number;
  camo: boolean;
  invisible: boolean;
  muralha: boolean;
  hyper: boolean;
  /** Cabral (spec 027): acúmulos de Fúria e Surto Laranja ativo. */
  fury: number;
  surto: boolean;
  /** Coraline (spec 027): filhotes em campo e itens no chão. */
  kittens: number;
  items: number;
}

export interface SlotView extends CooldownView {
  /** Barrigada: carga de 0 a 1 enquanto segura. */
  hold?: number;
  queued?: boolean;
}

/** Gato nasce na frente da toca; arranhadores entre a mesa e o rack. */
const START = CAT_SPAWNS[1];
const POSTS = HOUSE.trainingPosts.map(tilePoint);
export const MAX_ROACHES = 3;
/** Empurrão recebido: dura esse tanto, em s. */
const KNOCK_S = 0.12;
/** Unhada na Sombra que derruba um mob: a recarga fica em no máximo 2 s (só gato derrubado zera). */
const UNHADA_MOB_CD = 2;
const SLOT_KEYS: Record<string, Slot> = { J: "padrao", K: "golpe1", L: "golpe2", I: "especial" };
/** Surto Laranja: patada automática em volta a cada tanto, s, e o empurrãozinho dela, px. */
const SURTO_EVERY_S = 0.35;
const SURTO_PUSH = 6;
/** Lentidão da Bola de Pelo e do Sopro Protetor, s. */
const SLOW_S = 2;
/** Pouso da Coraline: cura de quem está no Ronronar (ela inclusive). */
export const CORALINE_LAND_HEAL = 10;
/** Voo da caça do Presente da Rua, ms. */
const THROW_MS = 260;

interface Dash {
  from: Point;
  to: Point;
  t: number;
  dur: number;
  width: number;
  hit: Set<Target>;
  onHit: (p: Target) => void;
  /** Bote na Presa: o golpe sai no fim do salto. */
  onEnd?: () => void;
}

interface Cloud {
  x: number;
  y: number;
  r: number;
  until: number;
  next: number;
  ticks: number;
  move: Move;
  g: Phaser.GameObjects.Graphics;
}

/** Campo de treino: o gato do jogador, 3 arranhadores e os 4 golpes. Sem rede. */
export class TrainingScene extends Phaser.Scene {
  player!: PlayerCat;
  posts: ScratchPost[] = [];
  roaches: Target[] = [];
  protected knock: { vx: number; vy: number; until: number } | null = null;
  map!: HouseMap;
  /** Visual HD-2D (spec 028). */
  hd!: HdLighting;
  protected room!: CatRoom;
  protected cam!: FollowCamera;
  protected data_!: TrainingData;
  private keys!: Record<"up" | "down" | "left" | "right" | "w" | "a" | "s" | "d", Phaser.Input.Keyboard.Key>;
  private dash: Dash | null = null;
  private clouds: Cloud[] = [];
  private ghosts: { x: number; y: number; t: number }[] = [];
  private lastGhost = 0;
  private holdBar!: Phaser.GameObjects.Graphics;
  /** Atordoado (chinelo, faíscas) até este tempo. */
  protected stunUntil = 0;
  /** Tontura do Pó das Asas (spec 030): trava andar, pular e golpes; 2 s de imunidade depois. */
  protected readonly dust = new DustGuard();
  /** Nuvens de pó do treino (no Multi elas são do anfitrião; aqui só o desenho vem pela rede). */
  private dustClouds: DustCloud[] = [];
  private dustFx: DustFx[] = [];
  private tightSaid = 0;
  private last = { x: 0, y: 0 };
  private queuedSlot: Slot | null = null;
  private slotKeys = new Map<Slot, Phaser.Input.Keyboard.Key>();
  /** Tempo do jogo sem as pausas do menu ☰ (spec 018): recargas e especiais não correm na pausa. */
  private pauser = pausableClock(() => this.game.loop.time);

  constructor(key = "training") {
    super(key);
  }

  init(data: TrainingData): void {
    this.data_ = data;
    this.posts = [];
    this.roaches = [];
    this.knock = null;
    this.clouds = [];
    this.ghosts = [];
    this.dash = null;
    this.items = new ItemField();
    this.itemSeq = 0;
    this.litters = [];
    this.eating.clear();
    this.fed.clear();
  }

  preload(): void {
    preloadCats(this);
    preloadMob(this, "barata");
    preloadMob(this, "mariposa");
    preloadCoraline(this);
  }

  create(): void {
    setupShared(this);
    this.map = new HouseMap(this, this.houseOptions());
    if (!this.textures.exists("status")) {
      const t = this.textures.createCanvas("status", 7 * POST_STATUSES.length, 7)!;
      drawStatusIcons(t.getContext());
      POST_STATUSES.forEach((_, i) => t.add(i, 0, i * 7, 0, 7, 7));
      t.refresh();
    }

    const char = getCharacter(this.data_.characterId);
    const start = this.startPoint();
    this.player = new PlayerCat(this, start.x, start.y, char, this.data_.playerName, "#ffd166", this.map);
    this.player.onLand = (level, from, on) => {
      const pl = this.player;
      if (pl.char.id !== "nezuko") dust(this, pl.x, pl.y - LEVEL_Z[level], pl.char.id === "chico");
      if (level !== from) floatText(this, pl.x, pl.y - 40 - LEVEL_Z[level], LEVEL_NAMES[level], level > from ? "#5fd38d" : "#c9c3e6");
      this.onProps(this.map.props.landedOn(on, pl.y, this.now()));
      // Cabral cai sempre de pé (a Fúria não esfria); a Coraline cura quem está no Ronronar.
      pl.fighter.landedJump(this.now());
      if (pl.char.id === "coraline") this.healFrom(CORALINE_LAND_HEAL, "pouso");
    };
    this.player.onTight = () => {
      if (this.now() < this.tightSaid) return;
      this.tightSaid = this.now() + 2;
      floatText(this, this.player.x, this.player.y - 40, "Não cabe!", "#c9c3e6");
    };
    this.last = { x: this.player.x, y: this.player.y };
    this.posts = this.makePosts();
    this.holdBar = this.add.graphics().setDepth(10003);
    this.aura = this.add.graphics();
    this.itemsView = new FloorItemsView(this, (x, y, l) => this.map.sortY(x, y, l));

    this.cam = followCamera(this, this.player.feet, ROOM_W, ROOM_H);
    this.room = new CatRoom(this.map, this.player, this.cam);
    this.hd = new HdLighting(this, this.map, this.hdHooks());
    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }) as typeof this.keys;
    for (const [letter, slot] of Object.entries(SLOT_KEYS)) {
      const key = kb.addKey(letter, false);
      this.slotKeys.set(slot, key);
      key.on("down", (_k: unknown, e: KeyboardEvent) => {
        if (!e?.repeat && !isTyping()) this.press(slot);
      });
      key.on("up", () => this.release(slot));
    }
    kb.addKey(K.SPACE, false).on("down", (_k: unknown, e: KeyboardEvent) => {
      if (e?.repeat || isTyping()) return;
      releaseButtonFocus();
      this.jump();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cam.off();
      this.specialSfx.cancel();
    });
    this.ready();
  }

  // ---------- Pontos de extensão (a partida muda estes) ----------

  /** Sala do treino: porta, TV e sol pelo relógio da cena; a porta abre 10 s depois de entrar. */
  protected houseOptions(): HouseMapOptions {
    return { eventTime: () => this.now() - 30, mess: true, log: (h) => this.log(h) };
  }

  /** Holofote (spec 028): o próprio gato some do foco quando está Escondido, camuflado ou invisível. */
  protected hdHooks(): HdHooks {
    const s = this.player.sprite;
    return { self: () => ({ x: s.x, y: s.y, visible: s.visible && s.alpha >= 0.99 }), log: (html) => this.log(html) };
  }

  protected startPoint(): Point {
    return START;
  }

  protected makePosts(): ScratchPost[] {
    return CHARACTERS.map((c, i) => new ScratchPost(this, c, POSTS[i].x, POSTS[i].y));
  }

  /** Cena montada. */
  protected ready(): void {
    this.log(`<b>${this.player.char.name}</b> no campo de treino. Cada arranhador tem o HP e a Pelagem de um gato. As baratas entram pela porta, pela janela e pela cozinha.`);
    this.data_.onReady?.();
  }

  /** Sem controle (desmaiado, na partida). */
  protected locked(): boolean {
    return false;
  }

  /** Limite opcional de velocidade (spec 024: Guizo Dourado limita a 145 px/s). */
  protected maxSpeed(): number | null {
    return null;
  }

  /** Gancho chamado quando um golpe é disparado (spec 024: tapa de gato no Guizo). */
  protected onMoveFired(_move: Move): void {}

  /** O chinelo caiu em cima de uma barata. */
  protected crush(r: Target, now: number): void {
    r.damage(CHINELADA.roachDamage, now);
  }

  now(): number {
    return this.pauser.now() / 1000;
  }

  /** Menu ☰ aberto no solo e no treino (spec 018): congela a cena e o tempo dos golpes. */
  setPaused(on: boolean): void {
    if (on === this.pauser.paused) return;
    if (on) {
      this.pauser.pause();
      this.scene.pause();
    } else {
      this.pauser.resume();
      this.scene.resume();
    }
  }

  /** Tudo que os golpes acertam: arranhadores e mobs. */
  targets(): Target[] {
    return [...this.posts, ...this.roaches];
  }

  /**
   * Solta um mob por uma entrada da sala (até 3 vivos, somando todos). A mariposa só entra
   * pelas entradas permitidas na ficha (Janela e Cozinha). Devolve quantos há.
   */
  spawnRoach(entry: RoachEntry["id"] = "porta", mobId: MobId = "barata"): number {
    if (this.roaches.length >= MAX_ROACHES) return this.roaches.length;
    const mob = getMob(mobId);
    if (!(mob.allowedEntries as readonly string[]).includes(entry)) return this.roaches.length;
    const e = ROACH_ENTRIES.find((x) => x.id === entry) ?? ROACH_ENTRIES[0];
    this.roaches.push(new Roach(this, mob, e.at, e.home, this.map));
    this.log(`Uma <b>${mob.name.toLowerCase()}</b> entrou pela ${e.name.toLowerCase()} (${this.roaches.length}/${MAX_ROACHES}).`);
    return this.roaches.length;
  }

  /**
   * Pó das Asas no gato (spec 030): o DustGuard decide (no ar, com a Muralha, tonto ou
   * imune, não pega). Devolve true se atordoou.
   */
  protected dustStun(now: number, secs?: number): boolean {
    const f = this.player.fighter;
    if (!this.dust.tryStun(now, { airborne: f.airborne, muralha: f.knockbackImmune(now), secs })) return false;
    playSfx("cat_stun");
    floatText(this, this.player.x, this.player.y - 46, "ATCHIM!", "#d9c48a", true);
    this.log("<b>Pó das Asas</b>: tonto por 1 s (sem andar, pular nem golpear).");
    return true;
  }

  /** Nuvem de pó nova no treino: desenho e o que pega o gato. */
  private dropDust(x: number, y: number, level: Level, owner: string, now: number): void {
    this.dustClouds.push({ x, y, level, at: now, owner });
    this.dustFx.push(new DustFx(this, x, y, level, now, this.map));
  }

  private updateDust(now: number): void {
    for (let i = this.dustFx.length - 1; i >= 0; i--) if (!this.dustFx[i].update(now)) this.dustFx.splice(i, 1);
    if (!this.dustClouds.length) return;
    this.dustClouds = this.dustClouds.filter((c) => cloudAlive(c, now));
    const p = this.player;
    if (this.dustClouds.some((c) => cloudTouches(c, { x: p.x, y: p.y, level: p.level }, now))) this.dustStun(now);
  }

  // ---------- Comandos (teclado e botões da tela) ----------

  /** Botões da tela seguros pelo mouse ou dedo (para a Barrigada guardada no ar). */
  readonly pointerHeld = new Set<Slot>();

  press(slot: Slot): void {
    if (this.locked() || this.dust.stunned(this.now())) return;
    const f = this.player.fighter;
    const intent = f.use(slot, this.now());
    if (intent.kind === "queued") this.queuedSlot = slot;
    else if (intent.kind === "fire") this.execute(intent.move);
    else if (intent.kind === "hold") {
      const id = HOLD_SOUNDS[f.holding?.id ?? ""];
      this.holdSfx?.stop();
      this.holdSfx = id ? playSfx(id) : null;
    }
    else if (intent.kind === "not_ready" && slot === "especial") this.log(`Energia em ${Math.floor(f.energy)}/100.`);
  }

  release(slot: Slot): void {
    const intent = this.player.fighter.release(slot, this.now());
    if (intent?.kind === "fire") this.execute(intent.move, intent.held ?? 0);
  }

  jump(): void {
    if (this.locked() || this.dust.stunned(this.now())) return;
    this.player.jump(this.now(), this.map.jumpScale(this.player));
  }

  /** Botão "Tomar golpe": 60 de dano no próprio gato. */
  takeHit(amount = 60): void {
    this.hurtPlayer(amount);
  }

  /**
   * Dano no gato (HP mínimo 1 no treino). A Muralha devolve 30% a quem bateu
   * (ou ao alvo mais perto). O empurrão é metade no Tank e nada com a Muralha.
   */
  protected hurtPlayer(amount: number, from?: Target, knock?: { dir: Point; px: number }): number {
    const now = this.now();
    const f = this.player.fighter;
    const r = f.takeHit(amount, now);
    this.room.reveal(now);
    floatText(this, this.player.x, this.player.y - 34 - this.player.z, `-${r.damage}${r.absorbed ? ` (escudo ${r.absorbed})` : ""}`, "#f26368");
    if (r.reflect) {
      const p = from?.alive ? from : nearestInRange(this.player, this.targets(), 400, (t) => t.alive);
      if (p) {
        p.damage(r.reflect, now);
        floatText(this, p.x, p.y - p.top, `↩ ${r.reflect}`, "#ffd166", true);
        this.log(`<b>Muralha de Pelos</b> devolveu ${r.reflect} de dano.`);
      }
    }
    if (knock && !f.knockbackImmune(now) && !f.jumping) {
      const px = knock.px * (f.cls === "tank" ? 0.5 : 1);
      this.knock = { vx: (knock.dir.x * px) / KNOCK_S, vy: (knock.dir.y * px) / KNOCK_S, until: now + KNOCK_S };
    }
    return r.damage;
  }

  status(): TrainingStatus {
    const f = this.player.fighter;
    const now = this.now();
    return {
      hp: f.hp,
      maxHp: f.stats.hp,
      shield: f.shield,
      energy: f.energy,
      embalo: f.embalo,
      camo: f.camo,
      invisible: f.invisible(now),
      muralha: f.knockbackImmune(now),
      hyper: f.hyper(now),
      fury: f.fury(now),
      surto: f.surging(now),
      kittens: this.litters.filter((l) => l.litter.owner === this.ownerUid()).reduce((n, l) => n + l.litter.kittens.length, 0),
      items: this.items.list().filter((i) => !i.by && i.owner === this.ownerUid()).length,
    };
  }

  slotView(slot: Slot): SlotView {
    const f = this.player.fighter;
    const now = this.now();
    const view: SlotView = f.cd.view(moveIn(f.id, slot).id, now);
    if (f.holding?.slot === slot) view.hold = f.holdAmount(now);
    if (f.jumping && this.queuedSlot === slot) view.queued = true;
    return view;
  }

  /** Medidor de bagunça para o painel. */
  messView(): { pct: number; label: string; broken: { label: string; count: number }[] } {
    const m = this.map.mess;
    return { pct: m.pct, label: m.label, broken: m.broken() };
  }

  /** Nova rodada: a sala volta arrumada. */
  newRound(): void {
    this.map.newRound();
    this.log("<b>Nova rodada</b>: a sala está arrumada.");
  }

  jumpView(): { ready: boolean; left: number; total: number } {
    return this.player.fighter.jumpView(this.now());
  }

  // ---------- Loop ----------

  update(_time: number, delta: number): void {
    const now = this.now();
    const dt = delta / 1000;
    const p = this.player;
    const f = p.fighter;
    const map = this.map;

    const moved = Math.hypot(p.x - this.last.x, p.y - this.last.y);
    const from = { ...this.last };
    this.last = { x: p.x, y: p.y };
    f.tick(now, dt, moved);
    // Andar por cima derruba copos e controles e chuta chinelos (pular não derruba).
    this.onProps(map.props.walk(from, { x: p.x, y: p.y }, p.level, !f.airborne, now));
    this.onProps(map.props.step(now));

    let landed: Slot | null;
    if (this.dash) {
      const d = this.dash;
      d.t += dt;
      const k = 1 / d.dur;
      f.busy = true;
      landed = p.update(delta, (d.to.x - d.from.x) * k, (d.to.y - d.from.y) * k, p.horiz === "right" ? "run_right" : "run_left");
      for (const post of d.width > 0 ? this.targets() : [])
        if (post.alive && !d.hit.has(post) && this.sameLevel(post) && Math.hypot(post.x - p.x, post.y - p.y) <= d.width / 2 + 10) {
          d.hit.add(post);
          d.onHit(post);
        }
      // A linha da investida é golpe físico: tomba o que pegar no caminho.
      if (d.width > 0) this.physical(p.x, p.y, d.width / 2);
      if (f.hyper(now)) this.addGhost(now);
      if (d.t >= d.dur) {
        this.dash = null;
        f.busy = false;
        d.onEnd?.();
      }
    } else {
      const k = this.keys;
      const typed = {
        up: k.up.isDown || k.w.isDown,
        down: k.down.isDown || k.s.isDown,
        left: k.left.isDown || k.a.isDown,
        right: k.right.isDown || k.d.isDown,
      };
      // Teclado e joystick de toque somam (spec 014).
      const keys = mergeKeys(typed, stick.keys);
      const stunned = now < this.stunUntil || this.dust.stunned(now) || this.locked();
      const rawSpeed = f.speed(now) * this.room.speedMul(now);
      const cap = this.maxSpeed();
      const speed = cap !== null ? Math.min(rawSpeed, cap) : rawSpeed;
      let { vx, vy } = stunned ? { vx: 0, vy: 0 } : velocityFor(keys, speed);
      if (this.knock && now < this.knock.until && !f.jumping) ({ vx, vy } = this.knock);
      else {
        this.knock = null;
        ({ vx, vy } = this.room.velocity(vx, vy, dt, now));
      }
      landed = p.update(delta, vx, vy);
      if ((vx || vy) && f.hyper(now)) this.addGhost(now);
    }
    if (landed) {
      this.queuedSlot = null;
      this.press(landed);
      // Barrigada guardada no ar: se a tecla já foi solta, sai sem carga.
      if (f.holding && !this.slotKeys.get(landed)?.isDown && !this.pointerHeld.has(landed)) this.release(landed);
    }
    // Três da Manhã: tudo que o Neskau encosta cai.
    if (f.hyper(now)) this.physical(p.x, p.y, 20);
    this.updateSurto(now);
    this.updateItems();
    this.updateKittens(now, dt);
    this.updatePurr(dt);

    for (const e of this.room.after(now, dt)) {
      if (e.type === "heal") f.hp = Math.min(f.stats.hp, f.hp + (f.stats.hp * e.pct) / 100);
      else {
        f.hp = Math.max(f.minHp, f.hp - e.amount);
        if (e.stunMs) {
          this.stunUntil = now + e.stunMs / 1000;
          floatText(this, p.x, p.y - 34, `-${e.amount}`, "#f26368");
          this.room.reveal(now);
        }
      }
    }

    // Escondido: o dono vê a 40%. Camuflagem e invisibilidade aparecem como transparência; Muralha brilha.
    p.sprite.setAlpha(p.hidden ? 0.4 : f.invisible(now) ? 0.3 : f.camo ? 0.55 : 1);
    if (f.knockbackImmune(now)) p.sprite.setTint(Math.floor(now * 8) % 2 ? 0xffd166 : 0xffffff);
    else if (f.surging(now)) p.sprite.setTint(Math.floor(now * 10) % 2 ? 0xffa45c : 0xffffff);
    else p.sprite.clearTint();

    this.drawHoldBar(now);
    this.updateHoldSfx();
    this.specialSfx.update(this.now());
    this.updatePosts(now, dt);
    this.updateRoaches(now, dt);
    this.updateClouds(now);
    this.updateGhosts(now, dt);
    map.update(now, dt);
  }

  /** Golpe físico com área circular: tomba móveis e derruba itens. */
  private physical(x: number, y: number, r: number): void {
    const p = this.player;
    this.onProps(this.map.props.physicalHit(x, y, r, p.level, p.x, this.now()));
  }

  /** O que os itens da sala fizeram: desenho no mapa e, na chinelada, quem estava embaixo. */
  protected onProps(ev: PropEvent[]): void {
    const now = this.now();
    const p = this.player;
    this.map.handle(ev, now, p.char.name);
    for (const e of ev) {
      if (e.type !== "chinelada_land") continue;
      let n = 0;
      for (const r of this.roaches)
        if (r.alive && (r.level ?? 0) === 0 && chineladaHits(e, r.x, r.y)) {
          this.crush(r, now);
          floatText(this, r.x, r.y - 20, "Esmagada!", "#e8423a", true);
          n++;
        }
      if (n) this.log(`O chinelo esmagou <b>${n}</b> barata${n > 1 ? "s" : ""}.`);
      if (p.level === 0 && !p.fighter.airborne && chineladaHits(e, p.x, p.y)) {
        this.stunUntil = now + CHINELADA.catStunMs / 1000;
        floatText(this, p.x, p.y - 44, "Atordoado", "#3a7bd5");
      }
    }
  }

  /** Alvo na mesma altura do gato (arranhadores ficam no chão). */
  private sameLevel(t: Target): boolean {
    return (t.level ?? 0) === this.player.level;
  }

  // ---------- Golpes ----------

  /** Som da carga de um golpe de segurar (Barrigada); para quando a carga acaba. */
  private holdSfx: SfxVoice | null = null;
  /** Zumbido e fim do especial do próprio gato (spec 015). */
  private readonly specialSfx = new SpecialSound();
  /** Último Arranque, s (o seguido sobe 2 semitons). */
  private lastArranque = -Infinity;

  /** Toca o som do golpe; MatchScene sobrescreve para também sincronizar com aliados. `transpose` só vale aqui (a rede manda só o som). */
  protected onAttackSfx(id: NetSfxId, transpose = 0): void {
    playSfx(id, { transpose });
  }

  /** Para o som da carga assim que o gato não está mais segurando. */
  private updateHoldSfx(): void {
    if (this.holdSfx && !this.player.fighter.holding) {
      this.holdSfx.stop();
      this.holdSfx = null;
    }
  }

  private execute(move: Move, held = 0): void {
    const now = this.now();
    const p = this.player;
    const f = p.fighter;
    // Só acerta quem está na mesma altura (golpes no chão não pegam quem está em cima de um móvel).
    const alive = (t: Target) => t.alive && this.sameLevel(t);
    const targets = this.targets().filter((t) => this.sameLevel(t));
    this.room.reveal(now);
    this.onMoveFired(move);
    const z = p.z;

    switch (move.id) {
      case "patada": {
        const target = nearestInRange(p, targets, move.range as number, alive);
        if (target) p.lookAt(target.x, target.y);
        const { boosted } = f.confirm(move, now);
        // A 2ª patada do combo sobe um semitom: o combo soa como sequência.
        this.onAttackSfx(basicAttackSoundId(f.id, boosted), f.comboStep === 2 ? 1 : 0);
        swipe(this, p.x + p.face.x * 14, p.y - 10 - z + p.face.y * 8, p.face, boosted);
        // Na frente de um item pequeno ou da sapateira, a patada derruba em vez de bater.
        const ev = this.map.props.patada(p.x, p.y, p.face, p.level, now);
        if (ev.length) {
          this.onProps(ev);
          return;
        }
        const base = (move.damageBase as number) * (boosted ? 1.5 : 1);
        // Garrada Larga (Cabral): a 3ª patada acerta todos num arco de 120° e 36 px à frente.
        if (boosted && f.id === "cabral") {
          const hit = targets.filter((t) => t.alive && inCone(p, p.face, 36, 120, t));
          if (!hit.length) return f.reveal(now);
          const dealt = hit.reduce((sum, t) => sum + this.hitPost(t, base), 0);
          this.landed("patada", dealt);
          this.log(`<b>Garrada Larga</b>: ${hit.length} alvo(s) no arco.`);
          return;
        }
        if (!target) {
          f.reveal(now);
          return;
        }
        this.landed("patada", this.hitPost(target, base));
        if (!boosted) return;
        if (f.id === "coraline") {
          target.push(target.x - p.x, target.y - p.y, 12);
          const side = p.face.x >= 0 ? 1 : -1;
          this.dropItem("petisco", { x: target.x - side * 14, y: target.y + 6 }, target.level ?? 0);
          this.log("<b>Patada Protetora</b>: empurrou e derrubou um petisco (cura 25 HP).");
          return;
        }
        if (f.id === "cabral") return;
        if (f.id === "chico") {
          target.push(target.x - p.x, target.y - p.y, 24);
          this.log("<b>Patada Pesada</b>: empurrou 24 px.");
        } else if (f.id === "nezuko") {
          target.startBleed(now);
          this.log("<b>Arranhão</b>: o alvo sangra por 2 s.");
        } else this.log("<b>Patada Elétrica</b>: +1 de Embalo.");
        return;
      }
      case "barrigada": {
        const len = lerpRange(move.range!, held);
        const dmg = lerpRange(move.damageBase, held);
        const face = { ...p.face };
        this.startDash(pointAhead(p, face, len), 0.25, move.width ?? 24, (post) => {
          this.hitPost(post, dmg);
          post.push(face.x, face.y, 24);
          post.flag("stun", 0.8, this.now());
        });
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        this.log(`<b>Barrigada</b> com ${Math.round(held * 100)}% de carga: ${Math.round(len)} px, dano base ${Math.round(dmg)}.`);
        return;
      }
      case "miado-trovao": {
        this.onAttackSfx(moveSoundId(move.id));
        ring(this, p.x, p.y - 6 - z, move.radius!, 0x7fb2ff);
        let n = 0;
        for (const post of targets)
          if (post.alive && inCircle(p, post, move.radius!)) {
            this.hitPost(post, move.damageBase as number);
            post.flag("taunt", 3, now);
            n++;
          }
        f.confirm(move, now);
        if (!n) f.reveal(now);
        this.log(`<b>Miado Trovão</b>: ${n} provocado(s), escudo de ${f.shield}.`);
        return;
      }
      case "muralha-de-pelos":
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        this.specialSfx.start(move.id, now, MURALHA_S);
        this.log("<b>Muralha de Pelos</b>: 10 s imune a empurrão, devolve 30% do dano. Teste com <b>Tomar golpe</b>.");
        return;
      case "sumico":
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        puff(this, p.x, p.y - 10 - z);
        this.log("<b>Sumiço</b>: invisível por 3 s e 20% mais rápida.");
        return;
      case "unhada-na-sombra": {
        const target = nearestInRange(p, targets, move.range as number, alive);
        if (!target) {
          this.log(`<b>Unhada na Sombra</b>: nenhum alvo em ${move.range} px.`);
          return;
        }
        const fromCamo = f.fromCamo(now);
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        // Saindo da Camuflagem é sempre crítico: o "ting" entra junto com o corte.
        if (fromCamo) this.time.delayedCall(260, () => playSfx("atk_critico"));
        puff(this, p.x, p.y - 10);
        const spot = behind(p, target, 14);
        p.teleport(spot.x, spot.y);
        p.lookAt(target.x, target.y);
        slash(this, target.x, target.y - 16 - z);
        this.physical(p.x, p.y, 32);
        this.hitPost(target, move.damageBase as number, { critFromCamo: true }, () => {
          // Derrubar um gato zera a recarga; um mob só a encurta, senão vira spam nas baratas.
          if (target.isCat) {
            f.cd.reset(move.id);
            this.log("Gato derrubado: recarga da Unhada zerada.");
          } else {
            f.cd.cap(move.id, now, UNHADA_MOB_CD);
            this.log(`Alvo derrubado: recarga da Unhada em ${UNHADA_MOB_CD} s.`);
          }
        });
        this.log(`<b>Unhada na Sombra</b> ${fromCamo ? "saindo da Camuflagem: crítico ×2" : "fora da Camuflagem"}.`);
        return;
      }
      case "tempestade-de-pelos": {
        const target = nearestInRange(p, targets, move.range as number, alive);
        const c = target ? { x: target.x, y: target.y } : pointAhead(p, p.face, move.range as number);
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        this.specialSfx.start(move.id, now, move.ticks ?? 3);
        this.clouds.push({ ...c, r: move.radius!, until: now + (move.ticks ?? 3), next: now, ticks: 0, move, g: cloud(this, c.x, c.y - 6, move.radius!) });
        // A nuvem que surge é golpe físico em todas as alturas.
        for (const level of [0, 1, 2] as const) this.onProps(this.map.props.physicalHit(c.x, c.y, move.radius!, level, p.x, now));
        this.log("<b>Tempestade de Pelos</b>: cega e fere quem está na nuvem por 10 s.");
        return;
      }
      case "arranque": {
        this.startDash(pointAhead(p, p.face, move.range as number), 0.18, move.width ?? 20, (post) => {
          this.hitPost(post, move.damageBase as number);
          post.flag("reveal", 1.5, this.now());
        });
        f.confirm(move, now);
        // Duas cargas seguidas: a segunda sai mais aguda.
        this.onAttackSfx(moveSoundId(move.id), now - this.lastArranque < 1 ? 2 : 0);
        this.lastArranque = now;
        this.log(`<b>Arranque</b>: ${f.cd.view(move.id, now).charges ?? 0} carga(s) sobrando.`);
        return;
      }
      case "miau-miau-miau": {
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        for (let i = 0; i < (move.hits ?? 5); i++)
          this.time.delayedCall(i * 120, () => {
            const t = this.now();
            cone(this, p.x, p.y - 8 - p.z, p.face, move.range as number, move.angle!);
            this.physical(p.x + p.face.x * 22, p.y + p.face.y * 16, 22);
            let any = false;
            for (const post of this.targets())
              if (post.alive && this.sameLevel(post) && inCone(p, p.face, move.range as number, move.angle!, post)) {
                this.hitPost(post, move.damageBase as number);
                any = true;
              }
            if (any) f.cd.reduce("arranque", 0.4);
            else f.reveal(t);
          });
        this.log("<b>Miau-Miau-Miau</b>: 5 patadas; cada acerto adianta 0,4 s o Arranque.");
        return;
      }
      case "tres-da-manha":
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        this.specialSfx.start(move.id, now, TRES_S);
        this.log("<b>Três da Manhã</b>: 10 s hiperativa, recargas 50% mais rápidas.");
        return;
      case "bola-de-pelo": {
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        const end = pointAhead(p, p.face, move.range as number);
        // A bola para na primeira barata da linha e respinga em volta dela.
        const first = targets
          .filter((t) => t.alive && inLine(p, end, move.width ?? 20, t))
          .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
        const stop = first ? { x: first.x, y: first.y } : end;
        hairball(this, { x: p.x, y: p.y - 10 - z }, { x: stop.x, y: stop.y - 10 - z });
        if (!first) {
          f.reveal(now);
          this.log("<b>Bola de Pelo</b>: não pegou ninguém.");
          return;
        }
        this.time.delayedCall(140, () => {
          const t = this.now();
          const hit = targets.filter((o) => o.alive && (o === first || inCircle(first, o, move.radius ?? 28)));
          for (const o of hit) {
            this.hitPost(o, move.damageBase as number);
            o.flag("slow", SLOW_S, t);
          }
          if (hit.length) this.landed("habilidade");
          ring(this, stop.x, stop.y - 4, move.radius ?? 28, 0xb07a4c);
          this.log(`<b>Bola de Pelo</b>: ${hit.length} alvo(s) com Lentidão por ${SLOW_S} s.`);
        });
        return;
      }
      case "bote-na-presa": {
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        // Pula na barata mais perto à frente (até 88 px) ou 88 px adiante.
        const prey = nearestInRange(p, targets, move.range as number, (t) => alive(t) && (t.x - p.x) * p.face.x + (t.y - p.y) * p.face.y >= 0);
        const to = prey ? { x: prey.x - p.face.x * 6, y: prey.y - p.face.y * 6 } : pointAhead(p, p.face, move.range as number);
        const face = { ...p.face };
        this.startDash(to, 0.28, 0, () => {}, () => {
          const t = this.now();
          ring(this, p.x, p.y - 4, move.radius!, 0xe86f2c);
          dust(this, p.x, p.y, true);
          this.physical(p.x, p.y, move.radius!);
          let n = 0;
          for (const o of this.targets())
            if (o.alive && this.sameLevel(o) && inCircle(p, o, move.radius!)) {
              const slowed = o.has("slow", t);
              this.hitPost(o, (move.damageBase as number) * (slowed ? 1.3 : 1));
              o.push(o.x - p.x || face.x, o.y - p.y || face.y, 18);
              n++;
            }
          if (n) this.landed("habilidade");
          else f.reveal(t);
          this.log(`<b>Bote na Presa</b>: ${n} alvo(s) no pouso.`);
        });
        return;
      }
      case "presente-da-rua": {
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        const face = { ...p.face };
        const land = this.throwLanding(face, move.range as number);
        let n = 0;
        for (const o of targets)
          if (o.alive && inLine(p, land, move.width ?? 18, o)) {
            this.hitPost(o, move.damageBase as number);
            o.push(face.x, face.y, 8);
            n++;
          }
        if (n) this.landed("habilidade");
        else f.reveal(now);
        const v = Math.floor(Math.random() * CACA_VARIANTS);
        throwItem(this, { x: p.x, y: p.y, z: z + 10 }, { ...land, z: LEVEL_Z[land.level] }, { kind: "caca", v }, THROW_MS);
        this.time.delayedCall(THROW_MS, () => this.dropItem("caca", land, land.level, v));
        this.log(`<b>Presente da Rua</b>: ${n} barata(s) no caminho; a caça cura 12% de quem comer.`);
        return;
      }
      case "sopro-protetor": {
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        cone(this, p.x, p.y - 8 - z, p.face, move.range as number, move.angle!);
        let n = 0;
        for (const o of targets)
          if (o.alive && inCone(p, p.face, move.range as number, move.angle!, o)) {
            this.hitPost(o, move.damageBase as number);
            o.push(o.x - p.x, o.y - p.y, 20);
            o.flag("slow", SLOW_S, now);
            n++;
          }
        if (n) this.landed("habilidade");
        else f.reveal(now);
        this.log(`<b>Sopro Protetor</b>: ${n} barata(s) empurrada(s) e com Lentidão.`);
        return;
      }
      case "ninhada-em-acao":
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        this.specialSfx.start(move.id, now, NINHADA_S);
        this.summonKittens(now);
        this.log("<b>Ninhada em Ação</b>: os filhotes acompanham o time por 10 s.");
        return;
      case "surto-laranja":
        f.confirm(move, now);
        this.onAttackSfx(moveSoundId(move.id));
        this.specialSfx.start(move.id, now, SURTO_S);
        this.nextSurto = now;
        this.log("<b>Surto Laranja</b>: 10 s se debatendo, Fúria no máximo e patadas em volta a cada 0,35 s.");
        return;
    }
  }

  /** Golpe acertou (uma vez por golpe): Fúria e Energia do Cabral e da Coraline. A patada com Fúria cheia cura. */
  private landed(kind: "patada" | "habilidade", dealt = 0): void {
    const f = this.player.fighter;
    const now = this.now();
    f.landed(kind, now);
    if (kind !== "patada" || !dealt) return;
    const healed = f.lifesteal(dealt, now);
    if (healed) floatText(this, this.player.x, this.player.y - 46 - this.player.z, `+${healed}`, "#5fd38d");
  }

  // ---------- Coraline: itens, filhotes e Ronronar (spec 027) ----------

  protected items = new ItemField();
  private itemSeq = 0;
  private itemsView!: FloorItemsView;
  protected litters: { litter: Litter; view: KittensView }[] = [];
  /** Itens que este jogador está tentando comer (esperando a rede). */
  protected readonly eating = new Set<string>();
  /** Itens da Coraline já contados para a Energia dela. */
  protected readonly fed = new Set<string>();
  private aura!: Phaser.GameObjects.Graphics;
  private purrShown = 0;
  private purrAt = 0;

  /** Relógio dos itens e filhotes (na partida, o do servidor, igual para todos). */
  protected itemNow(): number {
    return this.now();
  }

  /** Quem é este jogador para itens e filhotes. */
  protected ownerUid(): string {
    return "local";
  }

  /** A Coraline largou um item (a partida publica). */
  protected onItemDropped(_item: FloorItem): void {}

  /** Um item deste jogador saiu do chão: venceu ou passou do limite (a partida apaga). */
  protected onItemGone(_item: FloorItem): void {}

  /** Gatos que os filhotes podem acompanhar (no treino, só o próprio). */
  protected kittenCats(): KittenCat[] {
    const p = this.player;
    return [{ uid: this.ownerUid(), x: p.x, y: p.y, level: p.level, fainted: p.fighter.fainted }];
  }

  /** Filhotes batem de verdade aqui (na partida, quem bate é o anfitrião). */
  protected kittensStrike(): boolean {
    return true;
  }

  /** De onde vem o Ronronar: a Coraline (no treino, só se for o próprio gato). */
  protected purrSources(): { x: number; y: number }[] {
    const p = this.player;
    return p.char.id === "coraline" && !p.fighter.fainted ? [{ x: p.x, y: p.y }] : [];
  }

  /** Onde a caça cai: no fim da linha ou antes de bater numa parede/móvel. */
  private throwLanding(face: Point, range: number): Point & { level: 0 | 1 | 2 } {
    const p = this.player;
    const t = this.map.terrain;
    let last = { x: p.x, y: p.y, level: p.level };
    for (let d = 8; d <= range; d += 8) {
      const x = p.x + face.x * d;
      const y = p.y + face.y * d;
      if (!t.inBounds(x, y) || t.higherAt(x, y, p.level) || (p.level === 0 && t.blocked(x, y, p.char.id))) break;
      last = { x, y, level: p.level === 0 ? 0 : t.supportAt(x, y, p.level).level };
    }
    return last;
  }

  /** Larga um item no chão; passando de 3, o mais antigo some. */
  protected dropItem(kind: ItemKind, at: Point, level: 0 | 1 | 2, v = 0): void {
    const item: FloorItem = { id: `${this.ownerUid()}-${Date.now().toString(36)}-${++this.itemSeq}`, owner: this.ownerUid(), kind, v, x: Math.round(at.x), y: Math.round(at.y), level, t: this.itemNow() };
    for (const gone of this.items.add(item)) this.onItemGone(gone);
    this.onItemDropped(item);
  }

  /** Comer: no treino, na hora; a partida pergunta à rede quem chegou primeiro. */
  protected eatItem(item: FloorItem): void {
    if (this.items.take(item.id, this.ownerUid())) this.applyEat(item);
  }

  /** Este gato comeu o item: cura, som e (se o item for dele mesmo) a Energia da Coraline. */
  protected applyEat(item: FloorItem): void {
    const f = this.player.fighter;
    const healed = f.heal(itemHeal(item.kind, f.stats.hp));
    playSfx("item_comer");
    floatText(this, this.player.x, this.player.y - 46 - this.player.z, `+${healed}`, "#5fd38d", true);
    if (item.owner === this.ownerUid() && !this.fed.has(item.id)) {
      this.fed.add(item.id);
      f.fedAlly();
    }
    this.log(`<b>${item.kind === "caca" ? "Caça" : "Petisco"}</b>: +${healed} HP.`);
  }

  private updateItems(): void {
    const t = this.itemNow();
    const p = this.player;
    for (const gone of this.items.expire(t)) if (gone.owner === this.ownerUid()) this.onItemGone(gone);
    if (!p.fighter.fainted && !p.fighter.airborne) {
      const i = this.items.under(p.x, p.y, p.level, t);
      if (i && !this.eating.has(i.id)) this.eatItem(i);
    }
    this.itemsView.sync(this.items.list(), t);
  }

  /** Ninhada em Ação: os filhotes nascem com os parceiros de agora. */
  protected summonKittens(_now: number): void {
    this.addLitter(new Litter(this.ownerUid(), this.itemNow(), this.kittenCats()));
  }

  protected addLitter(litter: Litter): void {
    const old = this.litters.findIndex((l) => l.litter.owner === litter.owner);
    if (old >= 0) {
      this.litters[old].view.destroy();
      this.litters.splice(old, 1);
    }
    this.litters.push({ litter, view: new KittensView(this, litter, (x, y, l) => this.map.sortY(x, y, l)) });
  }

  private updateKittens(now: number, dt: number): void {
    if (!this.litters.length) return;
    const t = this.itemNow();
    const cats = this.kittenCats();
    const targets = this.targets().filter((o) => o.alive);
    const byId = new Map(targets.map((o, i) => [String(i), o]));
    const list = targets.map((o, i) => ({ id: String(i), x: o.x, y: o.y, level: (o.level ?? 0) as 0 | 1 | 2 }));
    for (const l of this.litters) {
      for (const s of l.litter.step(t, cats, list)) {
        const o = byId.get(s.target);
        if (!o || !this.kittensStrike()) continue;
        const { damage, crit } = kittenDamage(o.reduction);
        const killed = o.damage(damage, now);
        floatText(this, o.x, o.y - o.top, String(damage), crit ? "#ffd166" : "#9be36b", crit);
        if (killed) this.log(`Um filhote derrubou: ${o.defeatText}`);
      }
      l.view.update(now, dt);
    }
    for (const l of this.litters.filter((x) => x.litter.done(t))) l.view.destroy();
    this.litters = this.litters.filter((x) => !x.litter.done(t));
  }

  /** Cura de quem está no Ronronar (o pouso da Coraline). */
  protected healFrom(amount: number, why: string): void {
    const p = this.player;
    if (!this.purrSources().some((s) => Math.hypot(s.x - p.x, s.y - p.y) <= RONRONAR_R)) return;
    const healed = p.fighter.heal(amount);
    if (healed) floatText(this, p.x, p.y - 46 - p.z, `+${healed}`, "#5fd38d");
    if (healed && why) this.log(`<b>Ronronar</b> (${why}): +${healed} HP.`);
  }

  /** Ronronar: 3 HP/s para quem está a até 96 px da Coraline. */
  private updatePurr(dt: number): void {
    const p = this.player;
    const g = this.aura;
    g.clear();
    const sources = this.purrSources();
    if (!sources.length) return;
    const now = this.now();
    const pulse = 0.5 + 0.5 * Math.sin(now * 3);
    g.setDepth(1);
    for (const s of sources) {
      g.lineStyle(1, 0x34c78a, 0.25 + 0.2 * pulse).strokeEllipse(s.x, s.y, RONRONAR_R * 2, RONRONAR_R * 1.3);
      g.fillStyle(0x34c78a, 0.05).fillEllipse(s.x, s.y, RONRONAR_R * 2, RONRONAR_R * 1.3);
    }
    if (!sources.some((s) => Math.hypot(s.x - p.x, s.y - p.y) <= RONRONAR_R)) return;
    this.purrShown += p.fighter.purr(dt);
    if (this.purrShown > 0 && now - this.purrAt >= 1) {
      this.purrAt = now;
      floatText(this, p.x + 10, p.y - 40 - p.z, `+${this.purrShown}`, "#5fd38d");
      this.purrShown = 0;
    }
  }

  /** Próxima patada automática do Surto Laranja, s. */
  private nextSurto = 0;

  /** Surto Laranja: se debatendo, bate em tudo a até 52 px e tomba o que encosta. */
  private updateSurto(now: number): void {
    const p = this.player;
    const f = p.fighter;
    if (!f.surging(now)) return;
    this.physical(p.x, p.y, 20);
    if (now < this.nextSurto) return;
    this.nextSurto = now + SURTO_EVERY_S;
    const move = moveIn("cabral", "especial");
    const a = Math.random() * Math.PI * 2;
    swipe(this, p.x + Math.cos(a) * 12, p.y - 10 - p.z + Math.sin(a) * 8, { x: Math.cos(a), y: Math.sin(a) }, true);
    for (const o of this.targets())
      if (o.alive && this.sameLevel(o) && inCircle(p, o, move.radius!)) {
        this.hitPost(o, move.damageBase as number);
        o.push(o.x - p.x, o.y - p.y, SURTO_PUSH);
      }
  }

  private startDash(to: Point, dur: number, width: number, onHit: (p: Target) => void, onEnd?: () => void): void {
    const from = { x: this.player.x, y: this.player.y };
    const color = this.player.fighter.id === "chico" ? 0x7fb2ff : this.player.fighter.id === "cabral" ? 0xe86f2c : 0xf5a623;
    trail(this, { x: from.x, y: from.y - 6 }, { x: to.x, y: to.y - 6 }, Math.max(width, 10), color);
    this.dash = { from, to, t: 0, dur, width, hit: new Set(), onHit, onEnd };
    this.player.fighter.busy = true;
  }

  /** Bate num alvo; devolve o dano causado (0 se já estava caído). */
  protected hitPost(post: Target, base: number, o: HitOptions = {}, onKill?: () => void): number {
    if (!post.alive) return 0;
    const now = this.now();
    const r = this.player.fighter.hit(post, base, now, o);
    const killed = post.damage(r.damage, now);
    floatText(this, post.x, post.y - post.top, String(r.damage), r.crit ? "#ffd166" : "#f2ecff", r.crit);
    // Golpe que acerta acende uma luz curta na cor da classe (spec 028).
    if (r.damage > 0 && !o.flat) this.hd.flash(post.x, post.y - post.top / 2, parseInt(CLASSES[this.player.char.class].color.slice(1), 16));
    if (killed) {
      onKill?.();
      this.log(post.defeatText);
    }
    return r.damage;
  }

  private updatePosts(now: number, dt: number): void {
    for (const post of this.posts) {
      const bleed = post.update(now, dt);
      if (bleed) this.hitPost(post, bleed, { flat: true, keepCamo: true, crit: false });
    }
  }

  protected updateRoaches(now: number, dt: number): void {
    this.updateDust(now);
    if (!this.roaches.length) return;
    const p = this.player;
    const f = p.fighter;
    const st = this.room.state;
    // Escondido: não é percebido. Na Sombra, o raio de detecção cai pela metade.
    const detection = catDerived(p.char).detection * (st.shade ? 0.5 : 1);
    const [pcx, pcy] = furniture("planta").circle!;
    const view: CatView = {
      x: p.x,
      y: p.y,
      detection,
      hidden: f.fromCamo(now) || p.hidden,
      airborne: f.airborne,
      level: p.fighter.jumping ? p.jumpFrom : p.level,
      shake: now < this.map.shakeUntil ? { x: pcx * TILE, y: pcy * TILE } : null,
      inPlant: st.plant,
    };
    const map = this.map;
    for (const roach of this.roaches as Roach[]) {
      const { events, bleed } = roach.update(now, dt, view, FLOOR_BOUNDS, map.roachWorld(now));
      if (map.mess.tvBroken && roach.alive && roach.level === 0) {
        const zap = map.sparkAt(roach, now);
        if (zap) {
          roach.flag("stun", zap.stunMs / 1000, now);
          this.hitPost(roach, zap.damage, { flat: true, keepCamo: true, crit: false });
        }
      }
      if (bleed) this.hitPost(roach, bleed, { flat: true, keepCamo: true, crit: false });
      for (const e of events) {
        if (e.type === "dust") {
          playSfx(mobAttackSoundId(roach.mob.id, "po-das-asas")!, { gain: ROACH_SFX_GAIN });
          this.dropDust(e.x, e.y, e.level, roach.name, now);
        } else this.onRoachEvent(roach, e);
      }
    }
  }

  protected onRoachEvent(roach: Target, e: RoachEvent): void {
    const moth = roach instanceof Roach && roach.mob.id === "mariposa";
    if (moth && this.onMothEvent(roach, e)) return;
    switch (e.type) {
      case "aggro":
        this.log("Uma barata percebeu você.");
        return;
      case "windup":
        playSfx(mobAttackSoundId("barata", "investida")!, { gain: ROACH_SFX_GAIN });
        this.log("A barata <b>empinou</b>: vem investida!");
        return;
      case "bite":
        playSfx(mobAttackSoundId("barata", "mordida")!, { gain: ROACH_SFX_GAIN });
        this.log(`<b>Mordidinha</b>: ${this.hurtPlayer(e.base, roach)} de dano.`);
        return;
      case "charge_hit":
        playSfx(mobAttackSoundId("barata", "investida")!, { gain: ROACH_SFX_GAIN });
        this.log(`<b>Investida</b>: ${this.hurtPlayer(e.base, roach, { dir: e.dir, px: e.knockback })} de dano e empurrão.`);
        return;
      case "dodge":
        floatText(this, this.player.x, this.player.y - 46, "Esquiva!", "#5fd38d", true);
        this.log("<b>Esquiva!</b> A investida passou por baixo do salto.");
        return;
      case "climb":
        floatText(this, roach.x, roach.y - 22, "escalando", "#c9c3e6");
        return;
      case "flee":
        floatText(this, roach.x, roach.y - 22, "Luz!", "#3a7bd5");
        return;
      case "investigate":
        floatText(this, roach.x, roach.y - 22, "?", "#ffd166", true);
        this.log("As folhas tremeram: uma barata vem ver.");
        return;
      case "found":
        this.room.reveal(this.now(), 2);
        floatText(this, this.player.x, this.player.y - 40, "Achou!", "#e8423a", true);
        this.log("A barata <b>achou</b> você na planta.");
        return;
    }
  }

  /** Eventos da mariposa (spec 030). Devolve true se tratou. */
  private onMothEvent(roach: Roach, e: RoachEvent): boolean {
    switch (e.type) {
      case "aggro":
        this.log("Uma mariposa percebeu você.");
        return true;
      case "windup":
        playSfx("moth_dive_warn", { gain: ROACH_SFX_GAIN });
        this.log("A mariposa <b>mirou</b>: vem a Investida Rasante! Acerte um golpe no aviso para anular.");
        return true;
      case "charge_hit":
        playSfx(mobAttackSoundId("mariposa", "mergulho")!, { gain: ROACH_SFX_GAIN });
        this.log(`<b>Investida Rasante</b>: ${this.hurtPlayer(e.base, roach, { dir: e.dir, px: e.knockback })} de dano e empurrão.`);
        return true;
      case "dodge":
        floatText(this, this.player.x, this.player.y - 46, "Esquiva!", "#5fd38d", true);
        this.log("<b>Esquiva!</b> O mergulho passou por baixo do salto.");
        return true;
    }
    return false;
  }

  private updateClouds(now: number): void {
    const f = this.player.fighter;
    for (const c of this.clouds) {
      if (now >= c.next && c.ticks < (c.move.ticks ?? 3)) {
        c.next += 1;
        c.ticks++;
        for (const post of this.targets())
          if (post.alive && inCircle(c, post, c.r)) {
            this.hitPost(post, c.move.damageBase as number, { keepCamo: true });
            post.flag("blind", 1.1, now);
          }
      }
      if (Math.hypot(this.player.x - c.x, this.player.y - c.y) <= c.r) f.stayHidden(now + 0.1);
    }
    for (const c of this.clouds.filter((c) => now >= c.until)) c.g.destroy();
    this.clouds = this.clouds.filter((c) => now < c.until);
  }

  private addGhost(now: number): void {
    if (now - this.lastGhost < 0.06) return;
    this.lastGhost = now;
    ghost(this, this.player.sprite);
    this.ghosts.push({ x: this.player.x, y: this.player.y, t: 0 });
  }

  private updateGhosts(now: number, dt: number): void {
    const dmg = moveIn("neskau", "especial").damageBase as number;
    for (const g of this.ghosts) {
      g.t += dt;
      for (const post of this.targets())
        if (post.alive && post.ghostHitAt < now && Math.hypot(post.x - g.x, post.y - g.y) < 14) {
          post.ghostHitAt = now + 0.5;
          this.hitPost(post, dmg, { keepCamo: true });
        }
    }
    this.ghosts = this.ghosts.filter((g) => g.t < 0.4);
  }

  private drawHoldBar(now: number): void {
    const f = this.player.fighter;
    this.holdBar.clear();
    if (!f.holding) return;
    const x = Math.round(this.player.x) - 12;
    const y = Math.round(this.player.y) - 40;
    this.holdBar.fillStyle(0x0b0a14, 0.9).fillRect(x - 1, y - 1, 26, 5);
    this.holdBar.fillStyle(0x3a3458).fillRect(x, y, 24, 3);
    this.holdBar.fillStyle(Phaser.Display.Color.HexStringToColor(CLASSES[this.player.char.class].color).color).fillRect(x, y, Math.round(24 * f.holdAmount(now)), 3);
  }

  protected log(html: string): void {
    this.data_.onLog?.(html);
  }
}
