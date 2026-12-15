import Phaser from "phaser";
import { basicAttackSoundId, HOLD_SOUNDS, mobAttackSoundId, moveSoundId, playSfx, ROACH_SFX_GAIN, type NetSfxId } from "../audio/sounds";
import type { SfxVoice } from "../audio/sfx";
import { SpecialSound } from "../audio/specialSound";
import { MURALHA_S, TRES_S, type HitOptions } from "../combat/CatFighter";
import { lerpRange } from "../combat/formulas";
import type { CooldownView } from "../combat/recharge";
import { behind, inCircle, inCone, nearestInRange, pointAhead, type Point } from "../combat/shapes";
import { CHARACTERS, CLASSES, getCharacter } from "../data/characters";
import { moveIn, type Move, type Slot } from "../data/moves";
import { cloud, cone, dust, floatText, ghost, ring, slash, swipe, trail } from "./effects";
import { isTyping, releaseButtonFocus } from "./input";
import { mergeKeys, stick } from "./joystick";
import { velocityFor } from "./movement";
import { pausableClock } from "../match/pause";
import { followCamera, preloadCats, puff, setupShared, type FollowCamera } from "./scene";
import { CatRoom } from "./catRoom";
import { HouseMap, type HouseMapOptions } from "./HouseMap";
import { PlayerCat } from "./PlayerCat";
import { drawStatusIcons, POST_STATUSES, ScratchPost } from "./ScratchPost";
import type { Target } from "./targets";
import { preloadMob, Roach } from "./Roach";
import { CHINELADA, chineladaHits, type PropEvent } from "./houseProps";
import type { CatView, RoachEvent } from "../combat/roach";
import { getMob } from "../data/mobs";
import { catDerived } from "../data/dex";
import { CAT_SPAWNS, FLOOR_BOUNDS, furniture, HOUSE, TILE, LEVEL_NAMES, LEVEL_Z, ROACH_ENTRIES, ROOM_H, ROOM_W, tilePoint, type RoachEntry } from "../data/house";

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

interface Dash {
  from: Point;
  to: Point;
  t: number;
  dur: number;
  width: number;
  hit: Set<Target>;
  onHit: (p: Target) => void;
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
  }

  preload(): void {
    preloadCats(this);
    preloadMob(this, "barata");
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
    };
    this.player.onTight = () => {
      if (this.now() < this.tightSaid) return;
      this.tightSaid = this.now() + 2;
      floatText(this, this.player.x, this.player.y - 40, "Não cabe!", "#c9c3e6");
    };
    this.last = { x: this.player.x, y: this.player.y };
    this.posts = this.makePosts();
    this.holdBar = this.add.graphics().setDepth(10003);

    this.cam = followCamera(this, this.player.feet, ROOM_W, ROOM_H);
    this.room = new CatRoom(this.map, this.player, this.cam);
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

  /** Solta uma barata por uma entrada da sala (até 3 vivas). Devolve quantas há. */
  spawnRoach(entry: RoachEntry["id"] = "porta"): number {
    if (this.roaches.length >= MAX_ROACHES) return this.roaches.length;
    const e = ROACH_ENTRIES.find((x) => x.id === entry) ?? ROACH_ENTRIES[0];
    this.roaches.push(new Roach(this, getMob("barata"), e.at, e.home, this.map));
    this.log(`Uma <b>barata</b> entrou pela ${e.name.toLowerCase()} (${this.roaches.length}/${MAX_ROACHES}).`);
    return this.roaches.length;
  }

  // ---------- Comandos (teclado e botões da tela) ----------

  /** Botões da tela seguros pelo mouse ou dedo (para a Barrigada guardada no ar). */
  readonly pointerHeld = new Set<Slot>();

  press(slot: Slot): void {
    if (this.locked()) return;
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
    if (this.locked()) return;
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
      for (const post of this.targets())
        if (post.alive && !d.hit.has(post) && this.sameLevel(post) && Math.hypot(post.x - p.x, post.y - p.y) <= d.width / 2 + 10) {
          d.hit.add(post);
          d.onHit(post);
        }
      // A linha da investida é golpe físico: tomba o que pegar no caminho.
      this.physical(p.x, p.y, d.width / 2);
      if (f.hyper(now)) this.addGhost(now);
      if (d.t >= d.dur) {
        this.dash = null;
        f.busy = false;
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
      const stunned = now < this.stunUntil || this.locked();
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
        if (!target) {
          f.reveal(now);
          return;
        }
        this.hitPost(target, (move.damageBase as number) * (boosted ? 1.5 : 1));
        if (!boosted) return;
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
    }
  }

  private startDash(to: Point, dur: number, width: number, onHit: (p: Target) => void): void {
    const from = { x: this.player.x, y: this.player.y };
    trail(this, { x: from.x, y: from.y - 6 }, { x: to.x, y: to.y - 6 }, width, this.player.fighter.id === "chico" ? 0x7fb2ff : 0xf5a623);
    this.dash = { from, to, t: 0, dur, width, hit: new Set(), onHit };
    this.player.fighter.busy = true;
  }

  protected hitPost(post: Target, base: number, o: HitOptions = {}, onKill?: () => void): void {
    if (!post.alive) return;
    const now = this.now();
    const r = this.player.fighter.hit(post, base, now, o);
    const killed = post.damage(r.damage, now);
    floatText(this, post.x, post.y - post.top, String(r.damage), r.crit ? "#ffd166" : "#f2ecff", r.crit);
    if (killed) {
      onKill?.();
      this.log(post.defeatText);
    }
  }

  private updatePosts(now: number, dt: number): void {
    for (const post of this.posts) {
      const bleed = post.update(now, dt);
      if (bleed) this.hitPost(post, bleed, { flat: true, keepCamo: true, crit: false });
    }
  }

  protected updateRoaches(now: number, dt: number): void {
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
      for (const e of events) this.onRoachEvent(roach, e);
    }
  }

  protected onRoachEvent(roach: Target, e: RoachEvent): void {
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
