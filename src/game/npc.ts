import Phaser from "phaser";
import type { Character } from "../data/characters";
import type { LobbyScene } from "./LobbyScene";
import { setupCatBody } from "./cat";
import { animFor, speedFor } from "./movement";
import { randomWalkTarget } from "./world";

type State = { kind: "walk"; x: number; y: number; stuckMs: number } | { kind: "rest"; leftMs: number; idleMs: number };

/**
 * Gato controlado pelo jogo no lobby multi simulado: anda até um ponto aleatório
 * da praça, para um pouco (e às vezes senta), e escolhe outro ponto.
 */
export class NpcCat {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private state: State;
  private speed: number;

  constructor(
    private scene: LobbyScene,
    private char: Character,
    x: number,
    y: number,
    private labelText: Phaser.GameObjects.Text,
  ) {
    this.sprite = scene.physics.add.sprite(x, y, `sheet:${char.id}:stand`);
    this.sprite.setOrigin(0.5, 1);
    setupCatBody(this.sprite);
    (this.sprite.body as Phaser.Physics.Arcade.Body).pushable = false;
    // Passeia mais devagar que a velocidade máxima, para parecer à vontade.
    this.speed = speedFor(char.stats.agilidade) * 0.55;
    this.state = this.rest();
  }

  update(delta: number): void {
    const s = this.state;
    if (s.kind === "walk") {
      const dx = s.x - this.sprite.x;
      const dy = s.y - this.sprite.y;
      const dist = Math.hypot(dx, dy);
      const body = this.sprite.body as Phaser.Physics.Arcade.Body;
      const moved = body.velocity.length() > 1 && (Math.abs(body.deltaX()) + Math.abs(body.deltaY()) > 0.05);
      s.stuckMs = moved ? 0 : s.stuckMs + delta;

      if (dist < 6 || s.stuckMs > 600) {
        this.sprite.setVelocity(0, 0);
        this.state = this.rest();
      } else {
        const vx = (dx / dist) * this.speed;
        const vy = (dy / dist) * this.speed;
        this.sprite.setVelocity(vx, vy);
        // Para a animação, a direção dominante decide (evita "andar de lado").
        const ax = Math.abs(vx) >= Math.abs(vy) ? vx : 0;
        const ay = Math.abs(vy) > Math.abs(vx) ? vy : 0;
        this.scene.playAnim(this.sprite, this.char.id, animFor(ax, ay, 0));
      }
    } else {
      s.leftMs -= delta;
      s.idleMs += delta;
      this.scene.playAnim(this.sprite, this.char.id, animFor(0, 0, s.idleMs));
      if (s.leftMs <= 0) {
        const t = randomWalkTarget();
        this.state = { kind: "walk", x: t.x, y: t.y, stuckMs: 0 };
      }
    }
    this.sprite.setDepth(this.sprite.y);
    this.labelText.setPosition(Math.round(this.sprite.x), Math.round(this.sprite.y - 30));
  }

  private rest(): State {
    // Às vezes descansa o bastante para sentar (passa de 3 s parado).
    const long = Math.random() < 0.4;
    return { kind: "rest", leftMs: long ? 3500 + Math.random() * 3000 : 600 + Math.random() * 1600, idleMs: 0 };
  }
}
