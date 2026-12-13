import Phaser from "phaser";
import { ANIM_FRAMES, ANIM_IDS, animFps, isJumpAnim, CHARACTERS, getCharacter, type AnimId, type Character } from "../data/characters";
import { spriteUrl } from "../ui/SpriteAnimator";
import { animKey, setupCatBody, sheetKey } from "./cat";
import { CATS, type CatId } from "../net/MatchService";
import { PositionSender } from "../net/positionSender";
import type { RoomChannel, RoomPlayer } from "../net/RoomChannel";
import { animFor, speedFor, velocityFor } from "./movement";
import { RemoteCat } from "./RemoteCat";
import { drawGlow, drawGround, drawPuff, LAYOUT, PROPS, PUFF_FRAME, PUFF_FRAMES, SPAWN, spawnFor, WORLD_H, WORLD_W } from "./world";

export interface LobbyNet {
  channel: RoomChannel;
  uid: string;
}

export interface LobbyData {
  characterId: string;
  playerName: string;
  /** Multiplayer: canal da sala. Sem ele, o lobby é solo. */
  net?: LobbyNet;
  /** Chamado quando a praça termina de montar. */
  onReady?: () => void;
}

export { animKey } from "./cat";

export class LobbyScene extends Phaser.Scene {
  private data_!: LobbyData;
  private player!: Phaser.Physics.Arcade.Sprite;
  private playerChar!: Character;
  private playerLabel!: Phaser.GameObjects.Text;
  private keys!: Record<"up" | "down" | "left" | "right" | "w" | "a" | "s" | "d", Phaser.Input.Keyboard.Key>;
  private idleMs = 0;
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private remotes = new Map<string, RemoteCat>();
  /** Posições que chegaram antes do jogador aparecer na lista. */
  private pending = new Map<string, Parameters<RemoteCat["push"]>[0]>();
  private sender = new PositionSender();
  private offs: (() => void)[] = [];

  constructor() {
    super("lobby");
  }

  init(data: LobbyData): void {
    this.data_ = data;
    this.playerChar = getCharacter(data.characterId);
  }

  preload(): void {
    for (const c of CHARACTERS)
      for (const a of ANIM_IDS) this.load.spritesheet(sheetKey(c.id, a), spriteUrl(c.id, a), { frameWidth: 32, frameHeight: 32 });
  }

