import Phaser from "phaser";
import type { HitOptions } from "../combat/CatFighter";
import { lerpRange } from "../combat/formulas";
import type { CooldownView } from "../combat/recharge";
import { behind, inCircle, inCone, nearestInRange, pointAhead, type Point } from "../combat/shapes";
import { CHARACTERS, CLASSES, getCharacter } from "../data/characters";
import { moveIn, type Move, type Slot } from "../data/moves";
import { cloud, cone, dust, floatText, ghost, ring, slash, swipe, trail } from "./effects";
import { isTyping, releaseButtonFocus } from "./input";
import { velocityFor } from "./movement";
import { buildPlaza, followCamera, preloadCats, puff } from "./plaza";
import { PlayerCat } from "./PlayerCat";
import { drawStatusIcons, POST_STATUSES, ScratchPost } from "./ScratchPost";
import type { Target } from "./targets";
import { drawDrain, preloadMob, Roach } from "./Roach";
import type { CatView, RoachEvent } from "../combat/roach";
import { getMob } from "../data/mobs";
import { catDerived } from "../data/dex";
import { TILE } from "./world";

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

const START = { x: 13.5 * TILE, y: 12.5 * TILE };
const POSTS = [
  { x: 19 * TILE, y: 11.2 * TILE },
  { x: 21.5 * TILE, y: 13.8 * TILE },
  { x: 24 * TILE, y: 11.2 * TILE },
];
/** Bueiro de onde saem as baratas, entre os bancos de baixo. */
const DRAIN = { x: 18 * TILE, y: 15 * TILE };
const ROACH_SPOTS = [
  { x: 0, y: 0 },
  { x: -22, y: -14 },
  { x: 22, y: -14 },
];
export const MAX_ROACHES = 3;
/** Empurrão recebido: dura esse tanto, em s. */
const KNOCK_S = 0.12;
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
  roaches: Roach[] = [];
  private knock: { vx: number; vy: number; until: number } | null = null;
  private bounds!: Phaser.Geom.Rectangle;
  private data_!: TrainingData;
  private keys!: Record<"up" | "down" | "left" | "right" | "w" | "a" | "s" | "d", Phaser.Input.Keyboard.Key>;
  private dash: Dash | null = null;
  private clouds: Cloud[] = [];
  private ghosts: { x: number; y: number; t: number }[] = [];
  private lastGhost = 0;
  private holdBar!: Phaser.GameObjects.Graphics;
  private last = { x: 0, y: 0 };
  private queuedSlot: Slot | null = null;
  private slotKeys = new Map<Slot, Phaser.Input.Keyboard.Key>();

  constructor() {
    super("training");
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
    const obstacles = buildPlaza(this);
    if (!this.textures.exists("status")) {
      const t = this.textures.createCanvas("status", 7 * POST_STATUSES.length, 7)!;
      drawStatusIcons(t.getContext());
      POST_STATUSES.forEach((_, i) => t.add(i, 0, i * 7, 0, 7, 7));
      t.refresh();
    }

    if (!this.textures.exists("drain")) {
      const t = this.textures.createCanvas("drain", 24, 12)!;
      drawDrain(t.getContext());
      t.refresh();
    }
    this.add.image(DRAIN.x, DRAIN.y, "drain").setDepth(1);
    this.bounds = this.physics.world.bounds;

    const char = getCharacter(this.data_.characterId);
    this.player = new PlayerCat(this, START.x, START.y, char, this.data_.playerName, "#ffd166", obstacles);
    this.player.onLand = () => {
      if (char.id !== "nezuko") dust(this, this.player.x, this.player.y, char.id === "chico");
    };
    this.last = { x: this.player.x, y: this.player.y };
    this.posts = CHARACTERS.map((c, i) => new ScratchPost(this, c, POSTS[i].x, POSTS[i].y));
    this.holdBar = this.add.graphics().setDepth(10003);

    const offZoom = followCamera(this, this.player.feet);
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

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offZoom);
    this.log(`<b>${char.name}</b> no campo de treino. Cada arranhador tem o HP e a Pelagem de um gato. <b>Soltar barata</b> traz um mob.`);
    this.data_.onReady?.();
  }

  now(): number {
    return this.time.now / 1000;
  }

  /** Tudo que os golpes acertam: arranhadores e mobs. */
  targets(): Target[] {
    return [...this.posts, ...this.roaches];
  }

  /** Solta uma barata no bueiro (até 3). Devolve quantas há. */
  spawnRoach(): number {
    if (this.roaches.length >= MAX_ROACHES) return this.roaches.length;
    const o = ROACH_SPOTS[this.roaches.length];
    this.roaches.push(new Roach(this, getMob("barata"), { x: DRAIN.x + o.x, y: DRAIN.y + o.y }));
    this.log(`Uma <b>barata</b> saiu do bueiro (${this.roaches.length}/${MAX_ROACHES}). Pule quando ela empinar.`);
    return this.roaches.length;
  }

  // ---------- Comandos (teclado e botões da tela) ----------

  /** Botões da tela seguros pelo mouse ou dedo (para a Barrigada guardada no ar). */
  readonly pointerHeld = new Set<Slot>();

  press(slot: Slot): void {
    const f = this.player.fighter;
    const intent = f.use(slot, this.now());
    if (intent.kind === "queued") this.queuedSlot = slot;
    else if (intent.kind === "fire") this.execute(intent.move);
    else if (intent.kind === "not_ready" && slot === "especial") this.log(`Energia em ${Math.floor(f.energy)}/100.`);
  }

  release(slot: Slot): void {
    const intent = this.player.fighter.release(slot, this.now());
    if (intent?.kind === "fire") this.execute(intent.move, intent.held ?? 0);
  }

  jump(): void {
    this.player.jump(this.now());
  }

  /** Botão "Tomar golpe": 60 de dano no próprio gato. */
  takeHit(amount = 60): void {
    this.hurtPlayer(amount);
  }

  /**
   * Dano no gato (HP mínimo 1 no treino). A Muralha devolve 30% a quem bateu
   * (ou ao alvo mais perto). O empurrão é metade no Tank e nada com a Muralha.
   */
  private hurtPlayer(amount: number, from?: Target, knock?: { dir: Point; px: number }): number {
    const now = this.now();
    const f = this.player.fighter;
    const r = f.takeHit(amount, now);
    floatText(this, this.player.x, this.player.y - 34, `-${r.damage}${r.absorbed ? ` (escudo ${r.absorbed})` : ""}`, "#f26368");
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

  jumpView(): { ready: boolean; left: number; total: number } {
    return this.player.fighter.jumpView(this.now());
  }

  // ---------- Loop ----------

  update(_time: number, delta: number): void {
    const now = this.now();
    const dt = delta / 1000;
    const p = this.player;
    const f = p.fighter;

    const moved = Math.hypot(p.x - this.last.x, p.y - this.last.y);
    this.last = { x: p.x, y: p.y };
    f.tick(now, dt, moved);

    let landed: Slot | null;
    if (this.dash) {
      const d = this.dash;
      d.t += dt;
      const k = 1 / d.dur;
      f.busy = true;
      landed = p.update(delta, (d.to.x - d.from.x) * k, (d.to.y - d.from.y) * k, p.horiz === "right" ? "run_right" : "run_left");
      for (const post of this.targets())
        if (post.alive && !d.hit.has(post) && Math.hypot(post.x - p.x, post.y - p.y) <= d.width / 2 + 10) {
          d.hit.add(post);
          d.onHit(post);
        }
      if (f.hyper(now)) this.addGhost(now);
      if (d.t >= d.dur) {
        this.dash = null;
        f.busy = false;
      }
    } else {
      const k = this.keys;
      const keys = {
        up: k.up.isDown || k.w.isDown,
        down: k.down.isDown || k.s.isDown,
        left: k.left.isDown || k.a.isDown,
        right: k.right.isDown || k.d.isDown,
      };
      let { vx, vy } = velocityFor(keys, f.speed(now));
      if (this.knock && now < this.knock.until && !f.jumping) ({ vx, vy } = this.knock);
      else this.knock = null;
      landed = p.update(delta, vx, vy);
      if ((vx || vy) && f.hyper(now)) this.addGhost(now);
    }
    if (landed) {
      this.queuedSlot = null;
      this.press(landed);
      // Barrigada guardada no ar: se a tecla já foi solta, sai sem carga.
      if (f.holding && !this.slotKeys.get(landed)?.isDown && !this.pointerHeld.has(landed)) this.release(landed);
    }

    // Camuflagem e invisibilidade aparecem como transparência; Muralha brilha.
    p.sprite.setAlpha(f.invisible(now) ? 0.3 : f.camo ? 0.55 : 1);
    if (f.knockbackImmune(now)) p.sprite.setTint(Math.floor(now * 8) % 2 ? 0xffd166 : 0xffffff);
    else p.sprite.clearTint();

    this.drawHoldBar(now);
    this.updatePosts(now, dt);
    this.updateRoaches(now, dt);
    this.updateClouds(now);
    this.updateGhosts(now, dt);
  }

  // ---------- Golpes ----------

  private execute(move: Move, held = 0): void {
    const now = this.now();
    const p = this.player;
    const f = p.fighter;
    const alive = (t: Target) => t.alive;
    const targets = this.targets();

    switch (move.id) {
      case "patada": {
        const target = nearestInRange(p, targets, move.range as number, alive);
        if (target) p.lookAt(target.x, target.y);
        const { boosted } = f.confirm(move, now);
        swipe(this, p.x + p.face.x * 14, p.y - 10 + p.face.y * 8, p.face, boosted);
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
        this.log(`<b>Barrigada</b> com ${Math.round(held * 100)}% de carga: ${Math.round(len)} px, dano base ${Math.round(dmg)}.`);
        return;
      }
      case "miado-trovao": {
        ring(this, p.x, p.y - 6, move.radius!, 0x7fb2ff);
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
        this.log("<b>Muralha de Pelos</b>: 4 s imune a empurrão, devolve 30% do dano. Teste com <b>Tomar golpe</b>.");
        return;
      case "sumico":
        f.confirm(move, now);
        puff(this, p.x, p.y - 10);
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
        puff(this, p.x, p.y - 10);
        const spot = behind(p, target, 14);
        p.teleport(spot.x, spot.y);
        p.lookAt(target.x, target.y);
        slash(this, target.x, target.y - 16);
        this.hitPost(target, move.damageBase as number, { critFromCamo: true }, () => {
          f.cd.reset(move.id);
          this.log("Alvo derrubado: recarga da Unhada zerada.");
        });
        this.log(`<b>Unhada na Sombra</b> ${fromCamo ? "saindo da Camuflagem: crítico ×2" : "fora da Camuflagem"}.`);
        return;
      }
      case "tempestade-de-pelos": {
        const target = nearestInRange(p, targets, move.range as number, alive);
        const c = target ? { x: target.x, y: target.y } : pointAhead(p, p.face, move.range as number);
        f.confirm(move, now);
        this.clouds.push({ ...c, r: move.radius!, until: now + 3, next: now, ticks: 0, move, g: cloud(this, c.x, c.y - 6, move.radius!) });
        this.log("<b>Tempestade de Pelos</b>: cega e fere quem está na nuvem por 3 s.");
        return;
      }
      case "arranque": {
        this.startDash(pointAhead(p, p.face, move.range as number), 0.18, move.width ?? 20, (post) => {
          this.hitPost(post, move.damageBase as number);
          post.flag("reveal", 1.5, this.now());
        });
        f.confirm(move, now);
        this.log(`<b>Arranque</b>: ${f.cd.view(move.id, now).charges ?? 0} carga(s) sobrando.`);
        return;
      }
      case "miau-miau-miau": {
        f.confirm(move, now);
        for (let i = 0; i < (move.hits ?? 5); i++)
          this.time.delayedCall(i * 120, () => {
            const t = this.now();
            cone(this, p.x, p.y - 8, p.face, move.range as number, move.angle!);
            let any = false;
            for (const post of this.targets())
              if (post.alive && inCone(p, p.face, move.range as number, move.angle!, post)) {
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
        this.log("<b>Três da Manhã</b>: 5 s hiperativa, recargas 50% mais rápidas.");
        return;
    }
  }

  private startDash(to: Point, dur: number, width: number, onHit: (p: Target) => void): void {
    const from = { x: this.player.x, y: this.player.y };
    trail(this, { x: from.x, y: from.y - 6 }, { x: to.x, y: to.y - 6 }, width, this.player.fighter.id === "chico" ? 0x7fb2ff : 0xf5a623);
    this.dash = { from, to, t: 0, dur, width, hit: new Set(), onHit };
    this.player.fighter.busy = true;
  }

  private hitPost(post: Target, base: number, o: HitOptions = {}, onKill?: () => void): void {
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

  private updateRoaches(now: number, dt: number): void {
    if (!this.roaches.length) return;
    const p = this.player;
    const f = p.fighter;
    const view: CatView = { x: p.x, y: p.y, detection: catDerived(p.char).detection, hidden: f.fromCamo(now), airborne: f.airborne };
    for (const roach of this.roaches) {
      const { events, bleed } = roach.update(now, dt, view, this.bounds);
      if (bleed) this.hitPost(roach, bleed, { flat: true, keepCamo: true, crit: false });
      for (const e of events) this.onRoachEvent(roach, e);
    }
  }

  private onRoachEvent(roach: Roach, e: RoachEvent): void {
    switch (e.type) {
      case "aggro":
        this.log("Uma barata percebeu você.");
        return;
      case "windup":
        this.log("A barata <b>empinou</b>: vem investida!");
        return;
      case "bite":
        this.log(`<b>Mordidinha</b>: ${this.hurtPlayer(e.base, roach)} de dano.`);
        return;
      case "charge_hit":
        this.log(`<b>Investida</b>: ${this.hurtPlayer(e.base, roach, { dir: e.dir, px: e.knockback })} de dano e empurrão.`);
        return;
      case "dodge":
        floatText(this, this.player.x, this.player.y - 46, "Esquiva!", "#5fd38d", true);
        this.log("<b>Esquiva!</b> A investida passou por baixo do salto.");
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

  private log(html: string): void {
    this.data_.onLog?.(html);
  }
}
