import Phaser from "phaser";
import { getCharacter, type AnimId } from "../data/characters";
import { CATS, type CatId } from "../net/MatchService";
import { PositionSender } from "../net/positionSender";
import type { RoomChannel, RoomPlayer } from "../net/RoomChannel";
import { CAT_SPAWNS, ROOM_H, ROOM_W } from "../data/house";
import { mergeKeys, stick } from "./joystick";
import { speedFor, velocityFor } from "./movement";
import { CatRoom } from "./catRoom";
import { HouseMap } from "./HouseMap";
import { HdLighting } from "./hd/HdLighting";
import { followCamera, makeLabel, playAnim, preloadCats, puff, setupShared } from "./scene";
import { isTyping, releaseButtonFocus } from "./input";
import { PlayerCat } from "./PlayerCat";
import { RemoteCat } from "./RemoteCat";

export interface LobbyNet {
  channel: RoomChannel;
  uid: string;
}

export interface LobbyData {
  characterId: string;
  playerName: string;
  /** Multiplayer: canal da sala. Sem ele, o lobby é solo. */
  net?: LobbyNet;
  /** Chamado quando a sala termina de montar. */
  onReady?: () => void;
  /** Relógio em ms para os eventos da sala (porta, TV, sol). No multi, o do servidor: todos veem igual. */
  clock?: () => number;
}

export { animKey } from "./cat";

export class LobbyScene extends Phaser.Scene {
  private data_!: LobbyData;
  private player!: PlayerCat;
  private map!: HouseMap;
  private room!: CatRoom;
  private keys!: Record<"up" | "down" | "left" | "right" | "w" | "a" | "s" | "d", Phaser.Input.Keyboard.Key>;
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
  }

  preload(): void {
    preloadCats(this);
  }

  create(): void {
    setupShared(this);
    const clock = this.data_.clock ?? (() => Date.now());
    this.map = new HouseMap(this, { eventTime: () => clock() / 1000, mess: false });

    // Jogador: cada gato nasce num ponto na frente da toca.
    const net = this.data_.net;
    const char = getCharacter(this.data_.characterId);
    const spawn = CAT_SPAWNS[net ? CATS.indexOf(char.id as CatId) : 1];
    this.player = new PlayerCat(this, spawn.x, spawn.y, char, this.data_.playerName, "#ffd166", this.map);
    this.player.onLand = () => {
      if (this.player.char.id === "chico") this.puff(this.player.x, this.player.y - 4);
    };

    if (net) this.connect(net);

    const cam = followCamera(this, this.player.feet, ROOM_W, ROOM_H);
    this.room = new CatRoom(this.map, this.player, cam);
    new HdLighting(this, this.map);

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }) as typeof this.keys;
    // Espaço salta. Sem capturar a tecla, para não roubar o espaço de campos de texto.
    const space = kb.addKey(K.SPACE, false);
    space.on("down", () => {
      if (isTyping()) return;
      releaseButtonFocus();
      this.player.jump(performance.now() / 1000, this.map.jumpScale(this.player));
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      cam.off();
      this.offs.splice(0).forEach((off) => off());
    });
    this.data_.onReady?.();
  }

  update(_time: number, delta: number): void {
    const now = performance.now() / 1000;
    const k = this.keys;
    const typed = {
      up: k.up.isDown || k.w.isDown,
      down: k.down.isDown || k.s.isDown,
      left: k.left.isDown || k.a.isDown,
      right: k.right.isDown || k.d.isDown,
    };
    // Teclado e joystick de toque somam (spec 014).
    const keys = mergeKeys(typed, stick.keys);
    const want = velocityFor(keys, speedFor(this.player.char.stats.agilidade));
    const { vx, vy } = this.room.velocity(want.vx, want.vy, delta / 1000, now);
    this.player.update(delta, vx, vy);
    this.room.after(now, delta / 1000);
    this.player.sprite.setAlpha(this.player.hidden ? 0.4 : 1);
    this.map.update(now, delta / 1000);

    const net = this.data_.net;
    if (net) {
      const now = performance.now();
      const pos = this.sender.next(this.player.state, now);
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
    if (me && me.character !== this.player.char.id) this.setPlayerCharacter(me.character);

    for (const p of others) {
      const existing = this.remotes.get(p.uid);
      if (existing) {
        existing.setName(p.username);
        existing.setCharacter(p.character);
        continue;
      }
      const remote = new RemoteCat(this, p.uid, p.username, p.character, CAT_SPAWNS[CATS.indexOf(p.character)], this.map);
      remote.jumpSfx = true;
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
    this.player.setCharacter(getCharacter(id));
  }

  playAnim(sprite: Phaser.GameObjects.Sprite, id: string, anim: AnimId): void {
    playAnim(sprite, id, anim);
  }

  /** Fumacinha de 3 quadros na posição (x, y). */
  puff(x: number, y: number): void {
    puff(this, x, y);
  }

  makeLabel(text: string, color: string): Phaser.GameObjects.Text {
    return makeLabel(this, text, color);
  }
}