  create(): void {
    this.createTextures();
    this.createAnims();

    this.physics.world.setBounds(32, 40, WORLD_W - 64, WORLD_H - 72);
    this.add.image(0, 0, "ground").setOrigin(0, 0).setDepth(0);

    // Objetos com colisão nas bases
    this.obstacles = this.physics.add.staticGroup();
    for (const item of LAYOUT) {
      const def = PROPS[item.prop];
      this.add.image(item.x, item.y, def.key).setOrigin(0.5, 1).setDepth(item.y);
      const zone = this.add.zone(item.x, item.y - def.body.h / 2, def.body.w, def.body.h);
      this.obstacles.add(zone);
      if (item.prop === "lamp") this.add.image(item.x, item.y - 4, "glow").setDepth(1);
    }

    // Jogador (no multi, cada gato nasce num ponto da praça)
    const net = this.data_.net;
    const spawn = net ? spawnFor(CATS.indexOf(this.playerChar.id as CatId)) : SPAWN;
    this.player = this.physics.add.sprite(spawn.x, spawn.y, sheetKey(this.playerChar.id, "stand"));
    this.player.setOrigin(0.5, 1);
    setupCatBody(this.player);
    this.player.play(animKey(this.playerChar.id, "stand"));
    this.physics.add.collider(this.player, this.obstacles);
    this.playerLabel = this.label(this.data_.playerName, "#ffd166");

    if (net) this.connect(net);

    // Câmera
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, WORLD_H);
    cam.setRoundPixels(true);
    cam.startFollow(this.player, true, 0.15, 0.15);
    this.applyZoom();
    this.scale.on("resize", this.applyZoom, this);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }) as typeof this.keys;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.applyZoom, this);
      this.offs.splice(0).forEach((off) => off());
    });
    this.data_.onReady?.();
  }

  update(_time: number, delta: number): void {
    const k = this.keys;
    const keys = {
      up: k.up.isDown || k.w.isDown,
      down: k.down.isDown || k.s.isDown,
      left: k.left.isDown || k.a.isDown,
      right: k.right.isDown || k.d.isDown,
    };
    const { vx, vy } = velocityFor(keys, speedFor(this.playerChar.stats.agilidade));
    this.player.setVelocity(vx, vy);
    this.idleMs = vx || vy ? 0 : this.idleMs + delta;
    this.playAnim(this.player, this.playerChar.id, animFor(vx, vy, this.idleMs));
    this.player.setDepth(this.player.y);
    this.playerLabel.setPosition(Math.round(this.player.x), Math.round(this.player.y - 30)).setDepth(10000);

    const net = this.data_.net;
    if (net) {
      const now = performance.now();
      const anim = animFor(vx, vy, this.idleMs);
      const pos = this.sender.next({ x: this.player.x, y: this.player.y, vx, vy, anim }, now);
      if (pos) net.channel.sendPosition(pos).catch(() => {});
      for (const remote of this.remotes.values()) remote.update(now);
    }
  }

  /** Liga a cena à sala: outros jogadores entram, andam e saem. */
  private connect(net: LobbyNet): void {
    this.offs.push(
      net.channel.onPlayers((players) => this.syncPlayers(players, net.uid)),
      net.channel.onPosition((uid, pos) => {
        if (!pos) return;
        const remote = this.remotes.get(uid);
        if (remote) remote.push(pos, performance.now());
        else this.pending.set(uid, pos);
      }),
    );
  }

  private syncPlayers(players: RoomPlayer[], myUid: string): void {
    const others = players.filter((p) => p.uid !== myUid);
    const me = players.find((p) => p.uid === myUid);
    if (me && me.character !== this.playerChar.id) this.setPlayerCharacter(me.character);

    for (const p of others) {
      const existing = this.remotes.get(p.uid);
      if (existing) {
        existing.setName(p.name);
        existing.setCharacter(p.character);
        continue;
      }
      const remote = new RemoteCat(this, p.uid, p.name, p.character, spawnFor(CATS.indexOf(p.character)));
      const early = this.pending.get(p.uid);
      if (early) remote.push(early, performance.now());
      this.pending.delete(p.uid);
      this.remotes.set(p.uid, remote);
    }
    for (const [uid, remote] of this.remotes) {
      if (others.some((p) => p.uid === uid)) continue;
      remote.remove();
      this.remotes.delete(uid);
    }
  }

  /** Troca o gato do jogador local (escolhido no lobby). */
  setPlayerCharacter(id: CatId): void {
    this.playerChar = getCharacter(id);
    this.playAnim(this.player, id, "stand");
  }

  playAnim(sprite: Phaser.GameObjects.Sprite, id: string, anim: AnimId): void {
    const key = animKey(id, anim);
    if (sprite.anims.currentAnim?.key !== key) sprite.play(key);
  }

  /** Fumacinha de 3 quadros na posição (x, y). */
  puff(x: number, y: number): void {
    const p = this.add.sprite(Math.round(x), Math.round(y), "puff", 0).setDepth(9999);
    p.play("puff");
    p.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => p.destroy());
  }

  makeLabel(text: string, color: string): Phaser.GameObjects.Text {
    return this.label(text, color);
  }

  private label(text: string, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, text, { fontFamily: "VT323", fontSize: "16px", color, stroke: "#0b0a14", strokeThickness: 3, resolution: 4 })
      .setOrigin(0.5, 1)
      .setDepth(10000);
  }

  private applyZoom(): void {
    const { width, height } = this.scale.gameSize;
    const zoom = Phaser.Math.Clamp(Math.floor(Math.min(width / 480, height / 320)), 2, 4);
    this.cameras.main.setZoom(zoom);
  }

  private createTextures(): void {
    if (this.textures.exists("ground")) return;
    const ground = this.textures.createCanvas("ground", WORLD_W, WORLD_H)!;
    drawGround(ground.getContext());
    ground.refresh();

    for (const def of Object.values(PROPS)) {
      const t = this.textures.createCanvas(def.key, def.w, def.h)!;
      def.draw(t.getContext());
      t.refresh();
    }

    const glow = this.textures.createCanvas("glow", 120, 120)!;
    drawGlow(glow.getContext(), 120);
    glow.refresh();

    const puff = this.textures.createCanvas("puff", PUFF_FRAME * PUFF_FRAMES, PUFF_FRAME)!;
    drawPuff(puff.getContext());
    for (let f = 0; f < PUFF_FRAMES; f++) puff.add(f, 0, f * PUFF_FRAME, 0, PUFF_FRAME, PUFF_FRAME);
    puff.refresh();
  }

  private createAnims(): void {
    if (!this.anims.exists("puff")) {
      this.anims.create({
        key: "puff",
        frames: Array.from({ length: PUFF_FRAMES }, (_, f) => ({ key: "puff", frame: f })),
        frameRate: 10,
        repeat: 0,
      });
    }
    for (const c of CHARACTERS)
      for (const a of ANIM_IDS) {
        const key = animKey(c.id, a);
        if (this.anims.exists(key)) continue;
        this.anims.create({
          key,
          frames: this.anims.generateFrameNumbers(sheetKey(c.id, a), { start: 0, end: ANIM_FRAMES[a] - 1 }),
          frameRate: animFps(c.class, a),
          repeat: isJumpAnim(a) ? 0 : -1,
        });
      }
  }
}
